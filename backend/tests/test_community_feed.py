"""Community feed endpoint tests."""

from uuid import UUID

from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session


def create_post(
    client: TestClient,
    headers: dict[str, str],
    *,
    title: str = "Shipped a feature",
    body: str = "This is a real community post.",
    tag: str = "Show & Tell",
    code_snippet: str | None = None,
) -> dict:
    payload = {"title": title, "body": body, "tag": tag}
    if code_snippet is not None:
        payload["codeSnippet"] = code_snippet
    response = client.post("/api/v1/community/posts", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def test_community_requires_authentication(client: TestClient) -> None:
    assert client.get("/api/v1/community/posts").status_code == 401
    assert (
        client.post(
            "/api/v1/community/posts",
            json={"title": "No auth", "body": "Blocked", "tag": "Show & Tell"},
        ).status_code
        == 401
    )


def test_create_and_get_post(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    post = create_post(client, auth_headers, code_snippet="print('hello')")

    assert post["title"] == "Shipped a feature"
    assert post["author"]["fullName"] == "Arjun Menon"
    assert post["author"]["role"] == "student"
    assert post["likeCount"] == 0
    assert post["commentCount"] == 0
    assert post["likedByMe"] is False
    assert post["bookmarkedByMe"] is False
    assert post["canDelete"] is True
    assert post["codeSnippet"] == "print('hello')"
    assert "createdAt" in post

    detail = client.get(
        f"/api/v1/community/posts/{post['id']}",
        headers=auth_headers,
    )
    assert detail.status_code == 200
    assert detail.json()["id"] == post["id"]


def test_create_post_validation(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    invalid_payloads = [
        {"title": "  ", "body": "Body", "tag": "Show & Tell"},
        {"title": "Title", "body": "   ", "tag": "Show & Tell"},
        {"title": "Title", "body": "Body", "tag": "Not a tag"},
        {"title": "Title", "body": "Body", "tag": "Show & Tell", "authorId": "spoofed"},
        {"title": "Title", "body": "Body", "tag": "Show & Tell", "userId": "spoofed"},
    ]
    for payload in invalid_payloads:
        response = client.post(
            "/api/v1/community/posts",
            json=payload,
            headers=auth_headers,
        )
        assert response.status_code == 422, payload


def test_feed_pagination(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    create_post(client, auth_headers, title="First post")
    create_post(client, auth_headers, title="Second post")
    create_post(client, auth_headers, title="Third post")

    first_page = client.get(
        "/api/v1/community/posts?page=1&pageSize=2",
        headers=auth_headers,
    )
    assert first_page.status_code == 200
    payload = first_page.json()
    assert payload["total"] == 3
    assert len(payload["items"]) == 2
    assert payload["pageSize"] == 2
    assert payload["hasNext"] is True
    assert payload["items"][0]["title"] == "Third post"

    second_page = client.get(
        "/api/v1/community/posts?page=2&pageSize=2",
        headers=auth_headers,
    )
    assert second_page.status_code == 200
    second_payload = second_page.json()
    assert len(second_payload["items"]) == 1
    assert second_payload["hasNext"] is False


def test_tag_filter(client: TestClient, auth_headers: dict[str, str]) -> None:
    create_post(client, auth_headers, title="React post", tag="React")
    create_post(client, auth_headers, title="Career post", tag="Career Tips")

    response = client.get(
        "/api/v1/community/posts?tag=React",
        headers=auth_headers,
    )
    assert response.status_code == 200
    items = response.json()["items"]
    assert len(items) == 1
    assert items[0]["tag"] == "React"

    invalid = client.get(
        "/api/v1/community/posts?tag=NotATag",
        headers=auth_headers,
    )
    assert invalid.status_code == 422


def test_my_posts_are_scoped_to_current_user(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    create_post(client, auth_headers, title="Arjun one")
    create_post(client, auth_headers, title="Arjun two")
    create_post(client, second_auth_headers, title="Diya one")

    response = client.get("/api/v1/community/me/posts", headers=auth_headers)
    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] == 2
    assert {item["author"]["fullName"] for item in payload["items"]} == {"Arjun Menon"}


def test_like_is_idempotent_and_scoped(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    post = create_post(client, second_auth_headers, title="Diya post")
    post_id = post["id"]

    first_like = client.post(
        f"/api/v1/community/posts/{post_id}/like",
        headers=auth_headers,
    )
    assert first_like.status_code == 200
    assert first_like.json() == {"liked": True, "likeCount": 1}

    duplicate_like = client.post(
        f"/api/v1/community/posts/{post_id}/like",
        headers=auth_headers,
    )
    assert duplicate_like.json() == {"liked": True, "likeCount": 1}

    arjun_feed = client.get("/api/v1/community/posts", headers=auth_headers).json()
    diya_feed = client.get("/api/v1/community/posts", headers=second_auth_headers).json()
    assert arjun_feed["items"][0]["likedByMe"] is True
    assert diya_feed["items"][0]["likedByMe"] is False

    unlike = client.delete(
        f"/api/v1/community/posts/{post_id}/like",
        headers=auth_headers,
    )
    assert unlike.json() == {"liked": False, "likeCount": 0}
    duplicate_unlike = client.delete(
        f"/api/v1/community/posts/{post_id}/like",
        headers=auth_headers,
    )
    assert duplicate_unlike.json() == {"liked": False, "likeCount": 0}


def test_bookmarks_are_idempotent_and_listed_for_current_user(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    post = create_post(client, second_auth_headers, title="Bookmark me")

    first = client.post(
        f"/api/v1/community/posts/{post['id']}/bookmark",
        headers=auth_headers,
    )
    assert first.json() == {"bookmarked": True}
    duplicate = client.post(
        f"/api/v1/community/posts/{post['id']}/bookmark",
        headers=auth_headers,
    )
    assert duplicate.json() == {"bookmarked": True}

    bookmarks = client.get("/api/v1/community/bookmarks", headers=auth_headers)
    assert bookmarks.status_code == 200
    assert bookmarks.json()["total"] == 1
    assert bookmarks.json()["items"][0]["id"] == post["id"]

    other_bookmarks = client.get(
        "/api/v1/community/bookmarks",
        headers=second_auth_headers,
    )
    assert other_bookmarks.json()["total"] == 0

    removed = client.delete(
        f"/api/v1/community/posts/{post['id']}/bookmark",
        headers=auth_headers,
    )
    assert removed.json() == {"bookmarked": False}
    duplicate_remove = client.delete(
        f"/api/v1/community/posts/{post['id']}/bookmark",
        headers=auth_headers,
    )
    assert duplicate_remove.json() == {"bookmarked": False}


def test_comments_create_list_and_update_count(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    post = create_post(client, second_auth_headers, title="Comment here")

    first = client.post(
        f"/api/v1/community/posts/{post['id']}/comments",
        json={"body": "  Great work!  "},
        headers=auth_headers,
    )
    assert first.status_code == 201, first.text
    assert first.json()["body"] == "Great work!"
    assert first.json()["author"]["fullName"] == "Arjun Menon"
    assert first.json()["canDelete"] is True

    second = client.post(
        f"/api/v1/community/posts/{post['id']}/comments",
        json={"body": "Thanks!"},
        headers=second_auth_headers,
    )
    assert second.status_code == 201

    listing = client.get(
        f"/api/v1/community/posts/{post['id']}/comments?pageSize=1",
        headers=auth_headers,
    )
    assert listing.status_code == 200
    payload = listing.json()
    assert payload["total"] == 2
    assert len(payload["items"]) == 1
    assert payload["hasNext"] is True
    assert payload["items"][0]["body"] == "Great work!"

    detail = client.get(
        f"/api/v1/community/posts/{post['id']}",
        headers=auth_headers,
    )
    assert detail.json()["commentCount"] == 2


def test_comment_validation_and_missing_post(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    post = create_post(client, auth_headers)
    blank = client.post(
        f"/api/v1/community/posts/{post['id']}/comments",
        json={"body": "   "},
        headers=auth_headers,
    )
    assert blank.status_code == 422

    extra = client.post(
        f"/api/v1/community/posts/{post['id']}/comments",
        json={"body": "Hi", "authorId": "spoofed"},
        headers=auth_headers,
    )
    assert extra.status_code == 422

    missing = client.post(
        "/api/v1/community/posts/00000000-0000-0000-0000-000000000001/comments",
        json={"body": "Hi"},
        headers=auth_headers,
    )
    assert missing.status_code == 404


def test_comment_delete_ownership(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
) -> None:
    post = create_post(client, second_auth_headers, title="Ownership test")
    comment = client.post(
        f"/api/v1/community/posts/{post['id']}/comments",
        json={"body": "Arjun's comment"},
        headers=auth_headers,
    ).json()

    forbidden = client.delete(
        f"/api/v1/community/comments/{comment['id']}",
        headers=second_auth_headers,
    )
    assert forbidden.status_code == 403

    deleted = client.delete(
        f"/api/v1/community/comments/{comment['id']}",
        headers=auth_headers,
    )
    assert deleted.status_code == 204

    comments = client.get(
        f"/api/v1/community/posts/{post['id']}/comments",
        headers=second_auth_headers,
    )
    assert comments.json()["total"] == 0


def test_post_delete_ownership_and_cascade(
    client: TestClient,
    auth_headers: dict[str, str],
    second_auth_headers: dict[str, str],
    db_session: Session,
) -> None:
    post = create_post(client, second_auth_headers, title="Delete me")
    post_id = post["id"]

    client.post(f"/api/v1/community/posts/{post_id}/like", headers=auth_headers)
    client.post(f"/api/v1/community/posts/{post_id}/bookmark", headers=auth_headers)
    client.post(
        f"/api/v1/community/posts/{post_id}/comments",
        json={"body": "Will be deleted"},
        headers=auth_headers,
    )

    forbidden = client.delete(
        f"/api/v1/community/posts/{post_id}",
        headers=auth_headers,
    )
    assert forbidden.status_code == 403

    deleted = client.delete(
        f"/api/v1/community/posts/{post_id}",
        headers=second_auth_headers,
    )
    assert deleted.status_code == 204
    assert (
        client.get(f"/api/v1/community/posts/{post_id}", headers=auth_headers).status_code
        == 404
    )

    for table in ("community_posts", "community_comments", "community_likes", "community_bookmarks"):
        column = "id" if table == "community_posts" else "post_id"
        count = db_session.execute(
            text(f"SELECT COUNT(*) FROM {table} WHERE {column} = :post_id"),
            {"post_id": UUID(post_id)},
        ).scalar_one()
        assert count == 0, table


def test_missing_posts_return_404(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    missing_id = "00000000-0000-0000-0000-000000000002"
    assert (
        client.get(f"/api/v1/community/posts/{missing_id}", headers=auth_headers).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/v1/community/posts/{missing_id}/like",
            headers=auth_headers,
        ).status_code
        == 404
    )
    assert (
        client.delete(
            f"/api/v1/community/posts/{missing_id}/bookmark",
            headers=auth_headers,
        ).status_code
        == 404
    )
