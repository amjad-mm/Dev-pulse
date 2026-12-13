# DevPulse – Development Workflow

## 1. Running the Application Locally

### Start PostgreSQL
```bash
docker compose -f infrastructure/docker-compose.yml up -d
```

### Start Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

### Start Frontend
```bash
cd frontend/devpulse-web
npm install
cp .env.example .env
npm run dev
```

## 2. Managing Environment Variables

- `.env.example` files at the root, `backend/`, and `frontend/devpulse-web/` document every required variable using **placeholder values only**.
- Copy `.env.example` to `.env` locally; `.env` is ignored by Git.
- Never hardcode secrets, database credentials, or AI keys in source files.
- When adding a new variable, update both `backend/app/core/config.py` (or `frontend/devpulse-web/src/utils/env.ts`) and the corresponding `.env.example`.

## 3. How to Add a New Feature

### Backend Module
1. Create `backend/app/modules/<module_name>/` with `__init__.py`, `models.py`, `schemas.py`, `repository.py`, `service.py`, and `router.py`.
2. Keep SQLAlchemy queries in `repository.py` and business rules in `service.py`.
3. Keep `router.py` thin—validate input via Pydantic schemas, call the service, and return response schemas.
4. Register the router in `backend/app/api/v1/router.py`.
5. Add Pytest tests under `backend/tests/`.

### Frontend Feature
1. Create `frontend/devpulse-web/src/features/<feature-name>/` with `types/`, `api/`, `pages/`, and optional `components/` and `hooks/`.
2. Call the backend exclusively through `src/services/api-client.ts`.
3. Export public pages/types via `index.ts` and register the route in `src/app/router/AppRouter.tsx`.
4. Avoid putting feature-specific components in `src/shared/`.
