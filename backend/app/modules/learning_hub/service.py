"""Business logic service for Learning Hub."""

from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.modules.learning_hub.repository import LearningHubRepository


class LearningHubService:
    """Coordinates Learning Hub workflows."""

    def __init__(self, db: Session) -> None:
        self.repository = LearningHubRepository(db)

    def get_status(self) -> ModuleStatusResponse:
        return ModuleStatusResponse(
            module="learning_hub",
            status="foundation_ready",
            responsibility="Tech categories, question bank, Q&A, discussions, bookmarks, approvals.",
        )
