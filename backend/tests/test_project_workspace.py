"""Phase 3 project workspace endpoint tests."""

from datetime import date, timedelta
from uuid import uuid4

from fastapi.testclient import TestClient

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


def auth_headers_for(
    client: TestClient,
    email: str,
    full_name: str,
) -> dict[str, str]:
    token = register_user(client, email=email, full_name=full_name)
    return {"Authorization": f"Bearer {token}"}


def join_and_accept(
    client: TestClient,
    owner_headers: dict[str, str],
    applicant_headers: dict[str, str],
    project_id: str,
) -> dict:
    request = client.post(
        f"/api/v1/projects/{project_id}/join-requests",
        json={"introduction": "I would like to contribute."},
        headers=applicant_headers,
    )
    assert request.status_code == 201, request.text
    accepted = client.patch(
        f"/api/v1/projects/{project_id}/join-requests/{request.json()['id']}",
        json={"status": "accepted"},
        headers=owner_headers,
    )
    assert accepted.status_code == 200, accepted.text
    return accepted.json()


def task_payload(**overrides) -> dict:
    payload = {
        "title": "Build the dashboard shell",
        "description": "Create the responsive workspace dashboard layout.",
        "status": "todo",
        "priority": "medium",
    }
    payload.update(overrides)
    return payload


def create_task(
    client: TestClient,
    headers: dict[str, str],
    project_id: str,
    **overrides,
) -> dict:
    response = client.post(
        f"/api/v1/projects/{project_id}/tasks",
        json=task_payload(**overrides),
        headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json()


def milestone_payload(**overrides) -> dict:
    payload = {
        "title": "Alpha release",
        "description": "Ship the first usable version.",
        "targetDate": (date.today() + timedelta(days=14)).isoformat(),
        "status": "upcoming",
    }
    payload.update(overrides)
    return payload


def create_milestone(
    client: TestClient,
    headers: dict[str, str],
    project_id: str,
    **overrides,
) -> dict:
    response = client.post(
        f"/api/v1/projects/{project_id}/milestones",
        json=milestone_payload(**overrides),
        headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json()


def team_member_id(client: TestClient, headers: dict[str, str], project_id: str, user_id: str) -> str:
    response = client.get(
        f"/api/v1/projects/{project_id}/members",
        headers=headers,
    )
    assert response.status_code == 200, response.text
    for member in response.json()["members"]:
        if member["user"]["id"] == user_id:
            return member["id"]
    raise AssertionError("membership not found")


def current_user(client: TestClient, headers: dict[str, str]) -> dict:
    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200, me.text
    return me.json()


def test_workspace_access_requires_accepted_membership(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    project = create_project(client, auth_headers)

    owner_workspace = client.get(
        f"/api/v1/projects/{project['id']}/workspace",
        headers=auth_headers,
    )
    assert owner_workspace.status_code == 200, owner_workspace.text
    owner_payload = owner_workspace.json()
    assert owner_payload["isOwner"] is True
    assert owner_payload["membershipRole"] == "owner"
    assert owner_payload["stats"]["totalTasks"] == 0
    assert owner_payload["stats"]["progressPercent"] == 0.0
    assert owner_payload["project"]["id"] == project["id"]

    noor_headers = auth_headers_for(
        client,
        "noor@example.com",
        "Noor Ahmed",
    )
    assert (
        client.get(
            f"/api/v1/projects/{project['id']}/workspace",
            headers=noor_headers,
        ).status_code
        == 403
    )
    rejected_request = client.post(
        f"/api/v1/projects/{project['id']}/join-requests",
        json={"introduction": "I would like to help with testing."},
        headers=noor_headers,
    )
    assert rejected_request.status_code == 201
    rejected = client.patch(
        f"/api/v1/projects/{project['id']}/join-requests/{rejected_request.json()['id']}",
        json={"status": "rejected"},
        headers=auth_headers,
    )
    assert rejected.status_code == 200
    assert (
        client.get(
            f"/api/v1/projects/{project['id']}/workspace",
            headers=noor_headers,
        ).status_code
        == 403
    )

    pending = client.post(
        f"/api/v1/projects/{project['id']}/join-requests",
        json={},
        headers=second_auth_headers,
    )
    assert pending.status_code == 201

    assert (
        client.get(
            f"/api/v1/projects/{project['id']}/workspace",
            headers=second_auth_headers,
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/v1/projects/{project['id']}/tasks",
            headers=second_auth_headers,
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/v1/projects/{project['id']}/activity",
            headers=second_auth_headers,
        ).status_code
        == 403
    )

    accepted = client.patch(
        f"/api/v1/projects/{project['id']}/join-requests/{pending.json()['id']}",
        json={"status": "accepted"},
        headers=auth_headers,
    )
    assert accepted.status_code == 200

    member_workspace = client.get(
        f"/api/v1/projects/{project['id']}/workspace",
        headers=second_auth_headers,
    )
    assert member_workspace.status_code == 200
    assert member_workspace.json()["isOwner"] is False
    assert member_workspace.json()["membershipRole"] == "member"

    overview = client.get(
        f"/api/v1/projects/{project['id']}/overview",
        headers=second_auth_headers,
    )
    assert overview.status_code == 200
    assert overview.json()["project"]["id"] == project["id"]

    team = client.get(
        f"/api/v1/projects/{project['id']}/members",
        headers=second_auth_headers,
    )
    assert team.status_code == 200
    assert len(team.json()["members"]) == 2

    member_id = team_member_id(
        client,
        auth_headers,
        project["id"],
        current_user(client, second_auth_headers)["id"],
    )
    removed = client.delete(
        f"/api/v1/projects/{project['id']}/members/{member_id}",
        headers=auth_headers,
    )
    assert removed.status_code == 200

    assert (
        client.get(
            f"/api/v1/projects/{project['id']}/workspace",
            headers=second_auth_headers,
        ).status_code
        == 403
    )


def test_task_crud_and_member_permissions(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    project = create_project(client, auth_headers)
    join_and_accept(client, auth_headers, second_auth_headers, project["id"])
    member = current_user(client, second_auth_headers)

    task = create_task(
        client,
        auth_headers,
        project["id"],
        title="Implement task board",
        assigneeId=member["id"],
        priority="high",
    )
    assert task["assignee"]["id"] == member["id"]
    assert task["status"] == "todo"
    assert task["priority"] == "high"
    assert task["canEdit"] is True
    assert task["canDelete"] is True

    member_task = client.get(
        f"/api/v1/projects/{project['id']}/tasks/{task['id']}",
        headers=second_auth_headers,
    )
    assert member_task.status_code == 200
    assert member_task.json()["canEdit"] is False
    assert member_task.json()["canUpdateStatus"] is True

    progressed = client.patch(
        f"/api/v1/projects/{project['id']}/tasks/{task['id']}",
        json={"status": "in_progress"},
        headers=second_auth_headers,
    )
    assert progressed.status_code == 200, progressed.text
    assert progressed.json()["status"] == "in_progress"

    forbidden_title = client.patch(
        f"/api/v1/projects/{project['id']}/tasks/{task['id']}",
        json={"title": "Hijacked"},
        headers=second_auth_headers,
    )
    assert forbidden_title.status_code == 403

    forbidden_assign = client.patch(
        f"/api/v1/projects/{project['id']}/tasks/{task['id']}",
        json={"assigneeId": None},
        headers=second_auth_headers,
    )
    assert forbidden_assign.status_code == 403

    forbidden_delete = client.delete(
        f"/api/v1/projects/{project['id']}/tasks/{task['id']}",
        headers=second_auth_headers,
    )
    assert forbidden_delete.status_code == 403

    forbidden_create = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        json=task_payload(title="Member-created task"),
        headers=second_auth_headers,
    )
    assert forbidden_create.status_code == 403

    updated = client.patch(
        f"/api/v1/projects/{project['id']}/tasks/{task['id']}",
        json={
            "title": "Implement the task board UI",
            "priority": "urgent",
            "status": "in_review",
            "dueDate": (date.today() - timedelta(days=1)).isoformat(),
        },
        headers=auth_headers,
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["title"] == "Implement the task board UI"
    assert updated.json()["priority"] == "urgent"
    assert updated.json()["isOverdue"] is True

    deleted = client.delete(
        f"/api/v1/projects/{project['id']}/tasks/{task['id']}",
        headers=auth_headers,
    )
    assert deleted.status_code == 204
    assert (
        client.get(
            f"/api/v1/projects/{project['id']}/tasks/{task['id']}",
            headers=auth_headers,
        ).status_code
        == 404
    )


def test_member_cannot_update_another_members_task(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    project = create_project(client, auth_headers)
    meera_headers = auth_headers_for(
        client,
        "meera@example.com",
        "Meera Krishnan",
    )
    join_and_accept(client, auth_headers, second_auth_headers, project["id"])
    join_and_accept(client, auth_headers, meera_headers, project["id"])
    meera = current_user(client, meera_headers)

    task = create_task(
        client,
        auth_headers,
        project["id"],
        assigneeId=meera["id"],
    )

    other_member = client.patch(
        f"/api/v1/projects/{project['id']}/tasks/{task['id']}",
        json={"status": "in_progress"},
        headers=second_auth_headers,
    )
    assert other_member.status_code == 403

    assignee_update = client.patch(
        f"/api/v1/projects/{project['id']}/tasks/{task['id']}",
        json={"status": "in_progress"},
        headers=meera_headers,
    )
    assert assignee_update.status_code == 200


def test_member_can_leave_and_tasks_are_unassigned(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    project = create_project(client, auth_headers)
    join_and_accept(client, auth_headers, second_auth_headers, project["id"])
    member = current_user(client, second_auth_headers)

    task = create_task(
        client,
        auth_headers,
        project["id"],
        assigneeId=member["id"],
    )

    left = client.post(
        f"/api/v1/projects/{project['id']}/leave",
        headers=second_auth_headers,
    )
    assert left.status_code == 204

    assert (
        client.get(
            f"/api/v1/projects/{project['id']}/workspace",
            headers=second_auth_headers,
        ).status_code
        == 403
    )

    task_after_leave = client.get(
        f"/api/v1/projects/{project['id']}/tasks/{task['id']}",
        headers=auth_headers,
    )
    assert task_after_leave.status_code == 200
    assert task_after_leave.json()["assignee"] is None

    project_after_leave = client.get(
        f"/api/v1/projects/{project['id']}",
        headers=auth_headers,
    )
    assert project_after_leave.json()["memberCount"] == 1
    assert project_after_leave.json()["availablePositions"] == 3

    activity = client.get(
        f"/api/v1/projects/{project['id']}/activity",
        headers=auth_headers,
    )
    assert "member.left" in [
        item["action"] for item in activity.json()["items"]
    ]


def test_task_assignment_and_cross_project_validation(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    first_project = create_project(client, auth_headers, title="First project")
    second_project = create_project(
        client,
        second_auth_headers,
        title="Second project",
    )
    join_and_accept(
        client,
        auth_headers,
        auth_headers_for(client, "meera@example.com", "Meera Krishnan"),
        first_project["id"],
    )

    outsider = current_user(client, second_auth_headers)
    invalid_assignee = client.post(
        f"/api/v1/projects/{first_project['id']}/tasks",
        json=task_payload(assigneeId=outsider["id"]),
        headers=auth_headers,
    )
    assert invalid_assignee.status_code == 400
    assert invalid_assignee.json()["error"]["code"] == "INVALID_ASSIGNEE"

    first_milestone = create_milestone(
        client,
        auth_headers,
        first_project["id"],
    )
    second_milestone = create_milestone(
        client,
        second_auth_headers,
        second_project["id"],
    )

    task = create_task(
        client,
        auth_headers,
        first_project["id"],
        milestoneId=first_milestone["id"],
    )
    assert task["milestoneId"] == first_milestone["id"]

    cross_milestone = client.post(
        f"/api/v1/projects/{first_project['id']}/tasks",
        json=task_payload(
            title="Cross project milestone",
            milestoneId=second_milestone["id"],
        ),
        headers=auth_headers,
    )
    assert cross_milestone.status_code == 400
    assert (
        cross_milestone.json()["error"]["code"]
        == "MILESTONE_NOT_IN_PROJECT"
    )

    cross_task = client.get(
        f"/api/v1/projects/{second_project['id']}/tasks/{task['id']}",
        headers=second_auth_headers,
    )
    assert cross_task.status_code == 404

    outsider_tasks = client.get(
        f"/api/v1/projects/{first_project['id']}/tasks",
        headers=second_auth_headers,
    )
    assert outsider_tasks.status_code == 403


def test_task_filters_validation_and_statistics(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    project = create_project(client, auth_headers)
    join_and_accept(client, auth_headers, second_auth_headers, project["id"])
    member = current_user(client, second_auth_headers)

    first = create_task(
        client,
        auth_headers,
        project["id"],
        title="Write API tests",
        status="completed",
        priority="high",
        assigneeId=member["id"],
    )
    second = create_task(
        client,
        auth_headers,
        project["id"],
        title="Design onboarding copy",
        status="in_progress",
        priority="low",
        dueDate=(date.today() - timedelta(days=3)).isoformat(),
    )
    third = create_task(
        client,
        auth_headers,
        project["id"],
        title="Review pull requests",
        status="todo",
        priority="medium",
        assigneeId=member["id"],
    )

    invalid_status = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        json=task_payload(status="blocked"),
        headers=auth_headers,
    )
    assert invalid_status.status_code == 422

    invalid_priority = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        json=task_payload(priority="critical"),
        headers=auth_headers,
    )
    assert invalid_priority.status_code == 422

    completed = client.get(
        f"/api/v1/projects/{project['id']}/tasks?status=completed",
        headers=auth_headers,
    )
    assert completed.status_code == 200
    assert [item["id"] for item in completed.json()["items"]] == [first["id"]]

    high = client.get(
        f"/api/v1/projects/{project['id']}/tasks?priority=high",
        headers=auth_headers,
    )
    assert [item["id"] for item in high.json()["items"]] == [first["id"]]

    assigned = client.get(
        f"/api/v1/projects/{project['id']}/tasks?assigneeId={member['id']}",
        headers=auth_headers,
    )
    assert {item["id"] for item in assigned.json()["items"]} == {
        first["id"],
        third["id"],
    }

    search = client.get(
        f"/api/v1/projects/{project['id']}/tasks?search=onboarding",
        headers=auth_headers,
    )
    assert [item["id"] for item in search.json()["items"]] == [second["id"]]

    overdue = client.get(
        f"/api/v1/projects/{project['id']}/tasks?overdue=true",
        headers=auth_headers,
    )
    assert [item["id"] for item in overdue.json()["items"]] == [second["id"]]

    paged = client.get(
        f"/api/v1/projects/{project['id']}/tasks?page=1&pageSize=2",
        headers=auth_headers,
    )
    assert paged.status_code == 200
    assert len(paged.json()["items"]) == 2
    assert paged.json()["total"] == 3
    assert paged.json()["hasNext"] is True

    stats = client.get(
        f"/api/v1/projects/{project['id']}/stats",
        headers=auth_headers,
    )
    assert stats.status_code == 200, stats.text
    stats_payload = stats.json()
    assert stats_payload["totalTasks"] == 3
    assert stats_payload["completedTasks"] == 1
    assert stats_payload["inProgressTasks"] == 1
    assert stats_payload["todoTasks"] == 1
    assert stats_payload["overdueTasks"] == 1
    assert stats_payload["progressPercent"] == 33.3
    member_stats = next(
        item
        for item in stats_payload["memberContributions"]
        if item["user"]["id"] == member["id"]
    )
    assert member_stats["assignedTasks"] == 2
    assert member_stats["completedTasks"] == 1

    empty_project = create_project(
        client,
        auth_headers,
        title="Empty workspace",
    )
    empty_stats = client.get(
        f"/api/v1/projects/{empty_project['id']}/stats",
        headers=auth_headers,
    )
    assert empty_stats.status_code == 200
    assert empty_stats.json()["totalTasks"] == 0
    assert empty_stats.json()["progressPercent"] == 0.0


def test_milestones_and_activity(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    project = create_project(client, auth_headers)
    join_and_accept(client, auth_headers, second_auth_headers, project["id"])

    milestone = create_milestone(client, auth_headers, project["id"])
    assert milestone["canManage"] is True
    assert milestone["progressPercent"] == 0.0

    member_view = client.get(
        f"/api/v1/projects/{project['id']}/milestones",
        headers=second_auth_headers,
    )
    assert member_view.status_code == 200
    assert len(member_view.json()) == 1
    assert member_view.json()[0]["canManage"] is False

    forbidden_create = client.post(
        f"/api/v1/projects/{project['id']}/milestones",
        json=milestone_payload(title="Member milestone"),
        headers=second_auth_headers,
    )
    assert forbidden_create.status_code == 403

    forbidden_update = client.patch(
        f"/api/v1/projects/{project['id']}/milestones/{milestone['id']}",
        json={"status": "completed"},
        headers=second_auth_headers,
    )
    assert forbidden_update.status_code == 403

    forbidden_delete = client.delete(
        f"/api/v1/projects/{project['id']}/milestones/{milestone['id']}",
        headers=second_auth_headers,
    )
    assert forbidden_delete.status_code == 403

    task = create_task(
        client,
        auth_headers,
        project["id"],
        title="Finish alpha",
        status="completed",
        milestoneId=milestone["id"],
    )
    updated_milestone = client.patch(
        f"/api/v1/projects/{project['id']}/milestones/{milestone['id']}",
        json={"status": "completed"},
        headers=auth_headers,
    )
    assert updated_milestone.status_code == 200, updated_milestone.text
    assert updated_milestone.json()["status"] == "completed"
    assert updated_milestone.json()["completedTasks"] == 1
    assert updated_milestone.json()["progressPercent"] == 100.0

    activity = client.get(
        f"/api/v1/projects/{project['id']}/activity",
        headers=second_auth_headers,
    )
    assert activity.status_code == 200
    actions = [item["action"] for item in activity.json()["items"]]
    assert "member.joined" in actions
    assert "milestone.created" in actions
    assert "task.created" in actions
    assert "milestone.completed" in actions

    assert (
        client.get(
            f"/api/v1/projects/{project['id']}/activity",
            headers=auth_headers_for(client, "noor@example.com", "Noor Ahmed"),
        ).status_code
        == 403
    )

    deleted = client.delete(
        f"/api/v1/projects/{project['id']}/milestones/{milestone['id']}",
        headers=auth_headers,
    )
    assert deleted.status_code == 204

    task_after_delete = client.get(
        f"/api/v1/projects/{project['id']}/tasks/{task['id']}",
        headers=auth_headers,
    )
    assert task_after_delete.status_code == 200
    assert task_after_delete.json()["milestoneId"] is None


def test_team_management_and_ownership_transfer(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    project = create_project(client, auth_headers)
    meera_headers = auth_headers_for(
        client,
        "meera@example.com",
        "Meera Krishnan",
    )
    join_and_accept(client, auth_headers, second_auth_headers, project["id"])
    join_and_accept(client, auth_headers, meera_headers, project["id"])

    diya = current_user(client, second_auth_headers)
    meera = current_user(client, meera_headers)
    owner = current_user(client, auth_headers)

    diya_member_id = team_member_id(
        client,
        auth_headers,
        project["id"],
        diya["id"],
    )
    meera_member_id = team_member_id(
        client,
        auth_headers,
        project["id"],
        meera["id"],
    )
    owner_member_id = team_member_id(
        client,
        auth_headers,
        project["id"],
        owner["id"],
    )

    cannot_remove_self = client.delete(
        f"/api/v1/projects/{project['id']}/members/{owner_member_id}",
        headers=auth_headers,
    )
    assert cannot_remove_self.status_code == 409
    assert (
        cannot_remove_self.json()["error"]["code"]
        == "OWNER_CANNOT_BE_REMOVED"
    )

    owner_leaves = client.post(
        f"/api/v1/projects/{project['id']}/leave",
        headers=auth_headers,
    )
    assert owner_leaves.status_code == 409
    assert (
        owner_leaves.json()["error"]["code"]
        == "OWNER_MUST_TRANSFER_OWNERSHIP"
    )

    member_cannot_remove = client.delete(
        f"/api/v1/projects/{project['id']}/members/{meera_member_id}",
        headers=second_auth_headers,
    )
    assert member_cannot_remove.status_code == 403

    removed = client.delete(
        f"/api/v1/projects/{project['id']}/members/{diya_member_id}",
        headers=auth_headers,
    )
    assert removed.status_code == 200, removed.text
    assert all(
        member["user"]["id"] != diya["id"]
        for member in removed.json()["members"]
    )

    diya_workspace = client.get(
        f"/api/v1/projects/{project['id']}/workspace",
        headers=second_auth_headers,
    )
    assert diya_workspace.status_code == 403

    transferred = client.post(
        f"/api/v1/projects/{project['id']}/transfer-ownership",
        json={"memberId": meera_member_id},
        headers=auth_headers,
    )
    assert transferred.status_code == 200, transferred.text
    transferred_members = {
        member["user"]["id"]: member["membershipRole"]
        for member in transferred.json()["members"]
    }
    assert transferred_members[meera["id"]] == "owner"
    assert transferred_members[owner["id"]] == "member"

    old_owner_leaves = client.post(
        f"/api/v1/projects/{project['id']}/leave",
        headers=auth_headers,
    )
    assert old_owner_leaves.status_code == 204

    old_owner_workspace = client.get(
        f"/api/v1/projects/{project['id']}/workspace",
        headers=auth_headers,
    )
    assert old_owner_workspace.status_code == 403

    new_owner_cannot_leave = client.post(
        f"/api/v1/projects/{project['id']}/leave",
        headers=meera_headers,
    )
    assert new_owner_cannot_leave.status_code == 409

    member_leaves = client.post(
        f"/api/v1/projects/{project['id']}/leave",
        headers=second_auth_headers,
    )
    assert member_leaves.status_code == 403


def test_paused_and_closed_project_restrictions(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    project = create_project(client, auth_headers)
    join_and_accept(client, auth_headers, second_auth_headers, project["id"])
    member = current_user(client, second_auth_headers)
    task = create_task(
        client,
        auth_headers,
        project["id"],
        assigneeId=member["id"],
    )

    paused = client.patch(
        f"/api/v1/projects/{project['id']}",
        json={"status": "paused"},
        headers=auth_headers,
    )
    assert paused.status_code == 200

    paused_create = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        json=task_payload(title="Paused task"),
        headers=auth_headers,
    )
    assert paused_create.status_code == 409
    assert paused_create.json()["error"]["code"] == "PROJECT_PAUSED"

    member_status = client.patch(
        f"/api/v1/projects/{project['id']}/tasks/{task['id']}",
        json={"status": "in_progress"},
        headers=second_auth_headers,
    )
    assert member_status.status_code == 200

    owner_title = client.patch(
        f"/api/v1/projects/{project['id']}/tasks/{task['id']}",
        json={"title": "Paused rename"},
        headers=auth_headers,
    )
    assert owner_title.status_code == 409

    paused_milestone = client.post(
        f"/api/v1/projects/{project['id']}/milestones",
        json=milestone_payload(title="Paused milestone"),
        headers=auth_headers,
    )
    assert paused_milestone.status_code == 409

    reopened = client.patch(
        f"/api/v1/projects/{project['id']}",
        json={"status": "open"},
        headers=auth_headers,
    )
    assert reopened.status_code == 200

    reopened_task = create_task(
        client,
        auth_headers,
        project["id"],
        title="Reopened task",
    )
    assert reopened_task["id"]

    closed = client.patch(
        f"/api/v1/projects/{project['id']}",
        json={"status": "closed"},
        headers=auth_headers,
    )
    assert closed.status_code == 200

    closed_status = client.patch(
        f"/api/v1/projects/{project['id']}/tasks/{task['id']}",
        json={"status": "completed"},
        headers=second_auth_headers,
    )
    assert closed_status.status_code == 409
    assert closed_status.json()["error"]["code"] == "PROJECT_CLOSED"

    closed_create = client.post(
        f"/api/v1/projects/{project['id']}/tasks",
        json=task_payload(title="Closed task"),
        headers=auth_headers,
    )
    assert closed_create.status_code == 409

    assert (
        client.get(
            f"/api/v1/projects/{project['id']}/workspace",
            headers=second_auth_headers,
        ).status_code
        == 200
    )
