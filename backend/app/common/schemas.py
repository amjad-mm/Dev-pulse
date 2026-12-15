"""Common Pydantic schemas shared across modules."""

from pydantic import BaseModel, ConfigDict


def to_camel(value: str) -> str:
    """Convert a snake_case field name to camelCase for JSON responses."""
    first, *rest = value.split("_")
    return first + "".join(word.capitalize() for word in rest)


class APIModel(BaseModel):
    """Base model that exposes camelCase JSON while keeping Python attributes snake_case."""

    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
    )


class StrictRequestModel(APIModel):
    """Request model that rejects unknown fields, including client-supplied identities."""

    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
        extra="forbid",
    )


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
