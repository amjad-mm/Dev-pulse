"""AI client abstraction for resume and job compatibility analysis."""

from app.core.config import settings


class AIClient:
    """Thin wrapper around configured AI provider settings."""

    def __init__(self) -> None:
        self.provider = settings.AI_PROVIDER
        self.model = settings.AI_MODEL
        self.api_key = settings.AI_API_KEY

    def is_configured(self) -> bool:
        """Return True if a non-placeholder AI API key is configured."""
        return bool(self.api_key and "placeholder" not in self.api_key.lower())
