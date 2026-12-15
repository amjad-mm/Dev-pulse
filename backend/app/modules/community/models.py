"""SQLAlchemy models for the Community feed."""

from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin
from app.modules.users.models import User


class CommunityPost(Base, TimestampMixin):
    """A community post authored by a DevPulse user."""

    __tablename__ = "community_posts"
    __table_args__ = (
        CheckConstraint("length(trim(title)) > 0", name="ck_community_posts_title_not_blank"),
        CheckConstraint("length(trim(body)) > 0", name="ck_community_posts_body_not_blank"),
        Index("ix_community_posts_created_at", "created_at"),
        Index("ix_community_posts_tag_created_at", "tag", "created_at"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid4,
    )
    author_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    code_snippet: Mapped[str | None] = mapped_column(Text, nullable=True)
    tag: Mapped[str] = mapped_column(String(40), nullable=False, index=True)

    author: Mapped[User] = relationship(lazy="joined")
    comments: Mapped[list["CommunityComment"]] = relationship(
        back_populates="post",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    likes: Mapped[list["CommunityLike"]] = relationship(
        back_populates="post",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    bookmarks: Mapped[list["CommunityBookmark"]] = relationship(
        back_populates="post",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class CommunityComment(Base, TimestampMixin):
    """A comment on a community post."""

    __tablename__ = "community_comments"
    __table_args__ = (
        CheckConstraint("length(trim(body)) > 0", name="ck_community_comments_body_not_blank"),
        Index("ix_community_comments_post_created_at", "post_id", "created_at"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid4,
    )
    post_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("community_posts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    author_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    body: Mapped[str] = mapped_column(Text, nullable=False)

    post: Mapped[CommunityPost] = relationship(back_populates="comments")
    author: Mapped[User] = relationship(lazy="joined")


class CommunityLike(Base):
    """A unique like from a user on a post."""

    __tablename__ = "community_likes"
    __table_args__ = (Index("ix_community_likes_user_id", "user_id"),)

    post_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("community_posts.id", ondelete="CASCADE"),
        primary_key=True,
    )
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    post: Mapped[CommunityPost] = relationship(back_populates="likes")
    user: Mapped[User] = relationship(lazy="joined")


class CommunityBookmark(Base):
    """A unique bookmark from a user on a post."""

    __tablename__ = "community_bookmarks"
    __table_args__ = (Index("ix_community_bookmarks_user_id", "user_id"),)

    post_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("community_posts.id", ondelete="CASCADE"),
        primary_key=True,
    )
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    post: Mapped[CommunityPost] = relationship(back_populates="bookmarks")
    user: Mapped[User] = relationship(lazy="joined")
