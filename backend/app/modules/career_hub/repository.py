"""Data access repository for Career Hub."""

from sqlalchemy.orm import Session


class CareerHubRepository:
    """Encapsulates database queries for Career Hub."""

    def __init__(self, db: Session) -> None:
        self.db = db
