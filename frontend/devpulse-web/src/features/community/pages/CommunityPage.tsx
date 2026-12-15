import { useState } from 'react';
import { useDevPulse } from "@/app/providers/DevPulseContext";
import { ApiClientError } from '@/services/api-client';
import { CommunitySidebar } from '../components/CommunitySidebar';
import { FeedSkeleton } from '../components/FeedSkeleton';
import { PostCard } from '../components/PostCard';
import { PostComposer } from '../components/PostComposer';
import { PostDetailModal } from '../components/PostDetailModal';
import { useCommunityFeed } from '../hooks/useCommunityFeed';
import {
  useCreatePost,
  useDeletePost,
  useToggleBookmark,
  useToggleLike,
} from '../hooks/useCommunityMutations';
import type { CommunityPost, CommunityTag, FeedView } from '../types';
import { MyProjectsView } from '../components/MyProjectsView';
import { ProjectOpportunitiesView } from '../components/ProjectOpportunitiesView';

const FEED_VIEWS: { id: FeedView; label: string }[] = [
  { id: 'all', label: 'All Posts' },
  { id: 'mine', label: 'My Posts' },
  { id: 'bookmarks', label: 'Bookmarks' },
];

const TAG_FILTERS: {
  label: string;
  value: CommunityTag | null;
  cls: string;
}[] = [
  {
    label: 'All',
    value: null,
    cls: 'bg-light-surface-subtle text-primary-text border border-border',
  },
  { label: 'React', value: 'React', cls: 'bg-pink text-on-pink' },
  {
    label: '.NET',
    value: '.NET & SQL',
    cls: 'bg-lavender text-on-lavender',
  },
  {
    label: 'Show & Tell',
    value: 'Show & Tell',
    cls: 'bg-mint text-on-mint',
  },
  {
    label: 'Career Tips',
    value: 'Career Tips',
    cls: 'bg-yellow text-on-yellow',
  },
];

function describeError(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

export const CommunityView: React.FC = () => {
  const { communityTab, setCommunityTab, pushToast } = useDevPulse();

  const [view, setView] = useState<FeedView>('all');
  const [tag, setTag] = useState<CommunityTag | null>(null);
  const [createPostOpen, setCreatePostOpen] = useState(false);
  const [activePostId, setActivePostId] = useState<string | null>(null);

  const feedQuery = useCommunityFeed(view, tag);
  const createPostMutation = useCreatePost();
  const deletePostMutation = useDeletePost();
  const likeMutation = useToggleLike();
  const bookmarkMutation = useToggleBookmark();

  const posts = feedQuery.data?.pages.flatMap((page) => page.items) ?? [];

  const handleCreatePost = async (input: {
    title: string;
    body: string;
    tag: CommunityTag;
    codeSnippet?: string;
  }) => {
    try {
      await createPostMutation.mutateAsync(input);
      pushToast('Post published to Community!');
      setCreatePostOpen(false);
      if (view !== 'all' || tag !== null) {
        setView('all');
        setTag(null);
      }
    } catch (error) {
      throw new Error(describeError(error, 'Unable to publish your post.'));
    }
  };

  const handleLike = async (post: CommunityPost) => {
    try {
      await likeMutation.mutateAsync({
        postId: post.id,
        liked: post.likedByMe,
      });
    } catch (error) {
      pushToast(describeError(error, 'Unable to update like.'));
    }
  };

  const handleBookmark = async (post: CommunityPost) => {
    try {
      await bookmarkMutation.mutateAsync({
        postId: post.id,
        bookmarked: post.bookmarkedByMe,
      });
      pushToast(post.bookmarkedByMe ? 'Bookmark removed.' : 'Post bookmarked.');
    } catch (error) {
      pushToast(describeError(error, 'Unable to update bookmark.'));
    }
  };

  const handleDeletePost = async (post: CommunityPost) => {
    try {
      await deletePostMutation.mutateAsync(post.id);
      pushToast('Post deleted.');
    } catch (error) {
      pushToast(describeError(error, 'Unable to delete this post.'));
    }
  };

  const renderEmptyState = () => {
    if (view === 'mine') {
      return (
        <div className="rounded-2xl border border-dashed border-border bg-light-surface p-8 text-center">
          <span
            className="material-symbols-outlined text-[26px] text-secondary-text"
            aria-hidden="true"
          >
            edit_square
          </span>
          <p className="mt-1 font-title-md text-primary-text">
            You haven't posted yet
          </p>
          <p className="mt-1 font-body-sm text-secondary-text">
            Share a build log, demo, or lesson with the community.
          </p>
          <button
            type="button"
            onClick={() => setCreatePostOpen(true)}
            className="mt-3 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white"
          >
            Create your first post
          </button>
        </div>
      );
    }

    if (view === 'bookmarks') {
      return (
        <div className="rounded-2xl border border-dashed border-border bg-light-surface p-8 text-center">
          <span
            className="material-symbols-outlined text-[26px] text-secondary-text"
            aria-hidden="true"
          >
            bookmark
          </span>
          <p className="mt-1 font-title-md text-primary-text">No bookmarks yet</p>
          <p className="mt-1 font-body-sm text-secondary-text">
            Save posts you want to revisit and they'll appear here.
          </p>
          <button
            type="button"
            onClick={() => setView('all')}
            className="mt-3 rounded-full border border-border px-4 py-1.5 font-body-sm text-primary-text"
          >
            Browse all posts
          </button>
        </div>
      );
    }

    if (tag) {
      return (
        <div className="rounded-2xl border border-dashed border-border bg-light-surface p-8 text-center">
          <p className="font-title-md text-primary-text">
            No posts for this tag yet
          </p>
          <button
            type="button"
            onClick={() => setTag(null)}
            className="mt-2 rounded-full border border-border px-4 py-1.5 font-body-sm text-primary-text"
          >
            Show All Posts
          </button>
        </div>
      );
    }

    return (
      <div className="rounded-2xl border border-dashed border-border bg-light-surface p-8 text-center">
        <span
          className="material-symbols-outlined text-[26px] text-secondary-text"
          aria-hidden="true"
        >
          forum
        </span>
        <p className="mt-1 font-title-md text-primary-text">
          Be the first to post
        </p>
        <p className="mt-1 font-body-sm text-secondary-text">
          The community feed is ready. Start the conversation.
        </p>
        <button
          type="button"
          onClick={() => setCreatePostOpen(true)}
          className="mt-3 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white"
        >
          Create Post
        </button>
      </div>
    );
  };

  return (
    <main className="flex-1 p-4 sm:p-6 flex flex-col gap-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline-lg text-primary-text">
            {communityTab === "opportunities"
              ? "Project Opportunities"
              : communityTab === "my-projects"
                ? "My Projects"
                : "Bridgeon Community"}
          </h1>
          <p className="font-body-sm text-secondary-text">
            {communityTab === "opportunities"
              ? "Discover student-led projects, pitch your own idea, and request to join a team."
              : communityTab === "my-projects"
                ? "Manage the projects you own, the teams you joined, and your join requests."
                : "Share build logs, show off demos, and team up with fellow developers."}
          </p>
        </div>

        {communityTab === "feed" && (
          <button
            type="button"
            onClick={() => setCreatePostOpen(true)}
            className="h-9 inline-flex items-center justify-center gap-1.5 rounded-full bg-dark-card text-white px-5 font-body-sm hover:bg-[#202124] shrink-0"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              edit_square
            </span>
            <span>Create Post</span>
          </button>
        )}
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <nav aria-label="Community sections" className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "feed", label: "Community Feed" },
              { id: "opportunities", label: "Project Opportunities" },
              { id: "my-projects", label: "My Projects" },
            ] as const
          ).map((tab) => {
            const active = communityTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setCommunityTab(tab.id)}
                className={`rounded-full px-4 py-1.5 font-label-sm transition-colors ${
                  active
                    ? "bg-dark-card text-white"
                    : "bg-light-surface text-secondary-text border border-border hover:text-primary-text"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {communityTab === "feed" && (
          <div className="flex flex-wrap items-center gap-1.5">
            {TAG_FILTERS.map((chip) => {
              const active = tag === chip.value;
              return (
                <button
                  key={chip.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTag(chip.value)}
                  className={`font-label-sm rounded-full px-3 py-1 transition-colors ${
                    active ? "bg-dark-card text-white" : chip.cls
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Tab 1: Community Feed */}
      {communityTab === "feed" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-8 flex flex-col gap-4">
            <div
              className="inline-flex w-fit items-center gap-1 rounded-full border border-border bg-light-surface p-1"
              role="tablist"
              aria-label="Feed view"
            >
              {FEED_VIEWS.map((feedView) => {
                const active = view === feedView.id;
                return (
                  <button
                    key={feedView.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setView(feedView.id)}
                    className={`rounded-full px-3.5 py-1 font-label-sm transition-colors ${
                      active
                        ? "bg-dark-card text-white"
                        : "text-secondary-text hover:text-primary-text"
                    }`}
                  >
                    {feedView.label}
                  </button>
                );
              })}
            </div>

            {feedQuery.isPending && <FeedSkeleton />}

            {feedQuery.isError && (
              <div className="rounded-2xl border border-dashed border-border bg-light-surface p-8 text-center">
                <span
                  className="material-symbols-outlined text-[26px] text-secondary-text"
                  aria-hidden="true"
                >
                  cloud_off
                </span>
                <p className="mt-1 font-title-md text-primary-text">
                  We couldn't load the community feed
                </p>
                <p className="mt-1 font-body-sm text-secondary-text">
                  {describeError(feedQuery.error, 'Check your connection and try again.')}
                </p>
                <button
                  type="button"
                  onClick={() => feedQuery.refetch()}
                  className="mt-3 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white"
                >
                  Retry
                </button>
              </div>
            )}

            {!feedQuery.isPending &&
              !feedQuery.isError &&
              posts.length === 0 &&
              renderEmptyState()}

            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onOpen={setActivePostId}
                onLike={handleLike}
                onBookmark={handleBookmark}
                onDelete={handleDeletePost}
                likePending={
                  likeMutation.isPending &&
                  likeMutation.variables?.postId === post.id
                }
                bookmarkPending={
                  bookmarkMutation.isPending &&
                  bookmarkMutation.variables?.postId === post.id
                }
                deletePending={
                  deletePostMutation.isPending &&
                  deletePostMutation.variables === post.id
                }
              />
            ))}

            {feedQuery.hasNextPage && (
              <button
                type="button"
                onClick={() => feedQuery.fetchNextPage()}
                disabled={feedQuery.isFetchingNextPage}
                className="mx-auto rounded-full border border-border bg-light-surface px-5 py-1.5 font-body-sm text-primary-text disabled:opacity-60"
              >
                {feedQuery.isFetchingNextPage ? 'Loading more…' : 'Load more posts'}
              </button>
            )}

            {!feedQuery.isPending &&
              !feedQuery.isError &&
              posts.length > 0 &&
              !feedQuery.hasNextPage && (
                <p className="text-center font-label-sm text-secondary-text">
                  You're all caught up.
                </p>
              )}
          </div>

          <CommunitySidebar posts={posts} onOpenPost={setActivePostId} />
        </div>
      )}

      {communityTab === "opportunities" && <ProjectOpportunitiesView />}

      {communityTab === "my-projects" && <MyProjectsView />}

      {createPostOpen && (
        <PostComposer
          onClose={() => setCreatePostOpen(false)}
          onCreate={handleCreatePost}
          isSubmitting={createPostMutation.isPending}
        />
      )}

      {activePostId && (
        <PostDetailModal
          postId={activePostId}
          onClose={() => setActivePostId(null)}
          onToast={pushToast}
        />
      )}
    </main>
  );
};
