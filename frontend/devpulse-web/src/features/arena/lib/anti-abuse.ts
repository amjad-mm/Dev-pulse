/**
 * Local, conservative anti-abuse checks for typing sprints.
 *
 * This is a deterrent and data-quality guard for the local preview. It rejects
 * only clearly impossible timing so legitimate fast typists are never punished.
 */

/**
 * A sustained 30 characters/second is roughly 360 WPM, far beyond the human
 * typing record. Anything above this in a recorded sprint is not physically
 * plausible. Typical fast typists stay well below ~20 chars/second (~240 WPM).
 */
export const TYPING_MAX_PLAUSIBLE_CHARS_PER_SECOND = 30;

export const TYPING_IMPLAUSIBLE_SPEED_MESSAGE =
  'This sprint was not rewarded because the recorded speed is not physically plausible. Your existing progress was kept.';

export const TYPING_CLOCK_ANOMALY_MESSAGE =
  'This sprint was not rewarded because the device clock changed unexpectedly. Your existing progress was kept.';

export type TypingAbuseReason = 'none' | 'implausible-speed' | 'clock-anomaly';

export interface TypingTimingInput {
  typedChars: number;
  correctChars?: number;
  durationSec: number;
  /** A hidden tab, sleeper, or throttled timer interrupted the sprint. */
  interrupted?: boolean;
  /** The UI already detected a significant clock change during this sprint. */
  clockAnomaly?: boolean;
}

export interface TypingTimingEvaluation {
  suspicious: boolean;
  reason: TypingAbuseReason;
  message: string | null;
  charsPerSecond: number;
}

/**
 * Evaluates elapsed time + character count. Interruptions (tab switching,
 * suspension, throttled timers) are tolerated: they are not treated as
 * cheating, and the regular IST daily-reward rules still apply.
 */
export function evaluateTypingTiming(input: TypingTimingInput): TypingTimingEvaluation {
  const typedChars = Number.isFinite(input.typedChars)
    ? Math.max(0, Math.round(input.typedChars))
    : 0;
  const durationSec = Number.isFinite(input.durationSec)
    ? Math.max(1, input.durationSec)
    : 1;
  const charsPerSecond = typedChars / durationSec;

  if (input.clockAnomaly) {
    return {
      suspicious: true,
      reason: 'clock-anomaly',
      message: TYPING_CLOCK_ANOMALY_MESSAGE,
      charsPerSecond,
    };
  }

  if (typedChars > 0 && charsPerSecond > TYPING_MAX_PLAUSIBLE_CHARS_PER_SECOND) {
    return {
      suspicious: true,
      reason: 'implausible-speed',
      message: TYPING_IMPLAUSIBLE_SPEED_MESSAGE,
      charsPerSecond,
    };
  }

  return {
    suspicious: false,
    reason: 'none',
    message: null,
    charsPerSecond,
  };
}
