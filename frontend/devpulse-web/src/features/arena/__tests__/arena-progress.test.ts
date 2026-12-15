import { describe, expect, it } from 'vitest';
import {
  allCategoryProgress,
  catalogCounts,
  categoryProgress,
  progressPercent,
  solvedCounts,
} from '../lib/arena-progress';
import {
  CHALLENGE_CATALOG,
  challengesByCategory,
} from '../data/fixtures/challenges';
import type { ArenaCategory } from '../types/arena';

const CATEGORIES: ArenaCategory[] = ['coding', 'debugging', 'sql', 'logic'];

describe('arena progress helpers', () => {
  it('clamps percentages to whole numbers between 0 and 100', () => {
    expect(progressPercent(0, 5)).toBe(0);
    expect(progressPercent(1, 3)).toBe(33);
    expect(progressPercent(2, 3)).toBe(67);
    expect(progressPercent(5, 5)).toBe(100);
    expect(progressPercent(-2, 5)).toBe(0);
    expect(progressPercent(9, 5)).toBe(100);
  });

  it('returns 0 for invalid or empty denominators', () => {
    expect(progressPercent(1, 0)).toBe(0);
    expect(progressPercent(1, -4)).toBe(0);
    expect(progressPercent(Number.NaN, 5)).toBe(0);
    expect(progressPercent(1, Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('counts catalog entries by category using the real catalog', () => {
    const counts = catalogCounts();
    for (const category of CATEGORIES) {
      expect(counts[category]).toBe(challengesByCategory(category).length);
    }
    expect(counts.coding + counts.debugging + counts.sql + counts.logic).toBe(
      CHALLENGE_CATALOG.length,
    );
  });

  it('counts solved catalog entries per category and ignores unknown IDs', () => {
    const coding = challengesByCategory('coding');
    const sql = challengesByCategory('sql');
    const solvedIds = [
      coding[0].id,
      sql[0].id,
      'unknown-challenge-id',
      'ch-lru-legacy-alias',
    ];
    const counts = solvedCounts(solvedIds);
    expect(counts.coding).toBe(1);
    expect(counts.sql).toBe(1);
    expect(counts.debugging).toBe(0);
    expect(counts.logic).toBe(0);
  });

  it('builds category progress from the catalog and solved IDs', () => {
    const coding = challengesByCategory('coding');
    const progress = categoryProgress('coding', [coding[0].id]);
    expect(progress.category).toBe('coding');
    expect(progress.total).toBe(coding.length);
    expect(progress.solved).toBe(1);
    expect(progress.percent).toBe(progressPercent(1, coding.length));
  });

  it('computes all category progress with a custom catalog', () => {
    const catalog = [
      { id: 'a', category: 'coding' as const },
      { id: 'b', category: 'coding' as const },
      { id: 'c', category: 'sql' as const },
    ];
    const progress = allCategoryProgress(['a', 'c'], catalog);
    expect(progress.coding).toEqual({
      category: 'coding',
      total: 2,
      solved: 1,
      percent: 50,
    });
    expect(progress.sql).toEqual({
      category: 'sql',
      total: 1,
      solved: 1,
      percent: 100,
    });
    expect(progress.debugging).toEqual({
      category: 'debugging',
      total: 0,
      solved: 0,
      percent: 0,
    });
    expect(progress.logic.total).toBe(0);
    expect(catalogCounts(catalog)).toEqual({
      coding: 2,
      debugging: 0,
      sql: 1,
      logic: 0,
    });
  });
});
