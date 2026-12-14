"""Data access repository for Community."""

from sqlalchemy.orm import Session


class CommunityRepository:
    """Encapsulates database queries for Community."""

    def __init__(self, db: Session) -> None:
        self.db = db
