"""Common Pydantic schemas shared across modules."""

from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Health check response payload."""

    status: str
    app: str
    environment: str


class ModuleStatusResponse(BaseModel):
    """Standard Phase 1 foundation status response for module routers."""

    module: str
    status: str
    responsibility: str
