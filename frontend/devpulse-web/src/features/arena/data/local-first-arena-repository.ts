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
 * Logical Reasoning is fully local: the curated 40-question catalog is always
 * merged into the snapshot, and `lr-*` answers are graded and persisted in the
 * browser without calling Supabase RPCs. Coding, typing, and legacy reasoning
 * IDs continue to delegate to the Supabase repository.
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
  ): ArenaSnapshot {
    const read = this.readProgress();
    const warning = combineWarnings(read.warning, operationWarning);
    return mergeLocalLogicSnapshot(base, read.progress, warning);
  }

  async load(): Promise<ArenaSnapshot> {
    return this.enqueue(async () => {
      const base = await this.base.load();
      this.lastBaseSnapshot = base;
      return this.mergeSnapshot(base);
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
          snapshot: this.mergeSnapshot(outcome.snapshot),
        };
      }
      return this.submitLocalReasoningAnswer(challenge, input);
    });
  }

  private submitLocalReasoningAnswer(
    challenge: LogicChallengeDefinition,
    input: ReasoningSubmissionInput,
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
      const alreadyRewardedOnBase = baseSnapshot.rewardReceipts.some(
        (receipt) => receipt.key === receiptKey,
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
          xpAwarded = challenge.xp;
        } else {
          this.unsavedCompletions = {
            ...this.unsavedCompletions,
            [challenge.id]: completion,
          };
          writeWarning = writeResult.warning;
          xpAwarded = challenge.xp;
        }
      }
    }

    const snapshot = this.mergeSnapshot(baseSnapshot, writeWarning);
    const warning = combineWarnings(read.warning, writeWarning);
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
