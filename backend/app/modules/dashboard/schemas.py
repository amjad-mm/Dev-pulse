"""Pydantic schemas for dashboard."""

from pydantic import BaseModel


class DashboardSummaryResponse(BaseModel):
    announcements_count: int = 0
    recent_discussions_count: int = 0
    active_challenges_count: int = 0
    open_project_opportunities_count: int = 0
