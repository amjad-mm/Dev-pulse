"""Shared FastAPI dependencies (database session and authenticated user)."""

import secrets
from typing import Dict, Generator
from uuid import UUID

from fastapi import Depends, Header, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import AppException
from app.core.security import decode_token, hash_password
from app.database.session import SessionLocal
from app.modules.users.models import User

bearer_scheme = HTTPBearer(auto_error=False)


def get_db() -> Generator[Session, None, None]:
    """Yield a SQLAlchemy database session and ensure it closes after the request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _decode_credentials(
    credentials: HTTPAuthorizationCredentials | None,
) -> Dict[str, object]:
    """Validate a Bearer JWT token and return decoded claims."""
    if credentials is None:
        raise AppException(
            code="UNAUTHORIZED",
            message="Authentication credentials were not provided.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    try:
        return decode_token(credentials.credentials)
    except jwt.PyJWTError as exc:
        raise AppException(
            code="INVALID_TOKEN",
            message="Invalid or expired authentication token.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        ) from exc


def get_current_token_payload(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> Dict[str, object]:
    """Validate Bearer JWT token and return decoded claims."""
    return _decode_credentials(credentials)


def _resolve_dev_user(db: Session) -> User:
    """Return (or lazily create) the local development user.

    Only called when the explicit development bypass is enabled. The account
    uses a random password so it cannot be used as a real login credential.
    """
    user = (
        db.query(User)
        .filter(User.email == settings.DEV_AUTH_USER_EMAIL)
        .one_or_none()
    )
    if user is None:
        user = User(
            email=settings.DEV_AUTH_USER_EMAIL,
            password_hash=hash_password(secrets.token_urlsafe(48)),
            full_name=settings.DEV_AUTH_USER_NAME,
            role="student",
            is_active=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    return user


def _resolve_user_from_payload(payload: Dict[str, object], db: Session) -> User:
    """Resolve a user from verified JWT claims; never trust client IDs."""
    if payload.get("type") != "access":
        raise AppException(
            code="INVALID_TOKEN",
            message="Invalid authentication token type.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    subject = payload.get("sub")
    if not isinstance(subject, str):
        raise AppException(
            code="INVALID_TOKEN",
            message="Invalid authentication token subject.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    try:
        user_id = UUID(subject)
    except ValueError as exc:
        raise AppException(
            code="INVALID_TOKEN",
            message="Invalid authentication token subject.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        ) from exc

    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise AppException(
            code="UNAUTHORIZED",
            message="The authenticated user no longer exists or is inactive.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )
    return user


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    dev_auth: str | None = Header(default=None, alias="X-Dev-Auth"),
    db: Session = Depends(get_db),
) -> User:
    """Resolve the current user from a Bearer token.

    Development-only exception: when ``DEV_AUTH_BYPASS`` is enabled outside
    production and the request carries ``X-Dev-Auth: 1``, a single local
    development user is used. A supplied Bearer token always takes precedence,
    so this never weakens token validation.
    """
    if credentials is not None:
        return _resolve_user_from_payload(
            _decode_credentials(credentials),
            db,
        )

    if (
        dev_auth == "1"
        and settings.DEV_AUTH_BYPASS
        and settings.APP_ENV != "production"
    ):
        return _resolve_dev_user(db)

    raise AppException(
        code="UNAUTHORIZED",
        message="Authentication credentials were not provided.",
        status_code=status.HTTP_401_UNAUTHORIZED,
    )
