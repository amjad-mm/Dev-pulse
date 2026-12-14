"""Database initialization and seed entry point."""

from sqlalchemy import text

from app.database.session import engine


def check_database_connection() -> bool:
    """Verify PostgreSQL connectivity using a lightweight SELECT 1 query."""
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return True
