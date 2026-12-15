import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { communityApi } from '../api/community.api';
import { communityKeys } from '../queries/community.keys';
import type { CommunityTag, FeedView, PostPage } from '../types';

const FEED_PAGE_SIZE = 10;
const COMMENT_PAGE_SIZE = 20;

async function fetchFeedPage(
  view: FeedView,
  tag: CommunityTag | null,
  page: number,
): Promise<PostPage> {
  const params = {
    page,
    pageSize: FEED_PAGE_SIZE,
    ...(tag ? { tag } : {}),
  };
  if (view === 'mine') return communityApi.getMyPosts(params);
  if (view === 'bookmarks') return communityApi.getBookmarks(params);
  return communityApi.getPosts(params);
}

export function useCommunityFeed(view: FeedView, tag: CommunityTag | null) {
  return useInfiniteQuery({
    queryKey: communityKeys.feed(view, tag, FEED_PAGE_SIZE),
    queryFn: ({ pageParam }) => fetchFeedPage(view, tag, pageParam),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.hasNext ? lastPage.page + 1 : undefined,
  });
}

export function useCommunityPost(postId: string | null) {
  return useQuery({
    queryKey: communityKeys.detail(postId ?? ''),
    queryFn: () => communityApi.getPost(postId as string),
    enabled: Boolean(postId),
  });
}

export function useCommunityComments(postId: string | null) {
  return useInfiniteQuery({
    queryKey: communityKeys.comments(postId ?? '', COMMENT_PAGE_SIZE),
    queryFn: ({ pageParam }) =>
      communityApi.getComments(postId as string, pageParam, COMMENT_PAGE_SIZE),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.hasNext ? lastPage.page + 1 : undefined,
    enabled: Boolean(postId),
  });
}
