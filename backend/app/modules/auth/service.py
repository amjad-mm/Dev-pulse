"""Business logic service for authentication."""

from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.modules.auth.repository import AuthRepository


class AuthService:
    """Coordinates authentication workflows."""

    def __init__(self, db: Session) -> None:
        self.repository = AuthRepository(db)

    def get_status(self) -> ModuleStatusResponse:
        return ModuleStatusResponse(
            module="auth",
            status="foundation_ready",
            responsibility="Registration, JWT login, token refresh, and role-based access.",
        )
