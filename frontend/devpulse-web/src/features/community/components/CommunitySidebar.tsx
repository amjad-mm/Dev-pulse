import { useMemo } from 'react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import type { CommunityPost } from '../types';
import { formatRelativeTime } from '../utils/format';
import { AuthorAvatar } from './AuthorAvatar';

interface CommunitySidebarProps {
  posts: CommunityPost[];
  onOpenPost: (postId: string) => void;
}

interface Contributor {
  id: string;
  name: string;
  role: string;
  avatarUrl: string | null;
  postCount: number;
  likes: number;
}

const CONTRIBUTOR_TONES = ['bg-mint text-on-mint', 'bg-pink text-on-pink'];

export function CommunitySidebar({
  posts,
  onOpenPost,
}: CommunitySidebarProps) {
  const { setCommunityTab } = useDevPulse();
  const trending = useMemo(
    () =>
      [...posts]
        .sort(
          (a, b) =>
            b.commentCount - a.commentCount || b.likeCount - a.likeCount,
        )
        .slice(0, 3),
    [posts],
  );

  const contributors = useMemo(() => {
    const map = new Map<string, Contributor>();
    for (const post of posts) {
      const existing = map.get(post.author.id);
      if (existing) {
        existing.postCount += 1;
        existing.likes += post.likeCount;
      } else {
        map.set(post.author.id, {
          id: post.author.id,
          name: post.author.fullName,
          role: post.author.role,
          avatarUrl: post.author.avatarUrl,
          postCount: 1,
          likes: post.likeCount,
        });
      }
    }
    return [...map.values()]
      .sort((a, b) => b.postCount - a.postCount || b.likes - a.likes)
      .slice(0, 3);
  }, [posts]);

  return (
    <aside className="xl:col-span-4 flex flex-col gap-4">
      <section className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3">
        <h2 className="font-headline-md text-primary-text">Trending discussions</h2>
        {trending.length === 0 ? (
          <p className="font-body-sm text-secondary-text">
            Trending threads will appear as the community starts posting.
          </p>
        ) : (
          <div className="flex flex-col gap-3 divide-y divide-border">
            {trending.map((post, index) => (
              <button
                key={post.id}
                type="button"
                onClick={() => onOpenPost(post.id)}
                className={`${index === 0 ? 'pt-1' : 'pt-3'} flex flex-col gap-1 text-left hover:underline`}
              >
                <span className="font-body-sm text-primary-text line-clamp-2">
                  {post.title}
                </span>
                <span className="font-label-sm text-secondary-text">
                  {post.commentCount}{' '}
                  {post.commentCount === 1 ? 'reply' : 'replies'} • {post.tag} •{' '}
                  {formatRelativeTime(post.createdAt)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3">
        <h2 className="font-headline-md text-primary-text">Popular contributors</h2>
        {contributors.length === 0 ? (
          <p className="font-body-sm text-secondary-text">
            Contributor highlights unlock once posts are published.
          </p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {contributors.map((contributor, index) => (
              <div
                key={contributor.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-light-surface-subtle px-3 py-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AuthorAvatar
                    author={{
                      id: contributor.id,
                      fullName: contributor.name,
                      role: contributor.role,
                      avatarUrl: contributor.avatarUrl,
                    }}
                    className="h-8 w-8 text-[11px]"
                  />
                  <div className="min-w-0">
                    <UserProfileLink
                      userId={contributor.id}
                      content={
                        <span className="block font-body-sm text-primary-text truncate transition-colors hover:text-primary-text/80">
                          {contributor.name}
                        </span>
                      }
                      className="block max-w-full rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                    />
                    <p className="font-label-sm text-secondary-text">
                      {contributor.postCount}{' '}
                      {contributor.postCount === 1 ? 'post' : 'posts'} •{' '}
                      {contributor.likes} likes
                    </p>
                  </div>
                </div>
                <span
                  className={`font-label-sm shrink-0 rounded-full px-2.5 py-0.5 ${
                    CONTRIBUTOR_TONES[index % CONTRIBUTOR_TONES.length]
                  }`}
                >
                  {index === 0 ? 'Top Voice' : 'Contributor'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <article className="rounded-2xl bg-soft-blue text-on-soft-blue p-4 flex flex-col gap-2.5">
        <h2 className="font-title-md text-on-soft-blue">
          Find your next project team
        </h2>
        <p className="font-body-sm text-[#202124]">
          Discover student-led opportunities, pitch your own idea, and request to
          join a team that matches your skills.
        </p>
        <button
          type="button"
          onClick={() => setCommunityTab('opportunities')}
          className="h-9 inline-flex items-center justify-center rounded-full bg-dark-card px-4 font-body-sm text-white hover:bg-[#202124]"
        >
          Explore projects
        </button>
      </article>
    </aside>
  );
}
