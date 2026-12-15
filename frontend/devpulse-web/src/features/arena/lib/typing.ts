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
