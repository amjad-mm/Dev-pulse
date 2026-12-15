"""Data access helpers for Phase 3 project workspaces."""

from dataclasses import dataclass
from datetime import date, datetime, timezone
from uuid import UUID, uuid4

from sqlalchemy import and_, case, func, or_, select, update
from sqlalchemy.orm import Session, joinedload

from app.modules.projects.models import (
    ProjectActivity,
    ProjectMember,
    ProjectMilestone,
    ProjectTask,
)


@dataclass(frozen=True)
class TaskCounts:
    """Aggregated task counts for a project."""

    total: int
    todo: int
    in_progress: int
    in_review: int
    completed: int
    overdue: int


@dataclass(frozen=True)
class MilestoneCounts:
    """Aggregated milestone counts for a project."""

    total: int
    upcoming: int
    in_progress: int
    completed: int


@dataclass(frozen=True)
class MemberTaskCounts:
    """Per-user assigned and completed task counts."""

    assigned: int
    completed: int


class WorkspaceRepository:
    """Encapsulates task, milestone, activity, and statistics queries."""

    def __init__(self, db: Session) -> None:
        self.db = db

    # Transactions ----------------------------------------------------------

    def commit(self) -> None:
        self.db.commit()

    def rollback(self) -> None:
        self.db.rollback()

    # Tasks -----------------------------------------------------------------

    def list_tasks(
        self,
        *,
        project_id: UUID,
        page: int,
        page_size: int,
        status: str | None = None,
        priority: str | None = None,
        assignee_id: UUID | None = None,
        search: str | None = None,
        overdue: bool | None = None,
        due_before: date | None = None,
        due_after: date | None = None,
    ) -> tuple[list[ProjectTask], int]:
        today = datetime.now(timezone.utc).date()
        filters = [ProjectTask.project_id == project_id]

        if status is not None:
            filters.append(ProjectTask.status == status)
        if priority is not None:
            filters.append(ProjectTask.priority == priority)
        if assignee_id is not None:
            filters.append(ProjectTask.assignee_id == assignee_id)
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
                    ProjectTask.title.ilike(pattern, escape="\\"),
                    ProjectTask.description.ilike(pattern, escape="\\"),
                )
            )
        if overdue is True:
            filters.append(
                and_(
                    ProjectTask.due_date.is_not(None),
                    ProjectTask.due_date < today,
                    ProjectTask.status != "completed",
                )
            )
        elif overdue is False:
            filters.append(
                or_(
                    ProjectTask.due_date.is_(None),
                    ProjectTask.due_date >= today,
                    ProjectTask.status == "completed",
                )
            )
        if due_before is not None:
            filters.append(
                and_(
                    ProjectTask.due_date.is_not(None),
                    ProjectTask.due_date <= due_before,
                )
            )
        if due_after is not None:
            filters.append(
                and_(
                    ProjectTask.due_date.is_not(None),
                    ProjectTask.due_date >= due_after,
                )
            )

        total = int(
            self.db.scalar(
                select(func.count(ProjectTask.id)).where(*filters)
            )
            or 0
        )
        tasks = list(
            self.db.scalars(
                select(ProjectTask)
                .where(*filters)
                .options(
                    joinedload(ProjectTask.assignee),
                    joinedload(ProjectTask.created_by),
                    joinedload(ProjectTask.milestone),
                )
                .order_by(
                    ProjectTask.created_at.desc(),
                    ProjectTask.id.desc(),
                )
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        return tasks, total

    def get_task(
        self,
        project_id: UUID,
        task_id: UUID,
    ) -> ProjectTask | None:
        return self.db.scalar(
            select(ProjectTask)
            .where(
                ProjectTask.project_id == project_id,
                ProjectTask.id == task_id,
            )
            .options(
                joinedload(ProjectTask.assignee),
                joinedload(ProjectTask.created_by),
                joinedload(ProjectTask.milestone),
            )
        )

    def get_task_for_update(
        self,
        project_id: UUID,
        task_id: UUID,
    ) -> ProjectTask | None:
        return self.db.scalar(
            select(ProjectTask)
            .where(
                ProjectTask.project_id == project_id,
                ProjectTask.id == task_id,
            )
            .with_for_update(of=ProjectTask)
        )

    def add_task(
        self,
        *,
        project_id: UUID,
        title: str,
        description: str | None,
        status: str,
        priority: str,
        assignee_id: UUID | None,
        created_by_id: UUID,
        due_date: date | None,
        milestone_id: UUID | None,
    ) -> ProjectTask:
        task = ProjectTask(
            id=uuid4(),
            project_id=project_id,
            title=title,
            description=description,
            status=status,
            priority=priority,
            assignee_id=assignee_id,
            created_by_id=created_by_id,
            due_date=due_date,
            milestone_id=milestone_id,
        )
        self.db.add(task)
        return task

    def delete_task(self, task: ProjectTask) -> None:
        self.db.delete(task)

    # Milestones ------------------------------------------------------------

    def list_milestones(self, project_id: UUID) -> list[ProjectMilestone]:
        return list(
            self.db.scalars(
                select(ProjectMilestone)
                .where(ProjectMilestone.project_id == project_id)
                .options(joinedload(ProjectMilestone.created_by))
                .order_by(
                    ProjectMilestone.target_date.asc(),
                    ProjectMilestone.created_at.asc(),
                )
            ).all()
        )

    def get_milestone(
        self,
        project_id: UUID,
        milestone_id: UUID,
    ) -> ProjectMilestone | None:
        return self.db.scalar(
            select(ProjectMilestone)
            .where(
                ProjectMilestone.project_id == project_id,
                ProjectMilestone.id == milestone_id,
            )
            .options(joinedload(ProjectMilestone.created_by))
        )

    def get_milestone_for_update(
        self,
        project_id: UUID,
        milestone_id: UUID,
    ) -> ProjectMilestone | None:
        return self.db.scalar(
            select(ProjectMilestone)
            .where(
                ProjectMilestone.project_id == project_id,
                ProjectMilestone.id == milestone_id,
            )
            .with_for_update(of=ProjectMilestone)
        )

    def add_milestone(
        self,
        *,
        project_id: UUID,
        title: str,
        description: str | None,
        target_date: date,
        status: str,
        created_by_id: UUID,
        completed_at: datetime | None,
    ) -> ProjectMilestone:
        milestone = ProjectMilestone(
            id=uuid4(),
            project_id=project_id,
            title=title,
            description=description,
            target_date=target_date,
            status=status,
            created_by_id=created_by_id,
            completed_at=completed_at,
        )
        self.db.add(milestone)
        return milestone

    def delete_milestone(self, milestone: ProjectMilestone) -> None:
        self.db.delete(milestone)

    # Team ------------------------------------------------------------------

    def get_member(self, member_id: UUID) -> ProjectMember | None:
        return self.db.scalar(
            select(ProjectMember)
            .where(ProjectMember.id == member_id)
            .options(joinedload(ProjectMember.user))
        )

    def delete_member(self, member: ProjectMember) -> None:
        self.db.delete(member)

    def unassign_member_tasks(
        self,
        *,
        project_id: UUID,
        user_id: UUID,
    ) -> None:
        self.db.execute(
            update(ProjectTask)
            .where(
                ProjectTask.project_id == project_id,
                ProjectTask.assignee_id == user_id,
            )
            .values(assignee_id=None)
        )

    # Activity --------------------------------------------------------------

    def add_activity(
        self,
        *,
        project_id: UUID,
        actor_id: UUID | None,
        action: str,
        entity_type: str,
        entity_id: UUID | None,
        description: str,
        metadata: dict[str, object] | None = None,
    ) -> ProjectActivity:
        activity = ProjectActivity(
            id=uuid4(),
            project_id=project_id,
            actor_id=actor_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            description=description,
            event_data=metadata or {},
        )
        self.db.add(activity)
        return activity

    def list_activity(
        self,
        *,
        project_id: UUID,
        page: int,
        page_size: int,
    ) -> tuple[list[ProjectActivity], int]:
        total = int(
            self.db.scalar(
                select(func.count(ProjectActivity.id)).where(
                    ProjectActivity.project_id == project_id
                )
            )
            or 0
        )
        activities = list(
            self.db.scalars(
                select(ProjectActivity)
                .where(ProjectActivity.project_id == project_id)
                .options(joinedload(ProjectActivity.actor))
                .order_by(
                    ProjectActivity.created_at.desc(),
                    ProjectActivity.id.desc(),
                )
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        return activities, total

    def recent_activity(
        self,
        project_id: UUID,
        limit: int = 10,
    ) -> list[ProjectActivity]:
        return list(
            self.db.scalars(
                select(ProjectActivity)
                .where(ProjectActivity.project_id == project_id)
                .options(joinedload(ProjectActivity.actor))
                .order_by(
                    ProjectActivity.created_at.desc(),
                    ProjectActivity.id.desc(),
                )
                .limit(limit)
            ).all()
        )

    # Statistics ------------------------------------------------------------

    def get_task_counts(self, project_id: UUID) -> TaskCounts:
        today = datetime.now(timezone.utc).date()
        row = self.db.execute(
            select(
                func.count(ProjectTask.id),
                func.count(case((ProjectTask.status == "todo", 1))),
                func.count(case((ProjectTask.status == "in_progress", 1))),
                func.count(case((ProjectTask.status == "in_review", 1))),
                func.count(case((ProjectTask.status == "completed", 1))),
                func.count(
                    case(
                        (
                            and_(
                                ProjectTask.due_date.is_not(None),
                                ProjectTask.due_date < today,
                                ProjectTask.status != "completed",
                            ),
                            1,
                        )
                    )
                ),
            ).where(ProjectTask.project_id == project_id)
        ).one()
        return TaskCounts(
            total=int(row[0] or 0),
            todo=int(row[1] or 0),
            in_progress=int(row[2] or 0),
            in_review=int(row[3] or 0),
            completed=int(row[4] or 0),
            overdue=int(row[5] or 0),
        )

    def get_milestone_counts(self, project_id: UUID) -> MilestoneCounts:
        row = self.db.execute(
            select(
                func.count(ProjectMilestone.id),
                func.count(case((ProjectMilestone.status == "upcoming", 1))),
                func.count(case((ProjectMilestone.status == "in_progress", 1))),
                func.count(case((ProjectMilestone.status == "completed", 1))),
            ).where(ProjectMilestone.project_id == project_id)
        ).one()
        return MilestoneCounts(
            total=int(row[0] or 0),
            upcoming=int(row[1] or 0),
            in_progress=int(row[2] or 0),
            completed=int(row[3] or 0),
        )

    def get_member_task_counts(
        self,
        project_id: UUID,
    ) -> dict[UUID, MemberTaskCounts]:
        rows = self.db.execute(
            select(
                ProjectTask.assignee_id,
                func.count(ProjectTask.id),
                func.count(case((ProjectTask.status == "completed", 1))),
            )
            .where(
                ProjectTask.project_id == project_id,
                ProjectTask.assignee_id.is_not(None),
            )
            .group_by(ProjectTask.assignee_id)
        ).all()
        return {
            row[0]: MemberTaskCounts(
                assigned=int(row[1] or 0),
                completed=int(row[2] or 0),
            )
            for row in rows
            if row[0] is not None
        }

    def get_milestone_task_counts(
        self,
        project_id: UUID,
    ) -> dict[UUID, tuple[int, int]]:
        rows = self.db.execute(
            select(
                ProjectTask.milestone_id,
                func.count(ProjectTask.id),
                func.count(case((ProjectTask.status == "completed", 1))),
            )
            .where(
                ProjectTask.project_id == project_id,
                ProjectTask.milestone_id.is_not(None),
            )
            .group_by(ProjectTask.milestone_id)
        ).all()
        return {
            row[0]: (int(row[1] or 0), int(row[2] or 0))
            for row in rows
            if row[0] is not None
        }
