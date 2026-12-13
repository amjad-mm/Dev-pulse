"""Data access repository for Arena."""

from sqlalchemy.orm import Session


class ArenaRepository:
    """Encapsulates database queries for Arena."""

    def __init__(self, db: Session) -> None:
        self.db = db
