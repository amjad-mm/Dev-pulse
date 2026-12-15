"""Pydantic schemas for the Community feed."""

from datetime import datetime
from typing import Generic, Literal, TypeVar
from uuid import UUID

from pydantic import Field, field_validator

from app.common.schemas import APIModel, StrictRequestModel

CommunityTag = Literal["Show & Tell", "React", ".NET & SQL", "Career Tips"]

T = TypeVar("T")


class AuthorSummary(APIModel):
    """Public author information embedded in feed responses."""

    id: UUID
    full_name: str
    role: str
    avatar_url: str | None = None


class PostSummary(APIModel):
    """A feed post with computed interaction state."""

    id: UUID
    title: str
    body: str
    code_snippet: str | None = None
    tag: CommunityTag
    author: AuthorSummary
    created_at: datetime
    updated_at: datetime
    like_count: int
    comment_count: int
    liked_by_me: bool
    bookmarked_by_me: bool
    can_delete: bool


class CommentSummary(APIModel):
    """A comment with its author and ownership state."""

    id: UUID
    post_id: UUID
    body: str
    author: AuthorSummary
    created_at: datetime
    can_delete: bool


class Page(APIModel, Generic[T]):
    """Consistent paginated response envelope."""

    items: list[T]
    page: int
    page_size: int
    total: int
    has_next: bool


class CreatePostRequest(StrictRequestModel):
    """Validated payload for creating a community post."""

    title: str = Field(min_length=3, max_length=200)
    body: str = Field(min_length=1, max_length=5000)
    tag: CommunityTag
    code_snippet: str | None = Field(default=None, max_length=5000)

    @field_validator("title", "body")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("This field cannot be blank.")
        return normalized

    @field_validator("code_snippet")
    @classmethod
    def normalize_code_snippet(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class CreateCommentRequest(StrictRequestModel):
    """Validated payload for creating a comment."""

    body: str = Field(min_length=1, max_length=1000)

    @field_validator("body")
    @classmethod
    def strip_body(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Comment cannot be blank.")
        return normalized


class LikeStateResponse(APIModel):
    """Current like state after a like/unlike operation."""

    liked: bool
    like_count: int


class BookmarkStateResponse(APIModel):
    """Current bookmark state after a bookmark/remove operation."""

    bookmarked: bool
