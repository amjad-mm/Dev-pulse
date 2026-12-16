export type LearningTopic =
  | 'architecture'
  | 'debugging'
  | 'performance'
  | 'database';

export type LearningDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export type LearningStackTone =
  | 'mint'
  | 'soft-blue'
  | 'pink'
  | 'yellow'
  | 'lavender'
  | 'subtle';

/**
 * Author identity captured from the authenticated user when a question or
 * answer is created. It is stored with the record so another signed-in user
 * still sees the original author's details.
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
}

export interface LearningQuestion {
  id: string;
  authorId: string;
  title: string;
  excerpt: string;
  stack: string | null;
  stackTone: LearningStackTone;
  topic: string | null;
  difficulty: string;
  author: string;
  authorMeta: string;
  authorAvatar: string;
  createdAt: string;
  createdAtIso: string;
  /** Newest timestamp across the question, its answers, and its votes. */
  lastActivityIso: string;
  timeAgo: string;
  body: string;
  codeSnippet?: string;
  solved: boolean;
  upvotes: number;
  upvoted: boolean;
  upvotedByMe: boolean;
  answers: LearningAnswer[];
}

export interface LearningHubStorageNotice {
  kind: 'recovery' | 'storage-warning';
  message: string;
  backupKey?: string;
}

export interface LearningHubSnapshot {
  questions: LearningQuestion[];
  currentUserId: string;
  notice: LearningHubStorageNotice | null;
  /** Locally saved question IDs that still reference an available question. */
  savedQuestionIds: string[];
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

/**
 * Local persistence shape. Counters and solved state are intentionally not
 * stored here; they are derived from answers, votes, and acceptedAnswerId.
 */
export interface StoredLearningQuestion {
  id: string;
  authorId: string;
  author?: LearningAuthor;
  title: string;
  body: string;
  codeSnippet: string | null;
  difficulty: LearningDifficulty;
  techStack: string;
  topic: LearningTopic;
  createdAt: string;
  acceptedAnswerId: string | null;
}

export interface StoredLearningAnswer {
  id: string;
  questionId: string;
  authorId: string;
  author?: LearningAuthor;
  body: string;
  codeSnippet: string | null;
  createdAt: string;
}

export interface StoredQuestionVote {
  questionId: string;
  userId: string;
  createdAt: string;
}

export interface StoredLearningHubState {
  version: 1;
  questions: StoredLearningQuestion[];
  answers: StoredLearningAnswer[];
  votes: StoredQuestionVote[];
  savedQuestionIds: string[];
}

export interface LearningProfileSummary {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  batch_code: string | null;
  role: string | null;
}

export interface LearningQuestionVoteRow {
  user_id: string | null;
}

export interface LearningAnswerRow {
  id: string;
  body: string;
  code_snippet: string | null;
  is_accepted: boolean | null;
  upvotes_count: number | null;
  created_at: string;
  author: LearningProfileSummary | LearningProfileSummary[] | null;
}

export interface LearningQuestionRow {
  id: string;
  title: string;
  body: string;
  code_snippet: string | null;
  difficulty: string;
  tech_stack: string | null;
  topic: string | null;
  is_solved: boolean | null;
  created_at: string;
  accepted_answer_id: string | null;
  author: LearningProfileSummary | LearningProfileSummary[] | null;
  answers: LearningAnswerRow[] | null;
  question_votes: LearningQuestionVoteRow[] | null;
}

export interface TechCategory {
  id: string;
  name: string;
  slug: string;
}
