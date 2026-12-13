"""Pydantic schemas for Arena."""

from pydantic import BaseModel


class ChallengeSummary(BaseModel):
    id: str
    title: str
    kind: str
    points: int
