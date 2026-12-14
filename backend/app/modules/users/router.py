"""API routes for users and student profiles."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.core.dependencies import get_db
from app.modules.users.service import UsersService

router = APIRouter(prefix="/users", tags=["Users & Profile"])


@router.get("/status", response_model=ModuleStatusResponse)
def get_users_status(db: Session = Depends(get_db)) -> ModuleStatusResponse:
    """Return Phase 1 foundation status for the Users module."""
    return UsersService(db).get_status()
