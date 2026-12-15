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
 * Source of the current Learning Hub user.
 *
 * - `local-demo` uses the stable local Arjun Menon identity.
 * - `authenticated` is reserved for the future real authentication integration.
 */
export type LearningActorSource = 'local-demo' | 'authenticated';

/**
 * Identity of the user performing Learning Hub operations.
 *
 * `userId` is a stable local demo identifier in the current phase. After
 * authentication integration it will be the authenticated database profile ID.
 */
export interface LearningActor {
  userId: string;
  source: LearningActorSource;
}

/**
 * Presentation profile for an author. Kept separate from the actor identity so
 * that authentication can change independently from how authors are displayed.
 */
export interface LearningProfile {
  id: string;
  displayName: string;
  role: string;
  batch: string;
  avatarUrl: string;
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
