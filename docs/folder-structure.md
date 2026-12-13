# DevPulse – Folder Structure

```text
Dev pulse/
├── .editorconfig
├── .env.example
├── .gitignore
├── CONTRIBUTING.md
├── README.md
├── backend/
│   ├── .env.example
│   ├── alembic.ini
│   ├── pyproject.toml
│   ├── requirements.txt
│   ├── alembic/
│   │   ├── env.py
│   │   ├── script.py.mako
│   │   └── versions/
│   ├── app/
│   │   ├── main.py
│   │   ├── api/v1/router.py
│   │   ├── common/schemas.py
│   │   ├── core/
│   │   │   ├── config.py
│   │   │   ├── dependencies.py
│   │   │   ├── exceptions.py
│   │   │   └── security.py
│   │   ├── database/
│   │   │   ├── base.py
│   │   │   ├── init_db.py
│   │   │   └── session.py
│   │   ├── integrations/
│   │   │   ├── ai/client.py
│   │   │   └── storage/client.py
│   │   └── modules/
│   │       ├── admin/
│   │       ├── arena/
│   │       ├── auth/
│   │       ├── career_hub/
│   │       ├── community/
│   │       ├── dashboard/
│   │       ├── learning_hub/
│   │       ├── notifications/
│   │       └── users/
│   └── tests/test_health.py
├── docs/
│   ├── api-contracts.md
│   ├── architecture.md
│   ├── database-design.md
│   ├── development-workflow.md
│   ├── folder-structure.md
│   └── project-overview.md
├── frontend/devpulse-web/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   ├── tsconfig.app.json
│   ├── tsconfig.node.json
│   ├── vite.config.ts
│   └── src/
│       ├── main.tsx
│       ├── app/
│       │   ├── layouts/
│       │   ├── providers/
│       │   └── router/
│       ├── assets/
│       ├── features/
│       │   ├── admin/
│       │   ├── arena/
│       │   ├── auth/
│       │   ├── career-hub/
│       │   ├── community/
│       │   ├── dashboard/
│       │   ├── learning-hub/
│       │   ├── notifications/
│       │   └── profile/
│       ├── services/
│       │   ├── api-client.ts
│       │   └── auth/
│       ├── shared/
│       │   ├── components/
│       │   ├── hooks/
│       │   ├── types/
│       │   └── ui/
│       ├── styles/
│       └── utils/
└── infrastructure/
    ├── docker-compose.yml
    └── deployment/
```
