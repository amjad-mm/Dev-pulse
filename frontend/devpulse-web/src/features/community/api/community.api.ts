import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseClient } from '@/shared/lib/supabase';
import { friendlySupabaseError } from '@/features/auth/lib/auth-errors';
import type {
  CommentPage,
  CommunityAuthor,
  CommunityComment,
  CommunityPost,
  CommunityTag,
  CreatePostInput,
  FeedView,
  LikeState,
  PostListParams,
  PostPage,
} from '../types';
import { COMMUNITY_TAGS } from '../utils/format';

const POST_SELECT = `
  id,
  author_id,
  title,
  body,
  tag,
  is_pinned,
  created_at,
  author:profiles!community_posts_author_id_fkey (id, full_name, role, avatar_url, batch_code),
  post_likes (count),
  post_comments (count)
`;

const COMMENT_SELECT = `
  id,
  post_id,
  author_id,
  body,
  created_at,
  author:profiles!post_comments_author_id_fkey (id, full_name, role, avatar_url, batch_code)
`;

const BOOKMARK_KEY_PREFIX = 'devpulse_community_bookmarks_v1';

function bookmarkKey(userId: string): string {
  return `${BOOKMARK_KEY_PREFIX}:${userId}`;
}

function readBookmarkIds(userId: string | null): string[] {
  if (!userId || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(bookmarkKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

function writeBookmarkIds(userId: string, ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(bookmarkKey(userId), JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors — bookmarking degrades gracefully.
  }
}

function setLocalBookmark(
  userId: string,
  postId: string,
  bookmarked: boolean,
): void {
  const current = new Set(readBookmarkIds(userId));
  if (bookmarked) current.add(postId);
  else current.delete(postId);
  writeBookmarkIds(userId, [...current]);
}

function unwrapEmbed(value: unknown): Record<string, unknown> | null {
  if (!value) return null;
  if (Array.isArray(value)) {
    const first = value[0];
    return first && typeof first === 'object'
      ? (first as Record<string, unknown>)
      : null;
  }
  return typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function embedCount(value: unknown): number {
  const first = unwrapEmbed(value);
  if (!first) return 0;
  return typeof first.count === 'number' ? first.count : 0;
}

function normalizeTag(value: unknown): CommunityTag {
  return typeof value === 'string' && COMMUNITY_TAGS.includes(value as CommunityTag)
    ? (value as CommunityTag)
    : 'Show & Tell';
}

function mapAuthor(value: unknown): CommunityAuthor {
  const row = unwrapEmbed(value);
  return {
    id: String(row?.id ?? ''),
    fullName: String(row?.full_name ?? 'DevPulse Member'),
    role: String(row?.role ?? 'student'),
    avatarUrl:
      typeof row?.avatar_url === 'string' && row.avatar_url.length > 0
        ? row.avatar_url
        : null,
  };
}

function mapPost(
  row: Record<string, unknown>,
  userId: string | null,
  likedPostIds: Set<string>,
  bookmarkedIds: Set<string>,
): CommunityPost {
  const id = String(row.id ?? '');
  return {
    id,
    title: String(row.title ?? ''),
    body: String(row.body ?? ''),
    codeSnippet:
      typeof row.code_snippet === 'string' && row.code_snippet.length > 0
        ? row.code_snippet
        : null,
    tag: normalizeTag(row.tag),
    author: mapAuthor(row.author),
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? row.created_at ?? ''),
    likeCount: embedCount(row.post_likes),
    commentCount: embedCount(row.post_comments),
    likedByMe: likedPostIds.has(id),
    bookmarkedByMe: bookmarkedIds.has(id),
    canDelete: Boolean(userId) && String(row.author_id ?? '') === userId,
  };
}

function mapComment(
  row: Record<string, unknown>,
  userId: string | null,
): CommunityComment {
  return {
    id: String(row.id ?? ''),
    postId: String(row.post_id ?? ''),
    body: String(row.body ?? ''),
    author: mapAuthor(row.author),
    createdAt: String(row.created_at ?? ''),
    canDelete: Boolean(userId) && String(row.author_id ?? '') === userId,
  };
}

function mapQueryError(error: unknown, fallback: string): Error {
  return new Error(friendlySupabaseError(error, fallback));
}

async function currentUserId(client: SupabaseClient): Promise<string | null> {
  const { data, error } = await client.auth.getUser();
  if (error) return null;
  return data.user?.id ?? null;
}

async function requireSignedIn(): Promise<{
  client: SupabaseClient;
  userId: string;
}> {
  const client = requireSupabaseClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) {
    if (error) {
      throw mapQueryError(error, 'Please sign in to continue.');
    }
    throw new Error('Please sign in to continue.');
  }
  return { client, userId: data.user.id };
}

async function fetchLikedPostIds(
  client: SupabaseClient,
  userId: string | null,
  postIds: string[],
): Promise<Set<string>> {
  if (!userId || postIds.length === 0) return new Set();
  const { data, error } = await client
    .from('post_likes')
    .select('post_id')
    .eq('user_id', userId)
    .in('post_id', postIds);
  if (error) return new Set();
  return new Set(
    ((data ?? []) as Array<Record<string, unknown>>)
      .map((row) => String(row.post_id ?? ''))
      .filter(Boolean),
  );
}

async function listPosts(
  view: FeedView,
  params: PostListParams,
): Promise<PostPage> {
  const client = requireSupabaseClient();
  const userId = await currentUserId(client);
  const page = Math.max(1, params.page);
  const pageSize = Math.max(1, params.pageSize ?? 10);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  if ((view === 'mine' || view === 'bookmarks') && !userId) {
    return { items: [], page, pageSize, total: 0, hasNext: false };
  }

  let query = client
    .from('community_posts')
    .select(POST_SELECT, { count: 'exact' });

  if (view === 'mine') {
    query = query.eq('author_id', userId as string);
  } else if (view === 'bookmarks') {
    const bookmarkIds = readBookmarkIds(userId);
    if (bookmarkIds.length === 0) {
      return { items: [], page, pageSize, total: 0, hasNext: false };
    }
    query = query.in('id', bookmarkIds);
  }

  if (params.tag) {
    query = query.eq('tag', params.tag);
  }

  if (view === 'bookmarks') {
    query = query.order('created_at', { ascending: false });
  } else {
    query = query
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false });
  }

  const { data, error, count } = await query.range(from, to);
  if (error) {
    throw mapQueryError(error, 'Unable to load the community feed.');
  }

  const rows = (data ?? []) as Array<Record<string, unknown>>;
  const postIds = rows.map((row) => String(row.id ?? '')).filter(Boolean);
  const likedIds = await fetchLikedPostIds(client, userId, postIds);
  const bookmarkIds = new Set(readBookmarkIds(userId));
  const items = rows.map((row) => mapPost(row, userId, likedIds, bookmarkIds));
  const total = typeof count === 'number' ? count : items.length;

  return {
    items,
    page,
    pageSize,
    total,
    hasNext: page * pageSize < total,
  };
}

async function countLikes(postId: string): Promise<number> {
  const client = requireSupabaseClient();
  const { count, error } = await client
    .from('post_likes')
    .select('*', { count: 'exact', head: true })
    .eq('post_id', postId);
  if (error) return 0;
  return typeof count === 'number' ? count : 0;
}

export const communityApi = {
  getPosts: (params: PostListParams) => listPosts('all', params),

  getMyPosts: (params: PostListParams) => listPosts('mine', params),

  getBookmarks: (params: PostListParams) => listPosts('bookmarks', params),

  getPost: async (postId: string): Promise<CommunityPost> => {
    const client = requireSupabaseClient();
    const userId = await currentUserId(client);
    const { data, error } = await client
      .from('community_posts')
      .select(POST_SELECT)
      .eq('id', postId)
      .maybeSingle();
    if (error) {
      throw mapQueryError(error, 'Unable to load this post.');
    }
    if (!data) {
      throw new Error('This post is no longer available.');
    }
    const row = data as Record<string, unknown>;
    const likedIds = await fetchLikedPostIds(client, userId, [postId]);
    const bookmarkIds = new Set(readBookmarkIds(userId));
    return mapPost(row, userId, likedIds, bookmarkIds);
  },

  createPost: async (input: CreatePostInput): Promise<CommunityPost> => {
    const { client, userId } = await requireSignedIn();
    const payload: Record<string, unknown> = {
      author_id: userId,
      title: input.title,
      body: input.body,
      tag: input.tag,
    };
    const snippet = input.codeSnippet?.trim();
    if (snippet) payload.code_snippet = snippet;

    let insertResult = await client
      .from('community_posts')
      .insert(payload)
      .select('id')
      .single();

    // Older schemas do not have a code_snippet column; preserve the snippet
    // inside the post body instead of failing the publish.
    if (
      insertResult.error &&
      snippet &&
      /code_snippet|column.*does not exist/i.test(insertResult.error.message)
    ) {
      const fallbackPayload: Record<string, unknown> = {
        author_id: userId,
        title: input.title,
        body: `${input.body}\n\n\`\`\`\n${snippet}\n\`\`\``,
        tag: input.tag,
      };
      insertResult = await client
        .from('community_posts')
        .insert(fallbackPayload)
        .select('id')
        .single();
    }

    if (insertResult.error) {
      throw mapQueryError(insertResult.error, 'Unable to publish your post.');
    }
    const postId = String(
      (insertResult.data as { id?: unknown } | null)?.id ?? '',
    );
    if (!postId) {
      throw new Error('Unable to publish your post. Please try again.');
    }

    // Server-side XP ledger — best-effort so publishing still succeeds even if
    // the RPC is temporarily unavailable.
    try {
      await client.rpc('award_activity_xp', {
        p_action_type: 'community_post_created',
        p_reference_id: postId,
      });
    } catch {
      // Ignore XP sync errors; post creation already succeeded.
    }

    return communityApi.getPost(postId);
  },

  deletePost: async (postId: string): Promise<void> => {
    const { client } = await requireSignedIn();
    const { error } = await client
      .from('community_posts')
      .delete()
      .eq('id', postId);
    if (error) {
      throw mapQueryError(error, 'Unable to delete this post.');
    }
  },

  likePost: async (postId: string): Promise<LikeState> => {
    const { client, userId } = await requireSignedIn();
    const { error } = await client.from('post_likes').upsert(
      { user_id: userId, post_id: postId },
      { onConflict: 'user_id,post_id', ignoreDuplicates: true },
    );
    if (error) {
      throw mapQueryError(error, 'Unable to update like.');
    }
    return { liked: true, likeCount: await countLikes(postId) };
  },

  unlikePost: async (postId: string): Promise<LikeState> => {
    const { client, userId } = await requireSignedIn();
    const { error } = await client
      .from('post_likes')
      .delete()
      .eq('user_id', userId)
      .eq('post_id', postId);
    if (error) {
      throw mapQueryError(error, 'Unable to update like.');
    }
    return { liked: false, likeCount: await countLikes(postId) };
  },

  bookmarkPost: async (postId: string): Promise<{ bookmarked: boolean }> => {
    const client = requireSupabaseClient();
    const userId = await currentUserId(client);
    if (!userId) throw new Error('Please sign in to continue.');
    setLocalBookmark(userId, postId, true);
    return { bookmarked: true };
  },

  unbookmarkPost: async (postId: string): Promise<{ bookmarked: boolean }> => {
    const client = requireSupabaseClient();
    const userId = await currentUserId(client);
    if (!userId) throw new Error('Please sign in to continue.');
    setLocalBookmark(userId, postId, false);
    return { bookmarked: false };
  },

  getComments: async (
    postId: string,
    page: number,
    pageSize = 20,
  ): Promise<CommentPage> => {
    const client = requireSupabaseClient();
    const userId = await currentUserId(client);
    const safePage = Math.max(1, page);
    const safeSize = Math.max(1, pageSize);
    const from = (safePage - 1) * safeSize;
    const to = from + safeSize - 1;
    const { data, error, count } = await client
      .from('post_comments')
      .select(COMMENT_SELECT, { count: 'exact' })
      .eq('post_id', postId)
      .order('created_at', { ascending: true })
      .range(from, to);
    if (error) {
      throw mapQueryError(error, 'Unable to load comments.');
    }
    const items = ((data ?? []) as Array<Record<string, unknown>>).map((row) =>
      mapComment(row, userId),
    );
    const total = typeof count === 'number' ? count : items.length;
    return {
      items,
      page: safePage,
      pageSize: safeSize,
      total,
      hasNext: safePage * safeSize < total,
    };
  },

  createComment: async (
    postId: string,
    body: string,
  ): Promise<CommunityComment> => {
    const { client, userId } = await requireSignedIn();
    const { data, error } = await client
      .from('post_comments')
      .insert({ post_id: postId, author_id: userId, body })
      .select(COMMENT_SELECT)
      .single();
    if (error) {
      throw mapQueryError(error, 'Unable to post your comment.');
    }
    return mapComment(data as Record<string, unknown>, userId);
  },

  deleteComment: async (commentId: string): Promise<void> => {
    const { client } = await requireSignedIn();
    const { error } = await client
      .from('post_comments')
      .delete()
      .eq('id', commentId);
    if (error) {
      throw mapQueryError(error, 'Unable to delete this comment.');
    }
  },
};
