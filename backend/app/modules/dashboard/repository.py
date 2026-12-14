"""Data access repository for dashboard."""

from sqlalchemy.orm import Session


class DashboardRepository:
    """Encapsulates read queries for dashboard summaries."""

    def __init__(self, db: Session) -> None:
        self.db = db
