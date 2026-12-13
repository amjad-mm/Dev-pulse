"""API routes for Career Hub."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.core.dependencies import get_db
from app.modules.career_hub.service import CareerHubService

router = APIRouter(prefix="/career-hub", tags=["Career Hub"])


@router.get("/status", response_model=ModuleStatusResponse)
def get_career_hub_status(db: Session = Depends(get_db)) -> ModuleStatusResponse:
    """Return Phase 1 foundation status for the Career Hub module."""
    return CareerHubService(db).get_status()
