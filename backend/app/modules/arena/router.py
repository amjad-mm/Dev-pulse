"""API routes for Arena."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.core.dependencies import get_db
from app.modules.arena.service import ArenaService

router = APIRouter(prefix="/arena", tags=["Arena"])


@router.get("/status", response_model=ModuleStatusResponse)
def get_arena_status(db: Session = Depends(get_db)) -> ModuleStatusResponse:
    """Return Phase 1 foundation status for the Arena module."""
    return ArenaService(db).get_status()
