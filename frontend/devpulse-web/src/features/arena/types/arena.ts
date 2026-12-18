/**
 * Arena domain types.
 *
 * This module is self-contained so the Arena feature can evolve toward a
 * Supabase-backed adapter without importing shared profile/auth state.
 */

export type ArenaCategory = 'coding' | 'logic';

export type RewardActionType =
  | 'challenge_solved'
  | 'sql_blitz_solved'
  | 'debugging_solved'
  | 'reasoning_solved'
  | 'typing_sprint_completed'
  | 'battle_completed'
  | 'battle_won';

export interface RewardReceipt {
  key: string;
  actionType: RewardActionType;
  referenceId: string;
  points: number;
  awardedAt: string;
}

export interface TypingRewardEvidence {
  istDate: string;
  receiptKey: string;
  earnedAt: string;
  mode: TypingModeId;
}

export interface ArenaSubmission {
  id: string;
  challengeId: string;
  category: ArenaCategory;
  passed: boolean;
  submittedAt: string;
  mode?: 'static' | 'reasoning';
  detail?: string;
}

export interface AchievementUnlock {
  id: string;
  unlockedAt: string;
}

export interface ArenaViewer {
  name: string;
  batch: string;
  track: string;
  avatar: string;
}

export interface ArenaTestCase {
  label: string;
  input: string;
  expected: string;
  explanation?: string;
}

/** Structured input/expected data used by the future in-browser JS runner. */
export interface CodingJsTestSpec {
  label: string;
  args: unknown[];
  expected: unknown;
}

export type CodingExecutionMode = 'static' | 'run';

/**
 * Identifies where a catalog entry came from:
 * - `supabase`: a real, active row from `public.challenges`
 * - `static-fallback`: curated client-side fixture used read-only when no
 *   matching Supabase row exists yet (never persisted to the database)
 */
export type ArenaDataSource = 'supabase' | 'static-fallback';

export interface ArenaChallengeDefinition {
  id: string;
  /** Stable challenge slug from `public.challenges.slug` when seeded. */
  slug?: string | null;
  title: string;
  category: ArenaCategory;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  xp: number;
  actionType: RewardActionType;
  duration: string;
  language: string;
  description: string;
  promptDetails: string;
  starterCode: string;
  hint: string;
  testCases: ArenaTestCase[];
  /** Expected solution keywords from the database challenge definition. */
  expectedKeywords?: string[];
  /** Structured challenge metadata (hint, context terms, ...). */
  metadata?: Record<string, unknown>;
  /** Multiple-choice options for reasoning challenges. */
  options?: Array<{ id: string; label: string }>;
  /** Source of this catalog entry when it has been reconciled with Supabase. */
  dataSource?: ArenaDataSource;
  /** Underlying Supabase `challenges.id` when backed by a database row. */
  sourceId?: string;
  /** Curated fixture id when a database row was matched to a curated problem. */
  curatedId?: string;
  /** Explanation shown when this entry is a read-only static fallback. */
  fallbackReason?: string;
}

export interface CodingChallengeDefinition extends ArenaChallengeDefinition {
  category: 'coding' | 'logic';
  /** 1-based position in the curated Coding Studio ledger. */
  number?: number;
  topic?: string;
  estimatedMinutes?: number;
  xpReward?: number;
  constraints?: string[];
  sampleTestCases?: ArenaTestCase[];
  hiddenTestCases?: ArenaTestCase[];
  mentorHint?: string;
  starterCodeByLanguage?: Record<
    import('../lib/coding/languages').CodingLanguageId,
    string
  >;
  executionMode?: CodingExecutionMode;
  entryFunctionName?: string;
  jsTestSpecs?: CodingJsTestSpec[];
  hiddenJsTestSpecs?: CodingJsTestSpec[];
  /** Legacy deep-link aliases retained for backward-compatible routes. */
  aliases?: string[];
}

/** A Coding Studio challenge with the complete curated metadata contract. */
export interface CodingProblemDefinition extends CodingChallengeDefinition {
  category: 'coding';
  number: number;
  topic: string;
  estimatedMinutes: number;
  xpReward: number;
  constraints: string[];
  sampleTestCases: ArenaTestCase[];
  hiddenTestCases: ArenaTestCase[];
  mentorHint: string;
  starterCodeByLanguage: Record<
    import('../lib/coding/languages').CodingLanguageId,
    string
  >;
  executionMode: CodingExecutionMode;
  entryFunctionName?: string;
  jsTestSpecs?: CodingJsTestSpec[];
  hiddenJsTestSpecs?: CodingJsTestSpec[];
}

export type ArenaChallengeCatalogEntry = CodingChallengeDefinition;

// ---------------------------------------------------------------------------
// Typing
// ---------------------------------------------------------------------------

export type TypingModeId =
  | 'time-15'
  | 'time-30'
  | 'time-60'
  | 'time-120'
  | 'words-10'
  | 'words-25'
  | 'words-50'
  | 'words-100'
  | 'custom';

export type TypingTargetType = 'time' | 'words';

export interface TypingAttempt {
  id: string;
  istDate: string;
  modeId: TypingModeId;
  targetType: TypingTargetType;
  targetValue: number;
  wpm: number;
  accuracy: number;
  correctChars: number;
  typedChars: number;
  durationSec: number;
  completedAt: string;
  /** Set when local anti-abuse timing checks flag the attempt (no XP awarded). */
  flagged?: boolean;
}

export interface TypingSetup {
  modeId: TypingModeId;
  targetType: TypingTargetType;
  targetValue: number;
  passage?: string;
}

export interface TypingResult {
  modeId: TypingModeId;
  targetType: TypingTargetType;
  targetValue: number;
  wpm: number;
  accuracy: number;
  correctChars: number;
  typedChars: number;
  durationSec: number;
}

// ---------------------------------------------------------------------------
// Achievements
// ---------------------------------------------------------------------------

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  icon: string;
  tone: 'mint' | 'soft-blue' | 'pink' | 'yellow' | 'lavender';
}

export interface AchievementView extends AchievementDefinition {
  unlocked: boolean;
  unlockedAt: string | null;
}

// ---------------------------------------------------------------------------
// Snapshot / repository
// ---------------------------------------------------------------------------

export interface ArenaSnapshot {
  viewer: ArenaViewer;
  baselineXp: number;
  totalXp: number;
  earnedXp: number;
  solvedChallengeIds: string[];
  submissions: ArenaSubmission[];
  typingAttempts: TypingAttempt[];
  typingEvidence: TypingRewardEvidence[];
  rewardReceipts: RewardReceipt[];
  achievements: AchievementView[];
  quarantineCount: number;
  typingRewardToday: boolean;
  todayIstDate: string;
  /** Recoverable storage problem surfaced to the UI, or null when healthy. */
  persistenceWarning: string | null;
  /** Active challenge catalog loaded from the database. */
  catalog: ArenaChallengeDefinition[];
  /** Live cohort leaderboard loaded from `leaderboard_view`. */
  leaderboard: ArenaLeaderboardRow[];
}

export interface TypingAttemptInput {
  modeId: TypingModeId;
  targetType: TypingTargetType;
  targetValue: number;
  wpm: number;
  accuracy: number;
  correctChars: number;
  typedChars: number;
  durationSec: number;
  /** A hidden tab, device sleep, or throttled timer interrupted the sprint. */
  interrupted?: boolean;
  /** The client detected a significant clock change during the sprint. */
  clockAnomaly?: boolean;
}

export interface TypingAttemptOutcome {
  attempt: TypingAttempt;
  xpAwarded: number;
  alreadyEarnedToday: boolean;
  snapshot: ArenaSnapshot;
  /** Recoverable anti-abuse/clock warning shown to the learner. */
  warning?: string;
}

export interface ChallengeSubmissionInput {
  challengeId: string;
  code?: string;
  optionId?: string;
  explanation?: string;
  /** Active editor language; defaults to JavaScript when omitted by legacy callers. */
  language?: import('../lib/coding/languages').CodingLanguageId;
}

export interface ReasoningSubmissionInput {
  challengeId: string;
  optionId: string;
  explanation: string;
}

export interface SubmissionOutcome {
  passed: boolean;
  xpAwarded: number;
  alreadyClaimed: boolean;
  checks: Array<{ label: string; passed: boolean; detail?: string }>;
  snapshot: ArenaSnapshot;
  /** Recoverable anti-abuse/clock warning shown to the learner. */
  warning?: string;
}

export interface ArenaRepository {
  load(): Promise<ArenaSnapshot>;
  recordTypingAttempt(input: TypingAttemptInput): Promise<TypingAttemptOutcome>;
  submitChallenge(input: ChallengeSubmissionInput): Promise<SubmissionOutcome>;
  submitReasoningAnswer(input: ReasoningSubmissionInput): Promise<SubmissionOutcome>;
}

export interface ArenaLeaderboardRow {
  id: string;
  rank: number;
  name: string;
  batch: string;
  track: string;
  avatar: string;
  xp: number;
  solved: number;
  streakDays: number;
  isMe: boolean;
}
