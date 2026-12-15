"""Business logic service for the Community feed."""

from uuid import UUID

from fastapi import status
from sqlalchemy.orm import Session

from app.common.schemas import ModuleStatusResponse
from app.core.exceptions import AppException
from app.modules.community.models import CommunityComment, CommunityPost
from app.modules.community.repository import CommunityRepository, PostStats
from app.modules.community.schemas import (
    AuthorSummary,
    BookmarkStateResponse,
    CommentSummary,
    CreateCommentRequest,
    CreatePostRequest,
    LikeStateResponse,
    Page,
    PostSummary,
)
from app.modules.users.models import User


class CommunityService:
    """Coordinates feed reads, authoring, reactions, and ownership rules."""

    def __init__(self, db: Session) -> None:
        self.repository = CommunityRepository(db)

    def get_status(self) -> ModuleStatusResponse:
        return ModuleStatusResponse(
            module="community",
            status="foundation_ready",
            responsibility="Posts, comments, reactions, project opportunities, join requests, showcases.",
        )

    # Posts -----------------------------------------------------------------

    def list_feed(
        self,
        *,
        current_user: User,
        page: int,
        page_size: int,
        tag: str | None,
    ) -> Page[PostSummary]:
        posts, total = self.repository.list_posts(
            page=page,
            page_size=page_size,
            tag=tag,
        )
        return self._build_page(posts, total, page, page_size, current_user)

    def list_my_posts(
        self,
        *,
        current_user: User,
        page: int,
        page_size: int,
        tag: str | None,
    ) -> Page[PostSummary]:
        posts, total = self.repository.list_posts(
            page=page,
            page_size=page_size,
            tag=tag,
            author_id=current_user.id,
        )
        return self._build_page(posts, total, page, page_size, current_user)

    def list_bookmarks(
        self,
        *,
        current_user: User,
        page: int,
        page_size: int,
        tag: str | None,
    ) -> Page[PostSummary]:
        posts, total = self.repository.list_posts(
            page=page,
            page_size=page_size,
            tag=tag,
            bookmarked_by=current_user.id,
        )
        return self._build_page(posts, total, page, page_size, current_user)

    def get_post(self, *, post_id: UUID, current_user: User) -> PostSummary:
        post = self._require_post(post_id)
        stats = self.repository.get_single_post_stats(post.id, current_user.id)
        return self._to_summary(post, stats, current_user)

    def create_post(
        self,
        *,
        payload: CreatePostRequest,
        current_user: User,
    ) -> PostSummary:
        post = self.repository.create_post(
            author_id=current_user.id,
            title=payload.title,
            body=payload.body,
            tag=payload.tag,
            code_snippet=payload.code_snippet,
        )
        post = self._require_post(post.id)
        stats = self.repository.get_single_post_stats(post.id, current_user.id)
        return self._to_summary(post, stats, current_user)

    def delete_post(self, *, post_id: UUID, current_user: User) -> None:
        post = self._require_post(post_id)
        if post.author_id != current_user.id:
            raise AppException(
                code="FORBIDDEN",
                message="You can only delete your own posts.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        self.repository.delete_post(post)

    # Likes -----------------------------------------------------------------

    def like_post(self, *, post_id: UUID, current_user: User) -> LikeStateResponse:
        self._require_post(post_id)
        self.repository.add_like(post_id, current_user.id)
        return LikeStateResponse(
            liked=True,
            like_count=self.repository.count_likes(post_id),
        )

    def unlike_post(self, *, post_id: UUID, current_user: User) -> LikeStateResponse:
        self._require_post(post_id)
        self.repository.remove_like(post_id, current_user.id)
        return LikeStateResponse(
            liked=False,
            like_count=self.repository.count_likes(post_id),
        )

    # Bookmarks -------------------------------------------------------------

    def bookmark_post(
        self,
        *,
        post_id: UUID,
        current_user: User,
    ) -> BookmarkStateResponse:
        self._require_post(post_id)
        self.repository.add_bookmark(post_id, current_user.id)
        return BookmarkStateResponse(bookmarked=True)

    def unbookmark_post(
        self,
        *,
        post_id: UUID,
        current_user: User,
    ) -> BookmarkStateResponse:
        self._require_post(post_id)
        self.repository.remove_bookmark(post_id, current_user.id)
        return BookmarkStateResponse(bookmarked=False)

    # Comments --------------------------------------------------------------

    def list_comments(
        self,
        *,
        post_id: UUID,
        current_user: User,
        page: int,
        page_size: int,
    ) -> Page[CommentSummary]:
        self._require_post(post_id)
        comments, total = self.repository.list_comments(
            post_id=post_id,
            page=page,
            page_size=page_size,
        )
        return Page[CommentSummary](
            items=[self._to_comment_summary(comment, current_user) for comment in comments],
            page=page,
            page_size=page_size,
            total=total,
            has_next=page * page_size < total,
        )

    def create_comment(
        self,
        *,
        post_id: UUID,
        payload: CreateCommentRequest,
        current_user: User,
    ) -> CommentSummary:
        self._require_post(post_id)
        comment = self.repository.create_comment(
            post_id=post_id,
            author_id=current_user.id,
            body=payload.body,
        )
        comment = self.repository.get_comment(comment.id)
        if comment is None:
            raise AppException(
                code="COMMENT_NOT_FOUND",
                message="Comment not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return self._to_comment_summary(comment, current_user)

    def delete_comment(self, *, comment_id: UUID, current_user: User) -> None:
        comment = self.repository.get_comment(comment_id)
        if comment is None:
            raise AppException(
                code="COMMENT_NOT_FOUND",
                message="Comment not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if comment.author_id != current_user.id:
            raise AppException(
                code="FORBIDDEN",
                message="You can only delete your own comments.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        self.repository.delete_comment(comment)

    # Helpers ---------------------------------------------------------------

    def _require_post(self, post_id: UUID) -> CommunityPost:
        post = self.repository.get_post(post_id)
        if post is None:
            raise AppException(
                code="POST_NOT_FOUND",
                message="Community post not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return post

    def _build_page(
        self,
        posts: list[CommunityPost],
        total: int,
        page: int,
        page_size: int,
        current_user: User,
    ) -> Page[PostSummary]:
        stats = self.repository.get_post_stats(
            [post.id for post in posts],
            current_user.id,
        )
        return Page[PostSummary](
            items=[
                self._to_summary(post, stats[post.id], current_user)
                for post in posts
            ],
            page=page,
            page_size=page_size,
            total=total,
            has_next=page * page_size < total,
        )

    @staticmethod
    def _to_summary(
        post: CommunityPost,
        stats: PostStats,
        current_user: User,
    ) -> PostSummary:
        return PostSummary(
            id=post.id,
            title=post.title,
            body=post.body,
            code_snippet=post.code_snippet,
            tag=post.tag,
            author=AuthorSummary.model_validate(post.author),
            created_at=post.created_at,
            updated_at=post.updated_at,
            like_count=stats.like_count,
            comment_count=stats.comment_count,
            liked_by_me=stats.liked_by_me,
            bookmarked_by_me=stats.bookmarked_by_me,
            can_delete=post.author_id == current_user.id,
        )

    @staticmethod
    def _to_comment_summary(
        comment: CommunityComment,
        current_user: User,
    ) -> CommentSummary:
        return CommentSummary(
            id=comment.id,
            post_id=comment.post_id,
            body=comment.body,
            author=AuthorSummary.model_validate(comment.author),
            created_at=comment.created_at,
            can_delete=comment.author_id == current_user.id,
        )
