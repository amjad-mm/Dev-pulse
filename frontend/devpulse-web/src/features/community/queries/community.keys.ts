import type { CommunityTag, FeedView } from '../types';

export const communityKeys = {
  all: ['community'] as const,
  feeds: () => [...communityKeys.all, 'feed'] as const,
  feed: (view: FeedView, tag: CommunityTag | null, pageSize: number) =>
    [...communityKeys.feeds(), view, tag ?? 'all', pageSize] as const,
  detail: (postId: string) => [...communityKeys.all, 'post', postId] as const,
  comments: (postId: string, pageSize: number) =>
    [...communityKeys.all, 'comments', postId, pageSize] as const,
};
