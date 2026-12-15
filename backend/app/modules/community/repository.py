"""Data access repository for the Community feed."""

from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.modules.community.models import (
    CommunityBookmark,
    CommunityComment,
    CommunityLike,
    CommunityPost,
)


@dataclass(frozen=True)
class PostStats:
    """Aggregated interaction state for a single post."""

    like_count: int
    comment_count: int
    liked_by_me: bool
    bookmarked_by_me: bool


class CommunityRepository:
    """Encapsulates database queries and transactions for Community."""

    def __init__(self, db: Session) -> None:
        self.db = db

    # Posts -----------------------------------------------------------------

    def get_post(self, post_id: UUID) -> CommunityPost | None:
        return self.db.scalar(
            select(CommunityPost)
            .options(joinedload(CommunityPost.author))
            .where(CommunityPost.id == post_id)
        )

    def list_posts(
        self,
        *,
        page: int,
        page_size: int,
        tag: str | None = None,
        author_id: UUID | None = None,
        bookmarked_by: UUID | None = None,
    ) -> tuple[list[CommunityPost], int]:
        filters = []
        if tag is not None:
            filters.append(CommunityPost.tag == tag)
        if author_id is not None:
            filters.append(CommunityPost.author_id == author_id)
        if bookmarked_by is not None:
            filters.append(
                CommunityPost.id.in_(
                    select(CommunityBookmark.post_id).where(
                        CommunityBookmark.user_id == bookmarked_by
                    )
                )
            )

        total = self.db.scalar(
            select(func.count(CommunityPost.id)).where(*filters)
        ) or 0

        posts = list(
            self.db.scalars(
                select(CommunityPost)
                .where(*filters)
                .options(joinedload(CommunityPost.author))
                .order_by(CommunityPost.created_at.desc(), CommunityPost.id.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        return posts, total

    def create_post(
        self,
        *,
        author_id: UUID,
        title: str,
        body: str,
        tag: str,
        code_snippet: str | None,
    ) -> CommunityPost:
        post = CommunityPost(
            author_id=author_id,
            title=title,
            body=body,
            tag=tag,
            code_snippet=code_snippet,
        )
        self.db.add(post)
        self.db.commit()
        self.db.refresh(post)
        return post

    def delete_post(self, post: CommunityPost) -> None:
        self.db.delete(post)
        self.db.commit()

    def get_post_stats(
        self,
        post_ids: list[UUID],
        viewer_id: UUID,
    ) -> dict[UUID, PostStats]:
        if not post_ids:
            return {}

        like_counts = dict(
            self.db.execute(
                select(CommunityLike.post_id, func.count(CommunityLike.user_id))
                .where(CommunityLike.post_id.in_(post_ids))
                .group_by(CommunityLike.post_id)
            ).all()
        )
        comment_counts = dict(
            self.db.execute(
                select(CommunityComment.post_id, func.count(CommunityComment.id))
                .where(CommunityComment.post_id.in_(post_ids))
                .group_by(CommunityComment.post_id)
            ).all()
        )
        liked_ids = set(
            self.db.scalars(
                select(CommunityLike.post_id).where(
                    CommunityLike.post_id.in_(post_ids),
                    CommunityLike.user_id == viewer_id,
                )
            ).all()
        )
        bookmarked_ids = set(
            self.db.scalars(
                select(CommunityBookmark.post_id).where(
                    CommunityBookmark.post_id.in_(post_ids),
                    CommunityBookmark.user_id == viewer_id,
                )
            ).all()
        )

        return {
            post_id: PostStats(
                like_count=int(like_counts.get(post_id, 0)),
                comment_count=int(comment_counts.get(post_id, 0)),
                liked_by_me=post_id in liked_ids,
                bookmarked_by_me=post_id in bookmarked_ids,
            )
            for post_id in post_ids
        }

    def get_single_post_stats(
        self,
        post_id: UUID,
        viewer_id: UUID,
    ) -> PostStats:
        return self.get_post_stats([post_id], viewer_id)[post_id]

    # Likes -----------------------------------------------------------------

    def add_like(self, post_id: UUID, user_id: UUID) -> None:
        existing = self.db.get(CommunityLike, (post_id, user_id))
        if existing is not None:
            return
        self.db.add(CommunityLike(post_id=post_id, user_id=user_id))
        try:
            self.db.commit()
        except IntegrityError:
            self.db.rollback()

    def remove_like(self, post_id: UUID, user_id: UUID) -> None:
        like = self.db.get(CommunityLike, (post_id, user_id))
        if like is not None:
            self.db.delete(like)
            self.db.commit()

    def count_likes(self, post_id: UUID) -> int:
        return int(
            self.db.scalar(
                select(func.count(CommunityLike.user_id)).where(
                    CommunityLike.post_id == post_id
                )
            )
            or 0
        )

    # Bookmarks -------------------------------------------------------------

    def add_bookmark(self, post_id: UUID, user_id: UUID) -> None:
        existing = self.db.get(CommunityBookmark, (post_id, user_id))
        if existing is not None:
            return
        self.db.add(CommunityBookmark(post_id=post_id, user_id=user_id))
        try:
            self.db.commit()
        except IntegrityError:
            self.db.rollback()

    def remove_bookmark(self, post_id: UUID, user_id: UUID) -> None:
        bookmark = self.db.get(CommunityBookmark, (post_id, user_id))
        if bookmark is not None:
            self.db.delete(bookmark)
            self.db.commit()

    def has_bookmark(self, post_id: UUID, user_id: UUID) -> bool:
        return self.db.get(CommunityBookmark, (post_id, user_id)) is not None

    # Comments --------------------------------------------------------------

    def list_comments(
        self,
        *,
        post_id: UUID,
        page: int,
        page_size: int,
    ) -> tuple[list[CommunityComment], int]:
        total = self.db.scalar(
            select(func.count(CommunityComment.id)).where(
                CommunityComment.post_id == post_id
            )
        ) or 0
        comments = list(
            self.db.scalars(
                select(CommunityComment)
                .where(CommunityComment.post_id == post_id)
                .options(joinedload(CommunityComment.author))
                .order_by(
                    CommunityComment.created_at.asc(),
                    CommunityComment.id.asc(),
                )
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        return comments, total

    def get_comment(self, comment_id: UUID) -> CommunityComment | None:
        return self.db.scalar(
            select(CommunityComment)
            .options(joinedload(CommunityComment.author))
            .where(CommunityComment.id == comment_id)
        )

    def create_comment(
        self,
        *,
        post_id: UUID,
        author_id: UUID,
        body: str,
    ) -> CommunityComment:
        comment = CommunityComment(
            post_id=post_id,
            author_id=author_id,
            body=body,
        )
        self.db.add(comment)
        self.db.commit()
        self.db.refresh(comment)
        return comment

    def delete_comment(self, comment: CommunityComment) -> None:
        self.db.delete(comment)
        self.db.commit()
