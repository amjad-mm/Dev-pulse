# DevPulse – API Contracts

## Base URL & Versioning

All endpoints are served under `/api/v1` (e.g., `http://localhost:8000/api/v1`).

Interactive OpenAPI documentation is available at:
- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`

## Standard Endpoints (Phase 1)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/v1/health` | API liveness check |
| `GET` | `/api/v1/auth/status` | Authentication module status |
| `GET` | `/api/v1/users/status` | Users & Profile module status |
| `GET` | `/api/v1/dashboard/status` | Dashboard module status |
| `GET` | `/api/v1/learning-hub/status` | Learning Hub module status |
| `GET` | `/api/v1/arena/status` | Arena module status |
| `GET` | `/api/v1/community/status` | Community module status |
| `GET` | `/api/v1/career-hub/status` | Career Hub module status |
| `GET` | `/api/v1/notifications/status` | Notifications module status |
| `GET` | `/api/v1/admin/status` | Admin module status |

## Error Response Format

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": {}
  }
}
```
