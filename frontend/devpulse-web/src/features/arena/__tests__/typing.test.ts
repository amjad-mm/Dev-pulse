import { describe, expect, it } from 'vitest';
import type { TypingModeId, TypingSetup } from '../types/arena';
import {
  CUSTOM_PASSAGE_MAX,
  CUSTOM_PASSAGE_MIN,
  CUSTOM_TIME_MAX,
  CUSTOM_TIME_MIN,
  CUSTOM_WORDS_MAX,
  CUSTOM_WORDS_MIN,
  TYPING_MODES,
  countWords,
  getTypingMode,
  validateCustomSetup,
} from '../lib/typing-modes';
import {
  buildTypingText,
  computeTypingMetrics,
  requiredWordCount,
  trimToWords,
  typedWordCount,
  wpmFromChars,
} from '../lib/typing';

function setup(partial: Partial<TypingSetup>): TypingSetup {
  return {
    modeId: 'time-15',
    targetType: 'time',
    targetValue: 15,
    ...partial,
  };
}

describe('TYPING_MODES', () => {
  it('exposes all nine sprint variants with unique ids', () => {
    expect(TYPING_MODES).toHaveLength(9);
    const ids = TYPING_MODES.map((mode) => mode.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps each mode consistent with its group', () => {
    for (const mode of TYPING_MODES) {
      expect(mode.targetValue).toBeGreaterThan(0);
      expect(mode.label.length).toBeGreaterThan(0);
      expect(mode.shortLabel.length).toBeGreaterThan(0);
      if (mode.group === 'time' || mode.group === 'custom') {
        expect(mode.targetType).toBe('time');
      } else {
        expect(mode.targetType).toBe('words');
      }
    }
  });
});

describe('requiredWordCount', () => {
  it('uses the exact word target for word sprints', () => {
    expect(requiredWordCount(setup({ targetType: 'words', targetValue: 10 }))).toBe(10);
    expect(requiredWordCount(setup({ targetType: 'words', targetValue: 100 }))).toBe(100);
  });

  it('reserves headroom for timed sprints', () => {
    expect(requiredWordCount(setup({ targetType: 'time', targetValue: 15 }))).toBe(80);
    expect(requiredWordCount(setup({ targetType: 'time', targetValue: 30 }))).toBe(150);
    expect(requiredWordCount(setup({ targetType: 'time', targetValue: 120 }))).toBe(600);
  });

  it('never asks for less than one word', () => {
    expect(requiredWordCount(setup({ targetType: 'words', targetValue: 0 }))).toBe(1);
    expect(requiredWordCount(setup({ targetType: 'time', targetValue: -10 }))).toBe(80);
  });
});

describe('buildTypingText', () => {
  it('returns exactly the requested number of words for word sprints', () => {
    const text = buildTypingText(setup({ targetType: 'words', targetValue: 25 }));
    expect(countWords(text)).toBe(25);
  });

  it('returns enough text for a timed sprint', () => {
    const text = buildTypingText(setup({ targetType: 'time', targetValue: 15 }));
    expect(countWords(text)).toBeGreaterThanOrEqual(80);
  });

  it('repeats a custom passage to fill a word sprint', () => {
    const text = buildTypingText(
      setup({
        modeId: 'custom',
        targetType: 'words',
        targetValue: 10,
        passage: 'alpha beta gamma delta',
      }),
    );
    expect(countWords(text)).toBe(10);
    expect(text.startsWith('alpha beta gamma delta')).toBe(true);
  });

  it('repeats a custom passage to fill a timed sprint', () => {
    const text = buildTypingText(
      setup({
        modeId: 'custom',
        targetType: 'time',
        targetValue: 10,
        passage: 'alpha beta gamma delta',
      }),
    );
    expect(countWords(text)).toBe(80);
  });

  it('trims a word sprint to the target even when more text exists', () => {
    const text = buildTypingText(
      setup({ targetType: 'words', targetValue: 5, passage: 'one two three four five six seven' }),
    );
    expect(text).toBe('one two three four five');
  });
});

describe('trimToWords', () => {
  it('keeps the first N words', () => {
    expect(trimToWords('one two three four', 2)).toBe('one two');
  });

  it('keeps at least one word', () => {
    expect(trimToWords('one two three', 0)).toBe('one');
  });

  it('returns all words when the target exceeds the text', () => {
    expect(trimToWords('one two', 10)).toBe('one two');
  });
});

describe('computeTypingMetrics', () => {
  it('reports perfect typing', () => {
    const metrics = computeTypingMetrics({
      targetText: 'hello world',
      typedText: 'hello world',
      elapsedSec: 60,
      cumulativeTyped: 11,
      cumulativeCorrect: 11,
    });
    expect(metrics).toEqual({
      correctChars: 11,
      typedChars: 11,
      accuracy: 100,
      wpm: 2,
      progress: 100,
    });
  });

  it('reports partial progress', () => {
    const metrics = computeTypingMetrics({
      targetText: 'hello world',
      typedText: 'hello',
      elapsedSec: 60,
      cumulativeTyped: 5,
      cumulativeCorrect: 5,
    });
    expect(metrics).toEqual({
      correctChars: 5,
      typedChars: 5,
      accuracy: 100,
      wpm: 1,
      progress: 45,
    });
  });

  it('counts aligned mistakes against accuracy', () => {
    const metrics = computeTypingMetrics({
      targetText: 'hello world',
      typedText: 'hxllo',
      elapsedSec: 60,
      cumulativeTyped: 5,
      cumulativeCorrect: 4,
    });
    expect(metrics.correctChars).toBe(4);
    expect(metrics.accuracy).toBe(80);
    expect(metrics.wpm).toBe(1);
  });

  it('treats an empty attempt as fully accurate but with no speed', () => {
    const metrics = computeTypingMetrics({
      targetText: 'hello world',
      typedText: '',
      elapsedSec: 15,
      cumulativeTyped: 0,
      cumulativeCorrect: 0,
    });
    expect(metrics).toEqual({
      correctChars: 0,
      typedChars: 0,
      accuracy: 100,
      wpm: 0,
      progress: 0,
    });
  });

  it('uses a one-second floor for speed calculations', () => {
    const metrics = computeTypingMetrics({
      targetText: 'hello',
      typedText: 'hello',
      elapsedSec: 0,
      cumulativeTyped: 5,
      cumulativeCorrect: 5,
    });
    expect(metrics.wpm).toBe(60);
  });

  it('caps progress at 100 percent', () => {
    const metrics = computeTypingMetrics({
      targetText: 'ab',
      typedText: 'abcd',
      elapsedSec: 10,
      cumulativeTyped: 4,
      cumulativeCorrect: 2,
    });
    expect(metrics.progress).toBe(100);
  });
});

describe('wpmFromChars', () => {
  it('uses five characters per word', () => {
    expect(wpmFromChars(10, 60)).toBe(2);
    expect(wpmFromChars(50, 60)).toBe(10);
  });

  it('uses a one-second floor and never returns a negative value', () => {
    expect(wpmFromChars(10, 0)).toBe(120);
    expect(wpmFromChars(-10, 60)).toBe(0);
  });
});

describe('countWords', () => {
  it('counts whitespace-separated words', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('   ')).toBe(0);
    expect(countWords('one')).toBe(1);
    expect(countWords(' one  two ')).toBe(2);
    expect(countWords('one\ntwo\tthree')).toBe(3);
  });

  it('is exposed through typedWordCount', () => {
    expect(typedWordCount('one two three')).toBe(3);
  });
});

describe('validateCustomSetup', () => {
  it('accepts a valid timed sprint', () => {
    const result = validateCustomSetup({
      targetType: 'time',
      timeSeconds: 30,
      wordCount: 25,
      passage: '',
    });
    expect(result.ok).toBe(true);
    expect(result.setup).toMatchObject({
      modeId: 'custom',
      targetType: 'time',
      targetValue: 30,
    });
    expect(result.setup?.passage).toBeUndefined();
  });

  it('rounds custom time values', () => {
    const result = validateCustomSetup({
      targetType: 'time',
      timeSeconds: 30.6,
      wordCount: 25,
      passage: '',
    });
    expect(result.ok).toBe(true);
    expect(result.setup?.targetValue).toBe(31);
  });

  it('enforces the custom time range', () => {
    const below = validateCustomSetup({
      targetType: 'time',
      timeSeconds: CUSTOM_TIME_MIN - 1,
      wordCount: 25,
      passage: '',
    });
    const above = validateCustomSetup({
      targetType: 'time',
      timeSeconds: CUSTOM_TIME_MAX + 1,
      wordCount: 25,
      passage: '',
    });
    const minimum = validateCustomSetup({
      targetType: 'time',
      timeSeconds: CUSTOM_TIME_MIN,
      wordCount: 25,
      passage: '',
    });
    const maximum = validateCustomSetup({
      targetType: 'time',
      timeSeconds: CUSTOM_TIME_MAX,
      wordCount: 25,
      passage: '',
    });
    expect(below.ok).toBe(false);
    expect(above.ok).toBe(false);
    expect(minimum.ok).toBe(true);
    expect(maximum.ok).toBe(true);
  });

  it('rejects a non-finite time', () => {
    const result = validateCustomSetup({
      targetType: 'time',
      timeSeconds: Number.NaN,
      wordCount: 25,
      passage: '',
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('valid time');
  });

  it('accepts a valid word sprint', () => {
    const result = validateCustomSetup({
      targetType: 'words',
      timeSeconds: 30,
      wordCount: 25,
      passage: '',
    });
    expect(result.ok).toBe(true);
    expect(result.setup).toMatchObject({
      modeId: 'custom',
      targetType: 'words',
      targetValue: 25,
    });
  });

  it('enforces the custom word range', () => {
    const below = validateCustomSetup({
      targetType: 'words',
      timeSeconds: 30,
      wordCount: CUSTOM_WORDS_MIN - 1,
      passage: '',
    });
    const above = validateCustomSetup({
      targetType: 'words',
      timeSeconds: 30,
      wordCount: CUSTOM_WORDS_MAX + 1,
      passage: '',
    });
    const minimum = validateCustomSetup({
      targetType: 'words',
      timeSeconds: 30,
      wordCount: CUSTOM_WORDS_MIN,
      passage: '',
    });
    const maximum = validateCustomSetup({
      targetType: 'words',
      timeSeconds: 30,
      wordCount: CUSTOM_WORDS_MAX,
      passage: '',
    });
    expect(below.ok).toBe(false);
    expect(above.ok).toBe(false);
    expect(minimum.ok).toBe(true);
    expect(maximum.ok).toBe(true);
  });

  it('rejects a non-finite word count', () => {
    const result = validateCustomSetup({
      targetType: 'words',
      timeSeconds: 30,
      wordCount: Number.NaN,
      passage: '',
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('valid word count');
  });

  it('enforces the passage length range', () => {
    const tooShort = validateCustomSetup({
      targetType: 'time',
      timeSeconds: 30,
      wordCount: 25,
      passage: 'a'.repeat(CUSTOM_PASSAGE_MIN - 1),
    });
    const tooLong = validateCustomSetup({
      targetType: 'time',
      timeSeconds: 30,
      wordCount: 25,
      passage: 'a'.repeat(CUSTOM_PASSAGE_MAX + 1),
    });
    expect(tooShort.ok).toBe(false);
    expect(tooLong.ok).toBe(false);
  });

  it('rejects a passage with fewer words than the target', () => {
    const result = validateCustomSetup({
      targetType: 'words',
      timeSeconds: 30,
      wordCount: 10,
      passage: 'one two three four five',
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('fewer than the 10-word target');
  });

  it('trims and keeps a valid custom passage', () => {
    const result = validateCustomSetup({
      targetType: 'words',
      timeSeconds: 30,
      wordCount: 5,
      passage: '   hello world this is a test   ',
    });
    expect(result.ok).toBe(true);
    expect(result.setup?.passage).toBe('hello world this is a test');
  });
});

describe('getTypingMode', () => {
  it('returns the requested mode', () => {
    expect(getTypingMode('time-60').targetValue).toBe(60);
    expect(getTypingMode('words-50').targetValue).toBe(50);
  });

  it('falls back to the first mode for an unknown id', () => {
    expect(getTypingMode('bogus' as TypingModeId).id).toBe(TYPING_MODES[0].id);
  });
});
