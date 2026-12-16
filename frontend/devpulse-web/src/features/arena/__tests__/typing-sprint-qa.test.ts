import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ArenaSnapshot, TypingAttempt } from '../types/arena';
import {
  bestTypingAccuracy,
  bestTypingWpm,
} from '../store/arena-selectors';
import {
  MIN_RECORDED_TYPED_CHARS,
  completionDurationSec,
  computeSprintMetrics,
  computeTypingMetrics,
  countAlignedCorrect,
  elapsedSecondsSince,
  hasRecordableTypedText,
  hasTimedSprintExpired,
  sanitizeTypingInput,
  shouldCompletePassageSprint,
  shouldStartTypingTimer,
} from '../lib/typing';
import { TypingSprintClock } from '../lib/typing-session';

afterEach(() => {
  vi.useRealTimers();
});

describe('Typing Sprint first-character timer start (QA regression)', () => {
  it('stays idle indefinitely after reset until a character is typed', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-02-01T10:00:00.000Z'));
    const clock = new TypingSprintClock();
    clock.reset();

    expect(clock.started).toBe(false);
    expect(clock.startedAt).toBeNull();

    // Reading the passage, focusing the input, tabbing, etc. do nothing.
    vi.advanceTimersByTime(5 * 60_000);
    expect(clock.started).toBe(false);
    expect(clock.elapsedSeconds(Date.now())).toBe(0);
    expect(clock.durationSec(Date.now())).toBe(1);
    expect(clock.isExpired(15, Date.now())).toBe(false);
  });

  it('does not start for empty input, deletions, or non-character transitions', () => {
    const clock = new TypingSprintClock();
    clock.reset();
    const now = 1_000_000;

    expect(clock.maybeStart('', '', now)).toBe(false);
    expect(clock.maybeStart('', '', now + 10_000)).toBe(false);
    expect(clock.maybeStart('a', '', now + 20_000)).toBe(false);
    expect(clock.maybeStart('ab', 'a', now + 30_000)).toBe(false);
    expect(clock.started).toBe(false);
    expect(clock.startedAt).toBeNull();
  });

  it('does not start on a newline-only input after sanitization', () => {
    const sanitized = sanitizeTypingInput('\n', 100);
    expect(sanitized).toBe('');
    expect(shouldStartTypingTimer('', sanitized)).toBe(false);
    const clock = new TypingSprintClock();
    expect(clock.maybeStart('', sanitized, 500)).toBe(false);
    expect(clock.started).toBe(false);
  });

  it('starts exactly once on the first non-empty character including spaces and wrong chars', () => {
    for (const firstChar of ['T', 'z', ' ', '.', '7', 'é']) {
      const clock = new TypingSprintClock();
      clock.reset();
      expect(clock.maybeStart('', firstChar, 5000)).toBe(true);
      expect(clock.started).toBe(true);
      expect(clock.startedAt).toBe(5000);
      expect(clock.elapsedSeconds(5000)).toBe(0);
    }
  });

  it('never restarts when the user keeps typing or corrects mistakes', () => {
    const clock = new TypingSprintClock();
    clock.reset();
    expect(clock.maybeStart('', 'T', 10_000)).toBe(true);

    expect(clock.maybeStart('T', 'Th', 12_000)).toBe(false);
    expect(clock.maybeStart('Th', 'T', 13_000)).toBe(false);
    expect(clock.maybeStart('T', 'Th', 14_000)).toBe(false);
    expect(clock.maybeStart('Th', 'The', 15_000)).toBe(false);
    expect(clock.startedAt).toBe(10_000);
    expect(clock.elapsedSeconds(15_000)).toBe(5);
  });

  it('counts down from first-character start and expires exactly at the target', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-02-01T10:00:00.000Z'));
    const clock = new TypingSprintClock();
    clock.reset();

    vi.advanceTimersByTime(30_000);
    expect(clock.isExpired(15, Date.now())).toBe(false);

    const start = Date.now();
    expect(clock.maybeStart('', 'T', start)).toBe(true);
    expect(clock.elapsedSeconds(start)).toBe(0);

    vi.advanceTimersByTime(14_999);
    expect(clock.elapsedSeconds(Date.now())).toBe(14);
    expect(clock.isExpired(15, Date.now())).toBe(false);

    vi.advanceTimersByTime(1);
    expect(clock.elapsedSeconds(Date.now())).toBe(15);
    expect(clock.isExpired(15, Date.now())).toBe(true);

    // Further time never produces negative values or a restarted clock.
    vi.advanceTimersByTime(15_000);
    expect(clock.elapsedSeconds(Date.now())).toBe(30);
    expect(clock.startedAt).toBe(start);
  });

  it('supports every built-in duration and resets cleanly for a new sprint', () => {
    for (const duration of [15, 30, 60, 120]) {
      const clock = new TypingSprintClock();
      clock.reset();
      const start = 1_000_000;
      expect(clock.maybeStart('', 'A', start)).toBe(true);
      expect(clock.isExpired(duration, start + (duration - 1) * 1000)).toBe(false);
      expect(clock.isExpired(duration, start + duration * 1000)).toBe(true);
    }

    const clock = new TypingSprintClock();
    clock.reset();
    clock.maybeStart('', 'A', 1000);
    expect(clock.started).toBe(true);
    clock.reset();
    expect(clock.started).toBe(false);
    expect(clock.elapsedSeconds(99_000)).toBe(0);
    expect(clock.maybeStart('', 'B', 50_000)).toBe(true);
    expect(clock.startedAt).toBe(50_000);
  });

  it('ignores non-finite timestamps and never returns negative elapsed values', () => {
    const clock = new TypingSprintClock();
    expect(clock.maybeStart('', 'a', Number.NaN)).toBe(false);
    expect(clock.started).toBe(false);
    expect(clock.maybeStart('', 'a', 50_000)).toBe(true);

    expect(clock.elapsedSeconds(40_000)).toBe(0);
    expect(clock.isExpired(15, 40_000)).toBe(false);
    expect(clock.elapsedSeconds(Number.NaN)).toBe(0);
    expect(clock.elapsedSeconds(Number.POSITIVE_INFINITY)).toBe(0);
    expect(Number.isFinite(clock.durationSec(40_000))).toBe(true);
  });
});

describe('typing input sanitization (QA)', () => {
  it('preserves letters, capitals, spaces, punctuation, and special characters', () => {
    const sample = "The Quick, Brown Fox! (isn't it?) 123 #@% & — fine.";
    expect(sanitizeTypingInput(sample, 1000)).toBe(sample);
  });

  it('strips Enter/newline characters and caps input at the passage length', () => {
    expect(sanitizeTypingInput('hello\nworld', 100)).toBe('helloworld');
    expect(sanitizeTypingInput('a\r\nb\rc', 100)).toBe('abc');
    expect(sanitizeTypingInput('\n\r\n', 100)).toBe('');
    expect(sanitizeTypingInput('abcdef', 3)).toBe('abc');
    expect(sanitizeTypingInput('abc', 0)).toBe('');
  });

  it('handles edge lengths safely', () => {
    expect(sanitizeTypingInput('abc', -5)).toBe('');
    expect(sanitizeTypingInput('abc', Number.NaN)).toBe('');
    expect(sanitizeTypingInput(null as unknown as string, 10)).toBe('');
  });
});

describe('shared sprint metrics (QA)', () => {
  it('matches the established computeTypingMetrics result for aligned typing', () => {
    const cases = [
      { targetText: 'hello world', typedText: 'hello world', elapsedSec: 60, cumulativeTyped: 11, cumulativeCorrect: 11 },
      { targetText: 'hello world', typedText: 'hello', elapsedSec: 60, cumulativeTyped: 5, cumulativeCorrect: 5 },
      { targetText: 'hello world', typedText: 'hxllo', elapsedSec: 60, cumulativeTyped: 5, cumulativeCorrect: 4 },
      { targetText: 'hello world', typedText: '', elapsedSec: 15, cumulativeTyped: 0, cumulativeCorrect: 0 },
    ];
    for (const input of cases) {
      expect(computeSprintMetrics(input)).toEqual(computeTypingMetrics(input));
    }
  });

  it('reports zero speed and perfect empty accuracy for zero characters', () => {
    const metrics = computeSprintMetrics({
      targetText: 'hello world',
      typedText: '',
      elapsedSec: 15,
    });
    expect(metrics).toEqual({
      correctChars: 0,
      typedChars: 0,
      accuracy: 100,
      wpm: 0,
      progress: 0,
    });
    expect(Number.isNaN(metrics.wpm)).toBe(false);
    expect(Number.isFinite(metrics.wpm)).toBe(true);
  });

  it('counts incorrect spaces, capitalisation, punctuation, and missing/extra characters', () => {
    expect(countAlignedCorrect('Hello, world!', 'hello, world!')).toBe(12);
    expect(countAlignedCorrect('Hello, world!', 'Hello world!')).toBe(5);
    expect(countAlignedCorrect('Hello', 'Hello!!')).toBe(5);

    const wrongCase = computeSprintMetrics({
      targetText: 'Hello world',
      typedText: 'hello world',
      elapsedSec: 30,
    });
    expect(wrongCase.correctChars).toBe(10);
    expect(wrongCase.accuracy).toBe(91);

    const wrongSpace = computeSprintMetrics({
      targetText: 'hello world',
      typedText: 'helloworld',
      elapsedSec: 30,
    });
    expect(wrongSpace.correctChars).toBe(5);
    expect(wrongSpace.accuracy).toBe(50);
    expect(wrongSpace.progress).toBe(91);

    const wrongPunctuation = computeSprintMetrics({
      targetText: 'Hello, world!',
      typedText: 'Hello. world?',
      elapsedSec: 30,
    });
    expect(wrongPunctuation.correctChars).toBe(11);
    expect(wrongPunctuation.accuracy).toBe(85);
  });

  it('reflects corrections in the current aligned accuracy without NaN or spikes', () => {
    const corrected = computeSprintMetrics({
      targetText: 'the quick brown fox',
      typedText: 'the quick brown fox',
      elapsedSec: 10,
    });
    expect(corrected.accuracy).toBe(100);
    expect(corrected.wpm).toBe(23);

    const uncorrected = computeSprintMetrics({
      targetText: 'the quick brown fox',
      typedText: 'the quack brown fox',
      elapsedSec: 10,
    });
    expect(uncorrected.accuracy).toBe(95);
    expect(uncorrected.wpm).toBe(22);
  });

  it('keeps short, long, and invalid timer inputs finite and non-negative', () => {
    const short = computeSprintMetrics({
      targetText: 'a',
      typedText: 'a',
      elapsedSec: 0,
    });
    expect(short.wpm).toBe(12);
    expect(short.progress).toBe(100);

    const longText = 'word '.repeat(1000).trim();
    const longTyped = longText.slice(0, 2500);
    const long = computeSprintMetrics({
      targetText: longText,
      typedText: longTyped,
      elapsedSec: 180,
    });
    expect(long.progress).toBe(50);
    expect(Number.isFinite(long.wpm)).toBe(true);
    expect(long.wpm).toBeGreaterThan(0);

    const negative = computeSprintMetrics({
      targetText: 'hello',
      typedText: 'hello',
      elapsedSec: -50,
    });
    expect(negative.wpm).toBe(60);

    const nonFinite = computeSprintMetrics({
      targetText: 'hello',
      typedText: 'hello',
      elapsedSec: Number.NaN,
    });
    expect(nonFinite.wpm).toBe(60);
    expect(Number.isFinite(nonFinite.accuracy)).toBe(true);

    const capped = computeSprintMetrics({
      targetText: 'ab',
      typedText: 'abcd',
      elapsedSec: 10,
    });
    expect(capped.progress).toBe(100);
    expect(capped.accuracy).toBe(50);
  });
});

describe('duration and recordability rules (QA)', () => {
  it('computes elapsed seconds safely', () => {
    expect(elapsedSecondsSince(null, 10_000)).toBe(0);
    expect(elapsedSecondsSince(10_000, 10_999)).toBe(0);
    expect(elapsedSecondsSince(10_000, 11_000)).toBe(1);
    expect(elapsedSecondsSince(10_000, 24_999)).toBe(14);
    expect(elapsedSecondsSince(10_000, 9_000)).toBe(0);
    expect(elapsedSecondsSince(10_000, Number.NaN)).toBe(0);
  });

  it('rounds completion duration with a one-second minimum', () => {
    expect(completionDurationSec(null, 10_000)).toBe(1);
    expect(completionDurationSec(10_000, 10_400)).toBe(1);
    expect(completionDurationSec(10_000, 11_490)).toBe(1);
    expect(completionDurationSec(10_000, 11_500)).toBe(2);
    expect(completionDurationSec(10_000, 9_000)).toBe(1);
  });

  it('never expires an idle or invalid timed sprint', () => {
    expect(hasTimedSprintExpired(15, 0)).toBe(false);
    expect(hasTimedSprintExpired(15, 14)).toBe(false);
    expect(hasTimedSprintExpired(15, 15)).toBe(true);
    expect(hasTimedSprintExpired(15, 30)).toBe(true);
    expect(hasTimedSprintExpired(0, 0)).toBe(false);
    expect(hasTimedSprintExpired(Number.NaN, 30)).toBe(false);
  });

  it('preserves the existing minimum typed-text recording rule', () => {
    expect(MIN_RECORDED_TYPED_CHARS).toBe(10);
    expect(hasRecordableTypedText('')).toBe(false);
    expect(hasRecordableTypedText('         ')).toBe(false);
    expect(hasRecordableTypedText('123456789')).toBe(false);
    expect(hasRecordableTypedText('123456789 ')).toBe(false);
    expect(hasRecordableTypedText('1234567890')).toBe(true);
    expect(hasRecordableTypedText('The morning light')).toBe(true);
  });
});

describe('passage completion rules by mode (QA)', () => {
  it('completes a word-count sprint only when the full passage is typed', () => {
    expect(
      shouldCompletePassageSprint({ targetType: 'words', typedLength: 0, targetLength: 10 }),
    ).toBe(false);
    expect(
      shouldCompletePassageSprint({ targetType: 'words', typedLength: 9, targetLength: 10 }),
    ).toBe(false);
    expect(
      shouldCompletePassageSprint({ targetType: 'words', typedLength: 10, targetLength: 10 }),
    ).toBe(true);
    expect(
      shouldCompletePassageSprint({ targetType: 'words', typedLength: 12, targetLength: 10 }),
    ).toBe(true);
  });

  it('never completes a timed sprint early by exhausting the passage', () => {
    expect(
      shouldCompletePassageSprint({ targetType: 'time', typedLength: 500, targetLength: 500 }),
    ).toBe(false);
    expect(
      shouldCompletePassageSprint({ targetType: 'time', typedLength: 600, targetLength: 500 }),
    ).toBe(false);
  });

  it('ignores invalid lengths', () => {
    expect(
      shouldCompletePassageSprint({ targetType: 'words', typedLength: 0, targetLength: 0 }),
    ).toBe(false);
    expect(
      shouldCompletePassageSprint({
        targetType: 'words',
        typedLength: 5,
        targetLength: Number.NaN,
      }),
    ).toBe(false);
    expect(
      shouldCompletePassageSprint({
        targetType: 'words',
        typedLength: Number.POSITIVE_INFINITY,
        targetLength: 5,
      }),
    ).toBe(false);
  });
});

describe('flagged anti-abuse attempts do not distort personal bests (QA)', () => {
  const attempt = (
    overrides: Partial<TypingAttempt> & Pick<TypingAttempt, 'wpm' | 'accuracy'>,
  ): TypingAttempt => ({
    id: `typing-${overrides.wpm}-${overrides.accuracy}`,
    istDate: '2026-02-01',
    modeId: 'time-15',
    targetType: 'time',
    targetValue: 15,
    correctChars: 10,
    typedChars: 10,
    durationSec: 15,
    completedAt: '2026-02-01T10:00:00.000Z',
    ...overrides,
  });

  const snapshotWith = (typingAttempts: TypingAttempt[]): ArenaSnapshot =>
    ({ typingAttempts }) as ArenaSnapshot;

  it('excludes suspicious flagged attempts from best WPM and accuracy', () => {
    const snapshot = snapshotWith([
      attempt({ wpm: 360, accuracy: 97 }),
      attempt({ wpm: 756, accuracy: 100, flagged: true }),
      attempt({ wpm: 42, accuracy: 100 }),
    ]);
    expect(bestTypingWpm(snapshot)).toBe(360);
    expect(bestTypingAccuracy(snapshot)).toBe(100);
  });

  it('returns zero when there are no valid attempts or no snapshot', () => {
    expect(bestTypingWpm(null)).toBe(0);
    expect(bestTypingAccuracy(null)).toBe(0);
    expect(bestTypingWpm(snapshotWith([]))).toBe(0);
    expect(bestTypingAccuracy(snapshotWith([]))).toBe(0);
    expect(
      bestTypingWpm(snapshotWith([attempt({ wpm: 900, accuracy: 100, flagged: true })])),
    ).toBe(0);
    expect(
      bestTypingAccuracy(snapshotWith([attempt({ wpm: 900, accuracy: 100, flagged: true })])),
    ).toBe(0);
  });
});
