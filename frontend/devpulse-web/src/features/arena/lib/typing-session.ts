import {
  completionDurationSec,
  elapsedSecondsSince,
  hasTimedSprintExpired,
  shouldStartTypingTimer,
} from './typing';

/**
 * Wall-clock state for a single Typing Sprint attempt.
 *
 * The clock is intentionally dormant after reset() and only starts on the
 * first non-empty typed character. All methods take an explicit timestamp so
 * tests can use deterministic fake timers.
 */
export class TypingSprintClock {
  private startedAtMs: number | null = null;

  /** Clears any previous start timestamp for a fresh sprint. */
  reset(): void {
    this.startedAtMs = null;
  }

  get started(): boolean {
    return this.startedAtMs !== null;
  }

  get startedAt(): number | null {
    return this.startedAtMs;
  }

  /**
   * Starts the countdown once, on the first valid typing character.
   * Returns true only for the idle -> running transition.
   */
  maybeStart(
    previousTyped: string,
    nextTyped: string,
    nowMs: number,
  ): boolean {
    if (this.startedAtMs !== null) return false;
    if (!Number.isFinite(nowMs)) return false;
    if (!shouldStartTypingTimer(previousTyped, nextTyped)) return false;
    this.startedAtMs = nowMs;
    return true;
  }

  /** Whole elapsed seconds, floored at zero and inactive while idle. */
  elapsedSeconds(nowMs: number): number {
    return elapsedSecondsSince(this.startedAtMs, nowMs);
  }

  /** Rounded duration in whole seconds with an established one-second floor. */
  durationSec(nowMs: number): number {
    return completionDurationSec(this.startedAtMs, nowMs);
  }

  /** True only when the clock is running and reached the target time. */
  isExpired(targetTimeSec: number, nowMs: number): boolean {
    if (this.startedAtMs === null) return false;
    return hasTimedSprintExpired(targetTimeSec, this.elapsedSeconds(nowMs));
  }
}
