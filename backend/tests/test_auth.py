"""Authentication endpoint tests."""

from fastapi.testclient import TestClient

from tests.conftest import register_user


def test_register_and_get_current_user(client: TestClient) -> None:
    token = register_user(client)
    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["email"] == "arjun@example.com"
    assert payload["fullName"] == "Arjun Menon"
    assert payload["role"] == "student"
    assert "createdAt" in payload
    assert "passwordHash" not in payload
    assert "password_hash" not in payload


def test_duplicate_email_is_case_insensitive(client: TestClient) -> None:
    register_user(client)
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "ARJUN@EXAMPLE.COM",
            "password": "SecurePass123!",
            "fullName": "Another Arjun",
        },
    )

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "EMAIL_ALREADY_REGISTERED"


def test_login_rejects_wrong_password(client: TestClient) -> None:
    register_user(client)
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "arjun@example.com", "password": "wrong-password"},
    )

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_CREDENTIALS"


def test_login_returns_access_token(client: TestClient) -> None:
    register_user(client)
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "arjun@example.com", "password": "SecurePass123!"},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["tokenType"] == "bearer"
    assert isinstance(payload["accessToken"], str)
    assert "refreshToken" not in payload


def test_me_requires_valid_token(client: TestClient) -> None:
    assert client.get("/api/v1/auth/me").status_code == 401
    assert (
        client.get(
            "/api/v1/auth/me",
            headers={"Authorization": "Bearer not-a-real-token"},
        ).status_code
        == 401
    )


def test_register_rejects_client_supplied_role(client: TestClient) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "admin@example.com",
            "password": "SecurePass123!",
            "fullName": "Fake Admin",
            "role": "admin",
        },
    )

    assert response.status_code == 422
