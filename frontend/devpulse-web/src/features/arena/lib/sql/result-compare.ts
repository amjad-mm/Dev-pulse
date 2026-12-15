import type { SqlExpectedResult } from '../../types/arena';

export type SqlCell = string | number | boolean | null;

export function normalizeCell(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'bigint') return value.toString();
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export interface ResultComparison {
  columnsMatch: boolean;
  rowCountMatch: boolean;
  rowsMatch: boolean;
  passed: boolean;
}

export function compareSqlResult(
  actual: { columns: string[]; rows: SqlCell[][] },
  expected: SqlExpectedResult,
): ResultComparison {
  const columnsMatch =
    actual.columns.length === expected.columns.length &&
    actual.columns.every(
      (column, index) => column.toLowerCase() === expected.columns[index].toLowerCase(),
    );

  const rowCountMatch = actual.rows.length === expected.rows.length;

  let rowsMatch = rowCountMatch;
  if (rowCountMatch) {
    rowsMatch = expected.rows.every((expectedRow, rowIndex) => {
      const actualRow = actual.rows[rowIndex] ?? [];
      if (actualRow.length !== expectedRow.length) return false;
      return expectedRow.every(
        (cell, cellIndex) => normalizeCell(actualRow[cellIndex]) === normalizeCell(cell),
      );
    });
  }

  return {
    columnsMatch,
    rowCountMatch,
    rowsMatch,
    passed: columnsMatch && rowCountMatch && rowsMatch,
  };
}
