"""Data access repository for users and student profiles."""

from sqlalchemy.orm import Session


class UsersRepository:
    """Encapsulates database queries for users and profiles."""

    def __init__(self, db: Session) -> None:
        self.db = db
