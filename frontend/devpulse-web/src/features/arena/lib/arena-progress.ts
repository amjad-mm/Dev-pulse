import type { ArenaCategory } from '../types/arena';

export interface CategoryProgress {
  category: ArenaCategory;
  total: number;
  solved: number;
  percent: number;
}

interface CatalogEntry {
  id: string;
  category: ArenaCategory;
  /** Curated fixture id when a Supabase row was matched to a curated problem. */
  curatedId?: string;
  /** Underlying Supabase row id when present. */
  sourceId?: string;
  /** Legacy/alias ids that should also count as solved. */
  aliases?: ReadonlyArray<string>;
}

function isEntrySolved(
  entry: CatalogEntry,
  solvedSet: ReadonlySet<string>,
): boolean {
  if (solvedSet.has(entry.id)) return true;
  if (entry.curatedId && solvedSet.has(entry.curatedId)) return true;
  if (entry.sourceId && solvedSet.has(entry.sourceId)) return true;
  return entry.aliases?.some((alias) => solvedSet.has(alias)) === true;
}

const CATALOG_CATEGORIES: ArenaCategory[] = ['coding', 'logic'];

/** Clamps a value/max ratio to a whole-number percentage between 0 and 100. */
export function progressPercent(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((value / max) * 100)));
}

function emptyCategoryCounts(): Record<ArenaCategory, number> {
  return { coding: 0, logic: 0 };
}

/** Counts catalog entries per category. */
export function catalogCounts(
  catalog: ReadonlyArray<CatalogEntry>,
): Record<ArenaCategory, number> {
  const counts = emptyCategoryCounts();
  for (const entry of catalog) {
    counts[entry.category] += 1;
  }
  return counts;
}

/** Counts solved catalog entries per category, ignoring unknown/stale IDs. */
export function solvedCounts(
  solvedIds: ReadonlyArray<string>,
  catalog: ReadonlyArray<CatalogEntry>,
): Record<ArenaCategory, number> {
  const solvedSet = new Set(solvedIds);
  const counts = emptyCategoryCounts();
  for (const entry of catalog) {
    if (isEntrySolved(entry, solvedSet)) counts[entry.category] += 1;
  }
  return counts;
}

export function categoryProgress(
  category: ArenaCategory,
  solvedIds: ReadonlyArray<string>,
  catalog: ReadonlyArray<CatalogEntry>,
): CategoryProgress {
  const total = catalog.filter((entry) => entry.category === category).length;
  const solvedSet = new Set(solvedIds);
  const solved = catalog.filter(
    (entry) => entry.category === category && isEntrySolved(entry, solvedSet),
  ).length;
  return {
    category,
    total,
    solved,
    percent: progressPercent(solved, total),
  };
}

export function allCategoryProgress(
  solvedIds: ReadonlyArray<string>,
  catalog: ReadonlyArray<CatalogEntry>,
): Record<ArenaCategory, CategoryProgress> {
  const progress = {} as Record<ArenaCategory, CategoryProgress>;
  for (const category of CATALOG_CATEGORIES) {
    progress[category] = categoryProgress(category, solvedIds, catalog);
  }
  return progress;
}
