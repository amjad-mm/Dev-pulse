import type {
  ArenaChallengeDefinition,
  ArenaSnapshot,
  ArenaSubmission,
  RewardReceipt,
} from '../../types/arena';
import {
  LOCAL_LOGIC_CHALLENGES,
  findLocalLogicChallenge,
  type LogicChallengeDefinition,
} from '../../data/fixtures/logic-challenges';
import { challengeReceiptKey } from '../../data/xp-rules';
import {
  getReasoningContextTerms,
  REASONING_MIN_WORDS,
  validateExplanation,
} from '../explanation-validation';
import type { CheckLine } from '../challenge-checks';
import { buildAchievements } from '../achievements';
import { getDefaultStorage, type StorageLike } from '../coding/drafts';

export const LOCAL_LOGIC_PROGRESS_KEY = 'devpulse:arena-logic-progress';
export const LOCAL_LOGIC_PROGRESS_VERSION = 1;

export const LOCAL_LOGIC_READ_ERROR =
  'Local reasoning progress could not be read from this browser.';
export const LOCAL_LOGIC_PARSE_ERROR =
  'Saved reasoning progress was unreadable and has been reset.';
export const LOCAL_LOGIC_WRITE_ERROR =
  'Reasoning progress was graded locally, but it could not be saved in this browser.';
export const LOCAL_LOGIC_OFFLINE_WARNING =
  'Arena sync is unavailable; reasoning progress is kept locally in this browser.';
export const LOCAL_LOGIC_NO_STORAGE_WARNING =
  'Reasoning progress is available for this session only because browser storage is unavailable.';

export interface LocalLogicCompletion {
  challengeId: string;
  optionId: string;
  explanation: string;
  xpAwarded: number;
  completedAt: string;
}

export type LocalLogicCompletions = Record<string, LocalLogicCompletion>;

export interface LocalLogicProgress {
  completions: LocalLogicCompletions;
}

export interface LocalLogicProgressReadResult {
  progress: LocalLogicProgress;
  warning: string | null;
}

export interface LocalLogicProgressWriteResult {
  ok: boolean;
  warning: string | null;
}

export interface LocalReasoningEvaluation {
  passed: boolean;
  correct: boolean;
  checks: CheckLine[];
  optionId: string;
  optionLabel: string | null;
  correctOptionId: string;
  correctOptionLabel: string | null;
  answerExplanation: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  return storage === undefined ? getDefaultStorage() : storage;
}

function emptyProgress(): LocalLogicProgress {
  return { completions: {} };
}

/**
 * Reads saved local-first reasoning completions. Corrupt or stale entries are
 * ignored so a bad storage value never blocks the reasoning workspace.
 */
export function readLocalLogicProgress(
  storage?: StorageLike | null,
): LocalLogicProgressReadResult {
  const target = resolveStorage(storage);
  if (!target) return { progress: emptyProgress(), warning: null };

  let raw: string | null;
  try {
    raw = target.getItem(LOCAL_LOGIC_PROGRESS_KEY);
  } catch {
    return { progress: emptyProgress(), warning: LOCAL_LOGIC_READ_ERROR };
  }
  if (!raw) return { progress: emptyProgress(), warning: null };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { progress: emptyProgress(), warning: LOCAL_LOGIC_PARSE_ERROR };
  }
  if (!isRecord(parsed) || !isRecord(parsed.completions)) {
    return { progress: emptyProgress(), warning: LOCAL_LOGIC_PARSE_ERROR };
  }

  const completions: LocalLogicCompletions = {};
  for (const [challengeId, rawRecord] of Object.entries(parsed.completions)) {
    const challenge = findLocalLogicChallenge(challengeId);
    if (!challenge || !isRecord(rawRecord)) continue;
    if (rawRecord.challengeId !== undefined && rawRecord.challengeId !== challengeId) {
      continue;
    }
    const optionId = typeof rawRecord.optionId === 'string' ? rawRecord.optionId : '';
    const completedAt =
      typeof rawRecord.completedAt === 'string' ? rawRecord.completedAt.trim() : '';
    if (!optionId || !completedAt) continue;
    if (!challenge.options.some((option) => option.id === optionId)) continue;

    completions[challengeId] = {
      challengeId,
      optionId,
      explanation: typeof rawRecord.explanation === 'string' ? rawRecord.explanation : '',
      xpAwarded: challenge.xp,
      completedAt,
    };
  }

  return { progress: { completions }, warning: null };
}

/** Persists local-first reasoning completions in browser storage. */
export function writeLocalLogicProgress(
  progress: Pick<LocalLogicProgress, 'completions'>,
  storage?: StorageLike | null,
): LocalLogicProgressWriteResult {
  const target = resolveStorage(storage);
  if (!target) {
    return { ok: false, warning: LOCAL_LOGIC_NO_STORAGE_WARNING };
  }
  try {
    target.setItem(
      LOCAL_LOGIC_PROGRESS_KEY,
      JSON.stringify({
        version: LOCAL_LOGIC_PROGRESS_VERSION,
        completions: progress.completions,
      }),
    );
    return { ok: true, warning: null };
  } catch {
    return { ok: false, warning: LOCAL_LOGIC_WRITE_ERROR };
  }
}

/**
 * Grades a local Logical Reasoning response entirely in the browser. The
 * explanation checks mirror the server contract: minimum words, relevance to
 * the scenario, and no keyword-only lists.
 */
export function evaluateLocalReasoningAnswer(
  challenge: LogicChallengeDefinition,
  input: { optionId?: string; explanation?: string },
): LocalReasoningEvaluation {
  const options = challenge.options ?? [];
  const optionId = typeof input.optionId === 'string' ? input.optionId : '';
  const option = options.find((entry) => entry.id === optionId) ?? null;
  const explanation = typeof input.explanation === 'string' ? input.explanation : '';
  const validation = validateExplanation({
    explanation,
    contextTerms: getReasoningContextTerms(challenge),
  });
  const explanationChecks: CheckLine[] = [
    {
      label: `Explanation has at least ${REASONING_MIN_WORDS} words`,
      passed: validation.words >= REASONING_MIN_WORDS,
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
  const explanationPassed = explanationChecks.every((check) => check.passed);

  const correctOptionId = challenge.metadata.correctOptionId;
  const correctOption =
    options.find((entry) => entry.id === correctOptionId) ?? null;
  const correct = option !== null && option.id === correctOptionId;

  return {
    passed: correct && explanationPassed,
    correct,
    checks: [
      {
        label: 'Correct answer selected',
        passed: correct,
        detail: correct
          ? undefined
          : option
            ? 'That option does not match the correct answer.'
            : 'Choose one of the provided options.',
      },
      ...explanationChecks,
    ],
    optionId,
    optionLabel: option?.label ?? null,
    correctOptionId,
    correctOptionLabel: correctOption?.label ?? null,
    answerExplanation: challenge.metadata.answerExplanation,
  };
}

export interface MergeLocalLogicSnapshotOptions {
  /**
   * True when `base` is a live authenticated Supabase snapshot: server
   * submissions/receipts/XP are authoritative and cached local completions do
   * not add XP on top of `profiles.total_xp`. False only for offline or
   * unauthenticated fallback snapshots built from the local cache.
   */
  online?: boolean;
}

function isReasoningRewardFor(receipt: RewardReceipt, challengeId: string): boolean {
  if (receipt.actionType !== 'reasoning_solved') return false;
  return (
    receipt.referenceId === challengeId ||
    receipt.referenceId.startsWith(`lr:${challengeId}:`) ||
    receipt.key === challengeReceiptKey(challengeId, 'reasoning_solved')
  );
}

/**
 * Merges the local 40-question reasoning catalog and locally cached progress
 * into an Arena snapshot.
 *
 * - Online (default): the Supabase snapshot is authoritative. Server-solved
 *   `lr-*` rows/submissions/receipts are preserved, non-`lr-*` legacy logic
 *   rows are dropped, the 40 curated questions are injected, and cached local
 *   completions never add XP on top of `profiles.total_xp`.
 * - Offline/unauthenticated fallback (`online: false`): cached completions are
 *   synthesized into submissions, receipts, solved ids, and XP (35 XP each).
 */
export function mergeLocalLogicSnapshot(
  base: ArenaSnapshot,
  progress: Pick<LocalLogicProgress, 'completions'>,
  warning?: string | null,
  options: MergeLocalLogicSnapshotOptions = {},
): ArenaSnapshot {
  const online = options.online !== false;
  const localIds = new Set(LOCAL_LOGIC_CHALLENGES.map((challenge) => challenge.id));
  const baseLogicRows = base.catalog.filter(
    (challenge) => challenge.category === 'logic',
  );
  const baseLrLogicById = new Map(
    baseLogicRows
      .filter((challenge) => localIds.has(challenge.id))
      .map((challenge) => [challenge.id, challenge]),
  );
  const droppedBaseLogicIds = new Set(
    baseLogicRows
      .map((challenge) => challenge.id)
      .filter((challengeId) => !localIds.has(challengeId)),
  );
  const catalog: ArenaChallengeDefinition[] = [
    ...base.catalog.filter((challenge) => challenge.category !== 'logic'),
    ...LOCAL_LOGIC_CHALLENGES.map(
      (challenge) => baseLrLogicById.get(challenge.id) ?? challenge,
    ),
  ];

  const persistenceWarning =
    [base.persistenceWarning, warning]
      .filter(
        (message): message is string =>
          typeof message === 'string' && message.trim().length > 0,
      )
      .join(' ') || null;

  if (online) {
    const submissions = base.submissions.filter(
      (submission) =>
        !droppedBaseLogicIds.has(submission.challengeId) &&
        (submission.category !== 'logic' || localIds.has(submission.challengeId)),
    );
    const rewardReceipts = base.rewardReceipts.filter((receipt) => {
      if (receipt.actionType !== 'reasoning_solved') return true;
      for (const challengeId of localIds) {
        if (isReasoningRewardFor(receipt, challengeId)) return true;
      }
      return false;
    });
    const solvedIds = new Set<string>();
    for (const challengeId of base.solvedChallengeIds) {
      if (droppedBaseLogicIds.has(challengeId)) continue;
      solvedIds.add(challengeId);
    }
    for (const submission of submissions) {
      if (
        submission.passed &&
        submission.category === 'logic' &&
        localIds.has(submission.challengeId)
      ) {
        solvedIds.add(submission.challengeId);
      }
    }
    const earnedXp = rewardReceipts.reduce(
      (sum, receipt) => sum + receipt.points,
      0,
    );
    return {
      ...base,
      totalXp: base.totalXp,
      earnedXp,
      solvedChallengeIds: [...solvedIds],
      submissions,
      rewardReceipts,
      achievements: buildAchievements(
        submissions,
        base.typingAttempts,
        base.typingEvidence,
        earnedXp,
        rewardReceipts,
      ),
      persistenceWarning,
      catalog,
    };
  }

  const completionEntries = LOCAL_LOGIC_CHALLENGES.map((challenge) => ({
    challenge,
    completion: progress.completions[challenge.id],
  }))
    .filter(
      (
        entry,
      ): entry is {
        challenge: LogicChallengeDefinition;
        completion: LocalLogicCompletion;
      } => entry.completion !== undefined,
    )
    .sort((left, right) =>
      left.completion.completedAt.localeCompare(right.completion.completedAt),
    );

  const basePassedIds = new Set(
    base.submissions
      .filter((submission) => submission.passed)
      .map((submission) => submission.challengeId),
  );
  const keptBaseSubmissions = base.submissions.filter(
    (submission) => !droppedBaseLogicIds.has(submission.challengeId),
  );
  const keptBaseReceipts = base.rewardReceipts.filter((receipt) => {
    if (receipt.actionType !== 'reasoning_solved') return true;
    for (const challengeId of droppedBaseLogicIds) {
      if (isReasoningRewardFor(receipt, challengeId)) return false;
    }
    for (const challengeId of localIds) {
      if (isReasoningRewardFor(receipt, challengeId)) return true;
    }
    return false;
  });

  const localSubmissions: ArenaSubmission[] = [];
  const addedReceipts: RewardReceipt[] = [];
  for (const { challenge, completion } of completionEntries) {
    const alreadyOnBase =
      base.solvedChallengeIds.includes(challenge.id) ||
      basePassedIds.has(challenge.id) ||
      keptBaseReceipts.some((receipt) =>
        isReasoningRewardFor(receipt, challenge.id),
      );
    if (alreadyOnBase) continue;

    localSubmissions.push({
      id: `local-logic-submission:${challenge.id}`,
      challengeId: challenge.id,
      category: 'logic',
      passed: true,
      submittedAt: completion.completedAt,
      mode: 'reasoning',
    });

    const key = challengeReceiptKey(challenge.id, 'reasoning_solved');
    if (
      keptBaseReceipts.some((receipt) => receipt.key === key) ||
      addedReceipts.some((receipt) => receipt.key === key)
    ) {
      continue;
    }
    addedReceipts.push({
      key,
      actionType: 'reasoning_solved',
      referenceId: challenge.id,
      points: challenge.xp,
      awardedAt: completion.completedAt,
    });
  }

  const submissions = [...keptBaseSubmissions, ...localSubmissions];
  const rewardReceipts = [...keptBaseReceipts, ...addedReceipts];
  const addedPoints = addedReceipts.reduce(
    (sum, receipt) => sum + receipt.points,
    0,
  );
  const baseEarnedXp = keptBaseReceipts.reduce(
    (sum, receipt) => sum + receipt.points,
    0,
  );
  const earnedXp = baseEarnedXp + addedPoints;
  const totalXp = base.totalXp + addedPoints;

  const solvedIds = new Set<string>();
  for (const challengeId of base.solvedChallengeIds) {
    if (droppedBaseLogicIds.has(challengeId)) continue;
    solvedIds.add(challengeId);
  }
  for (const { challenge } of completionEntries) {
    solvedIds.add(challenge.id);
  }

  return {
    ...base,
    totalXp,
    earnedXp,
    solvedChallengeIds: [...solvedIds],
    submissions,
    rewardReceipts,
    achievements: buildAchievements(
      submissions,
      base.typingAttempts,
      base.typingEvidence,
      earnedXp,
      rewardReceipts,
    ),
    persistenceWarning,
    catalog,
  };
}
