"""Data access repository for Learning Hub."""

from sqlalchemy.orm import Session


class LearningHubRepository:
    """Encapsulates database queries for Learning Hub."""

    def __init__(self, db: Session) -> None:
        self.db = db
