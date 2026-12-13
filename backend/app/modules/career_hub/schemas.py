"""Pydantic schemas for Career Hub."""

from pydantic import BaseModel


class JobListingSummary(BaseModel):
    id: str
    title: str
    company: str
    location: str
