"""Data access repository for authentication."""

from sqlalchemy.orm import Session


class AuthRepository:
    """Encapsulates database queries for authentication."""

    def __init__(self, db: Session) -> None:
        self.db = db
