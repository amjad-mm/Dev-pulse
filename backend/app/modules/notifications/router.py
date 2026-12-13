"""API routes for Notifications."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.core.dependencies import get_db
from app.modules.notifications.service import NotificationsService

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("/status", response_model=ModuleStatusResponse)
def get_notifications_status(db: Session = Depends(get_db)) -> ModuleStatusResponse:
    """Return Phase 1 foundation status for the Notifications module."""
    return NotificationsService(db).get_status()
