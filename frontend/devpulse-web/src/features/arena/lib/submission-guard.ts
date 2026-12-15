/**
 * Client-side submission guard for Arena challenge workspaces.
 *
 * Blocks concurrent submissions and applies a short cooldown after a successful
 * submission to prevent accidental duplicates. Failed submissions, timeouts,
 * and cancellations re-enable immediately (no penalty). XP uniqueness is still
 * enforced by trusted reward receipts in state.
 */

export const DEFAULT_SUBMISSION_COOLDOWN_MS = 1_500;

export const SUBMISSION_IN_FLIGHT_MESSAGE =
  'A submission is already being processed. Please wait for it to finish.';

export const SUBMISSION_COOLDOWN_MESSAGE =
  'This submission was just saved. Please wait a moment before submitting again.';

export interface SubmissionGuardState {
  inFlight: boolean;
  cooldownUntilMs: number | null;
}

export type SubmissionBeginResult =
  | { allowed: true; state: SubmissionGuardState }
  | {
      allowed: false;
      reason: 'in-flight' | 'cooldown';
      message: string;
      state: SubmissionGuardState;
    };

export function createSubmissionGuardState(): SubmissionGuardState {
  return { inFlight: false, cooldownUntilMs: null };
}

export function beginSubmission(
  state: SubmissionGuardState,
  nowMs: number,
  cooldownMs: number = DEFAULT_SUBMISSION_COOLDOWN_MS,
): SubmissionBeginResult {
  if (state.inFlight) {
    return {
      allowed: false,
      reason: 'in-flight',
      message: SUBMISSION_IN_FLIGHT_MESSAGE,
      state,
    };
  }
  if (
    state.cooldownUntilMs !== null &&
    Number.isFinite(state.cooldownUntilMs) &&
    nowMs < state.cooldownUntilMs
  ) {
    return {
      allowed: false,
      reason: 'cooldown',
      message: SUBMISSION_COOLDOWN_MESSAGE,
      state,
    };
  }
  void cooldownMs;
  return {
    allowed: true,
    state: { inFlight: true, cooldownUntilMs: null },
  };
}

export function completeSubmission(
  state: SubmissionGuardState,
  nowMs: number,
  outcome: { succeeded: boolean },
  cooldownMs: number = DEFAULT_SUBMISSION_COOLDOWN_MS,
): SubmissionGuardState {
  void state;
  if (!outcome.succeeded) {
    return { inFlight: false, cooldownUntilMs: null };
  }
  const safeCooldown = Number.isFinite(cooldownMs) ? Math.max(0, cooldownMs) : 0;
  return {
    inFlight: false,
    cooldownUntilMs: nowMs + safeCooldown,
  };
}

export function cancelSubmission(_state: SubmissionGuardState): SubmissionGuardState {
  return { inFlight: false, cooldownUntilMs: null };
}

export function cooldownRemainingMs(state: SubmissionGuardState, nowMs: number): number {
  if (state.cooldownUntilMs === null || !Number.isFinite(state.cooldownUntilMs)) return 0;
  return Math.max(0, state.cooldownUntilMs - nowMs);
}
