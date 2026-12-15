import type { ArenaPersistedState } from '../types/arena';

/**
 * Conservative local clock protection.
 *
 * The guard only reacts to significant changes. Small NTP/sync adjustments and
 * normal elapsed time (including sleep/suspension) are tolerated. It never
 * rewrites receipts or evidence and never grants extra XP.
 */
export const CLOCK_TOLERANCE_MS = 5 * 60_000;
export const CLOCK_FORWARD_SUSPICIOUS_MS = 10 * 60_000;

export const CLOCK_BACKWARD_WARNING =
  'Your device clock moved backward significantly. This action was not rewarded, and your saved progress was left unchanged.';

export const CLOCK_FORWARD_WARNING =
  'Your device clock jumped forward unexpectedly. This action was not rewarded, and your saved progress was left unchanged.';

export type ClockTransitionKind = 'ok' | 'backward' | 'forward';

export interface ClockPoint {
  wallMs: number;
  monotonicMs?: number;
}

export interface ClockCheck {
  kind: ClockTransitionKind;
  ok: boolean;
  driftMs: number;
  warning: string | null;
}

function ok(driftMs = 0): ClockCheck {
  return { kind: 'ok', ok: true, driftMs, warning: null };
}

/**
 * Compares two observations. A significant backward wall-clock change is always
 * flagged. A forward jump is only flagged when the wall clock moved far more
 * than the monotonic elapsed time, which distinguishes a clock change from a
 * device sleep or tab suspension.
 */
export function checkClockTransition(previous: ClockPoint, current: ClockPoint): ClockCheck {
  if (!Number.isFinite(previous.wallMs) || !Number.isFinite(current.wallMs)) {
    return {
      kind: 'backward',
      ok: false,
      driftMs: 0,
      warning: CLOCK_BACKWARD_WARNING,
    };
  }

  const wallDelta = current.wallMs - previous.wallMs;

  if (wallDelta < -CLOCK_TOLERANCE_MS) {
    return {
      kind: 'backward',
      ok: false,
      driftMs: wallDelta,
      warning: CLOCK_BACKWARD_WARNING,
    };
  }

  const hasMonotonic =
    typeof previous.monotonicMs === 'number' &&
    Number.isFinite(previous.monotonicMs) &&
    typeof current.monotonicMs === 'number' &&
    Number.isFinite(current.monotonicMs);

  if (hasMonotonic && wallDelta > CLOCK_FORWARD_SUSPICIOUS_MS) {
    const monotonicDelta = (current.monotonicMs as number) - (previous.monotonicMs as number);
    if (wallDelta - monotonicDelta > CLOCK_FORWARD_SUSPICIOUS_MS) {
      return {
        kind: 'forward',
        ok: false,
        driftMs: wallDelta - monotonicDelta,
        warning: CLOCK_FORWARD_WARNING,
      };
    }
  }

  return ok(wallDelta);
}

/** The latest timestamp already trusted in persisted Arena progress. */
export function latestTrustedTimestampMs(state: ArenaPersistedState): number | null {
  const candidates: Array<unknown> = [];
  for (const receipt of state.rewardReceipts) candidates.push(receipt.awardedAt);
  for (const evidence of state.typingRewardEvidence) candidates.push(evidence.earnedAt);
  for (const submission of state.progress.submissions) candidates.push(submission.submittedAt);
  for (const attempt of state.progress.typingAttempts) candidates.push(attempt.completedAt);
  for (const unlock of state.progress.achievements) candidates.push(unlock.unlockedAt);
  for (const entry of state.quarantine) candidates.push(entry.at);

  let latest: number | null = null;
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const time = Date.parse(candidate);
    if (!Number.isFinite(time)) continue;
    if (latest === null || time > latest) latest = time;
  }
  return latest;
}

/**
 * State-level rollback protection: if the device clock is now significantly
 * earlier than trusted progress, the mutation must not award XP or rewrite
 * receipts/evidence.
 */
export function evaluateStateClock(state: ArenaPersistedState, nowMs: number): ClockCheck {
  if (!Number.isFinite(nowMs)) {
    return {
      kind: 'backward',
      ok: false,
      driftMs: 0,
      warning: CLOCK_BACKWARD_WARNING,
    };
  }
  const anchor = latestTrustedTimestampMs(state);
  if (anchor === null) return ok(0);
  const driftMs = nowMs - anchor;
  if (driftMs < -CLOCK_TOLERANCE_MS) {
    return {
      kind: 'backward',
      ok: false,
      driftMs,
      warning: CLOCK_BACKWARD_WARNING,
    };
  }
  return ok(driftMs);
}

export function monotonicNow(): number {
  if (
    typeof performance !== 'undefined' &&
    typeof performance.now === 'function' &&
    Number.isFinite(performance.now())
  ) {
    return performance.now();
  }
  return Date.now();
}
