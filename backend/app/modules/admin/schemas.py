"""Pydantic schemas for Admin."""

from pydantic import BaseModel


class AdminOverviewResponse(BaseModel):
    total_students: int = 0
    pending_questions: int = 0
    flagged_posts: int = 0
