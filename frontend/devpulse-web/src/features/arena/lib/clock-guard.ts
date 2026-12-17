/**
 * Conservative local clock protection.
 *
 * The guard only reacts to significant changes. Small NTP/sync adjustments and
 * normal elapsed time (including sleep/suspension) are tolerated. It never
 * grants extra XP.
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
