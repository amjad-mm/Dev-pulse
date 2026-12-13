# Contributing to DevPulse

Thank you for contributing to **DevPulse**! This guide keeps our 4-person team aligned and productive during rapid development.

## Branching & Commits

- Create a feature branch from `main`:
  - `feat/<module>-<short-description>` (e.g., `feat/arena-leaderboard`)
  - `fix/<module>-<short-description>` (e.g., `fix/auth-token-refresh`)
  - `docs/<short-description>`
- Keep commits small, focused, and descriptive.

## Development Rules

1. **Consistent naming:** Use `snake_case` in Python, `camelCase` / `PascalCase` in TypeScript, and `kebab-case` for frontend folders and utility filenames.
2. **Thin routes:** Never put business logic inside FastAPI route handlers (`router.py`). Delegate to `service.py`.
3. **Data access isolation:** Keep SQLAlchemy queries inside `repository.py`, separate from business logic in `service.py`.
4. **No circular imports:** Modules should not cross-import each other's internal models/services haphazardly; use shared contracts or `common/` when needed.
5. **Strict TypeScript:** Avoid `any`; define explicit interfaces/types in each feature's `types/` folder.
6. **Feature isolation:** Keep feature UI, hooks, API calls, and types inside `src/features/<feature-name>/`. Only put genuinely cross-cutting primitives in `src/shared/`.
7. **Single API client:** Always use `src/services/api-client.ts` instead of creating ad-hoc `fetch` or `axios` instances.
8. **No secrets in Git:** Never commit `.env` files or real credentials. Update `.env.example` when adding new variables.

## Running Checks Before Pushing

### Backend
```bash
cd backend
pytest
```

### Frontend
```bash
cd frontend/devpulse-web
npm run typecheck
npm run build
```
