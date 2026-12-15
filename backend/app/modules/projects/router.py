"""API routes for Project Opportunities."""

from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, get_db
from app.modules.projects.schemas import (
    CreateJoinRequestRequest,
    CreateMilestoneRequest,
    CreateProjectRequest,
    CreateTaskRequest,
    JoinRequestStatus,
    JoinRequestSummary,
    Page,
    ProjectActivityResponse,
    ProjectCategory,
    ProjectDetail,
    ProjectMilestoneResponse,
    ProjectStatsResponse,
    ProjectStatus,
    ProjectSummary,
    ProjectTaskResponse,
    ProjectTeamResponse,
    ProjectWorkspaceResponse,
    ReviewJoinRequestRequest,
    TaskPriority,
    TaskStatus,
    TransferOwnershipRequest,
    UpdateMilestoneRequest,
    UpdateProjectRequest,
    UpdateTaskRequest,
)
from app.modules.projects.service import ProjectService
from app.modules.projects.workspace_service import ProjectWorkspaceService
from app.modules.users.models import User

router = APIRouter(prefix="/projects", tags=["Projects"])


@router.get("", response_model=Page[ProjectSummary])
def list_projects(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, alias="pageSize", ge=1, le=50),
    search: str | None = Query(default=None, max_length=100),
    category: ProjectCategory | None = Query(default=None),
    technology: str | None = Query(default=None, max_length=40),
    skill: str | None = Query(default=None, max_length=40),
    status_filter: ProjectStatus | None = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Page[ProjectSummary]:
    """Discover projects with search, filters, and pagination."""
    return ProjectService(db).list_projects(
        current_user=current_user,
        page=page,
        page_size=page_size,
        search=search,
        category=category,
        technology=technology,
        skill=skill,
        status=status_filter,
    )


@router.get("/me/owned", response_model=Page[ProjectSummary])
def list_owned_projects(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, alias="pageSize", ge=1, le=50),
    status_filter: ProjectStatus | None = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Page[ProjectSummary]:
    """Return projects owned by the authenticated user."""
    return ProjectService(db).list_owned_projects(
        current_user=current_user,
        page=page,
        page_size=page_size,
        status=status_filter,
    )


@router.get("/me/joined", response_model=Page[ProjectSummary])
def list_joined_projects(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, alias="pageSize", ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Page[ProjectSummary]:
    """Return projects where the authenticated user is an accepted member."""
    return ProjectService(db).list_joined_projects(
        current_user=current_user,
        page=page,
        page_size=page_size,
    )


@router.get("/me/join-requests", response_model=Page[JoinRequestSummary])
def list_my_join_requests(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, alias="pageSize", ge=1, le=50),
    request_status: JoinRequestStatus | None = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Page[JoinRequestSummary]:
    """Return join requests submitted by the authenticated user."""
    return ProjectService(db).list_my_join_requests(
        current_user=current_user,
        page=page,
        page_size=page_size,
        request_status=request_status,
    )


@router.post(
    "",
    response_model=ProjectDetail,
    status_code=status.HTTP_201_CREATED,
)
def create_project(
    payload: CreateProjectRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectDetail:
    """Publish a project owned by the authenticated user."""
    return ProjectService(db).create_project(
        payload=payload,
        current_user=current_user,
    )


@router.get("/{project_id}", response_model=ProjectDetail)
def get_project(
    project_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectDetail:
    """Return full details for a single project."""
    return ProjectService(db).get_project(
        project_id=project_id,
        current_user=current_user,
    )


@router.patch("/{project_id}", response_model=ProjectDetail)
def update_project(
    project_id: UUID,
    payload: UpdateProjectRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectDetail:
    """Update a project. Only the owner may do this."""
    return ProjectService(db).update_project(
        project_id=project_id,
        payload=payload,
        current_user=current_user,
    )


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Delete a project. Only the owner may do this."""
    ProjectService(db).delete_project(
        project_id=project_id,
        current_user=current_user,
    )


@router.post(
    "/{project_id}/join-requests",
    response_model=JoinRequestSummary,
    status_code=status.HTTP_201_CREATED,
)
def create_join_request(
    project_id: UUID,
    payload: CreateJoinRequestRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> JoinRequestSummary:
    """Request to join a project as the authenticated user."""
    return ProjectService(db).create_join_request(
        project_id=project_id,
        payload=payload,
        current_user=current_user,
    )


@router.get(
    "/{project_id}/join-requests",
    response_model=Page[JoinRequestSummary],
)
def list_project_join_requests(
    project_id: UUID,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, alias="pageSize", ge=1, le=50),
    request_status: JoinRequestStatus | None = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Page[JoinRequestSummary]:
    """Return incoming join requests for a project owned by the user."""
    return ProjectService(db).list_project_join_requests(
        project_id=project_id,
        current_user=current_user,
        page=page,
        page_size=page_size,
        request_status=request_status,
    )


@router.patch(
    "/{project_id}/join-requests/{request_id}",
    response_model=JoinRequestSummary,
)
def review_join_request(
    project_id: UUID,
    request_id: UUID,
    payload: ReviewJoinRequestRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> JoinRequestSummary:
    """Accept or reject a pending join request as the project owner."""
    return ProjectService(db).review_join_request(
        project_id=project_id,
        request_id=request_id,
        payload=payload,
        current_user=current_user,
    )


@router.delete(
    "/{project_id}/join-requests/{request_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def cancel_join_request(
    project_id: UUID,
    request_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Cancel the authenticated user's own pending join request."""
    ProjectService(db).cancel_join_request(
        project_id=project_id,
        request_id=request_id,
        current_user=current_user,
    )


# Phase 3 workspace ---------------------------------------------------------


@router.get(
    "/{project_id}/workspace",
    response_model=ProjectWorkspaceResponse,
)
def get_project_workspace(
    project_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectWorkspaceResponse:
    """Return the overview payload for an owner or accepted member."""
    return ProjectWorkspaceService(db).get_workspace(
        project_id=project_id,
        current_user=current_user,
    )


@router.get(
    "/{project_id}/overview",
    response_model=ProjectWorkspaceResponse,
)
def get_project_overview(
    project_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectWorkspaceResponse:
    """Alias for the workspace overview payload."""
    return ProjectWorkspaceService(db).get_workspace(
        project_id=project_id,
        current_user=current_user,
    )


@router.get("/{project_id}/stats", response_model=ProjectStatsResponse)
def get_project_stats(
    project_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectStatsResponse:
    """Return task and milestone statistics for a workspace member."""
    return ProjectWorkspaceService(db).get_stats(
        project_id=project_id,
        current_user=current_user,
    )


@router.get("/{project_id}/members", response_model=ProjectTeamResponse)
def get_project_team(
    project_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectTeamResponse:
    """Return the project team and each member's contribution counts."""
    return ProjectWorkspaceService(db).list_team(
        project_id=project_id,
        current_user=current_user,
    )


@router.delete(
    "/{project_id}/members/{member_id}",
    response_model=ProjectTeamResponse,
)
def remove_project_member(
    project_id: UUID,
    member_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectTeamResponse:
    """Remove an accepted member. Only the owner may do this."""
    return ProjectWorkspaceService(db).remove_member(
        project_id=project_id,
        member_id=member_id,
        current_user=current_user,
    )


@router.post(
    "/{project_id}/leave",
    status_code=status.HTTP_204_NO_CONTENT,
)
def leave_project(
    project_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Leave a project as an accepted member (owners must transfer first)."""
    ProjectWorkspaceService(db).leave_project(
        project_id=project_id,
        current_user=current_user,
    )


@router.post(
    "/{project_id}/transfer-ownership",
    response_model=ProjectTeamResponse,
)
def transfer_project_ownership(
    project_id: UUID,
    payload: TransferOwnershipRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectTeamResponse:
    """Transfer ownership to an existing accepted member."""
    return ProjectWorkspaceService(db).transfer_ownership(
        project_id=project_id,
        payload=payload,
        current_user=current_user,
    )


@router.get("/{project_id}/tasks", response_model=Page[ProjectTaskResponse])
def list_project_tasks(
    project_id: UUID,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, alias="pageSize", ge=1, le=100),
    status_filter: TaskStatus | None = Query(default=None, alias="status"),
    priority: TaskPriority | None = Query(default=None),
    assignee_id: UUID | None = Query(default=None, alias="assigneeId"),
    search: str | None = Query(default=None, max_length=100),
    overdue: bool | None = Query(default=None),
    due_before: date | None = Query(default=None, alias="dueBefore"),
    due_after: date | None = Query(default=None, alias="dueAfter"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Page[ProjectTaskResponse]:
    """List workspace tasks with filters and pagination."""
    return ProjectWorkspaceService(db).list_tasks(
        project_id=project_id,
        current_user=current_user,
        page=page,
        page_size=page_size,
        status=status_filter,
        priority=priority,
        assignee_id=assignee_id,
        search=search,
        overdue=overdue,
        due_before=due_before,
        due_after=due_after,
    )


@router.post(
    "/{project_id}/tasks",
    response_model=ProjectTaskResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_project_task(
    project_id: UUID,
    payload: CreateTaskRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectTaskResponse:
    """Create a task. Only the project owner may do this."""
    return ProjectWorkspaceService(db).create_task(
        project_id=project_id,
        payload=payload,
        current_user=current_user,
    )


@router.get(
    "/{project_id}/tasks/{task_id}",
    response_model=ProjectTaskResponse,
)
def get_project_task(
    project_id: UUID,
    task_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectTaskResponse:
    """Return a task that belongs to the project."""
    return ProjectWorkspaceService(db).get_task(
        project_id=project_id,
        task_id=task_id,
        current_user=current_user,
    )


@router.patch(
    "/{project_id}/tasks/{task_id}",
    response_model=ProjectTaskResponse,
)
def update_project_task(
    project_id: UUID,
    task_id: UUID,
    payload: UpdateTaskRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectTaskResponse:
    """Update a task. Members may only change their own task status."""
    return ProjectWorkspaceService(db).update_task(
        project_id=project_id,
        task_id=task_id,
        payload=payload,
        current_user=current_user,
    )


@router.delete(
    "/{project_id}/tasks/{task_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_project_task(
    project_id: UUID,
    task_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Delete a task. Only the project owner may do this."""
    ProjectWorkspaceService(db).delete_task(
        project_id=project_id,
        task_id=task_id,
        current_user=current_user,
    )


@router.get(
    "/{project_id}/milestones",
    response_model=list[ProjectMilestoneResponse],
)
def list_project_milestones(
    project_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ProjectMilestoneResponse]:
    """List project milestones with derived task progress."""
    return ProjectWorkspaceService(db).list_milestones(
        project_id=project_id,
        current_user=current_user,
    )


@router.post(
    "/{project_id}/milestones",
    response_model=ProjectMilestoneResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_project_milestone(
    project_id: UUID,
    payload: CreateMilestoneRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectMilestoneResponse:
    """Create a milestone. Only the project owner may do this."""
    return ProjectWorkspaceService(db).create_milestone(
        project_id=project_id,
        payload=payload,
        current_user=current_user,
    )


@router.patch(
    "/{project_id}/milestones/{milestone_id}",
    response_model=ProjectMilestoneResponse,
)
def update_project_milestone(
    project_id: UUID,
    milestone_id: UUID,
    payload: UpdateMilestoneRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectMilestoneResponse:
    """Update a milestone. Only the project owner may do this."""
    return ProjectWorkspaceService(db).update_milestone(
        project_id=project_id,
        milestone_id=milestone_id,
        payload=payload,
        current_user=current_user,
    )


@router.delete(
    "/{project_id}/milestones/{milestone_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_project_milestone(
    project_id: UUID,
    milestone_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Delete a milestone. Linked tasks are kept and unlinked."""
    ProjectWorkspaceService(db).delete_milestone(
        project_id=project_id,
        milestone_id=milestone_id,
        current_user=current_user,
    )


@router.get(
    "/{project_id}/activity",
    response_model=Page[ProjectActivityResponse],
)
def list_project_activity(
    project_id: UUID,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, alias="pageSize", ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Page[ProjectActivityResponse]:
    """List the backend-generated activity timeline for a member."""
    return ProjectWorkspaceService(db).list_activity(
        project_id=project_id,
        page=page,
        page_size=page_size,
        current_user=current_user,
    )
