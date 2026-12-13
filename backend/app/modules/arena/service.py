"""Business logic service for Arena."""

from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.modules.arena.repository import ArenaRepository


class ArenaService:
    """Coordinates Arena challenges, scoring, and leaderboards."""

    def __init__(self, db: Session) -> None:
        self.repository = ArenaRepository(db)

    def get_status(self) -> ModuleStatusResponse:
        return ModuleStatusResponse(
            module="arena",
            status="foundation_ready",
            responsibility="Coding & SQL challenges, quizzes, submissions, points, leaderboard, achievements.",
        )
