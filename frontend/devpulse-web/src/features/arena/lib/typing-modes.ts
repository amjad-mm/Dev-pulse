import type {
  TypingModeId,
  TypingSetup,
  TypingTargetType,
} from '../types/arena';

export interface TypingModeDefinition {
  id: TypingModeId;
  label: string;
  shortLabel: string;
  group: 'time' | 'words' | 'custom';
  targetType: TypingTargetType;
  targetValue: number;
}

export const TYPING_MODES: TypingModeDefinition[] = [
  { id: 'time-15', label: '15 second sprint', shortLabel: '15s', group: 'time', targetType: 'time', targetValue: 15 },
  { id: 'time-30', label: '30 second sprint', shortLabel: '30s', group: 'time', targetType: 'time', targetValue: 30 },
  { id: 'time-60', label: '60 second sprint', shortLabel: '60s', group: 'time', targetType: 'time', targetValue: 60 },
  { id: 'time-120', label: '2 minute sprint', shortLabel: '120s', group: 'time', targetType: 'time', targetValue: 120 },
  { id: 'words-10', label: '10 words', shortLabel: '10w', group: 'words', targetType: 'words', targetValue: 10 },
  { id: 'words-25', label: '25 words', shortLabel: '25w', group: 'words', targetType: 'words', targetValue: 25 },
  { id: 'words-50', label: '50 words', shortLabel: '50w', group: 'words', targetType: 'words', targetValue: 50 },
  { id: 'words-100', label: '100 words', shortLabel: '100w', group: 'words', targetType: 'words', targetValue: 100 },
  { id: 'custom', label: 'Custom sprint', shortLabel: 'Custom', group: 'custom', targetType: 'time', targetValue: 30 },
];

export const CUSTOM_TIME_MIN = 5;
export const CUSTOM_TIME_MAX = 600;
export const CUSTOM_WORDS_MIN = 1;
export const CUSTOM_WORDS_MAX = 500;
export const CUSTOM_PASSAGE_MIN = 20;
export const CUSTOM_PASSAGE_MAX = 5000;

export function getTypingMode(id: TypingModeId): TypingModeDefinition {
  return TYPING_MODES.find((mode) => mode.id === id) ?? TYPING_MODES[0];
}

export interface CustomValidation {
  ok: boolean;
  error?: string;
  setup?: TypingSetup;
}

export function validateCustomSetup(input: {
  targetType: TypingTargetType;
  timeSeconds: number;
  wordCount: number;
  passage: string;
}): CustomValidation {
  const passage = input.passage.trim();
  if (passage.length > 0) {
    if (passage.length < CUSTOM_PASSAGE_MIN) {
      return { ok: false, error: `Passage must be at least ${CUSTOM_PASSAGE_MIN} characters.` };
    }
    if (passage.length > CUSTOM_PASSAGE_MAX) {
      return { ok: false, error: `Passage must be at most ${CUSTOM_PASSAGE_MAX} characters.` };
    }
  }

  if (input.targetType === 'time') {
    if (!Number.isFinite(input.timeSeconds)) {
      return { ok: false, error: 'Enter a valid time in seconds.' };
    }
    const seconds = Math.round(input.timeSeconds);
    if (seconds < CUSTOM_TIME_MIN || seconds > CUSTOM_TIME_MAX) {
      return {
        ok: false,
        error: `Custom time must be between ${CUSTOM_TIME_MIN} and ${CUSTOM_TIME_MAX} seconds.`,
      };
    }
    return {
      ok: true,
      setup: { modeId: 'custom', targetType: 'time', targetValue: seconds, passage: passage || undefined },
    };
  }

  if (!Number.isFinite(input.wordCount)) {
    return { ok: false, error: 'Enter a valid word count.' };
  }
  const words = Math.round(input.wordCount);
  if (words < CUSTOM_WORDS_MIN || words > CUSTOM_WORDS_MAX) {
    return {
      ok: false,
      error: `Custom word count must be between ${CUSTOM_WORDS_MIN} and ${CUSTOM_WORDS_MAX}.`,
    };
  }
  if (passage.length > 0) {
    const passageWords = countWords(passage);
    if (passageWords < words) {
      return {
        ok: false,
        error: `The passage has ${passageWords} words, fewer than the ${words}-word target.`,
      };
    }
  }
  return {
    ok: true,
    setup: { modeId: 'custom', targetType: 'words', targetValue: words, passage: passage || undefined },
  };
}

export function countWords(value: string): number {
  const trimmed = value.trim();
  return trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;
}
