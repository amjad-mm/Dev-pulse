export type LearningTopic =
  | 'architecture'
  | 'debugging'
  | 'performance'
  | 'database';

export type LearningDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export type LearningTab =
  | 'all'
  | 'recent'
  | 'popular'
  | 'trending'
  | 'saved';

export type LearningStatusFilter = 'all' | 'open' | 'solved';

export type LearningStackTone =
  | 'mint'
  | 'soft-blue'
  | 'pink'
  | 'yellow'
  | 'lavender'
  | 'subtle';

/**
 * Author identity from the authenticated user's profile. It is joined from
 * public.profiles when a question or answer is read so every viewer sees the
 * original author's details.
 */
export interface LearningAuthor {
  displayName: string;
  role: string;
  batch: string;
  avatarUrl: string;
}

/**
 * Authenticated user performing a Learning Hub operation. Supplied by the
 * Learning Hub hook from the existing application auth context.
 */
export interface LearningActor extends LearningAuthor {
  userId: string;
  isSuperAdmin?: boolean;
}

export interface LearningAnswer {
  id: string;
  authorId: string;
  author: string;
  authorRole: string;
  authorAvatar: string;
  body: string;
  code?: string;
  codeSnippet?: string;
  createdAt: string;
  accepted: boolean;
  upvotes: number;
  upvotedByMe: boolean;
}

export interface LearningQuestion {
  id: string;
  authorId: string;
  title: string;
  excerpt: string;
  stack: string | null;
  /** Raw tech_stack column as stored on the question row. */
  techStack: string | null;
  stackTone: LearningStackTone;
  topic: string | null;
  difficulty: string;
  author: string;
  authorMeta: string;
  authorAvatar: string;
  createdAt: string;
  createdAtIso: string;
  /** Newest timestamp across the question and its answers. */
  lastActivityIso: string;
  timeAgo: string;
  body: string;
  codeSnippet?: string;
  solved: boolean;
  upvotes: number;
  upvoted: boolean;
  upvotedByMe: boolean;
  answers: LearningAnswer[];
  /** Authoritative answers_count maintained by the database trigger. */
  answersCount: number;
}

export interface LearningHubStorageNotice {
  kind: 'recovery' | 'storage-warning';
  message: string;
  backupKey?: string;
}

export interface LearningHubStats {
  totalQuestions: number;
  totalAnswers: number;
  solvedQuestions: number;
  openQuestions: number;
}

export interface LearningHubCategoryCount {
  id: string;
  count: number;
}

export interface LearningHubSnapshot {
  questions: LearningQuestion[];
  focusedQuestion: LearningQuestion | null;
  currentUserId: string;
  notice: LearningHubStorageNotice | null;
  /** All question IDs saved by the signed-in user in public.saved_questions. */
  savedQuestionIds: string[];
  /** Server-ranked top 3 questions from the last 7 days for the sidebar. */
  popularThisWeek: LearningQuestion[];
  /** Total matching rows for the active query (not just the loaded page). */
  totalCount: number;
  hasMore: boolean;
  stats: LearningHubStats;
  categoryCounts: LearningHubCategoryCount[];
}

export interface CreateLearningQuestionInput {
  title: string;
  body: string;
  difficulty: LearningDifficulty;
  techStack: string;
  topic: LearningTopic;
  codeSnippet?: string;
}

export interface CreateLearningAnswerInput {
  questionId: string;
  body: string;
  codeSnippet?: string;
}

export interface SetLearningAnswerAcceptedInput {
  questionId: string;
  answerId: string;
  accepted: boolean;
}

export type LearningHubMutationFailureCode =
  | 'validation-failed'
  | 'unauthenticated'
  | 'not-found'
  | 'permission-denied'
  | 'storage-error'
  | 'refresh-failed'
  | 'unexpected-error';

export interface LearningHubMutationFailure {
  ok: false;
  code: LearningHubMutationFailureCode;
  message: string;
}

export type LearningHubMutationResult<T> =
  | { ok: true; data: T }
  | LearningHubMutationFailure;

export interface LearningProfileSummary {
  id: string;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
  batch_code: string | null;
  role: string | null;
}

export interface LearningAnswerRow {
  id: string;
  question_id: string;
  author_id: string;
  body: string;
  code_snippet: string | null;
  is_accepted: boolean | null;
  upvotes_count: number | null;
  created_at: string;
  author: LearningProfileSummary | LearningProfileSummary[] | null;
}

export interface LearningQuestionRow {
  id: string;
  author_id: string;
  title: string;
  body: string;
  code_snippet: string | null;
  stack_tag: string | null;
  tech_stack: string | null;
  topic: string | null;
  difficulty: string | null;
  is_solved: boolean | null;
  created_at: string;
  accepted_answer_id: string | null;
  upvotes_count: number | null;
  answers_count: number | null;
  author: LearningProfileSummary | LearningProfileSummary[] | null;
}

export interface TechCategory {
  id: string;
  name: string;
  slug: string;
}
