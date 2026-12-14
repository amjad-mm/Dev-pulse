"""Business logic service for Admin."""

from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.modules.admin.repository import AdminRepository


class AdminService:
    """Coordinates student management, moderation, and approvals."""

    def __init__(self, db: Session) -> None:
        self.repository = AdminRepository(db)

    def get_status(self) -> ModuleStatusResponse:
        return ModuleStatusResponse(
            module="admin",
            status="foundation_ready",
            responsibility="Student management, question approval, moderation, announcements, Arena.",
        )
