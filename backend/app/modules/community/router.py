"""API routes for Community."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.core.dependencies import get_db
from app.modules.community.service import CommunityService

router = APIRouter(prefix="/community", tags=["Community"])


@router.get("/status", response_model=ModuleStatusResponse)
def get_community_status(db: Session = Depends(get_db)) -> ModuleStatusResponse:
    """Return Phase 1 foundation status for the Community module."""
    return CommunityService(db).get_status()
