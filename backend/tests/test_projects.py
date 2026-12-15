"""Project Opportunities endpoint tests."""

from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from tests.conftest import register_user


def project_payload(**overrides) -> dict:
    payload = {
        "title": "Campus Skill Tracker",
        "summary": "Track student skills and portfolio progress across cohorts.",
        "description": (
            "A shared dashboard where students record skills, projects, and "
            "placement preparation progress."
        ),
        "category": "Web App",
        "technologies": ["React", "FastAPI", "PostgreSQL"],
        "requiredSkills": ["TypeScript", "Python"],
        "expectedDuration": "4 weeks",
        "weeklyCommitment": "6-8 hours/week",
        "desiredTeamSize": 4,
        "availablePositions": 3,
    }
    payload.update(overrides)
    return payload


def create_project(
    client: TestClient,
    headers: dict[str, str],
    **overrides,
) -> dict:
    response = client.post(
        "/api/v1/projects",
        json=project_payload(**overrides),
        headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json()


def join_project(
    client: TestClient,
    headers: dict[str, str],
    project_id: str,
    introduction: str | None = "I would love to help build this.",
) -> dict:
    payload = {"introduction": introduction} if introduction is not None else {}
    response = client.post(
        f"/api/v1/projects/{project_id}/join-requests",
        json=payload,
        headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json()


def auth_headers_for(client: TestClient, email: str, full_name: str) -> dict[str, str]:
    token = register_user(client, email=email, full_name=full_name)
    return {"Authorization": f"Bearer {token}"}


def test_projects_require_authentication(client: TestClient) -> None:
    assert client.get("/api/v1/projects").status_code == 401
    assert client.get("/api/v1/projects/me/owned").status_code == 401
    assert client.get("/api/v1/projects/me/joined").status_code == 401
    assert client.get("/api/v1/projects/me/join-requests").status_code == 401
    assert (
        client.post(
            "/api/v1/projects",
            json=project_payload(),
        ).status_code
        == 401
    )
    assert client.get(f"/api/v1/projects/{uuid4()}").status_code == 401
    assert (
        client.post(
            f"/api/v1/projects/{uuid4()}/join-requests",
            json={},
        ).status_code
        == 401
    )


def test_create_project_uses_authenticated_owner(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    project = create_project(client, auth_headers)

    assert project["owner"]["fullName"] == "Arjun Menon"
    assert project["isOwner"] is True
    assert project["isMember"] is False
    assert project["memberCount"] == 1
    assert project["availablePositions"] == 3
    assert project["desiredTeamSize"] == 4
    assert project["status"] == "open"
    assert project["pendingRequestCount"] == 0
    assert project["canRequest"] is False
    assert project["myRequestStatus"] is None
    assert len(project["members"]) == 1
    assert project["members"][0]["membershipRole"] == "owner"
    assert project["members"][0]["user"]["fullName"] == "Arjun Menon"

    spoofed = project_payload(ownerId=str(uuid4()))
    response = client.post(
        "/api/v1/projects",
        json=spoofed,
        headers=auth_headers,
    )
    assert response.status_code == 422

    detail = client.get(
        f"/api/v1/projects/{project['id']}",
        headers=auth_headers,
    )
    assert detail.status_code == 200
    assert detail.json()["id"] == project["id"]


def test_project_discovery_search_filters_and_pagination(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    first = create_project(
        client,
        auth_headers,
        title="Realtime Attendance Dashboard",
        summary="A dashboard that tracks attendance for every cohort.",
        category="Web App",
        technologies=["React", "PostgreSQL"],
    )
    second = create_project(
        client,
        second_auth_headers,
        title="Campus Navigation App",
        summary="Mobile wayfinding for new students on campus.",
        category="Mobile App",
        technologies=["Flutter", "Firebase"],
        requiredSkills=["Dart"],
    )
    third = create_project(
        client,
        auth_headers,
        title="Study Group Matcher",
        summary="Match students into weekly study groups.",
        category="AI & ML",
        technologies=["Python", "FastAPI"],
        requiredSkills=["Python"],
    )

    paused = client.patch(
        f"/api/v1/projects/{third['id']}",
        json={"status": "paused"},
        headers=auth_headers,
    )
    assert paused.status_code == 200

    page_one = client.get(
        "/api/v1/projects?page=1&pageSize=2",
        headers=auth_headers,
    )
    assert page_one.status_code == 200
    page_one_payload = page_one.json()
    assert len(page_one_payload["items"]) == 2
    assert page_one_payload["total"] == 3
    assert page_one_payload["hasNext"] is True

    page_two = client.get(
        "/api/v1/projects?page=2&pageSize=2",
        headers=auth_headers,
    )
    assert page_two.status_code == 200
    assert len(page_two.json()["items"]) == 1
    assert page_two.json()["hasNext"] is False

    search = client.get(
        "/api/v1/projects?search=attendance",
        headers=auth_headers,
    )
    assert search.status_code == 200
    assert search.json()["total"] == 1
    assert search.json()["items"][0]["id"] == first["id"]

    category = client.get(
        "/api/v1/projects?category=Mobile%20App",
        headers=auth_headers,
    )
    assert category.status_code == 200
    assert [item["id"] for item in category.json()["items"]] == [second["id"]]

    technology = client.get(
        "/api/v1/projects?technology=React",
        headers=auth_headers,
    )
    assert technology.status_code == 200
    assert [item["id"] for item in technology.json()["items"]] == [first["id"]]

    skill = client.get(
        "/api/v1/projects?skill=Dart",
        headers=auth_headers,
    )
    assert skill.status_code == 200
    assert [item["id"] for item in skill.json()["items"]] == [second["id"]]

    paused_results = client.get(
        "/api/v1/projects?status=paused",
        headers=auth_headers,
    )
    assert paused_results.status_code == 200
    assert [item["id"] for item in paused_results.json()["items"]] == [third["id"]]

    open_results = client.get(
        "/api/v1/projects?status=open",
        headers=auth_headers,
    )
    assert open_results.status_code == 200
    assert open_results.json()["total"] == 2


def test_project_validation_and_missing_resources(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    missing = client.get(
        f"/api/v1/projects/{uuid4()}",
        headers=auth_headers,
    )
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "PROJECT_NOT_FOUND"

    invalid_id = client.get(
        "/api/v1/projects/not-a-uuid",
        headers=auth_headers,
    )
    assert invalid_id.status_code == 422

    invalid_payloads = [
        project_payload(category="Not A Category"),
        project_payload(availablePositions=4),
        project_payload(desiredTeamSize=0),
        project_payload(title="  "),
        project_payload(technologies=[]),
        project_payload(requiredSkills=[]),
        project_payload(ownerId=str(uuid4())),
    ]
    for payload in invalid_payloads:
        response = client.post(
            "/api/v1/projects",
            json=payload,
            headers=auth_headers,
        )
        assert response.status_code == 422, payload

    deduped = create_project(
        client,
        auth_headers,
        technologies=["React", " react ", "TypeScript"],
        requiredSkills=["Python", "python", "SQL"],
    )
    assert deduped["technologies"] == ["React", "TypeScript"]
    assert deduped["requiredSkills"] == ["Python", "SQL"]


def test_only_owner_can_edit_or_delete_project(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    project = create_project(client, auth_headers)

    forbidden_update = client.patch(
        f"/api/v1/projects/{project['id']}",
        json={"title": "Hijacked project"},
        headers=second_auth_headers,
    )
    assert forbidden_update.status_code == 403

    forbidden_delete = client.delete(
        f"/api/v1/projects/{project['id']}",
        headers=second_auth_headers,
    )
    assert forbidden_delete.status_code == 403

    updated = client.patch(
        f"/api/v1/projects/{project['id']}",
        json={
            "title": "Campus Skill Tracker v2",
            "summary": "Updated summary for the same project.",
            "status": "paused",
        },
        headers=auth_headers,
    )
    assert updated.status_code == 200
    assert updated.json()["title"] == "Campus Skill Tracker v2"
    assert updated.json()["status"] == "paused"

    deleted = client.delete(
        f"/api/v1/projects/{project['id']}",
        headers=auth_headers,
    )
    assert deleted.status_code == 204
    assert (
        client.get(
            f"/api/v1/projects/{project['id']}",
            headers=auth_headers,
        ).status_code
        == 404
    )


def test_join_request_accept_flow(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    project = create_project(client, auth_headers)
    request = join_project(
        client,
        second_auth_headers,
        project["id"],
        "I have shipped React dashboards and want to help.",
    )

    assert request["status"] == "pending"
    assert request["applicant"]["fullName"] == "Diya Thomas"
    assert request["canCancel"] is True
    assert request["canReview"] is False

    duplicate = client.post(
        f"/api/v1/projects/{project['id']}/join-requests",
        json={"introduction": "Again"},
        headers=second_auth_headers,
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "DUPLICATE_JOIN_REQUEST"

    applicant_view = client.get(
        f"/api/v1/projects/{project['id']}/join-requests",
        headers=second_auth_headers,
    )
    assert applicant_view.status_code == 403

    owner_list = client.get(
        f"/api/v1/projects/{project['id']}/join-requests",
        headers=auth_headers,
    )
    assert owner_list.status_code == 200
    assert owner_list.json()["total"] == 1
    assert owner_list.json()["items"][0]["canReview"] is True

    accepted = client.patch(
        f"/api/v1/projects/{project['id']}/join-requests/{request['id']}",
        json={"status": "accepted"},
        headers=auth_headers,
    )
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["status"] == "accepted"

    detail = client.get(
        f"/api/v1/projects/{project['id']}",
        headers=second_auth_headers,
    )
    assert detail.status_code == 200
    detail_payload = detail.json()
    assert detail_payload["isMember"] is True
    assert detail_payload["canRequest"] is False
    assert detail_payload["memberCount"] == 2
    assert detail_payload["availablePositions"] == 2
    assert detail_payload["membershipRole"] == "member"
    assert detail_payload["myRequestStatus"] == "accepted"

    joined = client.get(
        "/api/v1/projects/me/joined",
        headers=second_auth_headers,
    )
    assert joined.status_code == 200
    assert joined.json()["total"] == 1
    assert joined.json()["items"][0]["id"] == project["id"]

    owned = client.get(
        "/api/v1/projects/me/owned",
        headers=auth_headers,
    )
    assert owned.status_code == 200
    assert owned.json()["total"] == 1
    assert owned.json()["items"][0]["pendingRequestCount"] == 0

    my_requests = client.get(
        "/api/v1/projects/me/join-requests",
        headers=second_auth_headers,
    )
    assert my_requests.status_code == 200
    assert my_requests.json()["total"] == 1
    assert my_requests.json()["items"][0]["status"] == "accepted"
    assert my_requests.json()["items"][0]["canCancel"] is False

    duplicate_review = client.patch(
        f"/api/v1/projects/{project['id']}/join-requests/{request['id']}",
        json={"status": "accepted"},
        headers=auth_headers,
    )
    assert duplicate_review.status_code == 409
    assert duplicate_review.json()["error"]["code"] == "REQUEST_NOT_PENDING"

    own_project = client.post(
        f"/api/v1/projects/{project['id']}/join-requests",
        json={},
        headers=auth_headers,
    )
    assert own_project.status_code == 400
    assert own_project.json()["error"]["code"] == "OWN_PROJECT"

    already_member = client.post(
        f"/api/v1/projects/{project['id']}/join-requests",
        json={},
        headers=second_auth_headers,
    )
    assert already_member.status_code == 409
    assert already_member.json()["error"]["code"] == "ALREADY_A_MEMBER"

    owner_joined = client.get(
        "/api/v1/projects/me/joined",
        headers=auth_headers,
    )
    assert owner_joined.json()["total"] == 0


def test_owner_can_reject_without_creating_membership(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    project = create_project(client, auth_headers)
    request = join_project(client, second_auth_headers, project["id"])

    rejected = client.patch(
        f"/api/v1/projects/{project['id']}/join-requests/{request['id']}",
        json={"status": "rejected"},
        headers=auth_headers,
    )
    assert rejected.status_code == 200
    assert rejected.json()["status"] == "rejected"

    detail = client.get(
        f"/api/v1/projects/{project['id']}",
        headers=second_auth_headers,
    )
    assert detail.json()["isMember"] is False
    assert detail.json()["memberCount"] == 1
    assert detail.json()["availablePositions"] == 3
    assert detail.json()["myRequestStatus"] == "rejected"

    joined = client.get(
        "/api/v1/projects/me/joined",
        headers=second_auth_headers,
    )
    assert joined.json()["total"] == 0

    retry = join_project(client, second_auth_headers, project["id"], "Trying again.")
    assert retry["status"] == "pending"

    cancelled = client.delete(
        f"/api/v1/projects/{project['id']}/join-requests/{retry['id']}",
        headers=second_auth_headers,
    )
    assert cancelled.status_code == 204

    cancelled_detail = client.get(
        f"/api/v1/projects/{project['id']}",
        headers=second_auth_headers,
    )
    assert cancelled_detail.json()["myRequestStatus"] == "cancelled"
    assert cancelled_detail.json()["canRequest"] is True

    after_cancel = client.delete(
        f"/api/v1/projects/{project['id']}/join-requests/{retry['id']}",
        headers=second_auth_headers,
    )
    assert after_cancel.status_code == 409

    owner_cancel = client.delete(
        f"/api/v1/projects/{project['id']}/join-requests/{request['id']}",
        headers=auth_headers,
    )
    assert owner_cancel.status_code == 403


def test_closed_and_paused_projects_reject_new_requests(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    project = create_project(client, auth_headers)

    paused = client.patch(
        f"/api/v1/projects/{project['id']}",
        json={"status": "paused"},
        headers=auth_headers,
    )
    assert paused.status_code == 200

    paused_request = client.post(
        f"/api/v1/projects/{project['id']}/join-requests",
        json={},
        headers=second_auth_headers,
    )
    assert paused_request.status_code == 409
    assert paused_request.json()["error"]["code"] == "PROJECT_NOT_OPEN"

    closed = client.patch(
        f"/api/v1/projects/{project['id']}",
        json={"status": "closed"},
        headers=auth_headers,
    )
    assert closed.status_code == 200

    closed_request = client.post(
        f"/api/v1/projects/{project['id']}/join-requests",
        json={},
        headers=second_auth_headers,
    )
    assert closed_request.status_code == 409
    assert closed_request.json()["error"]["code"] == "PROJECT_NOT_OPEN"


def test_pending_request_cannot_be_accepted_after_project_closes(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    project = create_project(client, auth_headers)
    request = join_project(client, second_auth_headers, project["id"])

    closed = client.patch(
        f"/api/v1/projects/{project['id']}",
        json={"status": "closed"},
        headers=auth_headers,
    )
    assert closed.status_code == 200

    accept = client.patch(
        f"/api/v1/projects/{project['id']}/join-requests/{request['id']}",
        json={"status": "accepted"},
        headers=auth_headers,
    )
    assert accept.status_code == 409
    assert accept.json()["error"]["code"] == "PROJECT_NOT_OPEN"

    reject = client.patch(
        f"/api/v1/projects/{project['id']}/join-requests/{request['id']}",
        json={"status": "rejected"},
        headers=auth_headers,
    )
    assert reject.status_code == 200


def test_capacity_cannot_be_exceeded(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    third_headers = auth_headers_for(
        client,
        "meera@example.com",
        "Meera Krishnan",
    )
    project = create_project(
        client,
        auth_headers,
        desiredTeamSize=2,
        availablePositions=1,
    )

    first_request = join_project(client, second_auth_headers, project["id"])
    second_request = join_project(client, third_headers, project["id"])

    accepted = client.patch(
        f"/api/v1/projects/{project['id']}/join-requests/{first_request['id']}",
        json={"status": "accepted"},
        headers=auth_headers,
    )
    assert accepted.status_code == 200

    full = client.patch(
        f"/api/v1/projects/{project['id']}/join-requests/{second_request['id']}",
        json={"status": "accepted"},
        headers=auth_headers,
    )
    assert full.status_code == 409
    assert full.json()["error"]["code"] == "PROJECT_AT_CAPACITY"

    detail = client.get(
        f"/api/v1/projects/{project['id']}",
        headers=auth_headers,
    )
    assert detail.json()["memberCount"] == 2
    assert detail.json()["availablePositions"] == 0

    no_positions = client.post(
        f"/api/v1/projects/{project['id']}/join-requests",
        json={},
        headers=auth_headers_for(client, "noor@example.com", "Noor Ahmed"),
    )
    assert no_positions.status_code == 409
    assert no_positions.json()["error"]["code"] == "NO_AVAILABLE_POSITIONS"


def test_concurrent_request_acceptance_is_safe(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    third_headers = auth_headers_for(
        client,
        "meera@example.com",
        "Meera Krishnan",
    )
    project = create_project(
        client,
        auth_headers,
        desiredTeamSize=2,
        availablePositions=1,
    )

    first_request = join_project(client, second_auth_headers, project["id"])
    second_request = join_project(client, third_headers, project["id"])

    def accept(request_id: str) -> int:
        response = client.patch(
            f"/api/v1/projects/{project['id']}/join-requests/{request_id}",
            json={"status": "accepted"},
            headers=auth_headers,
        )
        return response.status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        statuses = list(
            executor.map(
                accept,
                [first_request["id"], second_request["id"]],
            )
        )

    assert sorted(statuses) == [200, 409]

    detail = client.get(
        f"/api/v1/projects/{project['id']}",
        headers=auth_headers,
    )
    assert detail.status_code == 200
    assert detail.json()["memberCount"] == 2
    assert detail.json()["availablePositions"] == 0


def test_my_projects_are_scoped_to_the_authenticated_user(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    first = create_project(client, auth_headers, title="First owned project")
    second = create_project(client, auth_headers, title="Second owned project")
    create_project(client, second_auth_headers, title="Diya owned project")

    request = join_project(client, second_auth_headers, first["id"])
    accepted = client.patch(
        f"/api/v1/projects/{first['id']}/join-requests/{request['id']}",
        json={"status": "accepted"},
        headers=auth_headers,
    )
    assert accepted.status_code == 200

    arjun_owned = client.get(
        "/api/v1/projects/me/owned",
        headers=auth_headers,
    )
    assert arjun_owned.status_code == 200
    assert arjun_owned.json()["total"] == 2
    assert {item["id"] for item in arjun_owned.json()["items"]} == {
        first["id"],
        second["id"],
    }

    diya_owned = client.get(
        "/api/v1/projects/me/owned",
        headers=second_auth_headers,
    )
    assert diya_owned.json()["total"] == 1
    assert diya_owned.json()["items"][0]["title"] == "Diya owned project"

    arjun_joined = client.get(
        "/api/v1/projects/me/joined",
        headers=auth_headers,
    )
    assert arjun_joined.json()["total"] == 0

    diya_joined = client.get(
        "/api/v1/projects/me/joined",
        headers=second_auth_headers,
    )
    assert diya_joined.json()["total"] == 1
    assert diya_joined.json()["items"][0]["id"] == first["id"]

    diya_requests = client.get(
        "/api/v1/projects/me/join-requests",
        headers=second_auth_headers,
    )
    assert diya_requests.json()["total"] == 1
    assert diya_requests.json()["items"][0]["projectTitle"] == "First owned project"

    owned_paused = client.get(
        "/api/v1/projects/me/owned?status=closed",
        headers=auth_headers,
    )
    assert owned_paused.json()["total"] == 0


def test_update_capacity_rules(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    project = create_project(
        client,
        auth_headers,
        desiredTeamSize=3,
        availablePositions=2,
    )
    request = join_project(client, second_auth_headers, project["id"])
    accepted = client.patch(
        f"/api/v1/projects/{project['id']}/join-requests/{request['id']}",
        json={"status": "accepted"},
        headers=auth_headers,
    )
    assert accepted.status_code == 200

    too_small = client.patch(
        f"/api/v1/projects/{project['id']}",
        json={"desiredTeamSize": 1},
        headers=auth_headers,
    )
    assert too_small.status_code == 409
    assert too_small.json()["error"]["code"] == "TEAM_SIZE_TOO_SMALL"

    over_capacity = client.patch(
        f"/api/v1/projects/{project['id']}",
        json={"availablePositions": 2},
        headers=auth_headers,
    )
    assert over_capacity.status_code == 409
    assert over_capacity.json()["error"]["code"] == "CAPACITY_EXCEEDED"

    expanded = client.patch(
        f"/api/v1/projects/{project['id']}",
        json={"desiredTeamSize": 4, "availablePositions": 2},
        headers=auth_headers,
    )
    assert expanded.status_code == 200
    assert expanded.json()["desiredTeamSize"] == 4
    assert expanded.json()["availablePositions"] == 2
    assert expanded.json()["memberCount"] == 2


def test_join_request_authorization(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    project = create_project(client, auth_headers)
    request = join_project(client, second_auth_headers, project["id"])

    other_headers = auth_headers_for(
        client,
        "noor@example.com",
        "Noor Ahmed",
    )

    unauthorized_accept = client.patch(
        f"/api/v1/projects/{project['id']}/join-requests/{request['id']}",
        json={"status": "accepted"},
        headers=second_auth_headers,
    )
    assert unauthorized_accept.status_code == 403

    unauthorized_cancel = client.delete(
        f"/api/v1/projects/{project['id']}/join-requests/{request['id']}",
        headers=other_headers,
    )
    assert unauthorized_cancel.status_code == 403

    missing_request = client.patch(
        f"/api/v1/projects/{project['id']}/join-requests/{uuid4()}",
        json={"status": "rejected"},
        headers=auth_headers,
    )
    assert missing_request.status_code == 404

    mismatched_project = create_project(client, auth_headers, title="Another project")
    mismatched = client.patch(
        f"/api/v1/projects/{mismatched_project['id']}/join-requests/{request['id']}",
        json={"status": "rejected"},
        headers=auth_headers,
    )
    assert mismatched.status_code == 404


def test_project_deletion_cascades_requests_and_members(
    client: TestClient,
    db_session: Session,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    project = create_project(client, auth_headers)
    request = join_project(client, second_auth_headers, project["id"])
    accepted = client.patch(
        f"/api/v1/projects/{project['id']}/join-requests/{request['id']}",
        json={"status": "accepted"},
        headers=auth_headers,
    )
    assert accepted.status_code == 200

    deleted = client.delete(
        f"/api/v1/projects/{project['id']}",
        headers=auth_headers,
    )
    assert deleted.status_code == 204

    member_count = db_session.execute(
        text("SELECT COUNT(*) FROM project_members WHERE project_id = :project_id"),
        {"project_id": project["id"]},
    ).scalar_one()
    request_count = db_session.execute(
        text(
            "SELECT COUNT(*) FROM project_join_requests "
            "WHERE project_id = :project_id"
        ),
        {"project_id": project["id"]},
    ).scalar_one()
    assert member_count == 0
    assert request_count == 0


def test_duplicate_pending_requests_are_prevented_under_concurrency(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    project = create_project(client, auth_headers)

    def request_to_join() -> int:
        response = client.post(
            f"/api/v1/projects/{project['id']}/join-requests",
            json={"introduction": "Concurrent request"},
            headers=second_auth_headers,
        )
        return response.status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        statuses = list(executor.map(lambda _: request_to_join(), range(2)))

    assert sorted(statuses) == [201, 409]

    owner_list = client.get(
        f"/api/v1/projects/{project['id']}/join-requests",
        headers=auth_headers,
    )
    assert owner_list.json()["total"] == 1
