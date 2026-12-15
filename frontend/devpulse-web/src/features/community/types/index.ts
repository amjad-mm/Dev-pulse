export type CommunityTag = 'Show & Tell' | 'React' | '.NET & SQL' | 'Career Tips';

export type FeedView = 'all' | 'mine' | 'bookmarks';

export interface CommunityAuthor {
  id: string;
  fullName: string;
  role: string;
  avatarUrl: string | null;
}

export interface CommunityPost {
  id: string;
  title: string;
  body: string;
  codeSnippet: string | null;
  tag: CommunityTag;
  author: CommunityAuthor;
  createdAt: string;
  updatedAt: string;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  bookmarkedByMe: boolean;
  canDelete: boolean;
}

export interface CommunityComment {
  id: string;
  postId: string;
  body: string;
  author: CommunityAuthor;
  createdAt: string;
  canDelete: boolean;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  hasNext: boolean;
}

export type PostPage = Page<CommunityPost>;
export type CommentPage = Page<CommunityComment>;

export interface PostListParams {
  page: number;
  pageSize?: number;
  tag?: CommunityTag;
}

export interface CreatePostInput {
  title: string;
  body: string;
  tag: CommunityTag;
  codeSnippet?: string;
}

export interface LikeState {
  liked: boolean;
  likeCount: number;
}

export interface BookmarkState {
  bookmarked: boolean;
}
