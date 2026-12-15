import { useState } from 'react';
import type { CommunityPost } from '../types';
import { formatRelativeTime, roleLabel, tagClass } from '../utils/format';
import { AuthorAvatar } from './AuthorAvatar';

interface PostCardProps {
  post: CommunityPost;
  onOpen: (postId: string) => void;
  onLike: (post: CommunityPost) => void;
  onBookmark: (post: CommunityPost) => void;
  onDelete: (post: CommunityPost) => void;
  likePending: boolean;
  bookmarkPending: boolean;
  deletePending: boolean;
}

export function PostCard({
  post,
  onOpen,
  onLike,
  onBookmark,
  onDelete,
  likePending,
  bookmarkPending,
  deletePending,
}: PostCardProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  return (
    <article className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-3">
      <header className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <AuthorAvatar author={post.author} />
          <div className="min-w-0">
            <p className="font-title-md text-primary-text truncate">
              {post.author.fullName}
            </p>
            <p className="font-label-sm text-secondary-text truncate">
              {roleLabel(post.author.role)} • {formatRelativeTime(post.createdAt)}
            </p>
          </div>
        </div>
        <span
          className={`font-label-sm shrink-0 rounded-full px-2.5 py-0.5 ${tagClass(post.tag)}`}
        >
          {post.tag}
        </span>
      </header>

      <button
        type="button"
        onClick={() => onOpen(post.id)}
        className="text-left"
      >
        <h2 className="font-headline-md text-primary-text hover:underline">
          {post.title}
        </h2>
      </button>

      <p className="font-body-md text-primary-text text-pretty whitespace-pre-wrap line-clamp-5">
        {post.body}
      </p>

      {post.codeSnippet && (
        <div className="rounded-xl bg-dark-card text-white p-3.5 overflow-x-auto">
          <pre className="font-code text-xs">
            <code>{post.codeSnippet}</code>
          </pre>
        </div>
      )}

      <footer className="flex items-center justify-between gap-2 border-t border-border pt-2">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => onLike(post)}
            disabled={likePending}
            aria-pressed={post.likedByMe}
            aria-label={post.likedByMe ? 'Unlike post' : 'Like post'}
            className={`inline-flex items-center gap-1.5 font-label-sm hover:underline tabular-nums disabled:opacity-60 ${
              post.likedByMe
                ? 'text-[#DC2626] font-semibold'
                : 'text-primary-text'
            }`}
          >
            <span
              className="material-symbols-outlined text-[16px]"
              style={
                post.likedByMe
                  ? { fontVariationSettings: "'FILL' 1" }
                  : undefined
              }
              aria-hidden="true"
            >
              favorite
            </span>
            {post.likeCount} {post.likeCount === 1 ? 'like' : 'likes'}
          </button>

          <button
            type="button"
            onClick={() => onOpen(post.id)}
            className="inline-flex items-center gap-1.5 font-label-sm text-primary-text hover:underline tabular-nums"
          >
            <span
              className="material-symbols-outlined text-[16px]"
              aria-hidden="true"
            >
              chat_bubble
            </span>
            {post.commentCount} {post.commentCount === 1 ? 'comment' : 'comments'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {post.canDelete &&
            (confirmingDelete ? (
              <span className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmingDelete(false);
                    onDelete(post);
                  }}
                  disabled={deletePending}
                  className="rounded-full bg-error px-2.5 py-1 font-label-sm font-semibold text-white disabled:opacity-60"
                >
                  {deletePending ? 'Deleting…' : 'Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="rounded-full border border-border px-2.5 py-1 font-label-sm text-primary-text"
                >
                  Cancel
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                aria-label="Delete post"
                className="text-secondary-text hover:text-error"
              >
                <span
                  className="material-symbols-outlined text-[17px]"
                  aria-hidden="true"
                >
                  delete
                </span>
              </button>
            ))}

          <button
            type="button"
            onClick={() => onBookmark(post)}
            disabled={bookmarkPending}
            aria-pressed={post.bookmarkedByMe}
            aria-label={post.bookmarkedByMe ? 'Remove bookmark' : 'Bookmark post'}
            className={`disabled:opacity-60 ${
              post.bookmarkedByMe
                ? 'text-primary-text'
                : 'text-secondary-text hover:text-primary-text'
            }`}
          >
            <span
              className="material-symbols-outlined text-[18px]"
              style={
                post.bookmarkedByMe
                  ? { fontVariationSettings: "'FILL' 1" }
                  : undefined
              }
              aria-hidden="true"
            >
              bookmark
            </span>
          </button>
        </div>
      </footer>
    </article>
  );
}
