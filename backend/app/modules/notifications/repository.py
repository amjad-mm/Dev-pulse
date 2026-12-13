"""Data access repository for Notifications."""

from sqlalchemy.orm import Session


class NotificationsRepository:
    """Encapsulates database queries for Notifications."""

    def __init__(self, db: Session) -> None:
        self.db = db
