import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiClientError } from '@/services/api-client';
import {
  useCommunityComments,
  useCommunityPost,
} from '../hooks/useCommunityFeed';
import {
  useCreateComment,
  useDeleteComment,
  useDeletePost,
  useToggleBookmark,
  useToggleLike,
} from '../hooks/useCommunityMutations';
import type { CommunityComment } from '../types';
import {
  formatDateTime,
  formatRelativeTime,
  roleLabel,
  tagClass,
} from '../utils/format';
import { AuthorAvatar } from './AuthorAvatar';

interface PostDetailModalProps {
  postId: string;
  onClose: () => void;
  onToast: (message: string) => void;
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

export function PostDetailModal({
  postId,
  onClose,
  onToast,
}: PostDetailModalProps) {
  const postQuery = useCommunityPost(postId);
  const commentsQuery = useCommunityComments(postId);
  const likeMutation = useToggleLike();
  const bookmarkMutation = useToggleBookmark();
  const deletePostMutation = useDeletePost();
  const createCommentMutation = useCreateComment();
  const deleteCommentMutation = useDeleteComment();

  const [commentInput, setCommentInput] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const post = postQuery.data;
  const comments = commentsQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const totalComments = commentsQuery.data?.pages[0]?.total ?? 0;

  const handleLike = async () => {
    if (!post) return;
    try {
      await likeMutation.mutateAsync({ postId, liked: post.likedByMe });
    } catch (error) {
      onToast(errorMessage(error, 'Unable to update like.'));
    }
  };

  const handleBookmark = async () => {
    if (!post) return;
    try {
      await bookmarkMutation.mutateAsync({
        postId,
        bookmarked: post.bookmarkedByMe,
      });
    } catch (error) {
      onToast(errorMessage(error, 'Unable to update bookmark.'));
    }
  };

  const handleDeletePost = async () => {
    if (!post) return;
    try {
      await deletePostMutation.mutateAsync(post.id);
      onToast('Post deleted.');
      onClose();
    } catch (error) {
      onToast(errorMessage(error, 'Unable to delete this post.'));
    }
  };

  const handleCommentSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (createCommentMutation.isPending) return;

    const body = commentInput.trim();
    if (!body) {
      setCommentError('Write a comment before replying.');
      return;
    }
    if (body.length > 1000) {
      setCommentError('Comments must be 1,000 characters or fewer.');
      return;
    }

    setCommentError(null);
    try {
      await createCommentMutation.mutateAsync({ postId, body });
      setCommentInput('');
      onToast('Comment posted.');
    } catch (error) {
      setCommentError(errorMessage(error, 'Unable to post your comment.'));
    }
  };

  const handleDeleteComment = async (comment: CommunityComment) => {
    try {
      await deleteCommentMutation.mutateAsync({
        postId,
        commentId: comment.id,
      });
      onToast('Comment deleted.');
    } catch (error) {
      onToast(errorMessage(error, 'Unable to delete this comment.'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-detail-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-2xl bg-light-surface border border-border p-6 flex flex-col gap-4 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          {post ? (
            <span
              className={`font-label-sm rounded-full px-2.5 py-0.5 ${tagClass(post.tag)}`}
            >
              {post.tag}
            </span>
          ) : (
            <span className="h-5 w-20 rounded-full bg-light-surface-subtle" />
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full border border-border inline-flex items-center justify-center"
            aria-label="Close post"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {postQuery.isPending && (
          <div className="flex flex-col gap-3 animate-pulse" aria-hidden="true">
            <div className="h-5 w-3/4 rounded-full bg-light-surface-subtle" />
            <div className="h-3 w-full rounded-full bg-light-surface-subtle" />
            <div className="h-3 w-5/6 rounded-full bg-light-surface-subtle" />
            <div className="h-3 w-2/3 rounded-full bg-light-surface-subtle" />
          </div>
        )}

        {postQuery.isError && (
          <div className="rounded-xl border border-dashed border-border bg-light-surface-subtle p-6 text-center">
            <p className="font-title-md text-primary-text">
              We couldn't load this post.
            </p>
            <p className="mt-1 font-body-sm text-secondary-text">
              {errorMessage(postQuery.error, 'Please try again.')}
            </p>
            <button
              type="button"
              onClick={() => postQuery.refetch()}
              className="mt-3 rounded-full border border-border bg-light-surface px-4 py-1.5 font-body-sm text-primary-text"
            >
              Retry
            </button>
          </div>
        )}

        {post && (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <AuthorAvatar author={post.author} />
                <div className="min-w-0">
                  <p className="font-title-md text-primary-text truncate">
                    {post.author.fullName}
                  </p>
                  <p
                    className="font-label-sm text-secondary-text truncate"
                    title={formatDateTime(post.createdAt)}
                  >
                    {roleLabel(post.author.role)} •{' '}
                    {formatRelativeTime(post.createdAt)}
                  </p>
                </div>
              </div>
              {post.canDelete &&
                (confirmingDelete ? (
                  <span className="inline-flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleDeletePost}
                      disabled={deletePostMutation.isPending}
                      className="rounded-full bg-error px-3 py-1 font-label-sm font-semibold text-white disabled:opacity-60"
                    >
                      {deletePostMutation.isPending ? 'Deleting…' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(false)}
                      className="rounded-full border border-border px-3 py-1 font-label-sm text-primary-text"
                    >
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    className="shrink-0 inline-flex items-center gap-1 font-label-sm text-secondary-text hover:text-error"
                  >
                    <span
                      className="material-symbols-outlined text-[16px]"
                      aria-hidden="true"
                    >
                      delete
                    </span>
                    Delete
                  </button>
                ))}
            </div>

            <h2 id="post-detail-title" className="font-headline-md text-primary-text">
              {post.title}
            </h2>
            <p className="font-body-md text-primary-text whitespace-pre-wrap">
              {post.body}
            </p>
            {post.codeSnippet && (
              <div className="rounded-xl bg-dark-card text-white p-3.5 overflow-x-auto">
                <pre className="font-code text-xs">
                  <code>{post.codeSnippet}</code>
                </pre>
              </div>
            )}

            <div className="flex items-center gap-4 border-y border-border py-2">
              <button
                type="button"
                onClick={handleLike}
                disabled={likeMutation.isPending}
                aria-pressed={post.likedByMe}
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
              <span className="inline-flex items-center gap-1.5 font-label-sm text-primary-text tabular-nums">
                <span
                  className="material-symbols-outlined text-[16px]"
                  aria-hidden="true"
                >
                  chat_bubble
                </span>
                {post.commentCount}{' '}
                {post.commentCount === 1 ? 'comment' : 'comments'}
              </span>
              <button
                type="button"
                onClick={handleBookmark}
                disabled={bookmarkMutation.isPending}
                aria-pressed={post.bookmarkedByMe}
                className={`ml-auto inline-flex items-center gap-1.5 font-label-sm disabled:opacity-60 ${
                  post.bookmarkedByMe
                    ? 'text-primary-text font-semibold'
                    : 'text-secondary-text hover:text-primary-text'
                }`}
              >
                <span
                  className="material-symbols-outlined text-[17px]"
                  style={
                    post.bookmarkedByMe
                      ? { fontVariationSettings: "'FILL' 1" }
                      : undefined
                  }
                  aria-hidden="true"
                >
                  bookmark
                </span>
                {post.bookmarkedByMe ? 'Saved' : 'Save'}
              </button>
            </div>

            <div className="flex flex-col gap-2.5">
              <h3 className="font-title-md text-primary-text">
                Comments ({totalComments})
              </h3>

              {commentsQuery.isPending && (
                <div className="flex flex-col gap-2 animate-pulse" aria-hidden="true">
                  <div className="h-14 rounded-xl bg-light-surface-subtle" />
                  <div className="h-14 rounded-xl bg-light-surface-subtle" />
                </div>
              )}

              {commentsQuery.isError && (
                <div className="rounded-xl border border-dashed border-border p-4 text-center">
                  <p className="font-body-sm text-secondary-text">
                    Couldn't load comments.
                  </p>
                  <button
                    type="button"
                    onClick={() => commentsQuery.refetch()}
                    className="mt-2 rounded-full border border-border px-4 py-1.5 font-body-sm text-primary-text"
                  >
                    Retry
                  </button>
                </div>
              )}

              {!commentsQuery.isPending &&
                !commentsQuery.isError &&
                comments.length === 0 && (
                  <p className="rounded-xl bg-light-surface-subtle p-3 font-body-sm text-secondary-text">
                    No comments yet. Start the conversation.
                  </p>
                )}

              {comments.map((comment) => {
                const pending =
                  deleteCommentMutation.isPending &&
                  deleteCommentMutation.variables?.commentId === comment.id;
                return (
                  <div
                    key={comment.id}
                    className="rounded-xl bg-light-surface-subtle p-3 flex gap-2.5"
                  >
                    <AuthorAvatar
                      author={comment.author}
                      className="h-7 w-7 text-[11px]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-label-sm text-primary-text font-semibold">
                          {comment.author.fullName}{' '}
                          <span className="font-normal text-secondary-text">
                            • {formatRelativeTime(comment.createdAt)}
                          </span>
                        </p>
                        {comment.canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(comment)}
                            disabled={pending}
                            className="shrink-0 font-label-sm text-secondary-text hover:text-error disabled:opacity-60"
                          >
                            {pending ? 'Deleting…' : 'Delete'}
                          </button>
                        )}
                      </div>
                      <p className="font-body-sm text-primary-text mt-0.5 whitespace-pre-wrap break-words">
                        {comment.body}
                      </p>
                    </div>
                  </div>
                );
              })}

              {commentsQuery.hasNextPage && (
                <button
                  type="button"
                  onClick={() => commentsQuery.fetchNextPage()}
                  disabled={commentsQuery.isFetchingNextPage}
                  className="self-center rounded-full border border-border px-4 py-1.5 font-body-sm text-primary-text disabled:opacity-60"
                >
                  {commentsQuery.isFetchingNextPage
                    ? 'Loading…'
                    : 'Load more comments'}
                </button>
              )}

              <form onSubmit={handleCommentSubmit} className="flex flex-col gap-1.5 pt-1">
                <div className="flex gap-2">
                  <label className="flex-1">
                    <span className="sr-only">Write a comment</span>
                    <input
                      type="text"
                      value={commentInput}
                      maxLength={1000}
                      onChange={(event) => setCommentInput(event.target.value)}
                      placeholder="Write a peer comment..."
                      className="w-full rounded-full bg-light-surface-subtle border border-border px-4 py-1.5 font-body-sm text-primary-text focus:outline-none focus:ring-2 focus:ring-lavender"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={createCommentMutation.isPending}
                    className="rounded-full bg-dark-card text-white px-4 py-1.5 font-body-sm disabled:opacity-60"
                  >
                    {createCommentMutation.isPending ? 'Replying…' : 'Reply'}
                  </button>
                </div>
                {commentError && (
                  <p role="alert" className="font-label-sm text-error">
                    {commentError}
                  </p>
                )}
              </form>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
