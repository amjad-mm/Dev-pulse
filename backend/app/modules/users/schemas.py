"""Pydantic schemas for users and student profiles."""

from typing import List
from pydantic import BaseModel


class StudentProfileSummary(BaseModel):
    id: str
    full_name: str
    bio: str = ""
    skills: List[str] = []
