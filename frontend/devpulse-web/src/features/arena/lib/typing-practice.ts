import { countAlignedCorrect, wpmFromChars } from './typing';

/**
 * Pure state machine for 0 XP Practice Mode typing.
 *
 * Practice Mode never touches the Arena reward/XP pipeline or persistence;
 * these helpers only track the local drill attempt so they can be unit tested
 * deterministically.
 */
export interface PracticeTypingState {
  typed: string;
  /** Total character entries (including mistakes and later corrected chars). */
  keystrokes: number;
  /** Cumulative wrong character entries. */
  mistakes: number;
  startedAtMs: number | null;
  completedAtMs: number | null;
}

export function createPracticeState(): PracticeTypingState {
  return {
    typed: '',
    keystrokes: 0,
    mistakes: 0,
    startedAtMs: null,
    completedAtMs: null,
  };
}

export function isPracticeComplete(
  state: PracticeTypingState,
  targetText: string,
): boolean {
  return (
    state.completedAtMs !== null ||
    (targetText.length > 0 && state.typed.length >= targetText.length)
  );
}

export function applyPracticeChar(
  state: PracticeTypingState,
  char: string,
  targetText: string,
  nowMs: number,
): PracticeTypingState {
  if (typeof char !== 'string' || char.length !== 1) return state;
  if (char === '\n' || char === '\r') return state;
  if (isPracticeComplete(state, targetText)) return state;
  if (state.typed.length >= targetText.length) return state;

  const expected = targetText[state.typed.length] ?? '';
  const wrong = char !== expected;
  const typed = state.typed + char;
  const startedAtMs = state.startedAtMs ?? nowMs;
  const completed = typed.length >= targetText.length;
  return {
    typed,
    keystrokes: state.keystrokes + 1,
    mistakes: state.mistakes + (wrong ? 1 : 0),
    startedAtMs,
    completedAtMs: completed ? nowMs : null,
  };
}

export function applyPracticeBackspace(state: PracticeTypingState): PracticeTypingState {
  if (state.typed.length === 0) return state;
  if (state.completedAtMs !== null) return state;
  return {
    ...state,
    typed: state.typed.slice(0, -1),
  };
}

/**
 * Reconciles a raw input value (fallback for mobile/IME virtual keyboards)
 * into the same char/backspace state transitions as physical `keydown`.
 */
export function applyPracticeInputValue(
  state: PracticeTypingState,
  nextValue: string,
  targetText: string,
  nowMs: number,
): PracticeTypingState {
  const sanitized = String(nextValue ?? '').replace(/[\r\n]+/g, '');
  if (sanitized === state.typed) return state;

  let next = state;
  const commonLimit = Math.min(next.typed.length, sanitized.length);
  let commonPrefix = 0;
  while (
    commonPrefix < commonLimit &&
    next.typed[commonPrefix] === sanitized[commonPrefix]
  ) {
    commonPrefix += 1;
  }

  const deletions = next.typed.length - commonPrefix;
  for (let index = 0; index < deletions; index += 1) {
    next = applyPracticeBackspace(next);
  }

  const additions = sanitized.slice(commonPrefix);
  for (const char of additions) {
    next = applyPracticeChar(next, char, targetText, nowMs);
  }
  return next;
}

export interface PracticeMetrics {
  wpm: number;
  accuracy: number;
  mistakes: number;
  correctChars: number;
  typedChars: number;
  totalChars: number;
  elapsedSec: number;
  progressPercent: number;
  completed: boolean;
}

export function derivePracticeMetrics(
  state: PracticeTypingState,
  targetText: string,
  nowMs: number,
): PracticeMetrics {
  const elapsedMs =
    state.startedAtMs === null
      ? 0
      : Math.max(0, (state.completedAtMs ?? nowMs) - state.startedAtMs);
  const elapsedSec = elapsedMs / 1000;
  const correctChars = countAlignedCorrect(targetText, state.typed);
  const wpm = wpmFromChars(correctChars, elapsedSec);
  const accuracy =
    state.keystrokes === 0
      ? 100
      : Math.max(
          0,
          Math.min(
            100,
            Math.round(((state.keystrokes - state.mistakes) / state.keystrokes) * 100),
          ),
        );
  const totalChars = targetText.length;
  const progressPercent =
    totalChars === 0
      ? 0
      : Math.max(0, Math.min(100, Math.round((state.typed.length / totalChars) * 100)));
  return {
    wpm,
    accuracy,
    mistakes: state.mistakes,
    correctChars,
    typedChars: state.typed.length,
    totalChars,
    elapsedSec,
    progressPercent,
    completed: isPracticeComplete(state, targetText),
  };
}

/** `Xm Ys` formatting used for drill durations. */
export function formatPracticeDuration(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, totalSeconds) : 0;
  if (safe > 0 && safe < 60) {
    const roundedSeconds = Math.round(safe * 10) / 10;
    return `${roundedSeconds.toFixed(1)}s`;
  }
  const whole = Math.round(safe);
  const minutes = Math.floor(whole / 60);
  const seconds = whole % 60;
  return `${minutes}m ${seconds}s`;
}

/* -------------------------------------------------------------------------- */
/* Keyboard-driven drill engine (pure + testable)                             */
/* -------------------------------------------------------------------------- */

export interface PracticeKeyInput {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
}

export interface PracticeKeyResult {
  /** True when Practice Mode consumed the key as drill input. */
  handled: boolean;
  /** True when the event should call `preventDefault()` (Space/Enter/typing). */
  preventDefault: boolean;
  state: PracticeTypingState;
  /** Character fed into the drill, when a printable key was processed. */
  typedChar: string | null;
  /** Whether `typedChar` matched the target character. */
  wasCorrect: boolean | null;
  /** True when Backspace removed a character. */
  correction: boolean;
}

/**
 * Interprets one `keydown` for Practice Mode.
 *
 * - Space and Enter are always consumed with `preventDefault` so the page
 *   never scrolls or activates a stray control while drilling.
 * - Printable characters advance the drill (wrong chars are accepted, counted
 *   as mistakes, and can be fixed with Backspace).
 * - Modifier shortcuts (Ctrl/Meta/Alt) are never intercepted.
 */
export function applyPracticeKey(
  state: PracticeTypingState,
  input: PracticeKeyInput,
  targetText: string,
  nowMs: number,
): PracticeKeyResult {
  const unchanged: PracticeKeyResult = {
    handled: false,
    preventDefault: false,
    state,
    typedChar: null,
    wasCorrect: null,
    correction: false,
  };

  if (input.ctrlKey || input.metaKey || input.altKey || input.isComposing) {
    return unchanged;
  }
  if (isPracticeComplete(state, targetText)) return unchanged;
  if (input.key === 'Enter') {
    return { ...unchanged, handled: true, preventDefault: true };
  }
  if (input.key === 'Backspace') {
    const next = applyPracticeBackspace(state);
    return {
      handled: true,
      preventDefault: true,
      state: next,
      typedChar: null,
      wasCorrect: null,
      correction: next.typed.length < state.typed.length,
    };
  }

  const key = input.key;
  if (key !== ' ' && key.length !== 1) return unchanged;

  const expected = targetText[state.typed.length] ?? '';
  const next = applyPracticeChar(state, key, targetText, nowMs);
  if (next === state) {
    // Target length already exhausted (or drill not started yet).
    return { ...unchanged, handled: true, preventDefault: true };
  }
  return {
    handled: true,
    preventDefault: true,
    state: next,
    typedChar: key,
    wasCorrect: key === expected,
    correction: false,
  };
}

