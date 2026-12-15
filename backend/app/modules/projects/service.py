"""Business logic service for Project Opportunities."""

from datetime import datetime, timezone
from uuid import UUID

from fastapi import status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.exceptions import AppException
from app.modules.projects.models import Project, ProjectJoinRequest, ProjectMember
from app.modules.projects.repository import ProjectRepository, ProjectStats
from app.modules.projects.workspace_repository import WorkspaceRepository
from app.modules.projects.schemas import (
    CreateJoinRequestRequest,
    CreateProjectRequest,
    JoinRequestSummary,
    Page,
    ProjectDetail,
    ProjectMemberSummary,
    ProjectOwnerSummary,
    ProjectSummary,
    ReviewJoinRequestRequest,
    UpdateProjectRequest,
)
from app.modules.users.models import User


class ProjectService:
    """Coordinates discovery, ownership, and join-request workflows."""

    def __init__(self, db: Session) -> None:
        self.repository = ProjectRepository(db)

    # Discovery -------------------------------------------------------------

    def list_projects(
        self,
        *,
        current_user: User,
        page: int,
        page_size: int,
        search: str | None,
        category: str | None,
        technology: str | None,
        skill: str | None,
        status: str | None,
    ) -> Page[ProjectSummary]:
        projects, total = self.repository.list_projects(
            page=page,
            page_size=page_size,
            search=search,
            category=category,
            technology=technology,
            skill=skill,
            status=status,
        )
        return self._build_page(projects, total, page, page_size, current_user)

    def list_owned_projects(
        self,
        *,
        current_user: User,
        page: int,
        page_size: int,
        status: str | None,
    ) -> Page[ProjectSummary]:
        projects, total = self.repository.list_projects(
            page=page,
            page_size=page_size,
            status=status,
            owner_id=current_user.id,
        )
        return self._build_page(projects, total, page, page_size, current_user)

    def list_joined_projects(
        self,
        *,
        current_user: User,
        page: int,
        page_size: int,
    ) -> Page[ProjectSummary]:
        projects, total = self.repository.list_projects(
            page=page,
            page_size=page_size,
            member_id=current_user.id,
        )
        return self._build_page(projects, total, page, page_size, current_user)

    def get_project(
        self,
        *,
        project_id: UUID,
        current_user: User,
    ) -> ProjectDetail:
        project = self._require_project(project_id)
        stats = self.repository.get_single_project_stats(
            project.id,
            current_user.id,
        )
        return self._to_detail(project, stats, current_user)

    # Owner lifecycle -------------------------------------------------------

    def create_project(
        self,
        *,
        payload: CreateProjectRequest,
        current_user: User,
    ) -> ProjectDetail:
        project = self.repository.create_project(
            owner_id=current_user.id,
            title=payload.title,
            summary=payload.summary,
            description=payload.description,
            problem=payload.problem,
            goals=payload.goals,
            category=payload.category,
            technologies=payload.technologies,
            required_skills=payload.required_skills,
            expected_duration=payload.expected_duration,
            weekly_commitment=payload.weekly_commitment,
            desired_team_size=payload.desired_team_size,
            available_positions=payload.available_positions,
            status="open",
        )
        project = self._require_project(project.id)
        stats = self.repository.get_single_project_stats(
            project.id,
            current_user.id,
        )
        return self._to_detail(project, stats, current_user)

    def update_project(
        self,
        *,
        project_id: UUID,
        payload: UpdateProjectRequest,
        current_user: User,
    ) -> ProjectDetail:
        project = self.repository.get_project_for_update(project_id)
        if project is None:
            raise self._not_found()
        if project.owner_id != current_user.id:
            raise self._forbidden("You can only edit your own projects.")

        member_count = self.repository.count_members(project.id)
        updates = payload.model_dump(exclude_unset=True)
        desired_team_size = updates.get(
            "desired_team_size",
            project.desired_team_size,
        )
        available_positions = updates.get(
            "available_positions",
            project.available_positions,
        )

        if desired_team_size < member_count:
            raise AppException(
                code="TEAM_SIZE_TOO_SMALL",
                message=(
                    "Desired team size cannot be lower than the current number of "
                    "team members."
                ),
                status_code=status.HTTP_409_CONFLICT,
            )
        max_available = desired_team_size - member_count
        if available_positions > max_available:
            raise AppException(
                code="CAPACITY_EXCEEDED",
                message=(
                    "Available positions cannot exceed the remaining team capacity."
                ),
                status_code=status.HTTP_409_CONFLICT,
            )

        for field, value in updates.items():
            setattr(project, field, value)

        self.repository.commit()
        project = self._require_project(project.id)
        stats = self.repository.get_single_project_stats(
            project.id,
            current_user.id,
        )
        return self._to_detail(project, stats, current_user)

    def delete_project(
        self,
        *,
        project_id: UUID,
        current_user: User,
    ) -> None:
        project = self._require_project(project_id)
        if project.owner_id != current_user.id:
            raise self._forbidden("You can only delete your own projects.")
        self.repository.delete_project(project)

    # Join requests ---------------------------------------------------------

    def create_join_request(
        self,
        *,
        project_id: UUID,
        payload: CreateJoinRequestRequest,
        current_user: User,
    ) -> JoinRequestSummary:
        project = self.repository.get_project_for_update(project_id)
        if project is None:
            raise self._not_found()
        if project.owner_id == current_user.id:
            raise AppException(
                code="OWN_PROJECT",
                message="You cannot request to join your own project.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if project.status != "open":
            raise AppException(
                code="PROJECT_NOT_OPEN",
                message="This project is not currently accepting join requests.",
                status_code=status.HTTP_409_CONFLICT,
            )
        if project.available_positions <= 0:
            raise AppException(
                code="NO_AVAILABLE_POSITIONS",
                message="This project has no available positions.",
                status_code=status.HTTP_409_CONFLICT,
            )
        if self.repository.get_membership(project.id, current_user.id) is not None:
            raise AppException(
                code="ALREADY_A_MEMBER",
                message="You are already a member of this project.",
                status_code=status.HTTP_409_CONFLICT,
            )
        if self.repository.get_pending_request(project.id, current_user.id) is not None:
            raise AppException(
                code="DUPLICATE_JOIN_REQUEST",
                message="You already have a pending request for this project.",
                status_code=status.HTTP_409_CONFLICT,
            )

        try:
            request = self.repository.create_join_request(
                project_id=project.id,
                applicant_id=current_user.id,
                introduction=payload.introduction,
            )
        except IntegrityError as exc:
            self.repository.rollback()
            raise AppException(
                code="DUPLICATE_JOIN_REQUEST",
                message="You already have a pending request for this project.",
                status_code=status.HTTP_409_CONFLICT,
            ) from exc

        request = self.repository.get_join_request(request.id)
        if request is None:
            raise AppException(
                code="JOIN_REQUEST_NOT_FOUND",
                message="Join request not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return self._to_join_request(request, current_user)

    def list_project_join_requests(
        self,
        *,
        project_id: UUID,
        current_user: User,
        page: int,
        page_size: int,
        request_status: str | None,
    ) -> Page[JoinRequestSummary]:
        project = self._require_project(project_id)
        if project.owner_id != current_user.id:
            raise self._forbidden(
                "Only the project owner can view incoming join requests."
            )

        requests, total = self.repository.list_join_requests(
            project_id=project.id,
            page=page,
            page_size=page_size,
            status=request_status,
        )
        return Page[JoinRequestSummary](
            items=[
                self._to_join_request(request, current_user) for request in requests
            ],
            page=page,
            page_size=page_size,
            total=total,
            has_next=page * page_size < total,
        )

    def list_my_join_requests(
        self,
        *,
        current_user: User,
        page: int,
        page_size: int,
        request_status: str | None,
    ) -> Page[JoinRequestSummary]:
        requests, total = self.repository.list_my_join_requests(
            applicant_id=current_user.id,
            page=page,
            page_size=page_size,
            status=request_status,
        )
        return Page[JoinRequestSummary](
            items=[
                self._to_join_request(request, current_user) for request in requests
            ],
            page=page,
            page_size=page_size,
            total=total,
            has_next=page * page_size < total,
        )

    def review_join_request(
        self,
        *,
        project_id: UUID,
        request_id: UUID,
        payload: ReviewJoinRequestRequest,
        current_user: User,
    ) -> JoinRequestSummary:
        project = self.repository.get_project_for_update(project_id)
        if project is None:
            raise self._not_found()
        if project.owner_id != current_user.id:
            raise self._forbidden(
                "Only the project owner can review join requests."
            )

        request = self.repository.get_join_request_for_update(request_id)
        if request is None or request.project_id != project.id:
            raise AppException(
                code="JOIN_REQUEST_NOT_FOUND",
                message="Join request not found for this project.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if request.status != "pending":
            raise AppException(
                code="REQUEST_NOT_PENDING",
                message="This join request has already been reviewed.",
                status_code=status.HTTP_409_CONFLICT,
            )

        reviewed_at = datetime.now(timezone.utc)

        if payload.status == "accepted":
            if project.status != "open":
                raise AppException(
                    code="PROJECT_NOT_OPEN",
                    message="Only open projects can accept new members.",
                    status_code=status.HTTP_409_CONFLICT,
                )
            member_count = self.repository.count_members(project.id)
            if (
                project.available_positions <= 0
                or member_count >= project.desired_team_size
            ):
                raise AppException(
                    code="PROJECT_AT_CAPACITY",
                    message="This project has no remaining team capacity.",
                    status_code=status.HTTP_409_CONFLICT,
                )
            if (
                self.repository.get_membership(project.id, request.applicant_id)
                is not None
            ):
                raise AppException(
                    code="ALREADY_A_MEMBER",
                    message="This applicant is already a project member.",
                    status_code=status.HTTP_409_CONFLICT,
                )

            member = self.repository.add_member(
                project_id=project.id,
                user_id=request.applicant_id,
                membership_role="member",
            )
            project.available_positions -= 1
            WorkspaceRepository(self.repository.db).add_activity(
                project_id=project.id,
                actor_id=current_user.id,
                action="member.joined",
                entity_type="member",
                entity_id=member.id,
                description=(
                    f"{request.applicant.full_name} joined the project team."
                ),
                metadata={
                    "memberId": str(member.id),
                    "userId": str(request.applicant_id),
                },
            )

        request.status = payload.status
        request.reviewed_at = reviewed_at

        try:
            self.repository.commit()
        except IntegrityError as exc:
            self.repository.rollback()
            raise AppException(
                code="MEMBER_ALREADY_EXISTS",
                message="This applicant is already a project member.",
                status_code=status.HTTP_409_CONFLICT,
            ) from exc

        request = self.repository.get_join_request(request.id)
        if request is None:
            raise AppException(
                code="JOIN_REQUEST_NOT_FOUND",
                message="Join request not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return self._to_join_request(request, current_user)

    def cancel_join_request(
        self,
        *,
        project_id: UUID,
        request_id: UUID,
        current_user: User,
    ) -> None:
        request = self.repository.get_join_request_for_update(request_id)
        if request is None or request.project_id != project_id:
            raise AppException(
                code="JOIN_REQUEST_NOT_FOUND",
                message="Join request not found for this project.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if request.applicant_id != current_user.id:
            raise self._forbidden("You can only cancel your own join requests.")
        if request.status != "pending":
            raise AppException(
                code="REQUEST_NOT_PENDING",
                message="Only pending join requests can be cancelled.",
                status_code=status.HTTP_409_CONFLICT,
            )

        request.status = "cancelled"
        request.reviewed_at = datetime.now(timezone.utc)
        self.repository.commit()

    # Helpers ---------------------------------------------------------------

    @staticmethod
    def _not_found() -> AppException:
        return AppException(
            code="PROJECT_NOT_FOUND",
            message="Project not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    @staticmethod
    def _forbidden(message: str) -> AppException:
        return AppException(
            code="FORBIDDEN",
            message=message,
            status_code=status.HTTP_403_FORBIDDEN,
        )

    def _require_project(self, project_id: UUID) -> Project:
        project = self.repository.get_project(project_id)
        if project is None:
            raise self._not_found()
        return project

    def _build_page(
        self,
        projects: list[Project],
        total: int,
        page: int,
        page_size: int,
        current_user: User,
    ) -> Page[ProjectSummary]:
        stats = self.repository.get_project_stats(
            [project.id for project in projects],
            current_user.id,
        )
        return Page[ProjectSummary](
            items=[
                self._to_summary(project, stats[project.id], current_user)
                for project in projects
            ],
            page=page,
            page_size=page_size,
            total=total,
            has_next=page * page_size < total,
        )

    @staticmethod
    def _to_summary(
        project: Project,
        stats: ProjectStats,
        current_user: User,
    ) -> ProjectSummary:
        is_owner = project.owner_id == current_user.id
        is_member = (
            stats.membership_role is not None
            and stats.membership_role != "owner"
        )
        can_request = (
            not is_owner
            and not is_member
            and project.status == "open"
            and project.available_positions > 0
            and stats.viewer_request_status not in ("pending", "accepted")
        )
        return ProjectSummary(
            id=project.id,
            owner=ProjectOwnerSummary.model_validate(project.owner),
            title=project.title,
            summary=project.summary,
            category=project.category,
            technologies=project.technologies,
            required_skills=project.required_skills,
            expected_duration=project.expected_duration,
            weekly_commitment=project.weekly_commitment,
            desired_team_size=project.desired_team_size,
            available_positions=project.available_positions,
            status=project.status,
            member_count=stats.member_count,
            pending_request_count=stats.pending_request_count,
            created_at=project.created_at,
            updated_at=project.updated_at,
            is_owner=is_owner,
            is_member=is_member,
            can_request=can_request,
            my_request_status=stats.viewer_request_status,
            membership_role=stats.membership_role,
            joined_at=stats.joined_at,
        )

    def _to_detail(
        self,
        project: Project,
        stats: ProjectStats,
        current_user: User,
    ) -> ProjectDetail:
        summary = self._to_summary(project, stats, current_user)
        members = self.repository.list_members(project.id)
        return ProjectDetail(
            **summary.model_dump(),
            description=project.description,
            problem=project.problem,
            goals=project.goals,
            members=[
                ProjectMemberSummary(
                    id=member.id,
                    user=ProjectOwnerSummary.model_validate(member.user),
                    membership_role=member.membership_role,
                    joined_at=member.joined_at,
                )
                for member in members
            ],
        )

    @staticmethod
    def _to_join_request(
        request: ProjectJoinRequest,
        current_user: User,
    ) -> JoinRequestSummary:
        is_project_owner = request.project.owner_id == current_user.id
        is_applicant = request.applicant_id == current_user.id
        is_pending = request.status == "pending"
        return JoinRequestSummary(
            id=request.id,
            project_id=request.project_id,
            project_title=request.project.title,
            project_summary=request.project.summary,
            project_status=request.project.status,
            project_owner=ProjectOwnerSummary.model_validate(request.project.owner),
            applicant=ProjectOwnerSummary.model_validate(request.applicant),
            introduction=request.introduction,
            status=request.status,
            created_at=request.created_at,
            updated_at=request.updated_at,
            reviewed_at=request.reviewed_at,
            available_positions=request.project.available_positions,
            can_review=is_project_owner and is_pending,
            can_cancel=is_applicant and is_pending,
        )
