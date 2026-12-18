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

/**
 * Merges the local 40-question reasoning catalog and locally saved progress
 * into a snapshot fetched from Supabase. Base logic rows are dropped so broken
 * or legacy rows never leak into the reasoning workspace.
 */
export function mergeLocalLogicSnapshot(
  base: ArenaSnapshot,
  progress: Pick<LocalLogicProgress, 'completions'>,
  warning?: string | null,
): ArenaSnapshot {
  const localIds = new Set(LOCAL_LOGIC_CHALLENGES.map((challenge) => challenge.id));
  const baseLogicIds = new Set(
    base.catalog
      .filter((challenge) => challenge.category === 'logic')
      .map((challenge) => challenge.id),
  );
  const droppedBaseLogicIds = new Set(
    [...baseLogicIds].filter((challengeId) => !localIds.has(challengeId)),
  );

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

  const localSubmissions: ArenaSubmission[] = completionEntries.map(
    ({ challenge, completion }) => ({
      id: `local-logic-submission:${challenge.id}`,
      challengeId: challenge.id,
      category: 'logic',
      passed: true,
      submittedAt: completion.completedAt,
      mode: 'reasoning',
    }),
  );
  const keptBaseSubmissions = base.submissions.filter(
    (submission) =>
      !localIds.has(submission.challengeId) &&
      !droppedBaseLogicIds.has(submission.challengeId),
  );
  const submissions = [...keptBaseSubmissions, ...localSubmissions];

  const baseReceiptKeys = new Set(
    base.rewardReceipts.map((receipt) => receipt.key),
  );
  const addedReceipts: RewardReceipt[] = [];
  for (const { challenge, completion } of completionEntries) {
    const key = challengeReceiptKey(challenge.id, 'reasoning_solved');
    if (baseReceiptKeys.has(key)) continue;
    const alreadyAdded = addedReceipts.some((receipt) => receipt.key === key);
    if (alreadyAdded) continue;
    addedReceipts.push({
      key,
      actionType: 'reasoning_solved',
      referenceId: challenge.id,
      points: completion.xpAwarded,
      awardedAt: completion.completedAt,
    });
  }
  const rewardReceipts = [...base.rewardReceipts, ...addedReceipts];
  const addedPoints = addedReceipts.reduce(
    (sum, receipt) => sum + receipt.points,
    0,
  );
  const earnedXp = base.earnedXp + addedPoints;
  const totalXp = base.totalXp + addedPoints;

  const solvedIds = new Set<string>();
  for (const challengeId of base.solvedChallengeIds) {
    if (droppedBaseLogicIds.has(challengeId)) continue;
    solvedIds.add(challengeId);
  }
  for (const { challenge } of completionEntries) {
    solvedIds.add(challenge.id);
  }
  const solvedChallengeIds = [...solvedIds];

  const catalog: ArenaChallengeDefinition[] = [
    ...base.catalog.filter((challenge) => challenge.category !== 'logic'),
    ...LOCAL_LOGIC_CHALLENGES,
  ];

  const persistenceWarning =
    [base.persistenceWarning, warning]
      .filter(
        (message): message is string =>
          typeof message === 'string' && message.trim().length > 0,
      )
      .join(' ') || null;

  return {
    ...base,
    totalXp,
    earnedXp,
    solvedChallengeIds,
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
