"""Business logic service for Notifications."""

from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.modules.notifications.repository import NotificationsRepository


class NotificationsService:
    """Coordinates notification delivery and read state."""

    def __init__(self, db: Session) -> None:
        self.repository = NotificationsRepository(db)

    def get_status(self) -> ModuleStatusResponse:
        return ModuleStatusResponse(
            module="notifications",
            status="foundation_ready",
            responsibility="In-app alerts and read-state management across DevPulse modules.",
        )
