"""Smoke tests for DevPulse API foundation."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_check() -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["app"] == "DevPulse"


def test_module_status_endpoints() -> None:
    modules = [
        "auth",
        "users",
        "dashboard",
        "learning-hub",
        "arena",
        "community",
        "career-hub",
        "notifications",
        "admin",
    ]
    for module_prefix in modules:
        response = client.get(f"/api/v1/{module_prefix}/status")
        assert response.status_code == 200
        assert response.json()["status"] == "foundation_ready"
