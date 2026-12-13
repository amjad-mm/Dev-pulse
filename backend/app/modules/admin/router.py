"""API routes for Admin."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.core.dependencies import get_db
from app.modules.admin.service import AdminService

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.get("/status", response_model=ModuleStatusResponse)
def get_admin_status(db: Session = Depends(get_db)) -> ModuleStatusResponse:
    """Return Phase 1 foundation status for the Admin module."""
    return AdminService(db).get_status()
