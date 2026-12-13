"""Data access repository for Admin."""

from sqlalchemy.orm import Session


class AdminRepository:
    """Encapsulates database queries for Admin operations."""

    def __init__(self, db: Session) -> None:
        self.db = db
