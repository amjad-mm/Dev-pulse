import type { TypingSetup } from '../types/arena';
import { countWords } from './typing-modes';
import { TYPING_PASSAGES } from '../data/fixtures/typing-texts';

/** How many words are needed to fill a sprint without running out of text. */
export function requiredWordCount(setup: TypingSetup): number {
  if (setup.targetType === 'words') {
    return Math.max(1, setup.targetValue);
  }
  // Generous headroom for fast typists across 120 seconds.
  return Math.max(80, setup.targetValue * 5);
}

export function buildTypingText(setup: TypingSetup): string {
  const needed = requiredWordCount(setup);
  const sourcePassages =
    setup.passage && setup.passage.trim().length > 0
      ? [setup.passage.trim()]
      : TYPING_PASSAGES;

  const words: string[] = [];
  let index = 0;
  while (words.length < needed) {
    const passage = sourcePassages[index % sourcePassages.length];
    const passageWords = passage.split(/\s+/);
    for (const word of passageWords) {
      if (words.length >= needed) break;
      words.push(word);
    }
    index += 1;
    // Guard against pathological empty passages.
    if (index > needed + sourcePassages.length + 2) break;
  }

  const text = words.join(' ');
  return setup.targetType === 'words'
    ? trimToWords(text, setup.targetValue)
    : text;
}

export function trimToWords(text: string, targetWords: number): string {
  const words = text.trim().split(/\s+/);
  return words.slice(0, Math.max(1, targetWords)).join(' ');
}

export interface TypingMetrics {
  correctChars: number;
  typedChars: number;
  accuracy: number;
  wpm: number;
  progress: number;
}

export function computeTypingMetrics(input: {
  targetText: string;
  typedText: string;
  elapsedSec: number;
  cumulativeTyped: number;
  cumulativeCorrect: number;
}): TypingMetrics {
  const target = input.targetText;
  const typed = input.typedText;
  let alignedCorrect = 0;
  for (let i = 0; i < typed.length && i < target.length; i += 1) {
    if (typed[i] === target[i]) alignedCorrect += 1;
  }

  const accuracy =
    input.cumulativeTyped === 0
      ? 100
      : Math.round((input.cumulativeCorrect / input.cumulativeTyped) * 100);

  const minutes = Math.max(input.elapsedSec, 1) / 60;
  const wpm = Math.round(alignedCorrect / 5 / minutes);
  const progress =
    target.length === 0 ? 0 : Math.min(100, Math.round((typed.length / target.length) * 100));

  return {
    correctChars: alignedCorrect,
    typedChars: typed.length,
    accuracy: Math.min(100, Math.max(0, accuracy)),
    wpm: Math.max(0, wpm),
    progress,
  };
}

export function typedWordCount(text: string): number {
  return countWords(text);
}

export function wpmFromChars(correctChars: number, elapsedSec: number): number {
  const minutes = Math.max(elapsedSec, 1) / 60;
  return Math.max(0, Math.round(correctChars / 5 / minutes));
}

/** Number of characters that match the target passage at the same index. */
export function countAlignedCorrect(targetText: string, typedText: string): number {
  let correct = 0;
  const limit = Math.min(targetText.length, typedText.length);
  for (let index = 0; index < limit; index += 1) {
    if (targetText[index] === typedText[index]) correct += 1;
  }
  return correct;
}

/**
 * Single source of truth for live and final Typing Sprint metrics.
 * Mirrors the established rules: 5 characters = 1 word, a one-second floor
 * for speed, aligned character matching, and 100% accuracy for no input.
 */
export function computeSprintMetrics(input: {
  targetText: string;
  typedText: string;
  elapsedSec: number;
}): TypingMetrics {
  const targetText = input.targetText ?? '';
  const typedText = input.typedText ?? '';
  const correctChars = countAlignedCorrect(targetText, typedText);
  const safeElapsed = Number.isFinite(input.elapsedSec)
    ? Math.max(0, input.elapsedSec)
    : 0;
  const accuracy =
    typedText.length === 0
      ? 100
      : Math.min(
          100,
          Math.max(0, Math.round((correctChars / typedText.length) * 100)),
        );
  const progress =
    targetText.length === 0
      ? 0
      : Math.min(100, Math.max(0, Math.round((typedText.length / targetText.length) * 100)));

  return {
    correctChars,
    typedChars: typedText.length,
    accuracy,
    wpm: wpmFromChars(correctChars, safeElapsed),
    progress,
  };
}

/**
 * Sanitizes raw textarea input for a typing sprint.
 *
 * Passages are single-line plain prose, so line breaks from Enter are not
 * valid typing characters. Newlines are ignored instead of inserted (which
 * would both corrupt the typed text and could start the timer).
 */
export function sanitizeTypingInput(value: string, maxLength: number): string {
  if (typeof value !== 'string') return '';
  const safeMax = Number.isFinite(maxLength) ? Math.max(0, maxLength) : 0;
  return value.replace(/[\r\n]+/g, '').slice(0, safeMax);
}

/**
 * The countdown starts only on the first non-empty typed character.
 * Focus, clicks, tab navigation, modifiers, Backspace/Delete, blocked
 * paste/drop, and empty/ignored input all leave the value empty or unchanged.
 */
export function shouldStartTypingTimer(
  previousTyped: string,
  nextTyped: string,
): boolean {
  return previousTyped.length === 0 && nextTyped.length > 0;
}

/** Elapsed whole seconds for a sprint; stays at zero until the timer starts. */
export function elapsedSecondsSince(
  startedAtMs: number | null,
  nowMs: number,
): number {
  if (
    startedAtMs === null ||
    !Number.isFinite(startedAtMs) ||
    !Number.isFinite(nowMs)
  ) {
    return 0;
  }
  return Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));
}

/** Rounded duration used when a word-count sprint is completed by typing. */
export function completionDurationSec(
  startedAtMs: number | null,
  nowMs: number,
): number {
  if (
    startedAtMs === null ||
    !Number.isFinite(startedAtMs) ||
    !Number.isFinite(nowMs)
  ) {
    return 1;
  }
  return Math.max(1, Math.round((nowMs - startedAtMs) / 1000));
}

/** True when a timed sprint has reached its target duration. */
export function hasTimedSprintExpired(
  targetTimeSec: number,
  elapsedSec: number,
): boolean {
  return (
    Number.isFinite(targetTimeSec) &&
    targetTimeSec > 0 &&
    Number.isFinite(elapsedSec) &&
    elapsedSec >= targetTimeSec
  );
}

/**
 * Word-count sprints finish when the exact passage is typed. Timed sprints
 * only finish when their countdown reaches zero, even if a fast typist (or
 * automation) reaches the end of the generated passage early.
 */
export function shouldCompletePassageSprint(input: {
  targetType: 'time' | 'words';
  typedLength: number;
  targetLength: number;
}): boolean {
  return (
    input.targetType === 'words' &&
    Number.isFinite(input.targetLength) &&
    input.targetLength > 0 &&
    Number.isFinite(input.typedLength) &&
    input.typedLength >= input.targetLength
  );
}

/**
 * Existing anti-abuse rule: very short attempted sessions (under 10 trimmed
 * typed characters) are not recorded and cannot earn the daily typing reward.
 */
export const MIN_RECORDED_TYPED_CHARS = 10;

export function hasRecordableTypedText(typedText: string): boolean {
  return typedText.trim().length >= MIN_RECORDED_TYPED_CHARS;
}
