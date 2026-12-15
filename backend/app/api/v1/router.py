"""Version 1 API router aggregating all domain module routers."""

from fastapi import APIRouter

from app.common.schemas import HealthResponse
from app.core.config import settings
from app.modules.admin.router import router as admin_router
from app.modules.arena.router import router as arena_router
from app.modules.auth.router import router as auth_router
from app.modules.career_hub.router import router as career_hub_router
from app.modules.community.router import router as community_router
from app.modules.dashboard.router import router as dashboard_router
from app.modules.learning_hub.router import router as learning_hub_router
from app.modules.notifications.router import router as notifications_router
from app.modules.projects.router import router as projects_router
from app.modules.users.router import router as users_router

api_v1_router = APIRouter()


@api_v1_router.get("/health", response_model=HealthResponse, tags=["System"])
def health_check() -> HealthResponse:
    """Liveness check for the DevPulse API."""
    return HealthResponse(
        status="ok",
        app=settings.APP_NAME,
        environment=settings.APP_ENV,
    )


api_v1_router.include_router(auth_router)
api_v1_router.include_router(users_router)
api_v1_router.include_router(dashboard_router)
api_v1_router.include_router(learning_hub_router)
api_v1_router.include_router(arena_router)
api_v1_router.include_router(community_router)
api_v1_router.include_router(projects_router)
api_v1_router.include_router(career_hub_router)
api_v1_router.include_router(notifications_router)
api_v1_router.include_router(admin_router)
