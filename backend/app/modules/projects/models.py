"""SQLAlchemy models for Project Opportunities."""

from datetime import date, datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin
from app.modules.users.models import User


class Project(Base, TimestampMixin):
    """A project opportunity published by a DevPulse user."""

    __tablename__ = "projects"
    __table_args__ = (
        CheckConstraint("length(trim(title)) > 0", name="ck_projects_title_not_blank"),
        CheckConstraint("length(trim(summary)) > 0", name="ck_projects_summary_not_blank"),
        CheckConstraint(
            "length(trim(description)) > 0",
            name="ck_projects_description_not_blank",
        ),
        CheckConstraint(
            "desired_team_size >= 1 AND desired_team_size <= 50",
            name="ck_projects_desired_team_size_range",
        ),
        CheckConstraint(
            "available_positions >= 0 AND available_positions < desired_team_size",
            name="ck_projects_available_positions_range",
        ),
        CheckConstraint(
            "status IN ('open', 'paused', 'closed')",
            name="ck_projects_status_valid",
        ),
        CheckConstraint(
            "category IN ('Web App', 'Mobile App', 'AI & ML', 'Data & Analytics', "
            "'DevOps & Cloud', 'Open Source', 'Other')",
            name="ck_projects_category_valid",
        ),
        Index("ix_projects_created_at", "created_at"),
        Index("ix_projects_category_created_at", "category", "created_at"),
        Index("ix_projects_status_created_at", "status", "created_at"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid4,
    )
    owner_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    summary: Mapped[str] = mapped_column(String(280), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    problem: Mapped[str | None] = mapped_column(Text, nullable=True)
    goals: Mapped[str | None] = mapped_column(Text, nullable=True)
    category: Mapped[str] = mapped_column(String(40), nullable=False)
    technologies: Mapped[list[str]] = mapped_column(
        ARRAY(String(40)),
        nullable=False,
    )
    required_skills: Mapped[list[str]] = mapped_column(
        ARRAY(String(40)),
        nullable=False,
    )
    expected_duration: Mapped[str] = mapped_column(String(80), nullable=False)
    weekly_commitment: Mapped[str] = mapped_column(String(80), nullable=False)
    desired_team_size: Mapped[int] = mapped_column(Integer, nullable=False)
    available_positions: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="open",
        server_default="open",
        index=True,
    )

    owner: Mapped[User] = relationship(lazy="joined")
    members: Mapped[list["ProjectMember"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    join_requests: Mapped[list["ProjectJoinRequest"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    tasks: Mapped[list["ProjectTask"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    milestones: Mapped[list["ProjectMilestone"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    activities: Mapped[list["ProjectActivity"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class ProjectJoinRequest(Base, TimestampMixin):
    """A developer's request to join a project team."""

    __tablename__ = "project_join_requests"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'accepted', 'rejected', 'cancelled')",
            name="ck_project_join_requests_status_valid",
        ),
        CheckConstraint(
            "introduction IS NULL OR char_length(introduction) <= 1000",
            name="ck_project_join_requests_introduction_length",
        ),
        Index(
            "ix_project_join_requests_project_created_at",
            "project_id",
            "created_at",
        ),
        Index(
            "ix_project_join_requests_applicant_created_at",
            "applicant_id",
            "created_at",
        ),
        Index("ix_project_join_requests_status", "status"),
        # A user may have at most one pending request per project. Historical
        # rejected/cancelled requests remain available for audit.
        Index(
            "uq_project_join_requests_pending",
            "project_id",
            "applicant_id",
            unique=True,
            postgresql_where=text("status = 'pending'"),
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid4,
    )
    project_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    applicant_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    introduction: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="pending",
        server_default="pending",
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    project: Mapped[Project] = relationship(back_populates="join_requests")
    applicant: Mapped[User] = relationship(lazy="joined")


class ProjectMember(Base):
    """A user who belongs to a project team."""

    __tablename__ = "project_members"
    __table_args__ = (
        UniqueConstraint(
            "project_id",
            "user_id",
            name="uq_project_members_project_user",
        ),
        CheckConstraint(
            "membership_role IN ('owner', 'member', 'lead', 'contributor')",
            name="ck_project_members_role_valid",
        ),
        Index("ix_project_members_project_joined_at", "project_id", "joined_at"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid4,
    )
    project_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    membership_role: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="member",
        server_default="member",
    )
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    project: Mapped[Project] = relationship(back_populates="members")
    user: Mapped[User] = relationship(lazy="joined")


class ProjectMilestone(Base, TimestampMixin):
    """A goal or checkpoint that groups project tasks."""

    __tablename__ = "project_milestones"
    __table_args__ = (
        CheckConstraint(
            "length(trim(title)) > 0",
            name="ck_project_milestones_title_not_blank",
        ),
        CheckConstraint(
            "status IN ('upcoming', 'in_progress', 'completed')",
            name="ck_project_milestones_status_valid",
        ),
        Index(
            "ix_project_milestones_project_target_date",
            "project_id",
            "target_date",
        ),
        Index("ix_project_milestones_project_status", "project_id", "status"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid4,
    )
    project_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    target_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="upcoming",
        server_default="upcoming",
    )
    created_by_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    project: Mapped[Project] = relationship(back_populates="milestones")
    created_by: Mapped[User | None] = relationship(lazy="joined")
    tasks: Mapped[list["ProjectTask"]] = relationship(
        back_populates="milestone",
        passive_deletes=True,
    )


class ProjectTask(Base, TimestampMixin):
    """A unit of work inside a project workspace."""

    __tablename__ = "project_tasks"
    __table_args__ = (
        CheckConstraint(
            "length(trim(title)) > 0",
            name="ck_project_tasks_title_not_blank",
        ),
        CheckConstraint(
            "status IN ('todo', 'in_progress', 'in_review', 'completed')",
            name="ck_project_tasks_status_valid",
        ),
        CheckConstraint(
            "priority IN ('low', 'medium', 'high', 'urgent')",
            name="ck_project_tasks_priority_valid",
        ),
        Index("ix_project_tasks_project_status", "project_id", "status"),
        Index("ix_project_tasks_project_priority", "project_id", "priority"),
        Index(
            "ix_project_tasks_project_assignee",
            "project_id",
            "assignee_id",
        ),
        Index("ix_project_tasks_project_due_date", "project_id", "due_date"),
        Index("ix_project_tasks_milestone", "milestone_id"),
        Index("ix_project_tasks_project_created_at", "project_id", "created_at"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid4,
    )
    project_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    milestone_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("project_milestones.id", ondelete="SET NULL"),
        nullable=True,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="todo",
        server_default="todo",
    )
    priority: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="medium",
        server_default="medium",
    )
    assignee_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_by_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)

    project: Mapped[Project] = relationship(back_populates="tasks")
    milestone: Mapped[ProjectMilestone | None] = relationship(
        back_populates="tasks",
    )
    assignee: Mapped[User | None] = relationship(
        foreign_keys=[assignee_id],
        lazy="joined",
    )
    created_by: Mapped[User | None] = relationship(
        foreign_keys=[created_by_id],
        lazy="joined",
    )


class ProjectActivity(Base):
    """An append-only activity entry generated by backend operations."""

    __tablename__ = "project_activities"
    __table_args__ = (
        CheckConstraint(
            "length(trim(description)) > 0",
            name="ck_project_activities_description_not_blank",
        ),
        Index(
            "ix_project_activities_project_created_at",
            "project_id",
            "created_at",
        ),
        Index("ix_project_activities_actor_id", "actor_id"),
        Index("ix_project_activities_action", "action"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid4,
    )
    project_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    actor_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    action: Mapped[str] = mapped_column(String(60), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(40), nullable=False)
    entity_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        nullable=True,
    )
    description: Mapped[str] = mapped_column(String(500), nullable=False)
    event_data: Mapped[dict] = mapped_column(
        "metadata",
        JSONB,
        nullable=False,
        default=dict,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    project: Mapped[Project] = relationship(back_populates="activities")
    actor: Mapped[User | None] = relationship(lazy="joined")
