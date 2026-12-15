"""Pydantic schemas for authentication."""

from datetime import datetime
from uuid import UUID

from pydantic import EmailStr, Field, field_validator

from app.common.schemas import APIModel, StrictRequestModel


class RegisterRequest(StrictRequestModel):
    """Registration payload; the server owns role and identity assignment."""

    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=120)

    @field_validator("full_name")
    @classmethod
    def normalize_full_name(cls, value: str) -> str:
        normalized = " ".join(value.split())
        if len(normalized) < 2:
            raise ValueError("Full name must contain at least 2 characters.")
        return normalized

    @field_validator("password")
    @classmethod
    def validate_bcrypt_length(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must be 72 bytes or fewer.")
        return value


class LoginRequest(StrictRequestModel):
    """Login payload."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class TokenResponse(APIModel):
    """JWT access token returned by registration and login."""

    access_token: str
    token_type: str = "bearer"


class UserResponse(APIModel):
    """Public representation of the authenticated user."""

    id: UUID
    email: EmailStr
    full_name: str
    role: str
    avatar_url: str | None = None
    created_at: datetime
