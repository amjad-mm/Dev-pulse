import type {
  ArenaRepository,
  ArenaSnapshot,
  ChallengeSubmissionInput,
  ReasoningSubmissionInput,
  SubmissionOutcome,
  TypingAttemptInput,
  TypingAttemptOutcome,
} from '../types/arena';
import { SupabaseArenaRepository } from './supabase-arena-repository';
import {
  findLocalLogicChallenge,
  type LogicChallengeDefinition,
} from './fixtures/logic-challenges';
import { challengeReceiptKey } from './xp-rules';
import { toIstDate } from '../lib/date';
import { getDefaultStorage, type StorageLike } from '../lib/coding/drafts';
import {
  LOCAL_LOGIC_OFFLINE_WARNING,
  evaluateLocalReasoningAnswer,
  mergeLocalLogicSnapshot,
  readLocalLogicProgress,
  writeLocalLogicProgress,
  type LocalLogicCompletion,
  type LocalLogicCompletions,
  type LocalLogicProgress,
} from '../lib/logic/local-logic-progress';

export interface LocalFirstArenaRepositoryOptions {
  /** Underlying Supabase-backed repository for coding, typing, and battles. */
  base?: ArenaRepository;
  /**
   * Optional storage override for local reasoning progress. Pass `undefined`
   * (default) to resolve `window.localStorage` lazily on each operation.
   */
  storage?: StorageLike | null;
  now?: () => Date;
}

function combineWarnings(...warnings: Array<string | null | undefined>): string | null {
  const unique: string[] = [];
  for (const warning of warnings) {
    if (typeof warning !== 'string') continue;
    const trimmed = warning.trim();
    if (!trimmed || unique.includes(trimmed)) continue;
    unique.push(trimmed);
  }
  return unique.length > 0 ? unique.join(' ') : null;
}

function emptyBaseSnapshot(now: Date): ArenaSnapshot {
  return {
    viewer: { name: 'DevPulse Member', batch: '', track: '', avatar: '' },
    baselineXp: 0,
    totalXp: 0,
    earnedXp: 0,
    solvedChallengeIds: [],
    submissions: [],
    typingAttempts: [],
    typingEvidence: [],
    rewardReceipts: [],
    achievements: [],
    quarantineCount: 0,
    typingRewardToday: false,
    todayIstDate: toIstDate(now),
    persistenceWarning: null,
    catalog: [],
    leaderboard: [],
  };
}

/**
 * Local-first Arena repository wrapper.
 *
 * Logical Reasoning loads its 40 curated questions into the snapshot, submits
 * `lr-*` answers to Supabase first (persisting `challenge_submissions` and
 * awarding `reasoning_solved` server XP), and only falls back to local grading
 * plus the optional `devpulse:arena-logic-progress` browser cache when Supabase
 * is unavailable or the viewer is unauthenticated. Online snapshots never add
 * cached local XP on top of `profiles.total_xp`. Coding, typing, and legacy
 * reasoning IDs continue to delegate to the Supabase repository.
 */
export class LocalFirstArenaRepository implements ArenaRepository {
  private readonly base: ArenaRepository;
  private readonly storageOption: StorageLike | null | undefined;
  private readonly now: () => Date;
  private lastBaseSnapshot: ArenaSnapshot | null = null;
  private unsavedCompletions: LocalLogicCompletions = {};
  private tail: Promise<unknown> = Promise.resolve();

  constructor(options: LocalFirstArenaRepositoryOptions = {}) {
    this.base = options.base ?? new SupabaseArenaRepository();
    this.storageOption = options.storage;
    this.now = options.now ?? (() => new Date());
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.tail.then(() => task());
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private resolveStorage(): StorageLike | null {
    return this.storageOption === undefined
      ? getDefaultStorage()
      : this.storageOption;
  }

  private readProgress(): {
    progress: LocalLogicProgress;
    warning: string | null;
  } {
    const result = readLocalLogicProgress(this.resolveStorage());
    const completions =
      Object.keys(this.unsavedCompletions).length > 0
        ? { ...result.progress.completions, ...this.unsavedCompletions }
        : result.progress.completions;
    return {
      progress: { completions },
      warning: result.warning,
    };
  }

  private mergeSnapshot(
    base: ArenaSnapshot,
    operationWarning?: string | null,
    online = true,
  ): ArenaSnapshot {
    const read = this.readProgress();
    const warning = combineWarnings(read.warning, operationWarning);
    return mergeLocalLogicSnapshot(base, read.progress, warning, { online });
  }

  private cacheReasoningCompletion(
    challenge: LogicChallengeDefinition,
    input: ReasoningSubmissionInput,
  ): void {
    const storage = this.resolveStorage();
    if (!storage) return;
    const read = readLocalLogicProgress(storage);
    if (read.progress.completions[challenge.id]) return;
    const completion: LocalLogicCompletion = {
      challengeId: challenge.id,
      optionId: input.optionId,
      explanation: typeof input.explanation === 'string' ? input.explanation : '',
      xpAwarded: challenge.xp,
      completedAt: this.now().toISOString(),
    };
    // Best-effort offline cache mirror only; online server state stays authoritative.
    writeLocalLogicProgress(
      {
        completions: {
          ...read.progress.completions,
          [challenge.id]: completion,
        },
      },
      storage,
    );
  }

  async load(): Promise<ArenaSnapshot> {
    return this.enqueue(async () => {
      try {
        const base = await this.base.load();
        this.lastBaseSnapshot = base;
        return this.mergeSnapshot(base, undefined, true);
      } catch (error) {
        const fallbackBase =
          this.lastBaseSnapshot ?? emptyBaseSnapshot(this.now());
        const message =
          error instanceof Error
            ? error.message
            : typeof error === 'string'
              ? error
              : null;
        const warning = combineWarnings(LOCAL_LOGIC_OFFLINE_WARNING, message);
        return this.mergeSnapshot(fallbackBase, warning, false);
      }
    });
  }

  async recordTypingAttempt(
    input: TypingAttemptInput,
  ): Promise<TypingAttemptOutcome> {
    return this.enqueue(async () => {
      const outcome = await this.base.recordTypingAttempt(input);
      this.lastBaseSnapshot = outcome.snapshot;
      return {
        ...outcome,
        snapshot: this.mergeSnapshot(outcome.snapshot),
      };
    });
  }

  async submitChallenge(
    input: ChallengeSubmissionInput,
  ): Promise<SubmissionOutcome> {
    return this.enqueue(async () => {
      const outcome = await this.base.submitChallenge(input);
      this.lastBaseSnapshot = outcome.snapshot;
      return {
        ...outcome,
        snapshot: this.mergeSnapshot(outcome.snapshot),
      };
    });
  }

  async submitReasoningAnswer(
    input: ReasoningSubmissionInput,
  ): Promise<SubmissionOutcome> {
    return this.enqueue(async () => {
      const challenge = findLocalLogicChallenge(input.challengeId);
      if (!challenge) {
        const outcome = await this.base.submitReasoningAnswer(input);
        this.lastBaseSnapshot = outcome.snapshot;
        return {
          ...outcome,
          snapshot: this.mergeSnapshot(outcome.snapshot, undefined, true),
        };
      }
      try {
        const outcome = await this.base.submitReasoningAnswer(input);
        const unknownChallenge =
          !outcome.passed &&
          outcome.checks.some(
            (check) => check.label === 'Unknown reasoning challenge',
          );
        if (unknownChallenge) {
          return this.submitLocalReasoningAnswer(
            challenge,
            input,
            LOCAL_LOGIC_OFFLINE_WARNING,
          );
        }
        this.lastBaseSnapshot = outcome.snapshot;
        if (outcome.passed) {
          this.cacheReasoningCompletion(challenge, input);
        }
        return {
          ...outcome,
          snapshot: this.mergeSnapshot(outcome.snapshot, undefined, true),
        };
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : typeof error === 'string'
              ? error
              : null;
        return this.submitLocalReasoningAnswer(
          challenge,
          input,
          combineWarnings(LOCAL_LOGIC_OFFLINE_WARNING, message),
        );
      }
    });
  }

  private submitLocalReasoningAnswer(
    challenge: LogicChallengeDefinition,
    input: ReasoningSubmissionInput,
    baseWarning?: string | null,
  ): SubmissionOutcome {
    const baseSnapshot = this.lastBaseSnapshot ?? emptyBaseSnapshot(this.now());
    const read = this.readProgress();
    const evaluation = evaluateLocalReasoningAnswer(challenge, input);

    let xpAwarded = 0;
    let alreadyClaimed = false;
    let writeWarning: string | null = null;

    if (evaluation.passed) {
      const existing = read.progress.completions[challenge.id];
      const receiptKey = challengeReceiptKey(challenge.id, 'reasoning_solved');
      const alreadyRewardedOnBase =
        baseSnapshot.solvedChallengeIds.includes(challenge.id) ||
        baseSnapshot.submissions.some(
          (submission) => submission.challengeId === challenge.id && submission.passed,
        ) ||
        baseSnapshot.rewardReceipts.some(
          (receipt) =>
            receipt.actionType === 'reasoning_solved' &&
            (receipt.referenceId === challenge.id ||
              receipt.referenceId.startsWith(`lr:${challenge.id}:`) ||
              receipt.key === receiptKey),
        );

      if (existing || alreadyRewardedOnBase) {
        alreadyClaimed = true;
      } else {
        const completion: LocalLogicCompletion = {
          challengeId: challenge.id,
          optionId: evaluation.optionId,
          explanation: typeof input.explanation === 'string' ? input.explanation : '',
          xpAwarded: challenge.xp,
          completedAt: this.now().toISOString(),
        };
        const nextCompletions: LocalLogicCompletions = {
          ...read.progress.completions,
          [challenge.id]: completion,
        };
        const writeResult = writeLocalLogicProgress(
          { completions: nextCompletions },
          this.resolveStorage(),
        );
        if (writeResult.ok) {
          this.unsavedCompletions = {};
        } else {
          this.unsavedCompletions = {
            ...this.unsavedCompletions,
            [challenge.id]: completion,
          };
          writeWarning = writeResult.warning;
        }
        xpAwarded = challenge.xp;
      }
    }

    const snapshot = this.mergeSnapshot(
      baseSnapshot,
      combineWarnings(writeWarning, baseWarning),
      false,
    );
    const warning = combineWarnings(read.warning, writeWarning, baseWarning);
    return {
      passed: evaluation.passed,
      xpAwarded,
      alreadyClaimed,
      checks: evaluation.checks,
      snapshot,
      ...(warning ? { warning } : {}),
    };
  }
}
