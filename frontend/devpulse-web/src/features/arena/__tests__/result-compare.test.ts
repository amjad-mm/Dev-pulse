import { describe, expect, it } from 'vitest';
import type { SqlExpectedResult } from '../types/arena';
import { compareSqlResult, normalizeCell } from '../lib/sql/result-compare';

function expected(
  columns: string[],
  rows: Array<Array<string | number | boolean | null>>,
): SqlExpectedResult {
  return { columns, rows };
}

describe('normalizeCell', () => {
  it('normalizes nullish values to NULL', () => {
    expect(normalizeCell(null)).toBe('NULL');
    expect(normalizeCell(undefined)).toBe('NULL');
  });

  it('trims strings', () => {
    expect(normalizeCell('  hello  ')).toBe('hello');
    expect(normalizeCell('')).toBe('');
  });

  it('normalizes numbers, booleans, and bigints', () => {
    expect(normalizeCell(42)).toBe('42');
    expect(normalizeCell(4.5)).toBe('4.5');
    expect(normalizeCell(true)).toBe('true');
    expect(normalizeCell(false)).toBe('false');
    expect(normalizeCell(BigInt(9007199254740991))).toBe('9007199254740991');
  });

  it('serializes objects as JSON', () => {
    expect(normalizeCell({ a: 1 })).toBe('{"a":1}');
    expect(normalizeCell([1, 2])).toBe('[1,2]');
  });
});

describe('compareSqlResult', () => {
  it('passes an exact match', () => {
    const comparison = compareSqlResult(
      { columns: ['id', 'name'], rows: [[1, 'Ada'], [2, 'Grace']] },
      expected(['id', 'name'], [[1, 'Ada'], [2, 'Grace']]),
    );
    expect(comparison).toEqual({
      columnsMatch: true,
      rowCountMatch: true,
      rowsMatch: true,
      passed: true,
    });
  });

  it('matches columns case-insensitively', () => {
    const comparison = compareSqlResult(
      { columns: ['ID', 'NAME'], rows: [[1, 'Ada']] },
      expected(['id', 'name'], [[1, 'Ada']]),
    );
    expect(comparison.columnsMatch).toBe(true);
    expect(comparison.passed).toBe(true);
  });

  it('fails when the column count differs', () => {
    const comparison = compareSqlResult(
      { columns: ['id'], rows: [[1]] },
      expected(['id', 'name'], [[1, 'Ada']]),
    );
    expect(comparison.columnsMatch).toBe(false);
    expect(comparison.passed).toBe(false);
  });

  it('fails when a column name differs', () => {
    const comparison = compareSqlResult(
      { columns: ['id', 'label'], rows: [[1, 'Ada']] },
      expected(['id', 'name'], [[1, 'Ada']]),
    );
    expect(comparison.columnsMatch).toBe(false);
    expect(comparison.passed).toBe(false);
  });

  it('fails when the row count differs', () => {
    const comparison = compareSqlResult(
      { columns: ['id'], rows: [[1]] },
      expected(['id'], [[1], [2]]),
    );
    expect(comparison.rowCountMatch).toBe(false);
    expect(comparison.rowsMatch).toBe(false);
    expect(comparison.passed).toBe(false);
  });

  it('fails when rows are returned in a different order', () => {
    const comparison = compareSqlResult(
      { columns: ['id'], rows: [[2], [1]] },
      expected(['id'], [[1], [2]]),
    );
    expect(comparison.rowCountMatch).toBe(true);
    expect(comparison.rowsMatch).toBe(false);
    expect(comparison.passed).toBe(false);
  });

  it('fails when a row has the wrong number of cells', () => {
    const comparison = compareSqlResult(
      { columns: ['id', 'name'], rows: [[1]] },
      expected(['id', 'name'], [[1, 'Ada']]),
    );
    expect(comparison.rowsMatch).toBe(false);
    expect(comparison.passed).toBe(false);
  });

  it('normalizes numbers and numeric strings', () => {
    const comparison = compareSqlResult(
      { columns: ['total'], rows: [['500'], [75]] },
      expected(['total'], [[500], [75]]),
    );
    expect(comparison.passed).toBe(true);
  });

  it('normalizes nulls and booleans', () => {
    const comparison = compareSqlResult(
      { columns: ['a', 'b', 'c'], rows: [[null, true, '  x  ']] },
      expected(['a', 'b', 'c'], [[null, true, 'x']]),
    );
    expect(comparison.passed).toBe(true);
  });

  it('passes two empty result sets', () => {
    const comparison = compareSqlResult(
      { columns: [], rows: [] },
      expected([], []),
    );
    expect(comparison.passed).toBe(true);
  });
});
