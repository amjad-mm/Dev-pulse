"""API routes for the Community feed."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.core.dependencies import get_current_user, get_db
from app.modules.community.schemas import (
    BookmarkStateResponse,
    CommentSummary,
    CommunityTag,
    CreateCommentRequest,
    CreatePostRequest,
    LikeStateResponse,
    Page,
    PostSummary,
)
from app.modules.community.service import CommunityService
from app.modules.users.models import User

router = APIRouter(prefix="/community", tags=["Community"])


@router.get("/status", response_model=ModuleStatusResponse)
def get_community_status(db: Session = Depends(get_db)) -> ModuleStatusResponse:
    """Return foundation status for the Community module."""
    return CommunityService(db).get_status()


@router.get("/posts", response_model=Page[PostSummary])
def list_posts(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, alias="pageSize", ge=1, le=50),
    tag: CommunityTag | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Page[PostSummary]:
    """Return the paginated community feed, newest first."""
    return CommunityService(db).list_feed(
        current_user=current_user,
        page=page,
        page_size=page_size,
        tag=tag,
    )


@router.post("/posts", response_model=PostSummary, status_code=status.HTTP_201_CREATED)
def create_post(
    payload: CreatePostRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PostSummary:
    """Create a post authored by the authenticated user."""
    return CommunityService(db).create_post(payload=payload, current_user=current_user)


@router.get("/me/posts", response_model=Page[PostSummary])
def list_my_posts(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, alias="pageSize", ge=1, le=50),
    tag: CommunityTag | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Page[PostSummary]:
    """Return only the authenticated user's posts."""
    return CommunityService(db).list_my_posts(
        current_user=current_user,
        page=page,
        page_size=page_size,
        tag=tag,
    )


@router.get("/bookmarks", response_model=Page[PostSummary])
def list_bookmarks(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, alias="pageSize", ge=1, le=50),
    tag: CommunityTag | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Page[PostSummary]:
    """Return posts bookmarked by the authenticated user."""
    return CommunityService(db).list_bookmarks(
        current_user=current_user,
        page=page,
        page_size=page_size,
        tag=tag,
    )


@router.get("/posts/{post_id}", response_model=PostSummary)
def get_post(
    post_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PostSummary:
    """Return a single post."""
    return CommunityService(db).get_post(post_id=post_id, current_user=current_user)


@router.delete("/posts/{post_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_post(
    post_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Delete one of the authenticated user's posts."""
    CommunityService(db).delete_post(post_id=post_id, current_user=current_user)


@router.post("/posts/{post_id}/like", response_model=LikeStateResponse)
def like_post(
    post_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> LikeStateResponse:
    """Like a post. Duplicate likes are idempotent."""
    return CommunityService(db).like_post(post_id=post_id, current_user=current_user)


@router.delete("/posts/{post_id}/like", response_model=LikeStateResponse)
def unlike_post(
    post_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> LikeStateResponse:
    """Remove the authenticated user's like. Missing likes are idempotent."""
    return CommunityService(db).unlike_post(post_id=post_id, current_user=current_user)


@router.get("/posts/{post_id}/comments", response_model=Page[CommentSummary])
def list_comments(
    post_id: UUID,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, alias="pageSize", ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Page[CommentSummary]:
    """Return paginated comments for a post, oldest first."""
    return CommunityService(db).list_comments(
        post_id=post_id,
        current_user=current_user,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/posts/{post_id}/comments",
    response_model=CommentSummary,
    status_code=status.HTTP_201_CREATED,
)
def create_comment(
    post_id: UUID,
    payload: CreateCommentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CommentSummary:
    """Add a comment to a post as the authenticated user."""
    return CommunityService(db).create_comment(
        post_id=post_id,
        payload=payload,
        current_user=current_user,
    )


@router.delete("/comments/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_comment(
    comment_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Delete one of the authenticated user's comments."""
    CommunityService(db).delete_comment(
        comment_id=comment_id,
        current_user=current_user,
    )


@router.post("/posts/{post_id}/bookmark", response_model=BookmarkStateResponse)
def bookmark_post(
    post_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BookmarkStateResponse:
    """Bookmark a post. Duplicate bookmarks are idempotent."""
    return CommunityService(db).bookmark_post(
        post_id=post_id,
        current_user=current_user,
    )


@router.delete("/posts/{post_id}/bookmark", response_model=BookmarkStateResponse)
def unbookmark_post(
    post_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BookmarkStateResponse:
    """Remove a bookmark. Missing bookmarks are idempotent."""
    return CommunityService(db).unbookmark_post(
        post_id=post_id,
        current_user=current_user,
    )
