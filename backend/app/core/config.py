"""Application settings loaded from environment variables via Pydantic."""

from functools import lru_cache
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Centralized configuration for DevPulse backend."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Application
    APP_NAME: str = "DevPulse"
    APP_ENV: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"
    CORS_ORIGINS: List[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    # Database
    DATABASE_URL: str = (
        "postgresql+psycopg://devpulse:change-me-local-postgres-password@localhost:5432/devpulse_db"
    )

    # JWT Authentication
    JWT_SECRET_KEY: str = "change-me-to-a-long-random-secret-key"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # Development-only authentication bypass. When enabled, requests that send
    # the `X-Dev-Auth: 1` header (the Vite dev server does) are resolved to a
    # single local development user. It is ignored in production and defaults
    # to disabled so protected APIs remain locked down by default.
    DEV_AUTH_BYPASS: bool = False
    DEV_AUTH_USER_EMAIL: str = "dev@devpulse.dev"
    DEV_AUTH_USER_NAME: str = "DevPulse Developer"

    # AI Integration
    AI_PROVIDER: str = "openai"
    AI_API_KEY: str = "your-ai-api-key-placeholder"
    AI_MODEL: str = "gpt-4o-mini"

    # Storage Integration
    STORAGE_BACKEND: str = "local"
    STORAGE_LOCAL_PATH: str = "./storage"
    STORAGE_BUCKET_NAME: str = "devpulse-uploads-placeholder"
    STORAGE_ENDPOINT_URL: str = ""
    STORAGE_ACCESS_KEY: str = "your-storage-access-key-placeholder"
    STORAGE_SECRET_KEY: str = "your-storage-secret-key-placeholder"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | List[str]) -> List[str]:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()


settings = get_settings()
