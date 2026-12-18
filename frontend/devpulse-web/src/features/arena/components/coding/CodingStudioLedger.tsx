import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  Circle,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
  Shuffle,
} from 'lucide-react';
import type { CodingProblemDefinition } from '../../types/arena';
import { FOCUS_RING } from '../ui';
import { CodingProgressRing } from './CodingProgressRing';
import '../../styles/arena-ui.css';

export type DifficultyFilter = 'All' | 'Easy' | 'Medium' | 'Hard';
export type StatusFilter = 'All' | 'Solved' | 'Unsolved';

export const ALL_TOPICS = 'All Topics';

export interface CodingLedgerFilters {
  search: string;
  difficulty: DifficultyFilter;
  status: StatusFilter;
  topic: string;
}

export const DEFAULT_LEDGER_FILTERS: CodingLedgerFilters = {
  search: '',
  difficulty: 'All',
  status: 'All',
  topic: ALL_TOPICS,
};

export const DIFFICULTY_FILTERS: readonly DifficultyFilter[] = [
  'All',
  'Easy',
  'Medium',
  'Hard',
];

export const STATUS_FILTERS: readonly StatusFilter[] = ['All', 'Solved', 'Unsolved'];

export function formatProblemNumber(number: number): string {
  return `#${String(number).padStart(2, '0')}`;
}

export interface LedgerTierStats {
  solved: number;
  total: number;
}

export interface LedgerStats {
  total: number;
  solved: number;
  percent: number;
  easy: LedgerTierStats;
  medium: LedgerTierStats;
  hard: LedgerTierStats;
  earnedXp: number;
  totalXp: number;
}

/** True when the challenge is solved under its canonical or alias IDs. */
export function isChallengeSolved(
  challenge: Pick<CodingProblemDefinition, 'id' | 'curatedId' | 'aliases'>,
  solvedIds: ReadonlyArray<string>,
): boolean {
  if (solvedIds.includes(challenge.id)) return true;
  if (challenge.curatedId && solvedIds.includes(challenge.curatedId)) return true;
  return challenge.aliases?.some((alias) => solvedIds.includes(alias)) === true;
}

/** Aggregates ledger progress, per-difficulty tiers, and XP totals. */
export function computeLedgerStats(
  challenges: ReadonlyArray<CodingProblemDefinition>,
  solvedIds: ReadonlyArray<string>,
): LedgerStats {
  const stats: LedgerStats = {
    total: challenges.length,
    solved: 0,
    percent: 0,
    easy: { solved: 0, total: 0 },
    medium: { solved: 0, total: 0 },
    hard: { solved: 0, total: 0 },
    earnedXp: 0,
    totalXp: 0,
  };

  for (const challenge of challenges) {
    const solved = isChallengeSolved(challenge, solvedIds);
    const tier =
      challenge.difficulty === 'Easy'
        ? stats.easy
        : challenge.difficulty === 'Medium'
          ? stats.medium
          : stats.hard;
    tier.total += 1;
    stats.totalXp += challenge.xpReward;
    if (solved) {
      stats.solved += 1;
      tier.solved += 1;
      stats.earnedXp += challenge.xpReward;
    }
  }

  stats.percent = stats.total > 0 ? Math.round((stats.solved / stats.total) * 100) : 0;
  return stats;
}

/** Filters the ledger by search text (problem #, title, tag/topic) and facets. */
export function filterCodingChallenges(
  challenges: ReadonlyArray<CodingProblemDefinition>,
  solvedIds: ReadonlyArray<string>,
  filters: CodingLedgerFilters,
): CodingProblemDefinition[] {
  const query = filters.search.trim().toLowerCase();

  return challenges.filter((challenge) => {
    const solved = isChallengeSolved(challenge, solvedIds);
    if (filters.difficulty !== 'All' && challenge.difficulty !== filters.difficulty) {
      return false;
    }
    if (filters.status === 'Solved' && !solved) return false;
    if (filters.status === 'Unsolved' && solved) return false;
    if (filters.topic !== ALL_TOPICS && challenge.topic !== filters.topic) return false;
    if (!query) return true;

    const haystack = [
      formatProblemNumber(challenge.number),
      String(challenge.number),
      challenge.title,
      challenge.topic,
      challenge.difficulty,
      challenge.language,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });
}

/** Picks a random unsolved problem, or null when every problem is solved. */
export function pickUnsolvedChallenge(
  challenges: ReadonlyArray<CodingProblemDefinition>,
  solvedIds: ReadonlyArray<string>,
  random: () => number = Math.random,
): CodingProblemDefinition | null {
  const unsolved = challenges.filter(
    (challenge) => !isChallengeSolved(challenge, solvedIds),
  );
  if (unsolved.length === 0) return null;
  const rawIndex = Math.floor(random() * unsolved.length);
  const index = Math.min(unsolved.length - 1, Math.max(0, rawIndex));
  return unsolved[index];
}

type DifficultyTier = 'Easy' | 'Medium' | 'Hard';

const DIFFICULTY_PILL_CLASS: Record<DifficultyTier, string> = {
  Easy: 'border-emerald-200/80 bg-emerald-50 text-emerald-700',
  Medium: 'border-amber-200/80 bg-amber-50 text-amber-700',
  Hard: 'border-rose-200/80 bg-rose-50 text-rose-700',
};

const DIFFICULTY_TEXT_CLASS: Record<DifficultyTier, string> = {
  Easy: 'text-teal-600',
  Medium: 'text-amber-600',
  Hard: 'text-rose-600',
};

const DIFFICULTY_LABEL: Record<DifficultyTier, string> = {
  Easy: 'Easy',
  Medium: 'Med.',
  Hard: 'Hard',
};

const DIFFICULTY_ORDER: Record<DifficultyTier, number> = {
  Easy: 0,
  Medium: 1,
  Hard: 2,
};

const DIFFICULTY_FILTER_CLASS: Record<
  DifficultyFilter,
  { active: string; inactive: string }
> = {
  All: {
    active: 'border-[#111317] bg-[#111317] text-white shadow-xs',
    inactive:
      'border-[color:var(--dp-inset-border)] bg-[var(--dp-input-bg)] text-[color:var(--dp-text-secondary)] hover:bg-[var(--dp-inset-bg)] hover:text-[color:var(--dp-text)]',
  },
  Easy: {
    active: 'border-emerald-300 bg-emerald-50 text-emerald-700 ring-1 ring-emerald-500/20',
    inactive:
      'border-[color:var(--dp-inset-border)] bg-[var(--dp-input-bg)] text-[color:var(--dp-text-secondary)] hover:bg-[var(--dp-inset-bg)] hover:text-[color:var(--dp-text)]',
  },
  Medium: {
    active: 'border-amber-300 bg-amber-50 text-amber-700 ring-1 ring-amber-500/20',
    inactive:
      'border-[color:var(--dp-inset-border)] bg-[var(--dp-input-bg)] text-[color:var(--dp-text-secondary)] hover:bg-[var(--dp-inset-bg)] hover:text-[color:var(--dp-text)]',
  },
  Hard: {
    active: 'border-rose-300 bg-rose-50 text-rose-700 ring-1 ring-rose-500/20',
    inactive:
      'border-[color:var(--dp-inset-border)] bg-[var(--dp-input-bg)] text-[color:var(--dp-text-secondary)] hover:bg-[var(--dp-inset-bg)] hover:text-[color:var(--dp-text)]',
  },
};

const CARD_CLASS = 'dp-card min-w-0';

const TOPIC_PREVIEW_COUNT = 5;

const StatusIcon: React.FC<{ solved: boolean; className?: string }> = ({
  solved,
  className = '',
}) =>
  solved ? (
    <CheckCircle2
      role="img"
      aria-label="Solved"
      className={`h-[18px] w-[18px] shrink-0 text-emerald-600 ${className}`.trim()}
    />
  ) : (
    <Circle
      role="img"
      aria-label="Unsolved"
      className={`h-[18px] w-[18px] shrink-0 text-[color:var(--dp-text-muted)] ${className}`.trim()}
    />
  );

const DifficultyPill: React.FC<{ difficulty: DifficultyTier }> = ({ difficulty }) => (
  <span
    className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 font-label-sm ${DIFFICULTY_PILL_CLASS[difficulty]}`}
  >
    {difficulty}
  </span>
);

const RewardPill: React.FC<{ xp: number }> = ({ xp }) => (
  <span className="dp-pill-xp inline-flex items-center whitespace-nowrap px-2 py-0.5 font-label-sm tabular-nums">
    {`+${xp} XP`}
  </span>
);

const FallbackPill: React.FC = () => (
  <span className="inline-flex items-center whitespace-nowrap rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.5 font-label-sm text-amber-700">
    Static fallback
  </span>
);

const LocalOnlyPill: React.FC = () => (
  <span className="inline-flex items-center whitespace-nowrap rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.5 font-label-sm text-amber-700">
    Local checks only
  </span>
);

function percentOf(value: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((value / total) * 100)));
}

export interface CodingStudioLedgerProps {
  challenges: ReadonlyArray<CodingProblemDefinition>;
  solvedIds: ReadonlyArray<string>;
  onOpenChallenge: (challengeId: string) => void;
  /** Optional initial filter state used for deep links and render tests. */
  initialFilters?: Partial<CodingLedgerFilters>;
}

export const CodingStudioLedger: React.FC<CodingStudioLedgerProps> = ({
  challenges,
  solvedIds,
  onOpenChallenge,
  initialFilters,
}) => {
  const [filters, setFilters] = useState<CodingLedgerFilters>(() => ({
    ...DEFAULT_LEDGER_FILTERS,
    ...initialFilters,
  }));
  const [sortBy, setSortBy] = useState<'number' | 'difficulty'>('number');
  const [topicsExpanded, setTopicsExpanded] = useState(false);
  const [focusMode, setFocusMode] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        event.key.toLowerCase() === 'f'
      ) {
        event.preventDefault();
        setFocusMode((value) => !value);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const stats = useMemo(
    () => computeLedgerStats(challenges, solvedIds),
    [challenges, solvedIds],
  );
  const fallbackCount = useMemo(
    () =>
      challenges.filter((challenge) => challenge.dataSource === 'static-fallback').length,
    [challenges],
  );
  const hasStaticFallback = fallbackCount > 0;

  const topics = useMemo(() => {
    const seen = new Set<string>();
    const ordered: string[] = [ALL_TOPICS];
    for (const challenge of challenges) {
      if (!seen.has(challenge.topic)) {
        seen.add(challenge.topic);
        ordered.push(challenge.topic);
      }
    }
    return ordered;
  }, [challenges]);

  const topicCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const challenge of challenges) {
      counts.set(challenge.topic, (counts.get(challenge.topic) ?? 0) + 1);
    }
    return counts;
  }, [challenges]);

  const filtered = useMemo(
    () => filterCodingChallenges(challenges, solvedIds, filters),
    [challenges, solvedIds, filters],
  );

  const sorted = useMemo(() => {
    const next = [...filtered];
    if (sortBy === 'difficulty') {
      next.sort(
        (a, b) =>
          DIFFICULTY_ORDER[a.difficulty] - DIFFICULTY_ORDER[b.difficulty] ||
          a.number - b.number,
      );
    } else {
      next.sort((a, b) => a.number - b.number);
    }
    return next;
  }, [filtered, sortBy]);

  const allSolved = stats.total > 0 && stats.solved >= stats.total;
  const resetFilters = () => setFilters(DEFAULT_LEDGER_FILTERS);

  const handleQuickPick = () => {
    const pick = pickUnsolvedChallenge(challenges, solvedIds);
    if (pick) onOpenChallenge(pick.id);
  };

  const previewTopics = topicsExpanded
    ? topics.slice(1)
    : topics.slice(1, 1 + TOPIC_PREVIEW_COUNT);
  const selectedTopicOutsidePreview =
    filters.topic !== ALL_TOPICS && !previewTopics.includes(filters.topic);
  const visibleTopics = selectedTopicOutsidePreview
    ? [...previewTopics, filters.topic]
    : previewTopics;
  const hasMoreTopics = topics.length - 1 > TOPIC_PREVIEW_COUNT;

  const subtitle = `Curated algorithmic & frontend challenges · ${stats.total} problems`;
  const solvedStatLabel = `Solved: ${stats.solved} / ${stats.total} (${stats.percent}%)`;
  const easyStatLabel = `Easy: ${stats.easy.solved}/${stats.easy.total}`;
  const mediumStatLabel = `Medium: ${stats.medium.solved}/${stats.medium.total}`;
  const hardStatLabel = `Hard: ${stats.hard.solved}/${stats.hard.total}`;
  const totalXpStatLabel = `Total XP: ${stats.earnedXp} / ${stats.totalXp}`;

  const tiers: ReadonlyArray<{
    key: DifficultyTier;
    label: string;
    stats: LedgerTierStats;
    barClass: string;
  }> = [
    { key: 'Easy', label: easyStatLabel, stats: stats.easy, barClass: 'bg-teal-500' },
    { key: 'Medium', label: mediumStatLabel, stats: stats.medium, barClass: 'bg-amber-500' },
    { key: 'Hard', label: hardStatLabel, stats: stats.hard, barClass: 'bg-rose-500' },
  ];

  return (
    <div
      className="coding-problemset flex min-w-0 flex-col gap-4 sm:gap-5"
      data-coding-ledger="true"
      data-focus-mode={focusMode ? 'true' : 'false'}
    >
      <section
        aria-labelledby="coding-studio-heading"
        data-focus-mode={focusMode ? 'true' : 'false'}
        className={`${CARD_CLASS} flex min-w-0 flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-start lg:justify-between`}
      >
        <div className="min-w-0">
          <p className="font-label-sm uppercase tracking-[0.16em] text-[color:var(--dp-text-muted)]">
            Coding Challenge · Problemset
          </p>
          <h1
            id="coding-studio-heading"
            className="mt-1 break-words font-headline-lg text-[color:var(--dp-text)]"
          >
            DevPulse Coding Studio
          </h1>
          {!focusMode && (
            <>
              <p className="mt-1 max-w-2xl break-words font-body-sm text-[color:var(--dp-text-secondary)]">
                {subtitle}
              </p>
              {hasStaticFallback && (
                <p
                  role="status"
                  data-coding-fallback="true"
                  className="mt-2 max-w-2xl break-words rounded-xl border border-[color:var(--dp-inset-border)] bg-amber-50 px-3 py-2 font-body-sm text-amber-800"
                >
                  Static fallback · {fallbackCount} of {stats.total} problems have no
                  matching Supabase challenge row yet. They stay read-only: local checks
                  run in your browser and submissions are not saved.
                </p>
              )}
            </>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFocusMode((value) => !value)}
            aria-pressed={focusMode}
            aria-keyshortcuts="Alt+F"
            title={focusMode ? 'Exit focus mode (Alt+F)' : 'Enter focus mode (Alt+F)'}
            className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3.5 font-body-sm transition-colors duration-150 motion-reduce:transition-none ${
              focusMode
                ? 'dp-btn-dark border-transparent text-white'
                : 'dp-inset text-[color:var(--dp-text)] hover:bg-[var(--dp-card-bg-solid)]'
            } ${FOCUS_RING}`}
          >
            {focusMode ? (
              <Minimize2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            Focus Mode
            <kbd
              className={`rounded-md border px-1.5 py-0.5 font-code text-[10px] leading-none ${
                focusMode
                  ? 'border-white/20 bg-white/10 text-white/80'
                  : 'border-[color:var(--dp-inset-border)] bg-[var(--dp-inset-bg)] text-[color:var(--dp-text-secondary)]'
              }`}
            >
              Alt+F
            </kbd>
          </button>
        </div>
      </section>

      <section aria-label="Problem topics" className={`${CARD_CLASS} p-3 sm:p-4`}>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="font-label-sm uppercase tracking-[0.12em] text-[color:var(--dp-text-muted)]">
              Topics
            </h2>
            <span className="rounded-full bg-[var(--dp-inset-bg)] px-2 py-0.5 font-label-sm tabular-nums text-[color:var(--dp-text-secondary)]">
              {topics.length - 1}
            </span>
          </div>
          {hasMoreTopics && (
            <button
              type="button"
              onClick={() => setTopicsExpanded((value) => !value)}
              aria-expanded={topicsExpanded}
              className={`inline-flex h-7 items-center gap-1 rounded-md px-2 font-label-sm text-[color:var(--dp-text-secondary)] transition-colors duration-150 hover:bg-[var(--dp-inset-bg)] hover:text-[color:var(--dp-text)] motion-reduce:transition-none ${FOCUS_RING}`}
            >
              {topicsExpanded ? 'Show less' : `Show all ${topics.length - 1}`}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 motion-reduce:transition-none ${
                  topicsExpanded ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
          )}
        </div>

        <div className="coding-topic-strip mt-2.5 flex min-w-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={filters.topic === ALL_TOPICS}
            onClick={() => setFilters((previous) => ({ ...previous, topic: ALL_TOPICS }))}
            className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 font-label-sm transition-colors duration-150 motion-reduce:transition-none ${
              filters.topic === ALL_TOPICS
                ? 'dp-btn-dark shadow-xs'
                : 'border border-[color:var(--dp-inset-border)] bg-[var(--dp-input-bg)] text-[color:var(--dp-text-secondary)] hover:bg-[var(--dp-inset-bg)] hover:text-[color:var(--dp-text)]'
            } ${FOCUS_RING}`}
          >
            {ALL_TOPICS}
            <span
              className={`rounded-full px-1.5 py-0.5 font-code text-[10px] leading-none tabular-nums ${
                filters.topic === ALL_TOPICS
                  ? 'bg-white/15 text-white/80'
                  : 'bg-[var(--dp-inset-bg)] text-[color:var(--dp-text-secondary)]'
              }`}
            >
              {challenges.length}
            </span>
          </button>

          {visibleTopics.map((topic) => {
            const active = filters.topic === topic;
            return (
              <button
                key={topic}
                type="button"
                aria-pressed={active}
                onClick={() => setFilters((previous) => ({ ...previous, topic }))}
                className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 font-label-sm transition-colors duration-150 motion-reduce:transition-none ${
                  active
                    ? 'dp-btn-dark shadow-xs'
                    : 'border border-[color:var(--dp-inset-border)] bg-[var(--dp-input-bg)] text-[color:var(--dp-text-secondary)] hover:bg-[var(--dp-inset-bg)] hover:text-[color:var(--dp-text)]'
                } ${FOCUS_RING}`}
              >
                {topic}
                <span
                  className={`rounded-full px-1.5 py-0.5 font-code text-[10px] leading-none tabular-nums ${
                    active
                      ? 'bg-white/15 text-white/80'
                      : 'bg-[var(--dp-inset-bg)] text-[color:var(--dp-text-secondary)]'
                  }`}
                >
                  {topicCounts.get(topic) ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-2.5 md:hidden">
          <label className="sr-only" htmlFor="coding-topic-select">
            Filter by topic
          </label>
          <select
            id="coding-topic-select"
            aria-label="Filter by topic"
            value={filters.topic}
            onChange={(event) =>
              setFilters((previous) => ({ ...previous, topic: event.target.value }))
            }
            className={`dp-input h-8 w-full px-2.5 font-label-sm ${FOCUS_RING}`}
          >
            {topics.map((topic) => (
              <option key={topic} value={topic}>
                {topic}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section aria-label="Coding challenge filters" className={`${CARD_CLASS} p-3 sm:p-4`}>
        <div className="flex min-w-0 flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--dp-text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={filters.search}
                onChange={(event) =>
                  setFilters((previous) => ({ ...previous, search: event.target.value }))
                }
                placeholder="Search by problem #, title, or tag..."
                aria-label="Search coding challenges"
                className={`dp-input h-9 w-full min-w-0 pl-9 pr-3 font-body-sm placeholder:text-transparent ${FOCUS_RING}`}
              />
              {!filters.search && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-9 top-1/2 -translate-y-1/2 font-body-sm text-[color:var(--dp-text-muted)]"
                >
                  Search questions...
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() =>
                setSortBy((previous) =>
                  previous === 'number' ? 'difficulty' : 'number',
                )
              }
              aria-label={`Sort problems by ${
                sortBy === 'number' ? 'difficulty' : 'problem number'
              }`}
              title={`Sort by ${sortBy === 'number' ? 'difficulty' : 'problem number'}`}
              className={`dp-inset inline-flex h-9 items-center gap-1.5 px-2.5 font-label-sm text-[color:var(--dp-text-secondary)] transition-colors duration-150 hover:text-[color:var(--dp-text)] motion-reduce:transition-none ${FOCUS_RING}`}
            >
              <ArrowUpDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">
                {sortBy === 'number' ? 'Number' : 'Difficulty'}
              </span>
            </button>

            <div
              role="group"
              aria-label="Filter by difficulty"
              className="flex flex-wrap items-center gap-1"
            >
              {DIFFICULTY_FILTERS.map((difficulty) => {
                const active = filters.difficulty === difficulty;
                return (
                  <button
                    key={difficulty}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setFilters((previous) => ({ ...previous, difficulty }))
                    }
                    className={`inline-flex h-8 items-center rounded-full border px-2.5 font-label-sm transition-colors duration-150 motion-reduce:transition-none ${
                      active
                        ? DIFFICULTY_FILTER_CLASS[difficulty].active
                        : DIFFICULTY_FILTER_CLASS[difficulty].inactive
                    } ${FOCUS_RING}`}
                  >
                    {difficulty}
                  </button>
                );
              })}
            </div>

            <div
              role="group"
              aria-label="Filter by status"
              className="dp-inset inline-flex items-center rounded-full p-0.5"
            >
              {STATUS_FILTERS.map((status) => {
                const active = filters.status === status;
                return (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilters((previous) => ({ ...previous, status }))}
                    className={`inline-flex h-7 items-center rounded-full px-2.5 font-label-sm transition-colors duration-150 motion-reduce:transition-none ${
                      active
                        ? 'bg-[var(--dp-card-bg-solid)] text-[color:var(--dp-text)] shadow-xs'
                        : 'text-[color:var(--dp-text-secondary)] hover:text-[color:var(--dp-text)]'
                    } ${FOCUS_RING}`}
                  >
                    {status}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex min-w-0 shrink-0 items-center justify-between gap-2 sm:justify-end">
            <div
              className="flex min-w-0 items-center gap-2"
              role="group"
              aria-label={solvedStatLabel}
            >
              <CodingProgressRing
                value={stats.solved}
                total={stats.total}
                size={34}
                strokeWidth={3.5}
                ariaLabel={solvedStatLabel}
              />
              <span className="hidden items-baseline gap-1 whitespace-nowrap font-label-sm tabular-nums text-[color:var(--dp-text-secondary)] sm:inline-flex">
                <span className="font-semibold text-[color:var(--dp-text)]">
                  {stats.solved} / {stats.total}
                </span>
                <span className="text-[color:var(--dp-text-muted)]">Solved</span>
              </span>
            </div>

            <button
              type="button"
              onClick={handleQuickPick}
              disabled={allSolved}
              aria-label="Quick Pick Unsolved"
              title="Pick one random unsolved problem"
              className={`dp-btn-dark inline-flex h-9 items-center gap-1.5 px-3 font-label-sm text-white transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0 motion-reduce:transition-none ${FOCUS_RING}`}
            >
              <Shuffle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sr-only">Quick Pick Unsolved</span>
              <span className="hidden sm:inline">Pick One</span>
            </button>
          </div>
        </div>
      </section>

      <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
        <section
          aria-labelledby="coding-ledger-heading"
          className={`${CARD_CLASS} overflow-hidden`}
        >
          <h2 id="coding-ledger-heading" className="sr-only">
            Coding challenge ledger
          </h2>

          {sorted.length === 0 ? (
            <div className="flex min-w-0 flex-col items-center justify-center gap-2 px-5 py-14 text-center">
              <span
                className="dp-inset mb-1 inline-flex h-10 w-10 items-center justify-center rounded-full text-[color:var(--dp-text-muted)]"
                aria-hidden="true"
              >
                <Search className="h-4 w-4" />
              </span>
              <p className="font-title-md text-[color:var(--dp-text)]">
                No challenges match these filters
              </p>
              <p className="max-w-sm break-words font-body-sm text-[color:var(--dp-text-secondary)]">
                Try a different problem number, title, tag, or difficulty, or reset the
                filters to see all {stats.total} problems.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className={`dp-inset mt-2 inline-flex h-9 items-center gap-1.5 px-4 font-body-sm text-[color:var(--dp-text)] transition-colors duration-150 hover:bg-[var(--dp-card-bg-solid)] motion-reduce:transition-none ${FOCUS_RING}`}
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Reset filters
              </button>
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <table className="w-full table-fixed border-collapse text-left">
                  <colgroup>
                    <col className="w-11" />
                    <col />
                    <col className="w-32" />
                    <col className="w-24" />
                    <col className="w-24" />
                    <col className="w-24" />
                    <col className="w-9" />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-[color:var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)]">
                      <th
                        scope="col"
                        className="px-3 py-2.5 font-label-sm uppercase tracking-[0.08em] text-[color:var(--dp-text-muted)]"
                      >
                        Status
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-2.5 font-label-sm uppercase tracking-[0.08em] text-[color:var(--dp-text-muted)]"
                      >
                        {'# & Title'}
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-2.5 font-label-sm uppercase tracking-[0.08em] text-[color:var(--dp-text-muted)]"
                      >
                        Topic
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-2.5 font-label-sm uppercase tracking-[0.08em] text-[color:var(--dp-text-muted)]"
                      >
                        Difficulty
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-2.5 font-label-sm uppercase tracking-[0.08em] text-[color:var(--dp-text-muted)]"
                      >
                        Est. Time
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-2.5 font-label-sm uppercase tracking-[0.08em] text-[color:var(--dp-text-muted)]"
                      >
                        Reward
                      </th>
                      <th scope="col" className="sr-only">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map((challenge) => {
                      const solved = isChallengeSolved(challenge, solvedIds);
                      return (
                        <tr
                          key={challenge.id}
                          data-challenge-id={challenge.id}
                          data-difficulty={challenge.difficulty}
                          data-solved={solved ? 'true' : 'false'}
                          data-source={challenge.dataSource ?? 'unknown'}
                          tabIndex={0}
                          onClick={() => onOpenChallenge(challenge.id)}
                          onKeyDown={(event) => {
                            if (event.target !== event.currentTarget) return;
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              onOpenChallenge(challenge.id);
                            }
                          }}
                          className="coding-ledger-row group cursor-pointer border-b border-[color:var(--dp-inset-border)] transition-colors duration-150 last:border-b-0 hover:bg-slate-50/80 focus-visible:bg-slate-50/80 focus-visible:outline-none motion-reduce:transition-none"
                        >
                          <td className="px-3 py-2.5 align-middle">
                            <StatusIcon solved={solved} />
                          </td>
                          <td className="min-w-0 px-3 py-2.5 align-middle">
                            <span className="flex min-w-0 flex-wrap items-center gap-2">
                              <span className="break-words font-title-md font-semibold text-[color:var(--dp-text)]">
                                {`${formatProblemNumber(challenge.number)} ${challenge.title}`}
                              </span>
                              {challenge.dataSource === 'static-fallback' && (
                                <FallbackPill />
                              )}
                            </span>
                          </td>
                          <td className="min-w-0 px-3 py-2.5 align-middle">
                            <span
                              className="block truncate font-body-sm text-[color:var(--dp-text-secondary)]"
                              title={challenge.topic}
                            >
                              {challenge.topic}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 align-middle">
                            <span
                              className={`whitespace-nowrap font-body-sm font-medium ${DIFFICULTY_TEXT_CLASS[challenge.difficulty]}`}
                            >
                              {DIFFICULTY_LABEL[challenge.difficulty]}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 align-middle font-body-sm tabular-nums text-[color:var(--dp-text-secondary)]">
                            {`${challenge.estimatedMinutes} min`}
                          </td>
                          <td className="px-3 py-2.5 align-middle">
                            {challenge.dataSource === 'static-fallback' ? (
                              <LocalOnlyPill />
                            ) : (
                              <RewardPill xp={challenge.xpReward} />
                            )}
                          </td>
                          <td className="px-1 py-2.5 text-right align-middle">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                onOpenChallenge(challenge.id);
                              }}
                              aria-label={`${solved ? 'Review' : 'Solve'} ${challenge.title}`}
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-md text-[color:var(--dp-text-muted)] transition-colors duration-150 hover:bg-[var(--dp-inset-bg)] hover:text-[color:var(--dp-text)] focus-visible:bg-[var(--dp-inset-bg)] motion-reduce:transition-none ${FOCUS_RING}`}
                            >
                              <span className="sr-only">{solved ? 'Review' : 'Solve'}</span>
                              <ArrowRight
                                className="coding-ledger-arrow h-3.5 w-3.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 motion-reduce:transition-none"
                                aria-hidden="true"
                              />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <ul className="flex flex-col gap-2 md:hidden">
                {sorted.map((challenge) => {
                  const solved = isChallengeSolved(challenge, solvedIds);
                  return (
                    <li key={challenge.id} className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenChallenge(challenge.id)}
                        data-challenge-id={challenge.id}
                        data-difficulty={challenge.difficulty}
                        data-solved={solved ? 'true' : 'false'}
                        data-source={challenge.dataSource ?? 'unknown'}
                        className="coding-ledger-card dp-card dp-card-interactive group flex w-full min-w-0 flex-col gap-2.5 p-4 text-left transition-colors duration-150 hover:bg-slate-50/80 focus-visible:bg-slate-50/80 focus-visible:outline-none motion-reduce:transition-none"
                      >
                        <span className="flex min-w-0 items-start justify-between gap-3">
                          <span className="flex min-w-0 items-start gap-2.5">
                            <StatusIcon solved={solved} className="mt-0.5" />
                            <span className="min-w-0 break-words font-title-md font-semibold text-[color:var(--dp-text)]">
                              {`${formatProblemNumber(challenge.number)} ${challenge.title}`}
                            </span>
                          </span>
                          {challenge.dataSource === 'static-fallback' ? (
                            <LocalOnlyPill />
                          ) : (
                            <RewardPill xp={challenge.xpReward} />
                          )}
                        </span>
                        <span className="flex min-w-0 flex-wrap items-center gap-2 pl-7">
                          <DifficultyPill difficulty={challenge.difficulty} />
                          {challenge.dataSource === 'static-fallback' && <FallbackPill />}
                          <span className="break-words font-body-sm text-[color:var(--dp-text-secondary)]">
                            {challenge.topic}
                          </span>
                          <span className="whitespace-nowrap font-body-sm tabular-nums text-[color:var(--dp-text-muted)]">
                            {`${challenge.estimatedMinutes} min`}
                          </span>
                        </span>
                        <span className="flex items-center justify-end gap-1 pl-7 font-label-sm text-[color:var(--dp-text-secondary)]">
                          <span className="sr-only">{solved ? 'Review' : 'Solve'}</span>
                          <ArrowRight
                            className="coding-ledger-arrow h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>

        <aside aria-label="Coding progress" className="min-w-0 xl:sticky xl:top-4">
          <div className={`${CARD_CLASS} overflow-hidden`}>
            <div className="border-b border-[color:var(--dp-inset-border)] px-4 py-3">
              <h2 className="font-title-md text-[color:var(--dp-text)]">Coding Progress</h2>
            </div>
            <div className="p-4">
              <div className="flex min-w-0 items-center gap-4">
                <CodingProgressRing
                  value={stats.solved}
                  total={stats.total}
                  size={78}
                  strokeWidth={7}
                  ariaLabel={solvedStatLabel}
                />
                <div className="min-w-0">
                  <p className="font-headline-md tabular-nums text-[color:var(--dp-text)]">
                    {stats.solved} / {stats.total}
                  </p>
                  <p className="font-label-sm text-[color:var(--dp-text-secondary)]">Solved</p>
                  <p className="mt-0.5 font-label-sm tabular-nums text-[color:var(--dp-text-muted)]">
                    {stats.percent}% complete
                  </p>
                </div>
              </div>
              <p className="sr-only">{solvedStatLabel}</p>

              <div className="mt-4 flex flex-col gap-3">
                {tiers.map((tier) => (
                  <div key={tier.key}>
                    <div className="flex items-center justify-between gap-2 font-label-sm">
                      <span className="text-[color:var(--dp-text-secondary)]">{tier.label}</span>
                      <span className="tabular-nums text-[color:var(--dp-text-muted)]">
                        {percentOf(tier.stats.solved, tier.stats.total)}%
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={tier.label}
                      aria-valuemin={0}
                      aria-valuemax={tier.stats.total}
                      aria-valuenow={tier.stats.solved}
                      className="dp-inset mt-1.5 h-1.5 w-full overflow-hidden rounded-full"
                    >
                      <div
                        className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${tier.barClass}`}
                        style={{
                          width: `${percentOf(tier.stats.solved, tier.stats.total)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 border-t border-[color:var(--dp-inset-border)] pt-3">
                <div className="flex items-center justify-between gap-2 font-label-sm">
                  <span className="text-[color:var(--dp-text-secondary)]">Coding XP</span>
                  <span className="tabular-nums font-semibold text-[color:var(--dp-text)]">
                    {stats.earnedXp} / {stats.totalXp}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={totalXpStatLabel}
                  aria-valuemin={0}
                  aria-valuemax={stats.totalXp}
                  aria-valuenow={stats.earnedXp}
                  className="dp-inset mt-1.5 h-1.5 w-full overflow-hidden rounded-full"
                >
                  <div
                    className="h-full rounded-full bg-[var(--dp-accent)] transition-[width] duration-500 motion-reduce:transition-none"
                    style={{ width: `${percentOf(stats.earnedXp, stats.totalXp)}%` }}
                  />
                </div>
                <p className="mt-1.5 font-label-sm tabular-nums text-[color:var(--dp-text-muted)]">
                  {totalXpStatLabel}
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
