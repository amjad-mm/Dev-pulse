"""Business logic service for Career Hub."""

from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.modules.career_hub.repository import CareerHubRepository


class CareerHubService:
    """Coordinates job listings, resume uploads, and AI compatibility analysis."""

    def __init__(self, db: Session) -> None:
        self.repository = CareerHubRepository(db)

    def get_status(self) -> ModuleStatusResponse:
        return ModuleStatusResponse(
            module="career_hub",
            status="foundation_ready",
            responsibility="Job listings, resume uploads, AI analysis, skill gaps, application tracking.",
        )
