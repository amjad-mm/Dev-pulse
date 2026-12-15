import { describe, expect, it } from 'vitest';
import {
  formatDuration,
  isValidIsoTimestamp,
  isValidIstDate,
  toIstDate,
} from '../lib/date';

describe('toIstDate', () => {
  it('shifts UTC into the fixed +05:30 IST offset', () => {
    expect(toIstDate(new Date('2026-01-01T00:00:00.000Z'))).toBe('2026-01-01');
    expect(toIstDate(new Date('2026-01-01T10:00:00.000Z'))).toBe('2026-01-01');
  });

  it('rolls over to the next IST day at 18:30 UTC', () => {
    expect(toIstDate(new Date('2026-01-01T18:29:59.999Z'))).toBe('2026-01-01');
    expect(toIstDate(new Date('2026-01-01T18:30:00.000Z'))).toBe('2026-01-02');
  });

  it('handles a leap day boundary', () => {
    expect(toIstDate(new Date('2024-02-28T20:00:00.000Z'))).toBe('2024-02-29');
    expect(toIstDate(new Date('2024-02-29T19:00:00.000Z'))).toBe('2024-03-01');
  });

  it('rolls into the new year at the IST boundary', () => {
    expect(toIstDate(new Date('2025-12-31T18:29:00.000Z'))).toBe('2025-12-31');
    expect(toIstDate(new Date('2025-12-31T18:30:00.000Z'))).toBe('2026-01-01');
  });
});

describe('isValidIstDate', () => {
  it.each([
    '2026-01-01',
    '2024-02-29',
    '2000-02-29',
    '2026-12-31',
  ])('accepts %s', (value) => {
    expect(isValidIstDate(value)).toBe(true);
  });

  it.each([
    '2023-02-29',
    '2026-04-31',
    '2026-13-01',
    '2026-00-10',
    '2026-1-01',
    '2026-01-1',
    '01-01-2026',
    '',
    'not-a-date',
  ])('rejects %s', (value) => {
    expect(isValidIstDate(value)).toBe(false);
  });

  it('rejects non-string values', () => {
    expect(isValidIstDate(20260101)).toBe(false);
    expect(isValidIstDate(null)).toBe(false);
    expect(isValidIstDate(undefined)).toBe(false);
    expect(isValidIstDate({ value: '2026-01-01' })).toBe(false);
  });
});

describe('isValidIsoTimestamp', () => {
  it('accepts parseable ISO timestamps', () => {
    expect(isValidIsoTimestamp('2026-01-15T10:00:00.000Z')).toBe(true);
    expect(isValidIsoTimestamp('2026-01-15T10:00:00Z')).toBe(true);
    expect(isValidIsoTimestamp('2026-01-15')).toBe(true);
  });

  it('rejects unparseable or non-string values', () => {
    expect(isValidIsoTimestamp('not-a-date')).toBe(false);
    expect(isValidIsoTimestamp('')).toBe(false);
    expect(isValidIsoTimestamp(0)).toBe(false);
    expect(isValidIsoTimestamp(Date.now())).toBe(false);
    expect(isValidIsoTimestamp(null)).toBe(false);
    expect(isValidIsoTimestamp(undefined)).toBe(false);
  });
});

describe('formatDuration', () => {
  it('formats seconds under a minute', () => {
    expect(formatDuration(0)).toBe('0s');
    expect(formatDuration(59)).toBe('59s');
    expect(formatDuration(59.6)).toBe('1m 0s');
  });

  it('formats minutes and seconds', () => {
    expect(formatDuration(60)).toBe('1m 0s');
    expect(formatDuration(125)).toBe('2m 5s');
    expect(formatDuration(3600)).toBe('60m 0s');
  });

  it('never returns a negative duration', () => {
    expect(formatDuration(-5)).toBe('0s');
  });
});
