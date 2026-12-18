import type {
  LiveBattleAnswerView,
  LiveBattleCompletionReason,
  LiveBattleDifficulty,
  LiveBattleQuestionCount,
} from '../../types/live-battle';

export const BATTLE_XP_WINNER = 75;
export const BATTLE_XP_RUNNER_UP = 25;
export const BATTLE_COUNTDOWN_SECONDS = 3;
export const BATTLE_INTRO_MS = 1_500;
export const BATTLE_OPPONENT_GRACE_MS = 30_000;
export const BATTLE_FALLBACK_POLL_MS = 12_000;
export const BATTLE_RECONNECT_BASE_MS = 900;
export const BATTLE_RECONNECT_MAX_MS = 8_000;

const SIX_DIGIT_MIN = 100_000;
const SIX_DIGIT_RANGE = 900_000;

function defaultRandom(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    return buffer[0] / 0x1_0000_0000;
  }
  return Math.random();
}

/**
 * Creates a unique-looking 6-digit room code (100000–999999).
 * `existing` prevents collisions with open rooms; `rng` makes it testable.
 */
export function generateRoomCode(
  existing: Iterable<string> = [],
  rng: () => number = defaultRandom,
): string {
  const taken = new Set<string>();
  for (const code of existing) {
    const normalized = String(code).trim();
    if (normalized.length > 0) taken.add(normalized);
  }
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const value = SIX_DIGIT_MIN + Math.floor(Math.max(0, Math.min(0.999999, rng())) * SIX_DIGIT_RANGE);
    const code = String(value).padStart(6, '0');
    if (!taken.has(code)) return code;
  }
  throw new Error('Could not allocate a unique room code. Please try again.');
}

/** Deterministic hash used to seed the question shuffle. */
export function hashSeed(seed: string): number {
  let hash = 2_166_136_261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const output = [...items];
  for (let index = output.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    const current = output[index];
    output[index] = output[swapIndex];
    output[swapIndex] = current;
  }
  return output;
}

/**
 * Picks 1–2 lightweight questions from the catalog for the selected
 * difficulty. If that difficulty is sparse, the pool is widened so a match can
 * always start (the lobby still displays the host's chosen difficulty).
 */
export function selectBattleQuestions<T extends { id: string; difficulty: string }>(
  pool: readonly T[],
  difficulty: LiveBattleDifficulty,
  count: LiveBattleQuestionCount,
  seed = '',
): T[] {
  const wanted = Math.max(1, Math.min(2, count));
  const unique = new Map<string, T>();
  for (const challenge of pool) {
    if (challenge && typeof challenge.id === 'string' && !unique.has(challenge.id)) {
      unique.set(challenge.id, challenge);
    }
  }
  const all = [...unique.values()];
  if (all.length === 0) return [];

  const random = mulberry32(hashSeed(seed || difficulty));
  const preferred = shuffle(
    all.filter((challenge) => challenge.difficulty === difficulty),
    random,
  );
  const selected: T[] = preferred.slice(0, wanted);
  if (selected.length < wanted) {
    const selectedIds = new Set(selected.map((challenge) => challenge.id));
    const fallback = shuffle(
      all.filter((challenge) => !selectedIds.has(challenge.id)),
      random,
    );
    for (const challenge of fallback) {
      if (selected.length >= wanted) break;
      selected.push(challenge);
    }
  }
  return selected;
}

export function battleChannelName(battleId: string): string {
  return `arena-battle:${battleId}`;
}

export function isBattleCountdownOver(
  countdownEndsAt: number | null | undefined,
  nowMs = Date.now(),
): boolean {
  return typeof countdownEndsAt === 'number' && nowMs >= countdownEndsAt;
}

export function countdownLabel(
  countdownEndsAt: number | null | undefined,
  nowMs = Date.now(),
): '3' | '2' | '1' | 'BATTLE!' | null {
  if (typeof countdownEndsAt !== 'number') return null;
  const remaining = countdownEndsAt - nowMs;
  if (remaining <= 0) return 'BATTLE!';
  const seconds = Math.ceil(remaining / 1_000);
  if (seconds >= 3) return '3';
  if (seconds === 2) return '2';
  return '1';
}

export interface BattleAnswerStats {
  solvedCount: number;
  totalQuestions: number;
  allSolved: boolean;
  finishedAt: string | null;
  totalSolveMs: number;
  lastSubmittedAt: string | null;
}

export function computeAnswerStats(
  answers: readonly LiveBattleAnswerView[],
  startedAt: string | null,
): BattleAnswerStats {
  const startedMs = startedAt ? Date.parse(startedAt) : NaN;
  let solvedCount = 0;
  let totalSolveMs = 0;
  let lastSubmittedAt: string | null = null;
  let finishedAtMs = -Infinity;

  for (const answer of answers) {
    if (answer.submittedAt) {
      lastSubmittedAt = answer.submittedAt;
    }
    if (!answer.passed || !answer.submittedAt) continue;
    solvedCount += 1;
    const submittedMs = Date.parse(answer.submittedAt);
    if (Number.isFinite(submittedMs)) {
      if (Number.isFinite(startedMs)) {
        totalSolveMs += Math.max(0, submittedMs - startedMs);
      }
      if (submittedMs > finishedAtMs) finishedAtMs = submittedMs;
    }
  }

  const allSolved = answers.length > 0 && solvedCount === answers.length;
  return {
    solvedCount,
    totalQuestions: answers.length,
    allSolved,
    finishedAt:
      allSolved && Number.isFinite(finishedAtMs)
        ? new Date(finishedAtMs).toISOString()
        : null,
    totalSolveMs,
    lastSubmittedAt,
  };
}

export interface BattleOutcomeInput {
  challengerId: string;
  opponentId: string | null;
  challengerAnswers: readonly LiveBattleAnswerView[];
  opponentAnswers: readonly LiveBattleAnswerView[];
  startedAt: string | null;
  endsAt: string | null;
  nowMs?: number;
  timedOut?: boolean;
  forfeitedBy?: string | null;
}

export interface BattleOutcome {
  complete: boolean;
  winnerId: string | null;
  reason: LiveBattleCompletionReason;
  timedOut: boolean;
  challengerSolved: number;
  opponentSolved: number;
  challengerFinishedAt: string | null;
  opponentFinishedAt: string | null;
}

/**
 * Resolves the winner for a 1v1 battle.
 *
 * Order of precedence:
 * 1. Forfeit.
 * 2. First player to solve every question.
 * 3. If both solved every question, the earlier `finishedAt` wins.
 * 4. On timeout, the player with more solved questions wins; equal solved
 *    counts fall back to total solve time, then a draw.
 */
export function resolveBattleOutcome(input: BattleOutcomeInput): BattleOutcome {
  const nowMs = input.nowMs ?? Date.now();
  const endsMs = input.endsAt ? Date.parse(input.endsAt) : NaN;
  const timedOut =
    input.timedOut ?? (Number.isFinite(endsMs) ? nowMs >= endsMs : false);
  const challenger = computeAnswerStats(input.challengerAnswers, input.startedAt);
  const opponent = computeAnswerStats(input.opponentAnswers, input.startedAt);

  const base = {
    timedOut,
    challengerSolved: challenger.solvedCount,
    opponentSolved: opponent.solvedCount,
    challengerFinishedAt: challenger.finishedAt,
    opponentFinishedAt: opponent.finishedAt,
  };

  if (input.forfeitedBy) {
    const winnerId =
      input.forfeitedBy === input.challengerId
        ? input.opponentId
        : input.forfeitedBy === input.opponentId
          ? input.challengerId
          : null;
    return { ...base, complete: true, winnerId, reason: 'forfeit' };
  }

  if (!input.opponentId) {
    return { ...base, complete: timedOut, winnerId: null, reason: 'draw' };
  }

  if (challenger.allSolved && !opponent.allSolved) {
    return {
      ...base,
      complete: true,
      winnerId: input.challengerId,
      reason: 'first-solve',
    };
  }
  if (opponent.allSolved && !challenger.allSolved) {
    return {
      ...base,
      complete: true,
      winnerId: input.opponentId,
      reason: 'first-solve',
    };
  }
  if (challenger.allSolved && opponent.allSolved) {
    const challengerAt = Date.parse(challenger.finishedAt ?? '');
    const opponentAt = Date.parse(opponent.finishedAt ?? '');
    if (Number.isFinite(challengerAt) && Number.isFinite(opponentAt)) {
      if (challengerAt < opponentAt) {
        return { ...base, complete: true, winnerId: input.challengerId, reason: 'all-solved' };
      }
      if (opponentAt < challengerAt) {
        return { ...base, complete: true, winnerId: input.opponentId, reason: 'all-solved' };
      }
    }
    return { ...base, complete: true, winnerId: null, reason: 'draw' };
  }

  if (!timedOut) {
    return { ...base, complete: false, winnerId: null, reason: 'draw' };
  }

  if (challenger.solvedCount !== opponent.solvedCount) {
    return {
      ...base,
      complete: true,
      winnerId:
        challenger.solvedCount > opponent.solvedCount
          ? input.challengerId
          : input.opponentId,
      reason: 'timeout',
    };
  }

  if (challenger.solvedCount > 0 && challenger.totalSolveMs !== opponent.totalSolveMs) {
    return {
      ...base,
      complete: true,
      winnerId:
        challenger.totalSolveMs < opponent.totalSolveMs
          ? input.challengerId
          : input.opponentId,
      reason: 'timeout',
    };
  }

  return { ...base, complete: true, winnerId: null, reason: 'draw' };
}

export interface BattleXpInput {
  viewerId: string;
  winnerId: string | null;
  /** Retained for caller compatibility; payout is fixed by the server action table. */
  allSolved: boolean;
  /** Retained for caller compatibility; no separate early-finish payout exists. */
  finishedBeforeTimeout: boolean;
  /** Player who forfeited, when the battle ended by forfeit. */
  forfeitedBy?: string | null;
  cancelledBeforeStart?: boolean;
}

/**
 * Product XP policy aligned with the server `award_activity_xp` payouts:
 * - Winner: +75 XP (`battle_won`).
 * - Runner-up or draw: +25 XP (`battle_completed`).
 * - Forfeit: the player who forfeited earns 0; the winner still earns +75 XP.
 * - Cancelled before start: 0 XP.
 */
export function calculateBattleXp(input: BattleXpInput): number {
  if (input.cancelledBeforeStart) return 0;
  if (input.forfeitedBy) {
    if (input.forfeitedBy === input.viewerId) return 0;
    return input.winnerId === input.viewerId ? BATTLE_XP_WINNER : 0;
  }
  if (input.winnerId === input.viewerId) return BATTLE_XP_WINNER;
  return BATTLE_XP_RUNNER_UP;
}

export function isFinishedBeforeTimeout(
  finishedAt: string | null,
  endsAt: string | null,
): boolean {
  if (!finishedAt || !endsAt) return false;
  const finishedMs = Date.parse(finishedAt);
  const endsMs = Date.parse(endsAt);
  return Number.isFinite(finishedMs) && Number.isFinite(endsMs) && finishedMs <= endsMs;
}

export function formatBattleClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
