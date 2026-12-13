"""API routes for Learning Hub."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.core.dependencies import get_db
from app.modules.learning_hub.service import LearningHubService

router = APIRouter(prefix="/learning-hub", tags=["Learning Hub"])


@router.get("/status", response_model=ModuleStatusResponse)
def get_learning_hub_status(db: Session = Depends(get_db)) -> ModuleStatusResponse:
    """Return Phase 1 foundation status for the Learning Hub module."""
    return LearningHubService(db).get_status()
