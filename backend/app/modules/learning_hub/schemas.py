"""Pydantic schemas for Learning Hub."""

from pydantic import BaseModel


class TechCategorySummary(BaseModel):
    id: str
    name: str
    slug: str
