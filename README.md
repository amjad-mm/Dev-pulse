# DevPulse

**DevPulse** is a developer ecosystem built for students and interns at **Bridgeon Skillversity**.

It brings together technical learning, coding & SQL challenges, community collaboration, AI-assisted career preparation, and cohort administration in one cohesive platform.

---

## Architecture Overview

- **Repository Pattern:** Monorepo (`frontend/`, `backend/`, `infrastructure/`, `docs/`)
- **Backend:** Modular Monolith using Python, FastAPI, Pydantic v2, SQLAlchemy 2.x, Alembic, and PostgreSQL
- **Frontend:** Feature-based React + TypeScript + Vite + Tailwind CSS + React Router + TanStack Query
- **API Style:** Versioned REST API under `/api/v1`

---

## Core Modules

1. **Authentication** – Registration, login, JWT tokens, and role-based access
2. **Dashboard** – Activity overview, announcements, and cross-module highlights
3. **Learning Hub** – Tech categories, question bank, Q&A, discussions, bookmarks, and approvals
4. **Arena** – Coding/SQL challenges, quizzes, submissions, points, leaderboard, and achievements
5. **Community** – Posts, comments, reactions, project opportunities, join requests, and showcases
6. **Career Hub** – Job listings, resume uploads, AI resume & compatibility analysis, skill gaps, tracking
7. **Student Profile** – Bio, skills, social links, projects, contributions, and achievements
8. **Admin Panel** – Student management, question approval, moderation, announcements, and arena management
9. **Notifications** – In-app activity alerts and status updates

---

## Quick Start (Local Development)

### 1. Environment Variables

Copy the root environment template (and module templates if needed):

```bash
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/devpulse-web/.env.example frontend/devpulse-web/.env
```

### 2. Start PostgreSQL

```bash
docker compose -f infrastructure/docker-compose.yml up -d
```

### 3. Run the Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

API health check: `http://localhost:8000/api/v1/health`  
Interactive API docs: `http://localhost:8000/docs`

### 4. Run the Frontend

```bash
cd frontend/devpulse-web
npm install
npm run dev
```

Frontend app: `http://localhost:5173`

---

## Documentation

See the [`docs/`](./docs) directory for detailed architecture and workflow guides:

- [Project Overview](./docs/project-overview.md)
- [Architecture](./docs/architecture.md)
- [Database Design](./docs/database-design.md)
- [API Contracts](./docs/api-contracts.md)
- [Folder Structure](./docs/folder-structure.md)
- [Development Workflow](./docs/development-workflow.md)
- [Contributing Guidelines](./CONTRIBUTING.md)
