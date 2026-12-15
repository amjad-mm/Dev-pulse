/**
 * Arena domain types.
 *
 * This module is self-contained so the Arena feature can evolve toward a
 * Supabase-backed adapter without importing shared profile/auth state.
 */

export type ArenaCategory = 'coding' | 'debugging' | 'sql' | 'logic';

export type RewardActionType =
  | 'challenge_solved'
  | 'sql_blitz_solved'
  | 'debugging_solved'
  | 'reasoning_solved'
  | 'typing_sprint_completed';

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

export type QuarantineKind =
  | 'receipt'
  | 'submission'
  | 'typing-evidence'
  | 'typing-attempt'
  | 'baseline'
  | 'snapshot';

export interface QuarantinedEntry {
  kind: QuarantineKind;
  reason: string;
  at: string;
}

export interface ArenaSubmission {
  id: string;
  challengeId: string;
  category: ArenaCategory;
  passed: boolean;
  submittedAt: string;
  mode?: 'static' | 'sql' | 'reasoning';
  detail?: string;
}

export interface ArenaPersistedProgress {
  submissions: ArenaSubmission[];
  typingAttempts: TypingAttempt[];
  achievements: AchievementUnlock[];
}

export interface ArenaPersistedState {
  schemaVersion: number;
  baselineXp: number;
  rewardReceipts: RewardReceipt[];
  typingRewardEvidence: TypingRewardEvidence[];
  quarantine: QuarantinedEntry[];
  progress: ArenaPersistedProgress;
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
}

export interface ArenaChallengeDefinition {
  id: string;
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
  /** Multiple-choice options for debugging and reasoning challenges. */
  options?: Array<{ id: string; label: string }>;
  /** Legacy/hash aliases used by the dashboard deep links. */
  aliases?: string[];
}

export interface SqlExpectedResult {
  columns: string[];
  rows: Array<Array<string | number | boolean | null>>;
}

export interface SqlChallengeDefinition extends ArenaChallengeDefinition {
  category: 'sql';
  schemaSql: string;
  seedSql: string;
  expected: SqlExpectedResult;
}

export interface CodingChallengeDefinition extends ArenaChallengeDefinition {
  category: 'coding' | 'debugging' | 'logic';
}

export type ArenaChallengeCatalogEntry =
  | CodingChallengeDefinition
  | SqlChallengeDefinition;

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
}

export interface ArenaExportBundle {
  format: 'devpulse.arena.export';
  schemaVersion: number;
  exportedAt: string;
  state: ArenaPersistedState;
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
}

export interface ReasoningSubmissionInput {
  challengeId: string;
  optionId: string;
  explanation: string;
}

export interface SqlAttemptInput {
  challengeId: string;
  query: string;
  columns: string[];
  rows: Array<Array<string | number | boolean | null>>;
  valid: boolean;
  error?: string;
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

export interface SqlOutcome extends SubmissionOutcome {
  sandboxValid: boolean;
}

export interface ArenaRepository {
  load(): Promise<ArenaSnapshot>;
  recordTypingAttempt(input: TypingAttemptInput): Promise<TypingAttemptOutcome>;
  submitChallenge(input: ChallengeSubmissionInput): Promise<SubmissionOutcome>;
  submitSqlAttempt(input: SqlAttemptInput): Promise<SqlOutcome>;
  submitReasoningAnswer(input: ReasoningSubmissionInput): Promise<SubmissionOutcome>;
  resetProgress(): Promise<ArenaSnapshot>;
  startNewDemoSession(): Promise<ArenaSnapshot>;
  exportState(): Promise<ArenaExportBundle>;
  importState(input: unknown): Promise<ArenaSnapshot>;
  /** Optional local-only hook used by the cross-tab `storage` listener. */
  applyExternalRaw?(raw: string | null): ArenaSnapshot | null;
}

export interface ArenaLeaderboardRow {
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
