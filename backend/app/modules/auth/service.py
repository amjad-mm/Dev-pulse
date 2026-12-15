"""Business logic service for authentication."""

from fastapi import status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.core.exceptions import AppException
from app.core.security import create_access_token, hash_password, verify_password
from app.modules.auth.repository import AuthRepository
from app.modules.auth.schemas import LoginRequest, RegisterRequest, TokenResponse, UserResponse
from app.modules.users.models import User


class AuthService:
    """Coordinates registration, login, and current-user lookups."""

    def __init__(self, db: Session) -> None:
        self.repository = AuthRepository(db)

    def get_status(self) -> ModuleStatusResponse:
        return ModuleStatusResponse(
            module="auth",
            status="foundation_ready",
            responsibility="Registration, JWT login, and access-token authentication.",
        )

    def register(self, payload: RegisterRequest) -> TokenResponse:
        email = str(payload.email).strip().lower()
        if self.repository.get_by_email(email) is not None:
            raise AppException(
                code="EMAIL_ALREADY_REGISTERED",
                message="An account with this email already exists.",
                status_code=status.HTTP_409_CONFLICT,
            )

        try:
            user = self.repository.create_user(
                email=email,
                password_hash=hash_password(payload.password),
                full_name=payload.full_name,
            )
        except IntegrityError as exc:
            raise AppException(
                code="EMAIL_ALREADY_REGISTERED",
                message="An account with this email already exists.",
                status_code=status.HTTP_409_CONFLICT,
            ) from exc

        return self._issue_token(user)

    def login(self, payload: LoginRequest) -> TokenResponse:
        email = str(payload.email).strip().lower()
        user = self.repository.get_by_email(email)
        if user is None or not user.is_active or not verify_password(
            payload.password, user.password_hash
        ):
            raise AppException(
                code="INVALID_CREDENTIALS",
                message="Invalid email or password.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )
        return self._issue_token(user)

    def get_me(self, user: User) -> UserResponse:
        return UserResponse.model_validate(user)

    @staticmethod
    def _issue_token(user: User) -> TokenResponse:
        token = create_access_token(
            subject=str(user.id),
            extra_claims={"role": user.role},
        )
        return TokenResponse(access_token=token)
