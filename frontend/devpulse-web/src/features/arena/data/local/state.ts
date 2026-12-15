import type {
  AchievementUnlock,
  AchievementView,
  ArenaChallengeCatalogEntry,
  ArenaPersistedState,
  ArenaSubmission,
  ChallengeSubmissionInput,
  ReasoningSubmissionInput,
  RewardActionType,
  RewardReceipt,
  SqlAttemptInput,
  TypingAttempt,
  TypingAttemptInput,
  TypingRewardEvidence,
} from '../../types/arena';
import {
  CATEGORY_ACTION,
  XP_RULES,
  TRUSTED_BASELINE_XP,
  categoryXpPoints,
  challengeReceiptKey,
  typingReceiptKey,
} from '../xp-rules';
import { isValidIstDate, isValidIsoTimestamp, toIstDate } from '../../lib/date';
import { findChallenge } from '../fixtures/challenges';
import { ACHIEVEMENT_DEFINITIONS } from '../fixtures/achievements';
import { TYPING_MODES } from '../../lib/typing-modes';
import { evaluateCodingChallenge, evaluateDebuggingChallenge } from '../../lib/challenge-checks';
import { compareSqlResult } from '../../lib/sql/result-compare';
import { isReasoningAnswerCorrect } from '../fixtures/reasoning-key.local';
import { addTypingEvidence, isValidTypingMode } from './typing-rewards';
import { evaluateTypingTiming } from '../../lib/anti-abuse';
import { evaluateStateClock } from '../../lib/clock-guard';
import {
  getReasoningContextTerms,
  validateExplanation,
} from '../../lib/explanation-validation';

export const ARENA_SCHEMA_VERSION = 5;

export interface ReconcileResult {
  state: ArenaPersistedState;
  repaired: boolean;
}

type Dict = Record<string, unknown>;
type QuarantineEntry = ArenaPersistedState['quarantine'][number];

const VALID_ACTIONS: RewardActionType[] = [
  'challenge_solved',
  'sql_blitz_solved',
  'debugging_solved',
  'reasoning_solved',
  'typing_sprint_completed',
];

function isRecord(value: unknown): value is Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** True only when the payload declares the exact schema this build understands. */
export function isSupportedSnapshot(value: unknown): value is Dict {
  return isRecord(value) && value.schemaVersion === ARENA_SCHEMA_VERSION;
}

/**
 * Structural gate for external/cross-tab and imported payloads. Entry-level
 * corruption is still reconciled, but a payload missing entire collections is
 * not accepted as Arena state at all.
 */
export function isArenaStateShape(value: unknown): value is Dict {
  if (!isSupportedSnapshot(value)) return false;
  const progress = value.progress;
  return (
    isRecord(progress) &&
    Array.isArray(progress.submissions) &&
    Array.isArray(progress.typingAttempts) &&
    Array.isArray(progress.achievements) &&
    Array.isArray(value.rewardReceipts) &&
    Array.isArray(value.typingRewardEvidence)
  );
}

/**
 * A future schema belongs to a newer build. It must never be silently
 * migrated, overwritten, or interpreted with the current rules.
 */
export function isFutureSchemaVersion(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.schemaVersion === 'number' &&
    value.schemaVersion > ARENA_SCHEMA_VERSION
  );
}

function str(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function createFreshState(): ArenaPersistedState {
  return {
    schemaVersion: ARENA_SCHEMA_VERSION,
    baselineXp: TRUSTED_BASELINE_XP,
    rewardReceipts: [],
    typingRewardEvidence: [],
    quarantine: [],
    progress: {
      submissions: [],
      typingAttempts: [],
      achievements: [],
    },
  };
}

function quarantine(
  list: QuarantineEntry[],
  kind: QuarantineEntry['kind'],
  reason: string,
): void {
  list.push({ kind, reason, at: new Date().toISOString() });
}

function parseSubmissions(
  raw: unknown,
  issues: QuarantineEntry[],
): ArenaSubmission[] {
  if (!Array.isArray(raw)) return [];
  const submissions: ArenaSubmission[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) {
      quarantine(issues, 'submission', 'Malformed submission record.');
      continue;
    }
    const challengeId = str(entry.challengeId);
    const category = str(entry.category);
    const challenge = challengeId ? findChallenge(challengeId) : undefined;
    if (!challenge || !category || challenge.category !== category) {
      quarantine(issues, 'submission', 'Submission references an unknown challenge or category.');
      continue;
    }
    const passed = entry.passed;
    const submittedAt = entry.submittedAt;
    if (typeof passed !== 'boolean' || !isValidIsoTimestamp(submittedAt)) {
      quarantine(issues, 'submission', 'Submission has an invalid status or timestamp.');
      continue;
    }
    submissions.push({
      id: str(entry.id) ?? `sub-${submissions.length}`,
      challengeId: challenge.id,
      category: challenge.category,
      passed,
      submittedAt,
      mode: entry.mode === 'sql' || entry.mode === 'reasoning' ? entry.mode : 'static',
      detail: str(entry.detail) ?? undefined,
    });
  }
  return submissions;
}

function parseEvidence(
  raw: unknown,
  issues: QuarantineEntry[],
): TypingRewardEvidence[] {
  if (!Array.isArray(raw)) return [];
  const byDate = new Map<string, TypingRewardEvidence>();
  for (const entry of raw) {
    if (!isRecord(entry)) {
      quarantine(issues, 'typing-evidence', 'Malformed typing evidence record.');
      continue;
    }
    const istDate = entry.istDate;
    const earnedAt = entry.earnedAt;
    const mode = entry.mode;
    if (
      !isValidIstDate(istDate) ||
      !isValidIsoTimestamp(earnedAt) ||
      !isValidTypingMode(mode)
    ) {
      quarantine(issues, 'typing-evidence', 'Typing evidence is malformed.');
      continue;
    }
    const receiptKey = typingReceiptKey(istDate);
    if (entry.receiptKey !== receiptKey) {
      quarantine(issues, 'typing-evidence', 'Typing evidence receipt key does not match its date.');
      continue;
    }
    const existing = byDate.get(istDate);
    if (!existing || earnedAt < existing.earnedAt) {
      byDate.set(istDate, { istDate, receiptKey, earnedAt, mode });
    }
  }
  return [...byDate.values()].sort((a, b) => a.istDate.localeCompare(b.istDate));
}

function parseReceipts(
  raw: unknown,
  issues: QuarantineEntry[],
): RewardReceipt[] {
  if (!Array.isArray(raw)) return [];
  const byKey = new Map<string, RewardReceipt>();
  for (const entry of raw) {
    if (!isRecord(entry)) {
      quarantine(issues, 'receipt', 'Malformed reward receipt.');
      continue;
    }
    const key = str(entry.key);
    const actionType = str(entry.actionType);
    const referenceId = str(entry.referenceId);
    const points = num(entry.points);
    const awardedAt = entry.awardedAt;
    if (
      !key ||
      !actionType ||
      !VALID_ACTIONS.includes(actionType as RewardActionType) ||
      !referenceId ||
      points === null ||
      !isValidIsoTimestamp(awardedAt) ||
      !Number.isInteger(points) ||
      points <= 0
    ) {
      quarantine(issues, 'receipt', 'Malformed reward receipt.');
      continue;
    }
    const receipt: RewardReceipt = {
      key,
      actionType: actionType as RewardActionType,
      referenceId,
      points,
      awardedAt,
    };
    const existing = byKey.get(key);
    if (!existing || awardedAt < existing.awardedAt) {
      byKey.set(key, receipt);
    }
  }
  return [...byKey.values()];
}

function parseTypingAttempts(
  raw: unknown,
  issues: QuarantineEntry[],
): TypingAttempt[] {
  if (!Array.isArray(raw)) return [];
  const attempts: TypingAttempt[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) {
      quarantine(issues, 'typing-attempt', 'Malformed typing attempt.');
      continue;
    }
    const modeId = entry.modeId;
    const istDate = entry.istDate;
    const targetType = entry.targetType;
    const targetValue = num(entry.targetValue);
    const wpm = num(entry.wpm);
    const accuracy = num(entry.accuracy);
    const correctChars = num(entry.correctChars);
    const typedChars = num(entry.typedChars);
    const durationSec = num(entry.durationSec);
    const completedAt = entry.completedAt;
    if (
      !isValidTypingMode(modeId) ||
      !isValidIstDate(istDate) ||
      (targetType !== 'time' && targetType !== 'words') ||
      targetValue === null ||
      wpm === null ||
      accuracy === null ||
      correctChars === null ||
      typedChars === null ||
      durationSec === null ||
      !isValidIsoTimestamp(completedAt)
    ) {
      quarantine(issues, 'typing-attempt', 'Typing attempt is malformed.');
      continue;
    }
    const attempt: TypingAttempt = {
      id: str(entry.id) ?? `typing-${attempts.length}`,
      istDate,
      modeId,
      targetType,
      targetValue,
      wpm: Math.max(0, Math.round(wpm)),
      accuracy: Math.min(100, Math.max(0, Math.round(accuracy))),
      correctChars: Math.max(0, Math.round(correctChars)),
      typedChars: Math.max(0, Math.round(typedChars)),
      durationSec: Math.max(1, Math.round(durationSec)),
      completedAt,
    };
    if (entry.flagged === true) attempt.flagged = true;
    attempts.push(attempt);
  }
  return attempts.slice(-200);
}

function parseAchievements(
  raw: unknown,
  issues: QuarantineEntry[],
): AchievementUnlock[] {
  if (!Array.isArray(raw)) return [];
  const known = new Set(ACHIEVEMENT_DEFINITIONS.map((definition) => definition.id));
  const unlocks: AchievementUnlock[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) continue;
    const id = str(entry.id);
    const unlockedAt = entry.unlockedAt;
    if (!id || !known.has(id) || !isValidIsoTimestamp(unlockedAt)) {
      quarantine(issues, 'snapshot', 'Ignored malformed achievement record.');
      continue;
    }
    if (!unlocks.some((unlock) => unlock.id === id)) {
      unlocks.push({ id, unlockedAt });
    }
  }
  return unlocks;
}

/**
 * Reconciles persisted data against trusted rules. Corrupt values never inflate
 * XP: invalid receipts are quarantined, missing receipts are rebuilt only from
 * trusted challenge metadata and fixed XP rules.
 */
export function reconcileState(raw: unknown): ReconcileResult {
  if (raw === null || raw === undefined) {
    return { state: createFreshState(), repaired: false };
  }

  if (!isRecord(raw) || raw.schemaVersion !== ARENA_SCHEMA_VERSION) {
    const state = createFreshState();
    state.quarantine.push({
      kind: 'snapshot',
      reason: 'Unsupported or malformed persisted Arena snapshot; started fresh.',
      at: new Date().toISOString(),
    });
    return { state, repaired: true };
  }

  const issues: QuarantineEntry[] = [];
  let repaired = false;

  let baselineXp = TRUSTED_BASELINE_XP;
  if (raw.baselineXp !== TRUSTED_BASELINE_XP) {
    quarantine(issues, 'baseline', 'Persisted baseline did not match the trusted demo baseline.');
    repaired = true;
  }

  const progressRaw = isRecord(raw.progress) ? raw.progress : {};
  const submissions = parseSubmissions(progressRaw.submissions, issues);
  const typingAttempts = parseTypingAttempts(progressRaw.typingAttempts, issues);
  const achievements = parseAchievements(progressRaw.achievements, issues);
  let typingRewardEvidence = parseEvidence(raw.typingRewardEvidence, issues);
  let rewardReceipts = parseReceipts(raw.rewardReceipts, issues);

  // Evidence without a receipt reconstructs the fixed 20 XP reward.
  for (const evidence of typingRewardEvidence) {
    const key = typingReceiptKey(evidence.istDate);
    if (!rewardReceipts.some((receipt) => receipt.key === key)) {
      rewardReceipts.push({
        key,
        actionType: 'typing_sprint_completed',
        referenceId: evidence.istDate,
        points: XP_RULES.typing_sprint_completed,
        awardedAt: evidence.earnedAt,
      });
      repaired = true;
    }
  }

  const evidenceDates = new Set(typingRewardEvidence.map((entry) => entry.istDate));
  const validReceipts: RewardReceipt[] = [];

  for (const receipt of rewardReceipts) {
    if (receipt.actionType === 'typing_sprint_completed') {
      const expectedKey = `typing:${receipt.referenceId}`;
      const valid =
        isValidIstDate(receipt.referenceId) &&
        receipt.key === expectedKey &&
        receipt.points === XP_RULES.typing_sprint_completed &&
        evidenceDates.has(receipt.referenceId);
      if (valid) {
        validReceipts.push(receipt);
      } else {
        quarantine(issues, 'receipt', 'Typing receipt failed evidence validation.');
        repaired = true;
      }
      continue;
    }

    const match = /^challenge:(.+):(coding|debugging|sql|logic)$/.exec(receipt.key);
    if (!match) {
      quarantine(issues, 'receipt', 'Challenge receipt key has an invalid format.');
      repaired = true;
      continue;
    }
    const challenge = findChallenge(match[1]);
    const expectedAction = challenge ? CATEGORY_ACTION[challenge.category] : null;
    const hasPassingSubmission = submissions.some(
      (submission) =>
        submission.passed && submission.challengeId === match[1] && submission.category === match[2],
    );
    const valid =
      !!challenge &&
      challenge.category === match[2] &&
      receipt.actionType === expectedAction &&
      receipt.points === categoryXpPoints(challenge.category) &&
      hasPassingSubmission;
    if (valid) {
      validReceipts.push(receipt);
    } else {
      quarantine(issues, 'receipt', 'Challenge receipt failed trusted-rule validation.');
      repaired = true;
    }
  }
  rewardReceipts = validReceipts;

  // Passed submissions without a receipt rebuild it at the fixed rule value.
  // submission.xpAwarded is never stored or trusted.
  const seenChallenges = new Set(
    rewardReceipts
      .filter((receipt) => receipt.actionType !== 'typing_sprint_completed')
      .map((receipt) => receipt.key),
  );
  for (const submission of submissions) {
    if (!submission.passed) continue;
    const challenge = findChallenge(submission.challengeId);
    if (!challenge) continue;
    const key = challengeReceiptKey(challenge.id, challenge.category);
    if (seenChallenges.has(key)) continue;
    rewardReceipts.push({
      key,
      actionType: CATEGORY_ACTION[challenge.category],
      referenceId: challenge.id,
      points: categoryXpPoints(challenge.category),
      awardedAt: submission.submittedAt,
    });
    seenChallenges.add(key);
    repaired = true;
  }

  const existingQuarantine = Array.isArray(raw.quarantine)
    ? (raw.quarantine as ArenaPersistedState['quarantine']).slice(-50)
    : [];

  const state: ArenaPersistedState = {
    schemaVersion: ARENA_SCHEMA_VERSION,
    baselineXp,
    rewardReceipts,
    typingRewardEvidence,
    quarantine: [...existingQuarantine, ...issues].slice(-50),
    progress: {
      submissions,
      typingAttempts,
      achievements,
    },
  };

  return { state, repaired };
}

// ---------------------------------------------------------------------------
// Derived values
// ---------------------------------------------------------------------------

export function earnedXp(state: ArenaPersistedState): number {
  return state.rewardReceipts.reduce((sum, receipt) => sum + receipt.points, 0);
}

export function totalXp(state: ArenaPersistedState): number {
  return state.baselineXp + earnedXp(state);
}

export function solvedChallengeIds(state: ArenaPersistedState): string[] {
  const ids = new Set<string>();
  for (const submission of state.progress.submissions) {
    if (submission.passed) ids.add(submission.challengeId);
  }
  return [...ids];
}

export function achievementViews(
  state: ArenaPersistedState,
): AchievementView[] {
  const passed = state.progress.submissions.filter((submission) => submission.passed);
  const passedCategories = new Set(passed.map((submission) => submission.category));
  const solvedSql = passed.some((submission) => submission.category === 'sql');
  const solvedLogic = passed.some((submission) => submission.category === 'logic');
  const hasTypingEvidence = state.typingRewardEvidence.length > 0;
  const unlockedMap = new Map(
    state.progress.achievements.map((unlock) => [unlock.id, unlock.unlockedAt]),
  );

  const isUnlocked = (id: string): boolean => {
    switch (id) {
      case 'first-blood':
        return passed.length > 0;
      case 'typing-starter':
        return hasTypingEvidence || state.progress.typingAttempts.length > 0;
      case 'sql-solver':
        return solvedSql;
      case 'reasoning-thinker':
        return solvedLogic;
      case 'triple-threat':
        return passedCategories.size >= 3;
      case 'xp-hunter':
        return earnedXp(state) >= 300;
      default:
        return false;
    }
  };

  return ACHIEVEMENT_DEFINITIONS.map((definition) => {
    const unlocked = isUnlocked(definition.id);
    return {
      ...definition,
      unlocked,
      unlockedAt: unlocked ? unlockedMap.get(definition.id) ?? null : null,
    };
  });
}

function syncAchievements(
  state: ArenaPersistedState,
  at: string,
): AchievementUnlock[] {
  const views = achievementViews(state);
  const existing = new Map(state.progress.achievements.map((unlock) => [unlock.id, unlock]));
  let changed = false;
  for (const view of views) {
    if (view.unlocked && !existing.has(view.id)) {
      existing.set(view.id, { id: view.id, unlockedAt: at });
      changed = true;
    }
  }
  return changed ? [...existing.values()] : state.progress.achievements;
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

function appendSubmission(
  state: ArenaPersistedState,
  submission: ArenaSubmission,
): ArenaPersistedState {
  const submissions = [...state.progress.submissions, submission].slice(-300);
  return {
    ...state,
    progress: { ...state.progress, submissions },
  };
}

function claimReward(
  state: ArenaPersistedState,
  actionType: RewardActionType,
  referenceId: string,
  key: string,
  at: string,
): { state: ArenaPersistedState; awarded: number; alreadyClaimed: boolean } {
  if (state.rewardReceipts.some((receipt) => receipt.key === key)) {
    return { state, awarded: 0, alreadyClaimed: true };
  }
  const receipt: RewardReceipt = {
    key,
    actionType,
    referenceId,
    points: XP_RULES[actionType],
    awardedAt: at,
  };
  const next: ArenaPersistedState = {
    ...state,
    rewardReceipts: [...state.rewardReceipts, receipt],
    progress: {
      ...state.progress,
      achievements: syncAchievements(state, at),
    },
  };
  return { state: next, awarded: receipt.points, alreadyClaimed: false };
}

export interface TypingMutationResult {
  state: ArenaPersistedState;
  attempt: TypingAttempt;
  xpAwarded: number;
  alreadyEarnedToday: boolean;
  warning?: string;
}

export function recordTypingAttemptInState(
  state: ArenaPersistedState,
  input: TypingAttemptInput,
): TypingMutationResult {
  const now = new Date();
  const at = now.toISOString();
  const istDate = toIstDate(now);
  const mode = TYPING_MODES.find((entry) => entry.id === input.modeId);

  const attempt: TypingAttempt = {
    id: `typing-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    istDate,
    modeId: isValidTypingMode(input.modeId) ? input.modeId : (mode?.id ?? 'time-15'),
    targetType: input.targetType,
    targetValue: Math.max(1, Math.round(input.targetValue)),
    wpm: Math.max(0, Math.round(input.wpm)),
    accuracy: Math.min(100, Math.max(0, Math.round(input.accuracy))),
    correctChars: Math.max(0, Math.round(input.correctChars)),
    typedChars: Math.max(0, Math.round(input.typedChars)),
    durationSec: Math.max(1, Math.round(input.durationSec)),
    completedAt: at,
  };

  const key = typingReceiptKey(istDate);
  const alreadyEarnedToday = state.rewardReceipts.some((receipt) => receipt.key === key);

  const clockCheck = evaluateStateClock(state, now.getTime());
  if (!clockCheck.ok) {
    return {
      state,
      attempt: { ...attempt, flagged: true },
      xpAwarded: 0,
      alreadyEarnedToday,
      ...(clockCheck.warning ? { warning: clockCheck.warning } : {}),
    };
  }

  const timing = evaluateTypingTiming({
    typedChars: attempt.typedChars,
    correctChars: attempt.correctChars,
    durationSec: attempt.durationSec,
    interrupted: input.interrupted,
    clockAnomaly: input.clockAnomaly,
  });

  if (timing.suspicious && timing.reason === 'clock-anomaly') {
    return {
      state,
      attempt: { ...attempt, flagged: true },
      xpAwarded: 0,
      alreadyEarnedToday,
      ...(timing.message ? { warning: timing.message } : {}),
    };
  }

  if (timing.suspicious) {
    const flaggedAttempt: TypingAttempt = { ...attempt, flagged: true };
    let next: ArenaPersistedState = {
      ...state,
      progress: {
        ...state.progress,
        typingAttempts: [...state.progress.typingAttempts, flaggedAttempt].slice(-200),
      },
    };
    next = {
      ...next,
      progress: {
        ...next.progress,
        achievements: syncAchievements(next, at),
      },
    };
    return {
      state: next,
      attempt: flaggedAttempt,
      xpAwarded: 0,
      alreadyEarnedToday,
      ...(timing.message ? { warning: timing.message } : {}),
    };
  }

  let next: ArenaPersistedState = {
    ...state,
    progress: {
      ...state.progress,
      typingAttempts: [...state.progress.typingAttempts, attempt].slice(-200),
    },
  };

  let xpAwarded = 0;
  if (!alreadyEarnedToday) {
    next = addTypingEvidence(next, istDate, attempt.modeId, at);
    const claim = claimReward(
      next,
      'typing_sprint_completed',
      istDate,
      key,
      at,
    );
    next = claim.state;
    xpAwarded = claim.awarded;
  }

  next = {
    ...next,
    progress: {
      ...next.progress,
      achievements: syncAchievements(next, at),
    },
  };

  return { state: next, attempt, xpAwarded, alreadyEarnedToday };
}

export interface ChallengeMutationResult {
  state: ArenaPersistedState;
  passed: boolean;
  xpAwarded: number;
  alreadyClaimed: boolean;
  checks: Array<{ label: string; passed: boolean; detail?: string }>;
  sandboxValid: boolean;
  warning?: string;
}

function clockBlockedResult(
  state: ArenaPersistedState,
  warning: string | null,
): ChallengeMutationResult {
  return {
    state,
    passed: false,
    xpAwarded: 0,
    alreadyClaimed: false,
    sandboxValid: false,
    checks: [
      {
        label: 'Device clock check',
        passed: false,
        detail: warning ?? 'The device clock changed significantly; no XP was awarded.',
      },
    ],
    ...(warning ? { warning } : {}),
  };
}

function submissionId(prefix: string): string {
  const now = Date.now();
  return `${prefix}-${now}-${Math.random().toString(36).slice(2, 7)}`;
}

export function submitChallengeInState(
  state: ArenaPersistedState,
  input: ChallengeSubmissionInput,
): ChallengeMutationResult {
  const challenge = findChallenge(input.challengeId);
  if (
    !challenge ||
    (challenge.category !== 'coding' && challenge.category !== 'debugging')
  ) {
    return {
      state,
      passed: false,
      xpAwarded: 0,
      alreadyClaimed: false,
      sandboxValid: false,
      checks: [{ label: 'Unknown coding or debugging challenge', passed: false }],
    };
  }

  const clockCheck = evaluateStateClock(state, Date.now());
  if (!clockCheck.ok) return clockBlockedResult(state, clockCheck.warning);

  const evaluation =
    challenge.category === 'coding'
      ? evaluateCodingChallenge(challenge.id, input.code ?? '')
      : evaluateDebuggingChallenge(challenge.id, input.optionId, input.explanation);

  const at = new Date().toISOString();
  let next = appendSubmission(state, {
    id: submissionId('sub'),
    challengeId: challenge.id,
    category: challenge.category,
    passed: evaluation.passed,
    submittedAt: at,
    mode: 'static',
    detail:
      challenge.category === 'debugging'
        ? input.optionId
          ? `Selected ${input.optionId.toUpperCase()}`
          : undefined
        : undefined,
  });

  let xpAwarded = 0;
  let alreadyClaimed = false;
  if (evaluation.passed) {
    const key = challengeReceiptKey(challenge.id, challenge.category);
    const claim = claimReward(
      next,
      CATEGORY_ACTION[challenge.category],
      challenge.id,
      key,
      at,
    );
    next = claim.state;
    xpAwarded = claim.awarded;
    alreadyClaimed = claim.alreadyClaimed;
  }

  return {
    state: next,
    passed: evaluation.passed,
    xpAwarded,
    alreadyClaimed,
    checks: evaluation.checks,
    sandboxValid: true,
  };
}

export function submitReasoningInState(
  state: ArenaPersistedState,
  input: ReasoningSubmissionInput,
): ChallengeMutationResult {
  const challenge = findChallenge(input.challengeId);
  if (!challenge || challenge.category !== 'logic') {
    return {
      state,
      passed: false,
      xpAwarded: 0,
      alreadyClaimed: false,
      sandboxValid: false,
      checks: [{ label: 'Unknown reasoning challenge', passed: false }],
    };
  }

  const clockCheck = evaluateStateClock(state, Date.now());
  if (!clockCheck.ok) return clockBlockedResult(state, clockCheck.warning);

  const explanation = input.explanation ?? '';
  const validation = validateExplanation({
    explanation,
    contextTerms: getReasoningContextTerms(challenge.id),
  });
  const correct = isReasoningAnswerCorrect(challenge.id, input.optionId);
  const checks = [
    {
      label: 'Correct answer selected',
      passed: correct,
      detail: correct ? undefined : 'Re-read the scenario and eliminate one constraint at a time.',
    },
    {
      label: 'Explanation has at least 8 words',
      passed: validation.words >= 8,
      detail: `${validation.words} word(s) provided.`,
    },
    {
      label: 'Explanation addresses the scenario',
      passed: validation.relevant,
      detail: validation.relevant
        ? undefined
        : 'Mention an idea from the puzzle so the explanation is relevant.',
    },
    {
      label: 'Explanation is more than a keyword list',
      passed: !validation.keywordOnly,
      detail: validation.keywordOnly
        ? 'Write a sentence or two in your own words instead of listing keywords.'
        : undefined,
    },
  ];
  const passed = checks.every((check) => check.passed);

  const at = new Date().toISOString();
  let next = appendSubmission(state, {
    id: submissionId('sub'),
    challengeId: challenge.id,
    category: 'logic',
    passed,
    submittedAt: at,
    mode: 'reasoning',
    detail: input.optionId ? `Selected ${input.optionId.toUpperCase()}` : undefined,
  });

  let xpAwarded = 0;
  let alreadyClaimed = false;
  if (passed) {
    const key = challengeReceiptKey(challenge.id, 'logic');
    const claim = claimReward(next, CATEGORY_ACTION.logic, challenge.id, key, at);
    next = claim.state;
    xpAwarded = claim.awarded;
    alreadyClaimed = claim.alreadyClaimed;
  }

  return { state: next, passed, xpAwarded, alreadyClaimed, checks, sandboxValid: true };
}

export function submitSqlInState(
  state: ArenaPersistedState,
  input: SqlAttemptInput,
): ChallengeMutationResult {
  const challenge = findChallenge(input.challengeId);
  if (!challenge || challenge.category !== 'sql') {
    return {
      state,
      passed: false,
      xpAwarded: 0,
      alreadyClaimed: false,
      sandboxValid: false,
      checks: [{ label: 'Unknown SQL challenge', passed: false }],
    };
  }

  const clockCheck = evaluateStateClock(state, Date.now());
  if (!clockCheck.ok) return clockBlockedResult(state, clockCheck.warning);

  const comparison =
    input.valid && !input.error
      ? compareSqlResult({ columns: input.columns, rows: input.rows }, challenge.expected)
      : {
          columnsMatch: false,
          rowCountMatch: false,
          rowsMatch: false,
          passed: false,
        };

  const checks = input.valid
    ? [
        { label: 'Returned the expected columns', passed: comparison.columnsMatch },
        { label: 'Returned the expected row count', passed: comparison.rowCountMatch },
        { label: 'Returned the expected rows in order', passed: comparison.rowsMatch },
      ]
    : [{ label: 'Query passed sandbox validation', passed: false, detail: input.error }];

  const passed = input.valid && !input.error && comparison.passed;
  const at = new Date().toISOString();
  let next = appendSubmission(state, {
    id: submissionId('sub'),
    challengeId: challenge.id,
    category: 'sql',
    passed,
    submittedAt: at,
    mode: 'sql',
    detail: input.error,
  });

  let xpAwarded = 0;
  let alreadyClaimed = false;
  if (passed) {
    const key = challengeReceiptKey(challenge.id, 'sql');
    const claim = claimReward(next, CATEGORY_ACTION.sql, challenge.id, key, at);
    next = claim.state;
    xpAwarded = claim.awarded;
    alreadyClaimed = claim.alreadyClaimed;
  }

  return {
    state: next,
    passed,
    xpAwarded,
    alreadyClaimed,
    checks,
    sandboxValid: input.valid && !input.error,
  };
}

/**
 * Ordinary reset keeps earned rewards, typing evidence and the trusted
 * baseline. Typing history and failed attempts are cleared.
 */
export function resetProgressInState(state: ArenaPersistedState): ArenaPersistedState {
  const retainedSubmissions = state.progress.submissions.filter((submission) => {
    if (!submission.passed) return false;
    const challenge = findChallenge(submission.challengeId);
    if (!challenge) return false;
    const key = challengeReceiptKey(challenge.id, challenge.category);
    return state.rewardReceipts.some((receipt) => receipt.key === key);
  });

  return {
    ...state,
    progress: {
      submissions: retainedSubmissions,
      typingAttempts: [],
      achievements: state.progress.achievements,
    },
  };
}

export function achievementDefinitionsForTest(): string[] {
  return ACHIEVEMENT_DEFINITIONS.map((definition) => definition.id);
}

export function isKnownChallengeId(id: string): boolean {
  return !!findChallenge(id);
}

export function challengeDefinition(id: string): ArenaChallengeCatalogEntry | undefined {
  return findChallenge(id);
}
