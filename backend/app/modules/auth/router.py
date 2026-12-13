"""API routes for authentication."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.core.dependencies import get_db
from app.modules.auth.service import AuthService

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.get("/status", response_model=ModuleStatusResponse)
def get_auth_status(db: Session = Depends(get_db)) -> ModuleStatusResponse:
    """Return Phase 1 foundation status for the Authentication module."""
    return AuthService(db).get_status()
