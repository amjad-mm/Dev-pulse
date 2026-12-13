"""Business logic service for dashboard."""

from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.modules.dashboard.repository import DashboardRepository


class DashboardService:
    """Coordinates dashboard overview data."""

    def __init__(self, db: Session) -> None:
        self.repository = DashboardRepository(db)

    def get_status(self) -> ModuleStatusResponse:
        return ModuleStatusResponse(
            module="dashboard",
            status="foundation_ready",
            responsibility="Activity overview, announcements, discussions, and cross-module highlights.",
        )
