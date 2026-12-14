"""Business logic service for users and student profiles."""

from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.modules.users.repository import UsersRepository


class UsersService:
    """Coordinates user and student profile operations."""

    def __init__(self, db: Session) -> None:
        self.repository = UsersRepository(db)

    def get_status(self) -> ModuleStatusResponse:
        return ModuleStatusResponse(
            module="users",
            status="foundation_ready",
            responsibility="Student profiles, skills, social links, projects, contributions, achievements.",
        )
