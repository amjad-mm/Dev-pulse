# DevPulse – Architecture

## Why Modular Monolith?

DevPulse is built by a four-person team for a three-day hackathon and beyond. A **Modular Monolith** gives us:

- **Fast local development:** One backend process, one database, and zero distributed-systems overhead (no message brokers, service meshes, or cross-service network debugging).
- **Clear team ownership:** Each domain (`auth`, `learning_hub`, `arena`, `community`, `career_hub`, etc.) lives in its own isolated module folder, minimizing merge conflicts.
- **Clean boundaries:** Routes (`router.py`) delegate to business logic (`service.py`), which delegates persistence to (`repository.py`).
- **Future extraction path:** If any module (e.g., Arena code execution or AI Career Hub) needs independent scaling later, its module boundary already exists.

## Frontend–Backend Communication

- The React SPA (`frontend/devpulse-web`) communicates with the FastAPI backend (`backend/`) over **REST JSON APIs** versioned under `/api/v1`.
- All frontend HTTP calls go through a single centralized client (`src/services/api-client.ts`) configured via `VITE_API_BASE_URL`.
- **TanStack Query** manages server state, caching, background refetching, and loading/error states.
- Authentication uses **JWT Bearer tokens** attached by `api-client.ts` via the `Authorization: Bearer <token>` header.
- Errors from FastAPI are normalized into a consistent JSON shape:
  ```json
  {
    "error": {
      "code": "ERROR_CODE",
      "message": "Human-readable description",
      "details": {}
    }
  }
  ```

## Module Responsibilities

| Module | Frontend | Backend | Responsibility |
| --- | --- | --- | --- |
| Authentication | `features/auth` | `modules/auth` | Registration, JWT login, refresh, session state |
| Dashboard | `features/dashboard` | `modules/dashboard` | Activity overview, announcements, highlights |
| Learning Hub | `features/learning-hub` | `modules/learning_hub` | Tech categories, question bank, Q&A, discussions, bookmarks, approvals |
| Arena | `features/arena` | `modules/arena` | Coding/SQL challenges, quizzes, submissions, points, leaderboard, achievements |
| Community | `features/community` | `modules/community` | Posts, comments, reactions, project opportunities, join requests, showcases |
| Career Hub | `features/career-hub` | `modules/career_hub` | Job listings, resume uploads, AI resume & compatibility analysis, tracking |
| Student Profile | `features/profile` | `modules/users` | Basic info, skills, social links, projects, contributions, achievements |
| Admin Panel | `features/admin` | `modules/admin` | Student management, question approval, moderation, announcements, Arena |
| Notifications | `features/notifications` | `modules/notifications` | In-app alerts and read-state management |
