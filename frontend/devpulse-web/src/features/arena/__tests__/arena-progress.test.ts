import { describe, expect, it } from 'vitest';
import {
  allCategoryProgress,
  catalogCounts,
  categoryProgress,
  progressPercent,
  solvedCounts,
} from '../lib/arena-progress';
import type { ArenaCategory } from '../types/arena';

const CATEGORIES: ArenaCategory[] = ['coding', 'logic'];

interface CatalogEntry {
  id: string;
  category: ArenaCategory;
}

const CATALOG: CatalogEntry[] = [
  { id: 'coding-1', category: 'coding' },
  { id: 'coding-2', category: 'coding' },
  { id: 'logic-1', category: 'logic' },
];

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

  it('counts catalog entries by category', () => {
    const counts = catalogCounts(CATALOG);
    for (const category of CATEGORIES) {
      expect(counts[category]).toBe(
        CATALOG.filter((entry) => entry.category === category).length,
      );
    }
    expect(counts.coding + counts.logic).toBe(CATALOG.length);
  });

  it('counts solved catalog entries per category and ignores unknown IDs', () => {
    const counts = solvedCounts(
      ['coding-1', 'logic-1', 'unknown-challenge-id'],
      CATALOG,
    );
    expect(counts.coding).toBe(1);
    expect(counts.logic).toBe(1);
  });

  it('builds category progress from the catalog and solved IDs', () => {
    const progress = categoryProgress('coding', ['coding-1'], CATALOG);
    expect(progress.category).toBe('coding');
    expect(progress.total).toBe(2);
    expect(progress.solved).toBe(1);
    expect(progress.percent).toBe(progressPercent(1, 2));
  });

  it('computes all category progress with a custom catalog', () => {
    const catalog: CatalogEntry[] = [
      { id: 'a', category: 'coding' },
      { id: 'b', category: 'coding' },
      { id: 'c', category: 'logic' },
    ];
    const progress = allCategoryProgress(['a', 'c'], catalog);
    expect(progress.coding).toEqual({
      category: 'coding',
      total: 2,
      solved: 1,
      percent: 50,
    });
    expect(progress.logic).toEqual({
      category: 'logic',
      total: 1,
      solved: 1,
      percent: 100,
    });
    expect(catalogCounts(catalog)).toEqual({
      coding: 2,
      logic: 1,
    });
  });
});
