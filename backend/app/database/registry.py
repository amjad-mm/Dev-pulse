"""Central model registry so Alembic and tests see every SQLAlchemy model."""

from app.modules.community.models import (
    CommunityBookmark,
    CommunityComment,
    CommunityLike,
    CommunityPost,
)
from app.modules.projects.models import (
    Project,
    ProjectActivity,
    ProjectJoinRequest,
    ProjectMember,
    ProjectMilestone,
    ProjectTask,
)
from app.modules.users.models import User

__all__ = [
    "CommunityBookmark",
    "CommunityComment",
    "CommunityLike",
    "CommunityPost",
    "Project",
    "ProjectActivity",
    "ProjectJoinRequest",
    "ProjectMember",
    "ProjectMilestone",
    "ProjectTask",
    "User",
]
