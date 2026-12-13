# DevPulse – Database Design

## Database Strategy

- **Engine:** Single **PostgreSQL** database (PostgreSQL 16 in local Docker Compose; compatible with any managed PostgreSQL provider in production).
- **ORM:** SQLAlchemy 2.x (`DeclarativeBase` in `app/database/base.py`).
- **Migrations:** Alembic (`backend/alembic/`).

## Connection Flexibility

Database connectivity is configured exclusively via `DATABASE_URL` in environment variables:

```text
postgresql+psycopg://<user>:<password>@<host>:<port>/<database>
```

Switching between local Docker PostgreSQL and a managed provider (e.g., Neon, Supabase, RDS, Cloud SQL) only requires updating `DATABASE_URL`.

## How Database Migrations Work

All schema changes are tracked as versioned Alembic migrations in `backend/alembic/versions/`:

1. Add or update SQLAlchemy models in `backend/app/modules/<module>/models.py`.
2. Ensure the model module is imported in `backend/alembic/env.py` (or a central model registry) so `Base.metadata` detects changes.
3. Generate a migration:
   ```bash
   cd backend
   alembic revision --autogenerate -m "describe_change"
   ```
4. Review the generated script in `alembic/versions/`.
5. Apply migrations locally:
   ```bash
   alembic upgrade head
   ```
6. Roll back one step if needed:
   ```bash
   alembic downgrade -1
   ```
