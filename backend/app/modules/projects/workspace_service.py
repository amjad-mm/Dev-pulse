"""Business logic for Phase 3 project workspaces."""

from datetime import date, datetime, timezone
from uuid import UUID

from fastapi import status
from sqlalchemy.orm import Session

from app.core.exceptions import AppException
from app.modules.projects.models import (
    Project,
    ProjectActivity,
    ProjectMember,
    ProjectMilestone,
    ProjectTask,
)
from app.modules.projects.repository import ProjectRepository
from app.modules.projects.schemas import (
    CreateMilestoneRequest,
    CreateTaskRequest,
    MemberContribution,
    Page,
    ProjectActivityResponse,
    ProjectMilestoneResponse,
    ProjectOwnerSummary,
    ProjectStatsResponse,
    ProjectTaskResponse,
    ProjectTeamMemberResponse,
    ProjectTeamResponse,
    ProjectWorkspaceResponse,
    TransferOwnershipRequest,
    UpdateMilestoneRequest,
    UpdateTaskRequest,
)
from app.modules.projects.service import ProjectService
from app.modules.projects.workspace_repository import WorkspaceRepository
from app.modules.users.models import User

TASK_STATUS_LABELS = {
    "todo": "To Do",
    "in_progress": "In Progress",
    "in_review": "In Review",
    "completed": "Completed",
}


class ProjectWorkspaceService:
    """Coordinates workspace access, tasks, milestones, team, and activity."""

    def __init__(self, db: Session) -> None:
        self.db = db
        self.projects = ProjectRepository(db)
        self.repository = WorkspaceRepository(db)
        self.project_service = ProjectService(db)

    # Access ----------------------------------------------------------------

    def _require_access(
        self,
        project_id: UUID,
        current_user: User,
    ) -> tuple[Project, ProjectMember]:
        project = self.projects.get_project(project_id)
        if project is None:
            raise self._project_not_found()
        membership = self.projects.get_membership(project.id, current_user.id)
        if membership is None:
            raise self._forbidden(
                "You must be an accepted project member to access this workspace."
            )
        return project, membership

    @staticmethod
    def _require_owner(project: Project, current_user: User) -> None:
        if project.owner_id != current_user.id:
            raise ProjectWorkspaceService._forbidden(
                "Only the project owner can perform this action."
            )

    @staticmethod
    def _ensure_task_creation_allowed(project: Project) -> None:
        if project.status == "closed":
            raise ProjectWorkspaceService._conflict(
                "PROJECT_CLOSED",
                "This project is closed. Reopen it before adding new work.",
            )
        if project.status == "paused":
            raise ProjectWorkspaceService._conflict(
                "PROJECT_PAUSED",
                "This project is paused. Reopen it before adding new work.",
            )

    @staticmethod
    def _ensure_task_update_allowed(
        project: Project,
        *,
        status_only: bool,
    ) -> None:
        if project.status == "closed":
            raise ProjectWorkspaceService._conflict(
                "PROJECT_CLOSED",
                "This project is closed and is currently read-only.",
            )
        if project.status == "paused" and not status_only:
            raise ProjectWorkspaceService._conflict(
                "PROJECT_PAUSED",
                "Paused projects only allow task status updates.",
            )

    # Workspace / overview --------------------------------------------------

    def get_workspace(
        self,
        *,
        project_id: UUID,
        current_user: User,
    ) -> ProjectWorkspaceResponse:
        project, membership = self._require_access(project_id, current_user)
        is_owner = project.owner_id == current_user.id
        detail = self.project_service.get_project(
            project_id=project.id,
            current_user=current_user,
        )
        stats = self._build_stats(project.id)
        milestones = self.list_milestones(
            project_id=project.id,
            current_user=current_user,
        )
        recent = [
            self._to_activity_response(activity)
            for activity in self.repository.recent_activity(project.id, limit=10)
        ]
        return ProjectWorkspaceResponse(
            project=detail,
            stats=stats,
            milestones=milestones,
            recent_activity=recent,
            membership_role=membership.membership_role,
            is_owner=is_owner,
            can_manage=is_owner and project.status != "closed",
            viewer_id=current_user.id,
        )

    def get_stats(
        self,
        *,
        project_id: UUID,
        current_user: User,
    ) -> ProjectStatsResponse:
        project, _ = self._require_access(project_id, current_user)
        return self._build_stats(project.id)

    # Tasks -----------------------------------------------------------------

    def list_tasks(
        self,
        *,
        project_id: UUID,
        current_user: User,
        page: int,
        page_size: int,
        status: str | None,
        priority: str | None,
        assignee_id: UUID | None,
        search: str | None,
        overdue: bool | None,
        due_before: date | None,
        due_after: date | None,
    ) -> Page[ProjectTaskResponse]:
        project, _ = self._require_access(project_id, current_user)
        if due_before is not None and due_after is not None and due_before < due_after:
            raise AppException(
                code="INVALID_DATE_RANGE",
                message="dueBefore must be on or after dueAfter.",
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )

        tasks, total = self.repository.list_tasks(
            project_id=project.id,
            page=page,
            page_size=page_size,
            status=status,
            priority=priority,
            assignee_id=assignee_id,
            search=search,
            overdue=overdue,
            due_before=due_before,
            due_after=due_after,
        )
        today = self._today()
        return Page[ProjectTaskResponse](
            items=[
                self._to_task_response(task, project, current_user, today)
                for task in tasks
            ],
            page=page,
            page_size=page_size,
            total=total,
            has_next=page * page_size < total,
        )

    def get_task(
        self,
        *,
        project_id: UUID,
        task_id: UUID,
        current_user: User,
    ) -> ProjectTaskResponse:
        project, _ = self._require_access(project_id, current_user)
        task = self.repository.get_task(project.id, task_id)
        if task is None:
            raise self._task_not_found()
        return self._to_task_response(task, project, current_user, self._today())

    def create_task(
        self,
        *,
        project_id: UUID,
        payload: CreateTaskRequest,
        current_user: User,
    ) -> ProjectTaskResponse:
        project, _ = self._require_access(project_id, current_user)
        self._require_owner(project, current_user)
        self._ensure_task_creation_allowed(project)
        self._validate_assignee(project, payload.assignee_id)
        self._validate_milestone(project, payload.milestone_id)

        task = self.repository.add_task(
            project_id=project.id,
            title=payload.title,
            description=payload.description,
            status=payload.status,
            priority=payload.priority,
            assignee_id=payload.assignee_id,
            created_by_id=current_user.id,
            due_date=payload.due_date,
            milestone_id=payload.milestone_id,
        )
        self.repository.add_activity(
            project_id=project.id,
            actor_id=current_user.id,
            action="task.created",
            entity_type="task",
            entity_id=task.id,
            description=f'Task "{task.title}" created.',
            metadata={
                "taskId": str(task.id),
                "status": task.status,
                "priority": task.priority,
            },
        )
        self.repository.commit()
        created = self.repository.get_task(project.id, task.id)
        if created is None:
            raise self._task_not_found()
        return self._to_task_response(created, project, current_user, self._today())

    def update_task(
        self,
        *,
        project_id: UUID,
        task_id: UUID,
        payload: UpdateTaskRequest,
        current_user: User,
    ) -> ProjectTaskResponse:
        project, _ = self._require_access(project_id, current_user)
        task = self.repository.get_task_for_update(project.id, task_id)
        if task is None:
            raise self._task_not_found()

        updates = payload.model_dump(exclude_unset=True)
        if not updates:
            refreshed = self.repository.get_task(project.id, task.id)
            assert refreshed is not None
            return self._to_task_response(
                refreshed,
                project,
                current_user,
                self._today(),
            )

        is_owner = project.owner_id == current_user.id
        if not is_owner:
            if task.assignee_id != current_user.id:
                raise self._forbidden(
                    "You can only update the status of tasks assigned to you."
                )
            if set(updates) - {"status"}:
                raise self._forbidden(
                    "Members can only update the status of their own assigned tasks."
                )
        self._ensure_task_update_allowed(
            project,
            status_only=set(updates) <= {"status"},
        )
        self._validate_required_task_fields(updates)
        if "assignee_id" in updates:
            self._validate_assignee(project, updates["assignee_id"])
        if "milestone_id" in updates:
            self._validate_milestone(project, updates["milestone_id"])

        old_status = task.status
        old_assignee_id = task.assignee_id
        old_title = task.title

        for field, value in updates.items():
            setattr(task, field, value)

        if task.status != old_status:
            self.repository.add_activity(
                project_id=project.id,
                actor_id=current_user.id,
                action="task.status_changed",
                entity_type="task",
                entity_id=task.id,
                description=(
                    f'Task "{task.title}" moved from '
                    f"{TASK_STATUS_LABELS.get(old_status, old_status)} to "
                    f"{TASK_STATUS_LABELS.get(task.status, task.status)}."
                ),
                metadata={
                    "taskId": str(task.id),
                    "from": old_status,
                    "to": task.status,
                },
            )
        if task.assignee_id != old_assignee_id:
            if task.assignee_id is None:
                description = f'Task "{task.title}" unassigned.'
                action = "task.unassigned"
            else:
                assignee_name = self._user_name(task.assignee_id)
                description = f'Task "{task.title}" assigned to {assignee_name}.'
                action = "task.assigned"
            self.repository.add_activity(
                project_id=project.id,
                actor_id=current_user.id,
                action=action,
                entity_type="task",
                entity_id=task.id,
                description=description,
                metadata={
                    "taskId": str(task.id),
                    "assigneeId": (
                        str(task.assignee_id)
                        if task.assignee_id is not None
                        else None
                    ),
                },
            )

        other_fields = set(updates) - {"status", "assignee_id"}
        if other_fields:
            description = (
                f'Task "{task.title}" updated.'
                if task.title == old_title
                else f'Task renamed from "{old_title}" to "{task.title}".'
            )
            self.repository.add_activity(
                project_id=project.id,
                actor_id=current_user.id,
                action="task.updated",
                entity_type="task",
                entity_id=task.id,
                description=description,
                metadata={
                    "taskId": str(task.id),
                    "fields": sorted(other_fields),
                },
            )

        self.repository.commit()
        updated = self.repository.get_task(project.id, task.id)
        if updated is None:
            raise self._task_not_found()
        return self._to_task_response(updated, project, current_user, self._today())

    def delete_task(
        self,
        *,
        project_id: UUID,
        task_id: UUID,
        current_user: User,
    ) -> None:
        project, _ = self._require_access(project_id, current_user)
        self._require_owner(project, current_user)
        self._ensure_task_creation_allowed(project)
        task = self.repository.get_task_for_update(project.id, task_id)
        if task is None:
            raise self._task_not_found()

        self.repository.add_activity(
            project_id=project.id,
            actor_id=current_user.id,
            action="task.deleted",
            entity_type="task",
            entity_id=task.id,
            description=f'Task "{task.title}" deleted.',
            metadata={"taskId": str(task.id), "title": task.title},
        )
        self.repository.delete_task(task)
        self.repository.commit()

    # Milestones ------------------------------------------------------------

    def list_milestones(
        self,
        *,
        project_id: UUID,
        current_user: User,
    ) -> list[ProjectMilestoneResponse]:
        project, _ = self._require_access(project_id, current_user)
        milestones = self.repository.list_milestones(project.id)
        counts = self.repository.get_milestone_task_counts(project.id)
        return [
            self._to_milestone_response(
                milestone,
                project,
                counts,
                current_user,
            )
            for milestone in milestones
        ]

    def create_milestone(
        self,
        *,
        project_id: UUID,
        payload: CreateMilestoneRequest,
        current_user: User,
    ) -> ProjectMilestoneResponse:
        project, _ = self._require_access(project_id, current_user)
        self._require_owner(project, current_user)
        self._ensure_task_creation_allowed(project)

        completed_at = (
            datetime.now(timezone.utc)
            if payload.status == "completed"
            else None
        )
        milestone = self.repository.add_milestone(
            project_id=project.id,
            title=payload.title,
            description=payload.description,
            target_date=payload.target_date,
            status=payload.status,
            created_by_id=current_user.id,
            completed_at=completed_at,
        )
        self.repository.add_activity(
            project_id=project.id,
            actor_id=current_user.id,
            action="milestone.created",
            entity_type="milestone",
            entity_id=milestone.id,
            description=f'Milestone "{milestone.title}" created.',
            metadata={
                "milestoneId": str(milestone.id),
                "status": milestone.status,
            },
        )
        self.repository.commit()
        created = self.repository.get_milestone(project.id, milestone.id)
        if created is None:
            raise self._milestone_not_found()
        return self._to_milestone_response(
            created,
            project,
            {},
            current_user,
        )

    def update_milestone(
        self,
        *,
        project_id: UUID,
        milestone_id: UUID,
        payload: UpdateMilestoneRequest,
        current_user: User,
    ) -> ProjectMilestoneResponse:
        project, _ = self._require_access(project_id, current_user)
        self._require_owner(project, current_user)
        milestone = self.repository.get_milestone_for_update(
            project.id,
            milestone_id,
        )
        if milestone is None:
            raise self._milestone_not_found()

        updates = payload.model_dump(exclude_unset=True)
        if not updates:
            refreshed = self.repository.get_milestone(project.id, milestone.id)
            assert refreshed is not None
            counts = self.repository.get_milestone_task_counts(project.id)
            return self._to_milestone_response(
                refreshed,
                project,
                counts,
                current_user,
            )

        self._ensure_task_update_allowed(
            project,
            status_only=set(updates) <= {"status"},
        )
        for field in ("title", "status", "target_date"):
            if field in updates and updates[field] is None:
                raise AppException(
                    code="INVALID_MILESTONE_UPDATE",
                    message=f"{field} cannot be null.",
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                )

        old_status = milestone.status
        for field, value in updates.items():
            setattr(milestone, field, value)

        if milestone.status == "completed" and old_status != "completed":
            milestone.completed_at = datetime.now(timezone.utc)
        elif milestone.status != "completed":
            milestone.completed_at = None

        if milestone.status == "completed" and old_status != "completed":
            action = "milestone.completed"
            description = f'Milestone "{milestone.title}" completed.'
        else:
            action = "milestone.updated"
            description = f'Milestone "{milestone.title}" updated.'

        self.repository.add_activity(
            project_id=project.id,
            actor_id=current_user.id,
            action=action,
            entity_type="milestone",
            entity_id=milestone.id,
            description=description,
            metadata={
                "milestoneId": str(milestone.id),
                "status": milestone.status,
            },
        )
        self.repository.commit()
        updated = self.repository.get_milestone(project.id, milestone.id)
        if updated is None:
            raise self._milestone_not_found()
        counts = self.repository.get_milestone_task_counts(project.id)
        return self._to_milestone_response(
            updated,
            project,
            counts,
            current_user,
        )

    def delete_milestone(
        self,
        *,
        project_id: UUID,
        milestone_id: UUID,
        current_user: User,
    ) -> None:
        project, _ = self._require_access(project_id, current_user)
        self._require_owner(project, current_user)
        self._ensure_task_creation_allowed(project)
        milestone = self.repository.get_milestone_for_update(
            project.id,
            milestone_id,
        )
        if milestone is None:
            raise self._milestone_not_found()

        self.repository.add_activity(
            project_id=project.id,
            actor_id=current_user.id,
            action="milestone.deleted",
            entity_type="milestone",
            entity_id=milestone.id,
            description=f'Milestone "{milestone.title}" deleted.',
            metadata={"milestoneId": str(milestone.id)},
        )
        # The database FK uses ON DELETE SET NULL, so linked tasks are preserved.
        self.repository.delete_milestone(milestone)
        self.repository.commit()

    # Team ------------------------------------------------------------------

    def list_team(
        self,
        *,
        project_id: UUID,
        current_user: User,
    ) -> ProjectTeamResponse:
        project, _ = self._require_access(project_id, current_user)
        return self._team_response(project)

    def remove_member(
        self,
        *,
        project_id: UUID,
        member_id: UUID,
        current_user: User,
    ) -> ProjectTeamResponse:
        project, _ = self._require_access(project_id, current_user)
        self._require_owner(project, current_user)
        member = self.repository.get_member(member_id)
        if member is None or member.project_id != project.id:
            raise self._member_not_found()
        if (
            member.user_id == project.owner_id
            or member.membership_role == "owner"
        ):
            raise self._conflict(
                "OWNER_CANNOT_BE_REMOVED",
                "The project owner cannot be removed from their own project.",
            )

        member_name = member.user.full_name
        self.repository.unassign_member_tasks(
            project_id=project.id,
            user_id=member.user_id,
        )
        self.repository.delete_member(member)
        self.repository.add_activity(
            project_id=project.id,
            actor_id=current_user.id,
            action="member.removed",
            entity_type="member",
            entity_id=member.id,
            description=f"{member_name} was removed from the project team.",
            metadata={
                "memberId": str(member.id),
                "userId": str(member.user_id),
            },
        )
        self.db.flush()
        self._adjust_capacity(project)
        self.repository.commit()
        refreshed = self.projects.get_project(project.id)
        assert refreshed is not None
        return self._team_response(refreshed)

    def leave_project(
        self,
        *,
        project_id: UUID,
        current_user: User,
    ) -> None:
        project, membership = self._require_access(project_id, current_user)
        if project.owner_id == current_user.id:
            raise self._conflict(
                "OWNER_MUST_TRANSFER_OWNERSHIP",
                "Transfer ownership to another member before leaving the project.",
            )

        self.repository.unassign_member_tasks(
            project_id=project.id,
            user_id=current_user.id,
        )
        self.repository.delete_member(membership)
        self.repository.add_activity(
            project_id=project.id,
            actor_id=current_user.id,
            action="member.left",
            entity_type="member",
            entity_id=membership.id,
            description=f"{current_user.full_name} left the project team.",
            metadata={
                "memberId": str(membership.id),
                "userId": str(current_user.id),
            },
        )
        self.db.flush()
        self._adjust_capacity(project)
        self.repository.commit()

    def transfer_ownership(
        self,
        *,
        project_id: UUID,
        payload: TransferOwnershipRequest,
        current_user: User,
    ) -> ProjectTeamResponse:
        project, current_membership = self._require_access(
            project_id,
            current_user,
        )
        self._require_owner(project, current_user)
        target = self.repository.get_member(payload.member_id)
        if target is None or target.project_id != project.id:
            raise self._member_not_found()
        if target.user_id == project.owner_id:
            raise self._conflict(
                "ALREADY_OWNER",
                "This member is already the project owner.",
            )

        old_owner_name = current_user.full_name
        new_owner_name = target.user.full_name
        project.owner_id = target.user_id
        target.membership_role = "owner"
        current_membership.membership_role = "member"

        self.repository.add_activity(
            project_id=project.id,
            actor_id=current_user.id,
            action="member.ownership_transferred",
            entity_type="member",
            entity_id=target.id,
            description=(
                f"Ownership transferred from {old_owner_name} to {new_owner_name}."
            ),
            metadata={
                "previousOwnerId": str(current_user.id),
                "newOwnerId": str(target.user_id),
            },
        )
        self.repository.commit()
        refreshed = self.projects.get_project(project.id)
        assert refreshed is not None
        return self._team_response(refreshed)

    # Activity --------------------------------------------------------------

    def list_activity(
        self,
        *,
        project_id: UUID,
        current_user: User,
        page: int,
        page_size: int,
    ) -> Page[ProjectActivityResponse]:
        project, _ = self._require_access(project_id, current_user)
        activities, total = self.repository.list_activity(
            project_id=project.id,
            page=page,
            page_size=page_size,
        )
        return Page[ProjectActivityResponse](
            items=[
                self._to_activity_response(activity)
                for activity in activities
            ],
            page=page,
            page_size=page_size,
            total=total,
            has_next=page * page_size < total,
        )

    # Helpers ---------------------------------------------------------------

    @staticmethod
    def _today() -> date:
        return datetime.now(timezone.utc).date()

    def _build_stats(self, project_id: UUID) -> ProjectStatsResponse:
        counts = self.repository.get_task_counts(project_id)
        milestone_counts = self.repository.get_milestone_counts(project_id)
        member_task_counts = self.repository.get_member_task_counts(project_id)
        members = self.projects.list_members(project_id)

        contributions = [
            MemberContribution(
                membership_id=member.id,
                user=ProjectOwnerSummary.model_validate(member.user),
                membership_role=member.membership_role,
                joined_at=member.joined_at,
                assigned_tasks=(
                    member_task_counts[member.user_id].assigned
                    if member.user_id in member_task_counts
                    else 0
                ),
                completed_tasks=(
                    member_task_counts[member.user_id].completed
                    if member.user_id in member_task_counts
                    else 0
                ),
            )
            for member in members
        ]

        progress = (
            round((counts.completed / counts.total) * 100, 1)
            if counts.total
            else 0.0
        )
        return ProjectStatsResponse(
            total_tasks=counts.total,
            todo_tasks=counts.todo,
            in_progress_tasks=counts.in_progress,
            in_review_tasks=counts.in_review,
            completed_tasks=counts.completed,
            overdue_tasks=counts.overdue,
            progress_percent=progress,
            total_milestones=milestone_counts.total,
            upcoming_milestones=milestone_counts.upcoming,
            in_progress_milestones=milestone_counts.in_progress,
            completed_milestones=milestone_counts.completed,
            member_contributions=contributions,
        )

    def _team_response(self, project: Project) -> ProjectTeamResponse:
        members = self.projects.list_members(project.id)
        counts = self.repository.get_member_task_counts(project.id)
        return ProjectTeamResponse(
            project_id=project.id,
            owner=ProjectOwnerSummary.model_validate(project.owner),
            members=[
                ProjectTeamMemberResponse(
                    id=member.id,
                    user=ProjectOwnerSummary.model_validate(member.user),
                    membership_role=member.membership_role,
                    joined_at=member.joined_at,
                    assigned_tasks=(
                        counts[member.user_id].assigned
                        if member.user_id in counts
                        else 0
                    ),
                    completed_tasks=(
                        counts[member.user_id].completed
                        if member.user_id in counts
                        else 0
                    ),
                    is_owner=member.user_id == project.owner_id,
                )
                for member in members
            ],
        )

    def _to_task_response(
        self,
        task: ProjectTask,
        project: Project,
        current_user: User,
        today: date,
    ) -> ProjectTaskResponse:
        is_owner = project.owner_id == current_user.id
        is_assignee = task.assignee_id == current_user.id
        can_update_status = (
            project.status != "closed" and (is_owner or is_assignee)
        )
        return ProjectTaskResponse(
            id=task.id,
            project_id=task.project_id,
            title=task.title,
            description=task.description,
            status=task.status,
            priority=task.priority,
            assignee=(
                ProjectOwnerSummary.model_validate(task.assignee)
                if task.assignee is not None
                else None
            ),
            created_by=(
                ProjectOwnerSummary.model_validate(task.created_by)
                if task.created_by is not None
                else None
            ),
            due_date=task.due_date,
            milestone_id=task.milestone_id,
            milestone_title=(
                task.milestone.title if task.milestone is not None else None
            ),
            created_at=task.created_at,
            updated_at=task.updated_at,
            is_overdue=(
                task.due_date is not None
                and task.due_date < today
                and task.status != "completed"
            ),
            can_edit=is_owner and project.status == "open",
            can_update_status=can_update_status,
            can_delete=is_owner and project.status == "open",
        )

    def _to_milestone_response(
        self,
        milestone: ProjectMilestone,
        project: Project,
        counts: dict[UUID, tuple[int, int]],
        current_user: User,
    ) -> ProjectMilestoneResponse:
        total_tasks, completed_tasks = counts.get(milestone.id, (0, 0))
        progress = (
            round((completed_tasks / total_tasks) * 100, 1)
            if total_tasks
            else 0.0
        )
        today = self._today()
        return ProjectMilestoneResponse(
            id=milestone.id,
            project_id=milestone.project_id,
            title=milestone.title,
            description=milestone.description,
            target_date=milestone.target_date,
            status=milestone.status,
            created_by=(
                ProjectOwnerSummary.model_validate(milestone.created_by)
                if milestone.created_by is not None
                else None
            ),
            created_at=milestone.created_at,
            updated_at=milestone.updated_at,
            completed_at=milestone.completed_at,
            total_tasks=total_tasks,
            completed_tasks=completed_tasks,
            progress_percent=progress,
            is_overdue=(
                milestone.target_date < today
                and milestone.status != "completed"
            ),
            can_manage=(
                project.owner_id == current_user.id
                and project.status == "open"
            ),
        )

    @staticmethod
    def _to_activity_response(
        activity: ProjectActivity,
    ) -> ProjectActivityResponse:
        return ProjectActivityResponse(
            id=activity.id,
            project_id=activity.project_id,
            actor=(
                ProjectOwnerSummary.model_validate(activity.actor)
                if activity.actor is not None
                else None
            ),
            action=activity.action,
            entity_type=activity.entity_type,
            entity_id=activity.entity_id,
            description=activity.description,
            metadata=activity.event_data or {},
            created_at=activity.created_at,
        )

    def _validate_assignee(
        self,
        project: Project,
        assignee_id: UUID | None,
    ) -> None:
        if assignee_id is None:
            return
        if self.projects.get_membership(project.id, assignee_id) is None:
            raise AppException(
                code="INVALID_ASSIGNEE",
                message="Tasks can only be assigned to accepted project members.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

    def _validate_milestone(
        self,
        project: Project,
        milestone_id: UUID | None,
    ) -> None:
        if milestone_id is None:
            return
        if self.repository.get_milestone(project.id, milestone_id) is None:
            raise AppException(
                code="MILESTONE_NOT_IN_PROJECT",
                message="The selected milestone does not belong to this project.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

    @staticmethod
    def _validate_required_task_fields(updates: dict) -> None:
        for field in ("title", "status", "priority"):
            if field in updates and updates[field] is None:
                raise AppException(
                    code="INVALID_TASK_UPDATE",
                    message=f"{field} cannot be null.",
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                )

    def _adjust_capacity(self, project: Project) -> None:
        remaining = self.projects.count_members(project.id)
        max_available = max(0, project.desired_team_size - remaining)
        project.available_positions = min(
            project.available_positions + 1,
            max_available,
        )

    def _user_name(self, user_id: UUID) -> str:
        user = self.db.get(User, user_id)
        return user.full_name if user is not None else "a team member"

    @staticmethod
    def _project_not_found() -> AppException:
        return AppException(
            code="PROJECT_NOT_FOUND",
            message="Project not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    @staticmethod
    def _task_not_found() -> AppException:
        return AppException(
            code="TASK_NOT_FOUND",
            message="Task not found for this project.",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    @staticmethod
    def _milestone_not_found() -> AppException:
        return AppException(
            code="MILESTONE_NOT_FOUND",
            message="Milestone not found for this project.",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    @staticmethod
    def _member_not_found() -> AppException:
        return AppException(
            code="MEMBER_NOT_FOUND",
            message="Team member not found for this project.",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    @staticmethod
    def _forbidden(message: str) -> AppException:
        return AppException(
            code="FORBIDDEN",
            message=message,
            status_code=status.HTTP_403_FORBIDDEN,
        )

    @staticmethod
    def _conflict(code: str, message: str) -> AppException:
        return AppException(
            code=code,
            message=message,
            status_code=status.HTTP_409_CONFLICT,
        )
