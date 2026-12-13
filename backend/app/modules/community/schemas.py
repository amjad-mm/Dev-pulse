"""Pydantic schemas for Community."""

from pydantic import BaseModel


class PostSummary(BaseModel):
    id: str
    title: str
    author_id: str
