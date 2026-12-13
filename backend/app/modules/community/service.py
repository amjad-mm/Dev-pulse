"""Business logic service for Community."""

from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.modules.community.repository import CommunityRepository


class CommunityService:
    """Coordinates Community posts, reactions, and project groups."""

    def __init__(self, db: Session) -> None:
        self.repository = CommunityRepository(db)

    def get_status(self) -> ModuleStatusResponse:
        return ModuleStatusResponse(
            module="community",
            status="foundation_ready",
            responsibility="Posts, comments, reactions, project opportunities, join requests, showcases.",
        )
