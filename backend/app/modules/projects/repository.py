"""Data access repository for Project Opportunities."""

from dataclasses import dataclass
from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.modules.projects.models import Project, ProjectJoinRequest, ProjectMember


@dataclass(frozen=True)
class ProjectStats:
    """Aggregated team and viewer state for a project."""

    member_count: int
    pending_request_count: int
    viewer_request_status: str | None
    membership_role: str | None
    joined_at: datetime | None


class ProjectRepository:
    """Encapsulates database queries and transactions for projects."""

    def __init__(self, db: Session) -> None:
        self.db = db

    # Transactions ----------------------------------------------------------

    def commit(self) -> None:
        self.db.commit()

    def rollback(self) -> None:
        self.db.rollback()

    # Projects --------------------------------------------------------------

    def get_project(self, project_id: UUID) -> Project | None:
        return self.db.scalar(
            select(Project)
            .options(joinedload(Project.owner))
            .where(Project.id == project_id)
        )

    def get_project_for_update(self, project_id: UUID) -> Project | None:
        return self.db.scalar(
            select(Project)
            .where(Project.id == project_id)
            .with_for_update(of=Project)
        )

    def list_projects(
        self,
        *,
        page: int,
        page_size: int,
        search: str | None = None,
        category: str | None = None,
        technology: str | None = None,
        skill: str | None = None,
        status: str | None = None,
        owner_id: UUID | None = None,
        member_id: UUID | None = None,
    ) -> tuple[list[Project], int]:
        base = select(Project)

        if member_id is not None:
            base = base.join(
                ProjectMember,
                ProjectMember.project_id == Project.id,
            ).where(
                ProjectMember.user_id == member_id,
                ProjectMember.membership_role != "owner",
            )

        filters = []
        if search:
            escaped = (
                search.strip()
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_")
            )
            pattern = f"%{escaped}%"
            filters.append(
                or_(
                    Project.title.ilike(pattern, escape="\\"),
                    Project.summary.ilike(pattern, escape="\\"),
                    Project.description.ilike(pattern, escape="\\"),
                )
            )
        if category is not None:
            filters.append(Project.category == category)
        if technology is not None:
            filters.append(Project.technologies.contains([technology]))
        if skill is not None:
            filters.append(Project.required_skills.contains([skill]))
        if status is not None:
            filters.append(Project.status == status)
        if owner_id is not None:
            filters.append(Project.owner_id == owner_id)

        if filters:
            base = base.where(*filters)

        total = int(
            self.db.scalar(select(func.count()).select_from(base.subquery())) or 0
        )

        projects = list(
            self.db.scalars(
                base.options(joinedload(Project.owner))
                .order_by(Project.created_at.desc(), Project.id.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        return projects, total

    def create_project(
        self,
        *,
        owner_id: UUID,
        title: str,
        summary: str,
        description: str,
        problem: str | None,
        goals: str | None,
        category: str,
        technologies: list[str],
        required_skills: list[str],
        expected_duration: str,
        weekly_commitment: str,
        desired_team_size: int,
        available_positions: int,
        status: str,
    ) -> Project:
        project = Project(
            id=uuid4(),
            owner_id=owner_id,
            title=title,
            summary=summary,
            description=description,
            problem=problem,
            goals=goals,
            category=category,
            technologies=technologies,
            required_skills=required_skills,
            expected_duration=expected_duration,
            weekly_commitment=weekly_commitment,
            desired_team_size=desired_team_size,
            available_positions=available_positions,
            status=status,
        )
        self.db.add(project)
        # The owner occupies one team slot from the moment the project exists.
        self.db.add(
            ProjectMember(
                id=uuid4(),
                project_id=project.id,
                user_id=owner_id,
                membership_role="owner",
            )
        )
        try:
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.db.refresh(project)
        return project

    def delete_project(self, project: Project) -> None:
        self.db.delete(project)
        self.db.commit()

    # Project stats ---------------------------------------------------------

    def get_project_stats(
        self,
        project_ids: list[UUID],
        viewer_id: UUID,
    ) -> dict[UUID, ProjectStats]:
        if not project_ids:
            return {}

        member_counts = dict(
            self.db.execute(
                select(ProjectMember.project_id, func.count(ProjectMember.id))
                .where(ProjectMember.project_id.in_(project_ids))
                .group_by(ProjectMember.project_id)
            ).all()
        )
        pending_counts = dict(
            self.db.execute(
                select(
                    ProjectJoinRequest.project_id,
                    func.count(ProjectJoinRequest.id),
                )
                .where(
                    ProjectJoinRequest.project_id.in_(project_ids),
                    ProjectJoinRequest.status == "pending",
                )
                .group_by(ProjectJoinRequest.project_id)
            ).all()
        )

        membership_rows = self.db.execute(
            select(
                ProjectMember.project_id,
                ProjectMember.membership_role,
                ProjectMember.joined_at,
            ).where(
                ProjectMember.project_id.in_(project_ids),
                ProjectMember.user_id == viewer_id,
            )
        ).all()
        memberships = {row.project_id: row for row in membership_rows}

        request_rows = self.db.execute(
            select(ProjectJoinRequest.project_id, ProjectJoinRequest.status)
            .where(
                ProjectJoinRequest.project_id.in_(project_ids),
                ProjectJoinRequest.applicant_id == viewer_id,
            )
            .order_by(
                ProjectJoinRequest.created_at.desc(),
                ProjectJoinRequest.id.desc(),
            )
        ).all()
        viewer_statuses: dict[UUID, str] = {}
        for row in request_rows:
            viewer_statuses.setdefault(row.project_id, row.status)

        return {
            project_id: ProjectStats(
                member_count=int(member_counts.get(project_id, 0)),
                pending_request_count=int(pending_counts.get(project_id, 0)),
                viewer_request_status=viewer_statuses.get(project_id),
                membership_role=(
                    memberships[project_id].membership_role
                    if project_id in memberships
                    else None
                ),
                joined_at=(
                    memberships[project_id].joined_at
                    if project_id in memberships
                    else None
                ),
            )
            for project_id in project_ids
        }

    def get_single_project_stats(
        self,
        project_id: UUID,
        viewer_id: UUID,
    ) -> ProjectStats:
        return self.get_project_stats([project_id], viewer_id)[project_id]

    def list_members(self, project_id: UUID) -> list[ProjectMember]:
        return list(
            self.db.scalars(
                select(ProjectMember)
                .where(ProjectMember.project_id == project_id)
                .options(joinedload(ProjectMember.user))
                .order_by(ProjectMember.joined_at.asc(), ProjectMember.id.asc())
            ).all()
        )

    def count_members(self, project_id: UUID) -> int:
        return int(
            self.db.scalar(
                select(func.count(ProjectMember.id)).where(
                    ProjectMember.project_id == project_id
                )
            )
            or 0
        )

    def get_membership(
        self,
        project_id: UUID,
        user_id: UUID,
    ) -> ProjectMember | None:
        return self.db.scalar(
            select(ProjectMember).where(
                ProjectMember.project_id == project_id,
                ProjectMember.user_id == user_id,
            )
        )

    def add_member(
        self,
        *,
        project_id: UUID,
        user_id: UUID,
        membership_role: str = "member",
    ) -> ProjectMember:
        member = ProjectMember(
            id=uuid4(),
            project_id=project_id,
            user_id=user_id,
            membership_role=membership_role,
        )
        self.db.add(member)
        return member

    # Join requests ---------------------------------------------------------

    def get_join_request(self, request_id: UUID) -> ProjectJoinRequest | None:
        return self.db.scalar(
            select(ProjectJoinRequest)
            .options(
                joinedload(ProjectJoinRequest.applicant),
                joinedload(ProjectJoinRequest.project).joinedload(Project.owner),
            )
            .where(ProjectJoinRequest.id == request_id)
        )

    def get_join_request_for_update(
        self,
        request_id: UUID,
    ) -> ProjectJoinRequest | None:
        return self.db.scalar(
            select(ProjectJoinRequest)
            .where(ProjectJoinRequest.id == request_id)
            .with_for_update(of=ProjectJoinRequest)
        )

    def get_pending_request(
        self,
        project_id: UUID,
        applicant_id: UUID,
    ) -> ProjectJoinRequest | None:
        return self.db.scalar(
            select(ProjectJoinRequest).where(
                ProjectJoinRequest.project_id == project_id,
                ProjectJoinRequest.applicant_id == applicant_id,
                ProjectJoinRequest.status == "pending",
            )
        )

    def create_join_request(
        self,
        *,
        project_id: UUID,
        applicant_id: UUID,
        introduction: str | None,
    ) -> ProjectJoinRequest:
        request = ProjectJoinRequest(
            id=uuid4(),
            project_id=project_id,
            applicant_id=applicant_id,
            introduction=introduction,
            status="pending",
        )
        self.db.add(request)
        self.db.commit()
        self.db.refresh(request)
        return request

    def list_join_requests(
        self,
        *,
        project_id: UUID,
        page: int,
        page_size: int,
        status: str | None = None,
    ) -> tuple[list[ProjectJoinRequest], int]:
        filters = [ProjectJoinRequest.project_id == project_id]
        if status is not None:
            filters.append(ProjectJoinRequest.status == status)

        total = int(
            self.db.scalar(
                select(func.count(ProjectJoinRequest.id)).where(*filters)
            )
            or 0
        )
        requests = list(
            self.db.scalars(
                select(ProjectJoinRequest)
                .where(*filters)
                .options(
                    joinedload(ProjectJoinRequest.applicant),
                    joinedload(ProjectJoinRequest.project).joinedload(Project.owner),
                )
                .order_by(
                    ProjectJoinRequest.created_at.desc(),
                    ProjectJoinRequest.id.desc(),
                )
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        return requests, total

    def list_my_join_requests(
        self,
        *,
        applicant_id: UUID,
        page: int,
        page_size: int,
        status: str | None = None,
    ) -> tuple[list[ProjectJoinRequest], int]:
        filters = [ProjectJoinRequest.applicant_id == applicant_id]
        if status is not None:
            filters.append(ProjectJoinRequest.status == status)

        total = int(
            self.db.scalar(
                select(func.count(ProjectJoinRequest.id)).where(*filters)
            )
            or 0
        )
        requests = list(
            self.db.scalars(
                select(ProjectJoinRequest)
                .where(*filters)
                .options(
                    joinedload(ProjectJoinRequest.applicant),
                    joinedload(ProjectJoinRequest.project).joinedload(Project.owner),
                )
                .order_by(
                    ProjectJoinRequest.created_at.desc(),
                    ProjectJoinRequest.id.desc(),
                )
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        return requests, total
