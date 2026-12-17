import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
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

const DIFFICULTY_FILTER_CLASS: Record<
  DifficultyFilter,
  { active: string; inactive: string }
> = {
  All: {
    active: 'border-[#111317] bg-[#111317] text-white shadow-xs',
    inactive: 'border-[#E5E7EB] bg-white text-slate-600 hover:bg-slate-50',
  },
  Easy: {
    active: 'border-emerald-300 bg-emerald-100 text-emerald-800 ring-2 ring-emerald-500/20',
    inactive: 'border-emerald-200/80 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/70',
  },
  Medium: {
    active: 'border-amber-300 bg-amber-100 text-amber-800 ring-2 ring-amber-500/20',
    inactive: 'border-amber-200/80 bg-amber-50 text-amber-700 hover:bg-amber-100/70',
  },
  Hard: {
    active: 'border-rose-300 bg-rose-100 text-rose-800 ring-2 ring-rose-500/20',
    inactive: 'border-rose-200/80 bg-rose-50 text-rose-700 hover:bg-rose-100/70',
  },
};

const CARD_CLASS =
  'rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_1px_2px_rgba(17,19,23,0.04)]';

const ACTION_BASE_CLASS =
  'inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-full px-3 font-label-sm transition-colors duration-150 motion-reduce:transition-none';

const SOLVED_ACTION_CLASS = `${ACTION_BASE_CLASS} border border-[#E5E7EB] bg-white text-[#111317] group-hover:border-slate-300 group-hover:bg-slate-50`;
const UNSOLVED_ACTION_CLASS = `${ACTION_BASE_CLASS} border border-[#111317] bg-[#111317] text-white group-hover:bg-[#1c1f24]`;

const StatusIcon: React.FC<{ solved: boolean; className?: string }> = ({
  solved,
  className = '',
}) =>
  solved ? (
    <CheckCircle2
      role="img"
      aria-label="Solved"
      className={`h-5 w-5 shrink-0 text-emerald-600 ${className}`.trim()}
    />
  ) : (
    <Circle
      role="img"
      aria-label="Unsolved"
      className={`h-5 w-5 shrink-0 text-slate-300 ${className}`.trim()}
    />
  );

const DifficultyPill: React.FC<{ difficulty: DifficultyTier }> = ({ difficulty }) => (
  <span
    className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 font-label-sm ${DIFFICULTY_PILL_CLASS[difficulty]}`}
  >
    {difficulty}
  </span>
);

const RewardPill: React.FC<{ xp: number }> = ({ xp }) => (
  <span className="inline-flex items-center whitespace-nowrap rounded-full border border-violet-200/80 bg-violet-50 px-2.5 py-0.5 font-label-sm tabular-nums text-violet-700">
    {`+${xp} XP`}
  </span>
);

const FallbackPill: React.FC = () => (
  <span className="inline-flex items-center whitespace-nowrap rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.5 font-label-sm text-amber-700">
    Static fallback
  </span>
);

const LocalOnlyPill: React.FC = () => (
  <span className="inline-flex items-center whitespace-nowrap rounded-full border border-amber-200/80 bg-amber-50 px-2.5 py-0.5 font-label-sm text-amber-700">
    Local checks only
  </span>
);

const ActionVisual: React.FC<{ solved: boolean; className?: string }> = ({
  solved,
  className = '',
}) => (
  <span className={`${solved ? SOLVED_ACTION_CLASS : UNSOLVED_ACTION_CLASS} ${className}`.trim()}>
    {solved ? 'Review' : 'Solve'}
    <ArrowRight className="coding-ledger-arrow h-3.5 w-3.5 shrink-0" aria-hidden="true" />
  </span>
);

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
  const filtered = useMemo(
    () => filterCodingChallenges(challenges, solvedIds, filters),
    [challenges, solvedIds, filters],
  );

  const allSolved = stats.solved >= stats.total;
  const resetFilters = () => setFilters(DEFAULT_LEDGER_FILTERS);

  const handleQuickPick = () => {
    const pick = pickUnsolvedChallenge(challenges, solvedIds);
    if (pick) onOpenChallenge(pick.id);
  };

  const subtitle = `Curated algorithmic & frontend challenges · ${stats.total} problems`;
  const solvedStatLabel = `Solved: ${stats.solved} / ${stats.total} (${stats.percent}%)`;
  const easyStatLabel = `Easy: ${stats.easy.solved}/${stats.easy.total}`;
  const mediumStatLabel = `Medium: ${stats.medium.solved}/${stats.medium.total}`;
  const hardStatLabel = `Hard: ${stats.hard.solved}/${stats.hard.total}`;
  const totalXpStatLabel = `Total XP: ${stats.earnedXp} / ${stats.totalXp}`;

  return (
    <div
      className="flex min-w-0 flex-col gap-4 sm:gap-5"
      data-coding-ledger="true"
      data-focus-mode={focusMode ? 'true' : 'false'}
    >
      <section
        aria-labelledby="coding-studio-heading"
        data-focus-mode={focusMode ? 'true' : 'false'}
        className={`${CARD_CLASS} min-w-0 p-4 sm:p-5`}
      >
        <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h1
              id="coding-studio-heading"
              className="break-words font-headline-lg text-[#111317]"
            >
              DevPulse Coding Studio
            </h1>
            {!focusMode && (
              <>
                <p className="mt-1 max-w-2xl break-words font-body-sm text-slate-500">
                  {subtitle}
                </p>
                {hasStaticFallback && (
                  <p
                    role="status"
                    data-coding-fallback="true"
                    className="mt-2 max-w-2xl break-words rounded-xl border border-amber-200/80 bg-amber-50 px-3 py-2 font-body-sm text-amber-800"
                  >
                    Static fallback · {fallbackCount} of {stats.total} problems have no
                    matching Supabase challenge row yet. They stay read-only: local
                    checks run in your browser and submissions are not saved.
                  </p>
                )}
                <div
                  aria-label="Coding progress summary"
                  className="mt-3 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 font-body-sm font-medium tabular-nums"
                >
                  <span className="whitespace-nowrap text-[#111317]">{solvedStatLabel}</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="whitespace-nowrap text-emerald-700">{easyStatLabel}</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="whitespace-nowrap text-amber-700">{mediumStatLabel}</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="whitespace-nowrap text-rose-700">{hardStatLabel}</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="whitespace-nowrap text-violet-700">
                    {totalXpStatLabel}
                  </span>
                </div>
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
              className={`inline-flex h-9 items-center gap-2 rounded-full border px-3.5 font-body-sm transition-colors duration-150 motion-reduce:transition-none ${
                focusMode
                  ? 'border-[#111317] bg-[#111317] text-white'
                  : 'border-[#E5E7EB] bg-white text-[#111317] hover:bg-slate-50'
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
                    : 'border-[#E5E7EB] bg-[#F8F9FB] text-slate-500'
                }`}
              >
                Alt+F
              </kbd>
            </button>

            <button
              type="button"
              onClick={handleQuickPick}
              disabled={allSolved}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3.5 font-body-sm text-[#111317] transition-colors duration-150 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-white motion-reduce:transition-none ${FOCUS_RING}`}
            >
              <Shuffle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Quick Pick Unsolved
            </button>
          </div>
        </div>
      </section>

      <section
        aria-label="Coding challenge filters"
        className={`${CARD_CLASS} min-w-0 p-3 sm:p-4`}
      >
        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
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
              className={`h-10 w-full min-w-0 rounded-full border border-[#E5E7EB] bg-[#F8F9FB] pl-9 pr-4 font-body-sm text-[#111317] placeholder:text-slate-400 transition-colors focus:bg-white ${FOCUS_RING}`}
            />
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Filter by difficulty"
              className="flex flex-wrap items-center gap-1.5"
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
                    className={`inline-flex h-8 items-center rounded-full border px-3 font-label-sm transition-colors duration-150 motion-reduce:transition-none ${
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
              className="inline-flex items-center rounded-full border border-[#E5E7EB] bg-[#F8F9FB] p-0.5"
            >
              {STATUS_FILTERS.map((status) => {
                const active = filters.status === status;
                return (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilters((previous) => ({ ...previous, status }))}
                    className={`inline-flex h-7 items-center rounded-full px-3 font-label-sm transition-colors duration-150 motion-reduce:transition-none ${
                      active
                        ? 'bg-white text-[#111317] shadow-xs'
                        : 'text-slate-500 hover:text-[#111317]'
                    } ${FOCUS_RING}`}
                  >
                    {status}
                  </button>
                );
              })}
            </div>

            <div className="relative min-w-0">
              <select
                aria-label="Filter by topic"
                value={filters.topic}
                onChange={(event) =>
                  setFilters((previous) => ({ ...previous, topic: event.target.value }))
                }
                className={`h-8 w-full appearance-none rounded-full border border-[#E5E7EB] bg-white pl-3 pr-8 font-label-sm text-[#111317] transition-colors hover:bg-slate-50 sm:w-auto ${FOCUS_RING}`}
              >
                {topics.map((topic) => (
                  <option key={topic} value={topic}>
                    {topic}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="coding-ledger-heading"
        className={`${CARD_CLASS} min-w-0 overflow-hidden`}
      >
        <h2 id="coding-ledger-heading" className="sr-only">
          Coding challenge ledger
        </h2>

        {filtered.length === 0 ? (
          <div className="flex min-w-0 flex-col items-center justify-center gap-2 px-5 py-14 text-center">
            <span
              className="mb-1 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#F8F9FB] text-slate-500"
              aria-hidden="true"
            >
              <Search className="h-4 w-4" />
            </span>
            <p className="font-title-md text-[#111317]">No challenges match these filters</p>
            <p className="max-w-sm break-words font-body-sm text-slate-500">
              Try a different problem number, title, tag, or difficulty, or reset the
              filters to see all {stats.total} problems.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className={`mt-2 inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-4 font-body-sm text-[#111317] transition-colors duration-150 hover:bg-slate-50 motion-reduce:transition-none ${FOCUS_RING}`}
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
                  <col className="w-12" />
                  <col />
                  <col className="w-36" />
                  <col className="w-24" />
                  <col className="w-20" />
                  <col className="w-24" />
                  <col className="w-28" />
                </colgroup>
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F8F9FB]">
                    <th
                      scope="col"
                      className="px-3 py-2.5 font-label-sm uppercase tracking-[0.08em] text-slate-500"
                    >
                      Status
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2.5 font-label-sm uppercase tracking-[0.08em] text-slate-500"
                    >
                      {'# & Title'}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2.5 font-label-sm uppercase tracking-[0.08em] text-slate-500"
                    >
                      Topic
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2.5 font-label-sm uppercase tracking-[0.08em] text-slate-500"
                    >
                      Difficulty
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2.5 font-label-sm uppercase tracking-[0.08em] text-slate-500"
                    >
                      Est. Time
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2.5 font-label-sm uppercase tracking-[0.08em] text-slate-500"
                    >
                      Reward
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2.5 text-right font-label-sm uppercase tracking-[0.08em] text-slate-500"
                    >
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((challenge) => {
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
                        className={`coding-ledger-row group cursor-pointer border-b border-[#E5E7EB] transition-colors duration-150 last:border-b-0 hover:bg-slate-50/80 focus-visible:bg-slate-50/80 focus-visible:outline-none motion-reduce:transition-none`}
                      >
                        <td className="px-3 py-3 align-middle">
                          <StatusIcon solved={solved} />
                        </td>
                        <td className="min-w-0 px-3 py-3 align-middle">
                          <span className="flex min-w-0 flex-wrap items-center gap-2">
                            <span className="break-words font-title-md text-[#111317]">
                              {`${formatProblemNumber(challenge.number)} ${challenge.title}`}
                            </span>
                            {challenge.dataSource === 'static-fallback' && <FallbackPill />}
                          </span>
                        </td>
                        <td className="min-w-0 px-3 py-3 align-middle">
                          <span className="block break-words font-body-sm text-slate-600">
                            {challenge.topic}
                          </span>
                        </td>
                        <td className="px-3 py-3 align-middle">
                          <DifficultyPill difficulty={challenge.difficulty} />
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 align-middle font-body-sm tabular-nums text-slate-600">
                          {`${challenge.estimatedMinutes} mins`}
                        </td>
                        <td className="px-3 py-3 align-middle">
                          {challenge.dataSource === 'static-fallback' ? (
                            <LocalOnlyPill />
                          ) : (
                            <RewardPill xp={challenge.xpReward} />
                          )}
                        </td>
                        <td className="px-3 py-3 text-right align-middle">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onOpenChallenge(challenge.id);
                            }}
                            className={`${FOCUS_RING} rounded-full`}
                          >
                            <ActionVisual solved={solved} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <ul className="flex flex-col divide-y divide-[#E5E7EB] md:hidden">
              {filtered.map((challenge) => {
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
                      className="coding-ledger-card group flex w-full min-w-0 flex-col gap-3 p-4 text-left transition-colors duration-150 hover:bg-slate-50/80 focus-visible:bg-slate-50/80 focus-visible:outline-none motion-reduce:transition-none"
                    >
                      <span className="flex min-w-0 items-start justify-between gap-3">
                        <span className="flex min-w-0 items-start gap-2.5">
                          <StatusIcon solved={solved} className="mt-0.5" />
                          <span className="min-w-0 break-words font-title-md text-[#111317]">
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
                        <span className="break-words font-body-sm text-slate-600">
                          {challenge.topic}
                        </span>
                        <span className="whitespace-nowrap font-body-sm tabular-nums text-slate-500">
                          {`${challenge.estimatedMinutes} mins`}
                        </span>
                      </span>
                      <span className="flex items-center justify-end pl-7">
                        <ActionVisual solved={solved} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
};
