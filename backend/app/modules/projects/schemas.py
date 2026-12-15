"""Pydantic schemas for Project Opportunities."""

from datetime import date, datetime
from typing import Generic, Literal, TypeVar
from uuid import UUID

from pydantic import Field, field_validator, model_validator

from app.common.schemas import APIModel, StrictRequestModel

ProjectStatus = Literal["open", "paused", "closed"]

ProjectCategory = Literal[
    "Web App",
    "Mobile App",
    "AI & ML",
    "Data & Analytics",
    "DevOps & Cloud",
    "Open Source",
    "Other",
]

JoinRequestStatus = Literal["pending", "accepted", "rejected", "cancelled"]

T = TypeVar("T")

MAX_LIST_ITEMS = 15
MAX_LIST_ITEM_LENGTH = 40


def normalize_text_list(
    values: list[str],
    *,
    field_label: str,
    minimum: int,
    maximum: int = MAX_LIST_ITEMS,
) -> list[str]:
    """Trim, deduplicate, and validate a list of short labels."""
    normalized: list[str] = []
    seen: set[str] = set()
    for raw in values:
        value = " ".join(raw.split())
        if not value:
            continue
        if len(value) > MAX_LIST_ITEM_LENGTH:
            raise ValueError(
                f"{field_label} entries must be {MAX_LIST_ITEM_LENGTH} characters or fewer."
            )
        key = value.casefold()
        if key in seen:
            continue
        seen.add(key)
        normalized.append(value)

    if len(normalized) < minimum:
        raise ValueError(f"Add at least {minimum} {field_label.lower()}.")
    if len(normalized) > maximum:
        raise ValueError(f"Add no more than {maximum} {field_label.lower()}.")
    return normalized


class ProjectOwnerSummary(APIModel):
    """Public owner/applicant information embedded in project responses."""

    id: UUID
    full_name: str
    role: str
    avatar_url: str | None = None


class ProjectMemberSummary(APIModel):
    """Public membership information for a project team member."""

    id: UUID
    user: ProjectOwnerSummary
    membership_role: str
    joined_at: datetime


class ProjectSummary(APIModel):
    """A project card representation with viewer-specific state."""

    id: UUID
    owner: ProjectOwnerSummary
    title: str
    summary: str
    category: ProjectCategory
    technologies: list[str]
    required_skills: list[str]
    expected_duration: str
    weekly_commitment: str
    desired_team_size: int
    available_positions: int
    status: ProjectStatus
    member_count: int
    pending_request_count: int
    created_at: datetime
    updated_at: datetime
    is_owner: bool
    is_member: bool
    can_request: bool
    my_request_status: JoinRequestStatus | None = None
    membership_role: str | None = None
    joined_at: datetime | None = None


class ProjectDetail(ProjectSummary):
    """Full project details including the long description and team."""

    description: str
    problem: str | None = None
    goals: str | None = None
    members: list[ProjectMemberSummary]


class JoinRequestSummary(APIModel):
    """A join request from either the applicant or owner perspective."""

    id: UUID
    project_id: UUID
    project_title: str
    project_summary: str
    project_status: ProjectStatus
    project_owner: ProjectOwnerSummary
    applicant: ProjectOwnerSummary
    introduction: str | None = None
    status: JoinRequestStatus
    created_at: datetime
    updated_at: datetime
    reviewed_at: datetime | None = None
    available_positions: int
    can_review: bool
    can_cancel: bool


class Page(APIModel, Generic[T]):
    """Consistent paginated response envelope."""

    items: list[T]
    page: int
    page_size: int
    total: int
    has_next: bool


class CreateProjectRequest(StrictRequestModel):
    """Validated payload for publishing a project opportunity."""

    title: str = Field(min_length=3, max_length=160)
    summary: str = Field(min_length=10, max_length=280)
    description: str = Field(min_length=20, max_length=8000)
    problem: str | None = Field(default=None, max_length=3000)
    goals: str | None = Field(default=None, max_length=3000)
    category: ProjectCategory
    technologies: list[str]
    required_skills: list[str]
    expected_duration: str = Field(min_length=1, max_length=80)
    weekly_commitment: str = Field(min_length=1, max_length=80)
    desired_team_size: int = Field(ge=1, le=50)
    available_positions: int = Field(ge=0, le=49)

    @field_validator("title", "summary", "description", "expected_duration", "weekly_commitment")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("This field cannot be blank.")
        return normalized

    @field_validator("problem", "goals")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None

    @field_validator("technologies")
    @classmethod
    def normalize_technologies(cls, value: list[str]) -> list[str]:
        return normalize_text_list(
            value,
            field_label="technologies",
            minimum=1,
        )

    @field_validator("required_skills")
    @classmethod
    def normalize_required_skills(cls, value: list[str]) -> list[str]:
        return normalize_text_list(
            value,
            field_label="required skills",
            minimum=1,
        )

    @model_validator(mode="after")
    def validate_capacity(self) -> "CreateProjectRequest":
        if self.available_positions >= self.desired_team_size:
            raise ValueError(
                "Available positions must be lower than the desired team size "
                "because the project owner occupies one team slot."
            )
        return self


class UpdateProjectRequest(StrictRequestModel):
    """Partial update payload; only the project owner may submit it."""

    title: str | None = Field(default=None, min_length=3, max_length=160)
    summary: str | None = Field(default=None, min_length=10, max_length=280)
    description: str | None = Field(default=None, min_length=20, max_length=8000)
    problem: str | None = Field(default=None, max_length=3000)
    goals: str | None = Field(default=None, max_length=3000)
    category: ProjectCategory | None = None
    technologies: list[str] | None = None
    required_skills: list[str] | None = None
    expected_duration: str | None = Field(default=None, min_length=1, max_length=80)
    weekly_commitment: str | None = Field(default=None, min_length=1, max_length=80)
    desired_team_size: int | None = Field(default=None, ge=1, le=50)
    available_positions: int | None = Field(default=None, ge=0, le=49)
    status: ProjectStatus | None = None

    @field_validator(
        "title",
        "summary",
        "description",
        "expected_duration",
        "weekly_commitment",
    )
    @classmethod
    def strip_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        if not normalized:
            raise ValueError("This field cannot be blank.")
        return normalized

    @field_validator("problem", "goals")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None

    @field_validator("technologies")
    @classmethod
    def normalize_technologies(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        return normalize_text_list(value, field_label="technologies", minimum=1)

    @field_validator("required_skills")
    @classmethod
    def normalize_required_skills(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        return normalize_text_list(value, field_label="required skills", minimum=1)

    @model_validator(mode="after")
    def validate_capacity(self) -> "UpdateProjectRequest":
        if (
            self.desired_team_size is not None
            and self.available_positions is not None
            and self.available_positions >= self.desired_team_size
        ):
            raise ValueError(
                "Available positions must be lower than the desired team size."
            )
        return self


class CreateJoinRequestRequest(StrictRequestModel):
    """Optional introduction submitted with a join request."""

    introduction: str | None = Field(default=None, max_length=1000)

    @field_validator("introduction")
    @classmethod
    def normalize_introduction(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class ReviewJoinRequestRequest(StrictRequestModel):
    """Owner decision for a pending join request."""

    status: Literal["accepted", "rejected"]


# Phase 3 workspace ---------------------------------------------------------

TaskStatus = Literal["todo", "in_progress", "in_review", "completed"]
TaskPriority = Literal["low", "medium", "high", "urgent"]
MilestoneStatus = Literal["upcoming", "in_progress", "completed"]


class ProjectMilestoneResponse(APIModel):
    """A milestone with its derived task progress."""

    id: UUID
    project_id: UUID
    title: str
    description: str | None = None
    target_date: date
    status: MilestoneStatus
    created_by: ProjectOwnerSummary | None = None
    created_at: datetime
    updated_at: datetime
    completed_at: datetime | None = None
    total_tasks: int
    completed_tasks: int
    progress_percent: float
    is_overdue: bool
    can_manage: bool


class ProjectTaskResponse(APIModel):
    """A task with viewer-specific permissions."""

    id: UUID
    project_id: UUID
    title: str
    description: str | None = None
    status: TaskStatus
    priority: TaskPriority
    assignee: ProjectOwnerSummary | None = None
    created_by: ProjectOwnerSummary | None = None
    due_date: date | None = None
    milestone_id: UUID | None = None
    milestone_title: str | None = None
    created_at: datetime
    updated_at: datetime
    is_overdue: bool
    can_edit: bool
    can_update_status: bool
    can_delete: bool


class ProjectTeamMemberResponse(APIModel):
    """A team member together with their contribution counts."""

    id: UUID
    user: ProjectOwnerSummary
    membership_role: str
    joined_at: datetime
    assigned_tasks: int
    completed_tasks: int
    is_owner: bool


class ProjectTeamResponse(APIModel):
    """Project owner plus all accepted members."""

    project_id: UUID
    owner: ProjectOwnerSummary
    members: list[ProjectTeamMemberResponse]


class MemberContribution(APIModel):
    """Per-member task contribution stats."""

    membership_id: UUID
    user: ProjectOwnerSummary
    membership_role: str
    joined_at: datetime
    assigned_tasks: int
    completed_tasks: int


class ProjectStatsResponse(APIModel):
    """Workspace statistics derived entirely from persisted task data."""

    total_tasks: int
    todo_tasks: int
    in_progress_tasks: int
    in_review_tasks: int
    completed_tasks: int
    overdue_tasks: int
    progress_percent: float
    total_milestones: int
    upcoming_milestones: int
    in_progress_milestones: int
    completed_milestones: int
    member_contributions: list[MemberContribution]


class ProjectActivityResponse(APIModel):
    """One backend-generated project activity entry."""

    id: UUID
    project_id: UUID
    actor: ProjectOwnerSummary | None = None
    action: str
    entity_type: str
    entity_id: UUID | None = None
    description: str
    metadata: dict[str, object] = Field(default_factory=dict)
    created_at: datetime


class ProjectWorkspaceResponse(APIModel):
    """Everything the workspace overview needs in a single response."""

    project: ProjectDetail
    stats: ProjectStatsResponse
    milestones: list[ProjectMilestoneResponse]
    recent_activity: list[ProjectActivityResponse]
    membership_role: str
    is_owner: bool
    can_manage: bool
    viewer_id: UUID


class CreateTaskRequest(StrictRequestModel):
    """Validated payload for creating a project task."""

    title: str = Field(min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    status: TaskStatus = "todo"
    priority: TaskPriority = "medium"
    assignee_id: UUID | None = None
    due_date: date | None = None
    milestone_id: UUID | None = None

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("This field cannot be blank.")
        return normalized

    @field_validator("description")
    @classmethod
    def normalize_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class UpdateTaskRequest(StrictRequestModel):
    """Partial task update. Members may only change their own task status."""

    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    status: TaskStatus | None = None
    priority: TaskPriority | None = None
    assignee_id: UUID | None = None
    due_date: date | None = None
    milestone_id: UUID | None = None

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        if not normalized:
            raise ValueError("This field cannot be blank.")
        return normalized

    @field_validator("description")
    @classmethod
    def normalize_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class CreateMilestoneRequest(StrictRequestModel):
    """Validated payload for creating a milestone."""

    title: str = Field(min_length=3, max_length=160)
    description: str | None = Field(default=None, max_length=5000)
    target_date: date
    status: MilestoneStatus = "upcoming"

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("This field cannot be blank.")
        return normalized

    @field_validator("description")
    @classmethod
    def normalize_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class UpdateMilestoneRequest(StrictRequestModel):
    """Partial milestone update; owner only."""

    title: str | None = Field(default=None, min_length=3, max_length=160)
    description: str | None = Field(default=None, max_length=5000)
    target_date: date | None = None
    status: MilestoneStatus | None = None

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        if not normalized:
            raise ValueError("This field cannot be blank.")
        return normalized

    @field_validator("description")
    @classmethod
    def normalize_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class TransferOwnershipRequest(StrictRequestModel):
    """Select the existing member who becomes the new project owner."""

    member_id: UUID


class TaskFilters(APIModel):
    """Optional task list filters used internally by the service."""

    status: TaskStatus | None = None
    priority: TaskPriority | None = None
    assignee_id: UUID | None = None
    search: str | None = None
    overdue: bool | None = None
    due_before: date | None = None
    due_after: date | None = None
