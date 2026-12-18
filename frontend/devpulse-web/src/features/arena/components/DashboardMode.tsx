import React from 'react';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import type { ArenaMode } from '../hooks/useArenaNavigation';
import type { ArenaSnapshot } from '../types/arena';
import {
  FOCUS_RING,
  Panel,
  Pill,
  ProgressBar,
  SectionHeading,
  SecondaryButton,
  type Tone,
} from './ui';
import { ArenaModeCard, type ArenaModeCardModel } from './ArenaModeCard';
import { OdometerNumber } from './OdometerNumber';
import '../styles/arena-ui.css';
import {
  bestTypingWpm,
  claimedTypingDays,
  solvedCount,
  topLeaderboardRows,
  viewerRank,
} from '../store/arena-selectors';
import { allCategoryProgress } from '../lib/arena-progress';
import { mergeCodingCatalog } from '../lib/coding/catalog';

function initialsForName(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  if (parts.length === 0) return 'DP';
  const first = parts[0]?.charAt(0) ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1]?.charAt(0) ?? '' : '';
  return `${first}${last}`.toUpperCase() || 'DP';
}

type ModeMeta = Pick<
  ArenaModeCardModel,
  | 'mode'
  | 'title'
  | 'description'
  | 'icon'
  | 'ctaLabel'
  | 'accent'
  | 'eyebrow'
  | 'badgeLabel'
  | 'category'
>;

const MODE_META: ModeMeta[] = [
  {
    mode: 'typing',
    title: 'Typing Sprint',
    description: 'Build speed and accuracy in short, focused sprints.',
    icon: 'keyboard',
    ctaLabel: 'Enter Arena',
    accent: 'amber',
    eyebrow: 'Speed & Accuracy',
    badgeLabel: '20 XP daily',
  },
  {
    mode: 'coding',
    title: 'Coding Challenges',
    description: 'Solve guided coding prompts with instant static checks.',
    icon: 'code',
    ctaLabel: 'Enter Arena',
    accent: 'orange',
    eyebrow: 'Code Challenges',
    category: 'coding',
  },
  {
    mode: 'logic',
    title: 'Logical Reasoning',
    description: 'Reason through puzzles and explain your answer.',
    icon: 'psychology',
    ctaLabel: 'Enter Arena',
    accent: 'emerald',
    eyebrow: 'Reasoning Puzzles',
    category: 'logic',
  },
  {
    mode: 'live',
    title: 'Live Battle',
    description: 'Face a real opponent in a fast 1v1 battle.',
    icon: 'compare_arrows',
    ctaLabel: 'Play Now',
    accent: 'live',
    eyebrow: '1v1 Competition',
  },
];

const ICON_TONE_CLASS: Record<Tone, string> = {
  mint: 'bg-mint text-on-mint',
  'soft-blue': 'bg-soft-blue text-on-soft-blue',
  pink: 'bg-pink text-on-pink',
  yellow: 'bg-yellow text-on-yellow',
  lavender: 'border border-[color:var(--dp-accent-border)] bg-[var(--dp-accent-soft)] text-[color:var(--dp-accent)]',
  neutral: 'bg-light-surface-subtle text-secondary-text border border-border',
};

const ArenaIcon: React.FC<{ icon: string; tone: Tone; className?: string }> = ({
  icon,
  tone,
  className = '',
}) => (
  <span
    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full ${ICON_TONE_CLASS[tone]} ${className}`}
    aria-hidden="true"
  >
    <span className="material-symbols-outlined text-[18px]">{icon}</span>
  </span>
);

const ArenaStatCard: React.FC<{
  label: string;
  value: React.ReactNode;
  helper: React.ReactNode;
  icon: string;
  tone: Tone;
  badge?: React.ReactNode;
  panelClassName?: string;
  iconClassName?: string;
}> = ({ label, value, helper, icon, tone, badge, panelClassName = '', iconClassName = '' }) => (
  <Panel className={`flex min-w-0 flex-col justify-between gap-2 ${panelClassName}`.trim()}>
    <div className="flex items-start justify-between gap-2">
      <span className="font-label-sm uppercase tracking-[0.1em] text-secondary-text">{label}</span>
      <ArenaIcon icon={icon} tone={tone} className={iconClassName} />
    </div>
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <span className="font-stat-lg-mobile text-primary-text tabular-nums xl:font-stat-lg">
        {value}
      </span>
      {badge}
    </div>
    <span className="font-label-sm text-secondary-text">{helper}</span>
  </Panel>
);

const PODIUM_TONES = ['gold', 'silver', 'bronze'] as const;

export const DashboardMode: React.FC<{
  snapshot: ArenaSnapshot | null;
  loading?: boolean;
  loadError?: string | null;
  onRetry?: () => void;
  onOpenMode: (mode: ArenaMode) => void;
}> = ({ snapshot, loading, loadError, onRetry, onOpenMode }) => {
  if (!snapshot && loading) {
    return (
      <Panel className="flex flex-col items-start gap-2" aria-label="Dashboard loading">
        <p role="status" aria-live="polite" className="font-title-md text-primary-text">
          Loading dashboard…
        </p>
        <p className="font-body-sm text-secondary-text">
          Fetching your Arena progress, achievements, and standings from Supabase.
        </p>
      </Panel>
    );
  }

  if (!snapshot) {
    return (
      <Panel className="flex flex-col items-start gap-3">
        <div className="min-w-0">
          <h2 className="font-headline-md text-primary-text">Dashboard could not load</h2>
          <p role="alert" className="mt-1 break-words font-body-sm text-secondary-text">
            {loadError ?? 'Arena data is unavailable.'}
          </p>
        </div>
        {onRetry && (
          <SecondaryButton onClick={onRetry}>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              refresh
            </span>
            Try again
          </SecondaryButton>
        )}
      </Panel>
    );
  }

  const rank = viewerRank(snapshot);
  const solved = solvedCount(snapshot);
  const typingCount = claimedTypingDays(snapshot);
  const bestWpm = bestTypingWpm(snapshot);
  const topThree = topLeaderboardRows(snapshot, 3);
  const topXp = topThree[0]?.xp ?? 0;
  const unlocked = snapshot.achievements.filter((achievement) => achievement.unlocked);
  // Supabase rows stay primary; unmatched curated coding problems remain as
  // flagged static fallback so coding progress still reflects all 8 problems.
  const codingCatalog = mergeCodingCatalog(snapshot.catalog);
  const codingFallbackCount = codingCatalog.filter(
    (challenge) => challenge.dataSource === 'static-fallback',
  ).length;
  const progressCatalog = [
    ...codingCatalog,
    ...snapshot.catalog.filter((challenge) => challenge.category === 'logic'),
  ];
  const categoryProgress = allCategoryProgress(
    snapshot.solvedChallengeIds,
    progressCatalog,
  );
  const cohortPlayers = snapshot.leaderboard.length;

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <ArenaStatCard
          label="Total XP"
          value={<OdometerNumber value={snapshot.totalXp} />}
          badge={
            <Pill tone="mint" className="arena-kpi__badge tabular-nums">
              +{snapshot.earnedXp} earned
            </Pill>
          }
          helper="Live XP from your profile"
          icon="bolt"
          tone="lavender"
          panelClassName="arena-kpi arena-kpi--xp"
        />
        <ArenaStatCard
          label="Cohort rank"
          value={<OdometerNumber value={`#${rank}`} />}
          helper="Live leaderboard standing"
          icon="military_tech"
          tone="pink"
        />
        <ArenaStatCard
          label="Challenges solved"
          value={solved}
          helper={`${categoryProgress.coding.solved} of ${categoryProgress.coding.total} solved · ${categoryProgress.logic.solved} of ${categoryProgress.logic.total} logic`}
          icon="task_alt"
          tone="mint"
        />
        <ArenaStatCard
          label="Typing reward today"
          value={snapshot.typingRewardToday ? 'Claimed' : 'Available'}
          helper={`${typingCount} IST day${typingCount === 1 ? '' : 's'} earned · best ${bestWpm} WPM`}
          icon="local_fire_department"
          tone="yellow"
          panelClassName="arena-kpi arena-kpi--typing"
          iconClassName="arena-kpi__icon"
        />
      </div>

      {codingFallbackCount > 0 && (
        <p
          role="status"
          data-arena-fallback="true"
          className="break-words rounded-xl border border-amber-200/80 bg-amber-50 px-3.5 py-2.5 font-body-sm text-amber-800"
        >
          Static fallback · {codingFallbackCount} coding challenge
          {codingFallbackCount === 1 ? '' : 's'} have no matching Supabase row yet and
          stay read-only locally. Coding progress counts them until SQL seed data is
          applied.
        </p>
      )}

      <section
        id="arena-modes"
        aria-labelledby="arena-modes-heading"
        className="flex scroll-mt-24 flex-col gap-3"
      >
        <SectionHeading
          id="arena-modes-heading"
          title="Choose your arena"
          description="Four focused ways to practice: Typing Sprint, Coding Challenges, Logical Reasoning, and Live Battle against real opponents."
          action={<Pill tone="lavender">4 playable modes</Pill>}
        />
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:gap-8">
          {MODE_META.map((card) => {
            const progress = card.category ? categoryProgress[card.category] : null;
            const detailLine =
              card.mode === 'typing'
                ? `${typingCount} IST day${typingCount === 1 ? '' : 's'} earned · best ${bestWpm} WPM`
                : card.mode === 'live'
                  ? cohortPlayers > 0
                    ? `${cohortPlayers} ${cohortPlayers === 1 ? 'player' : 'players'} on the cohort board · real 1v1 battles`
                    : 'Real 1v1 challenge battles'
                  : null;
            return (
              <ArenaModeCard
                key={card.mode}
                card={{
                  ...card,
                  progress,
                  detailLine,
                }}
                onOpenMode={onOpenMode}
              />
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 items-stretch gap-4 sm:gap-5 xl:grid-cols-2">
        <Panel
          aria-labelledby="arena-achievements-heading"
          className="flex h-full min-w-0 flex-col gap-3"
        >
          <SectionHeading
            id="arena-achievements-heading"
            title="Achievements"
            description={`${unlocked.length} of ${snapshot.achievements.length} unlocked.`}
          />
          <ProgressBar
            value={unlocked.length}
            max={snapshot.achievements.length}
            label={`Achievements unlocked: ${unlocked.length} of ${snapshot.achievements.length}`}
            tone="mint"
          />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {snapshot.achievements.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-light-surface-subtle p-3 font-body-sm text-secondary-text sm:col-span-2">
                No achievements are available yet.
              </p>
            ) : (
              snapshot.achievements.map((achievement) => (
              <div
                key={achievement.id}
                data-achievement-id={achievement.id}
                data-achievement-state={achievement.unlocked ? 'unlocked' : 'locked'}
                className={`arena-achievement relative flex min-w-0 items-center gap-3 overflow-hidden rounded-xl p-3 ${
                  achievement.unlocked
                    ? 'arena-achievement-unlocked bg-mint/70 text-on-mint'
                    : 'arena-achievement-locked border border-dashed border-border bg-light-surface-subtle text-secondary-text'
                }`}
              >
                {achievement.unlocked && (
                  <span
                    className="arena-achievement__foil pointer-events-none absolute inset-0 z-0"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`arena-achievement__icon relative z-10 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                    achievement.unlocked
                      ? 'bg-[var(--dp-card-bg-solid)] text-on-mint'
                      : 'bg-[var(--dp-card-bg-solid)] text-secondary-text'
                  }`}
                  aria-hidden="true"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {achievement.unlocked ? achievement.icon : 'lock'}
                  </span>
                </span>
                <div className="relative z-10 min-w-0">
                  <p className="break-words font-title-md">
                    {achievement.title}
                    <span className="sr-only">
                      {achievement.unlocked ? ' (unlocked)' : ' (locked)'}
                    </span>
                  </p>
                  <p className="break-words font-label-sm opacity-80">
                    {achievement.description}
                  </p>
                </div>
              </div>
              ))
            )}
          </div>
        </Panel>

        <Panel
          aria-labelledby="arena-top-three-heading"
          className="flex h-full min-w-0 flex-col gap-3"
        >
          <SectionHeading
            id="arena-top-three-heading"
            title="Top 3 leaderboard"
            description="Live standings from the cohort leaderboard."
            action={
              <button
                type="button"
                onClick={() => onOpenMode('leaderboard')}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-body-sm text-primary-text transition-colors hover:bg-light-surface-subtle ${FOCUS_RING}`}
              >
                See all
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            }
          />
          {topThree.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-light-surface-subtle p-3 font-body-sm text-secondary-text">
              No leaderboard entries yet. Solve a challenge to appear here.
            </p>
          ) : (
            <ol className="flex flex-1 flex-col gap-2" aria-label="Top 3 players">
              {topThree.map((row, index) => {
                const podiumTier = index + 1;
                const podiumTone = PODIUM_TONES[index] ?? 'bronze';
                const xpRatio =
                  topXp > 0 ? Math.min(100, Math.round((row.xp / topXp) * 100)) : 100;

                return (
                  <li
                    key={`${row.rank}-${row.name}`}
                    data-podium-tier={podiumTier}
                    data-podium-tone={podiumTone}
                    data-xp-ratio={xpRatio}
                    style={{ '--arena-xp-ratio': `${xpRatio}%` } as React.CSSProperties}
                    className={`arena-podium-row arena-podium-row--${podiumTone} relative flex min-w-0 flex-1 items-center justify-between gap-3 overflow-hidden rounded-xl border border-border bg-light-surface-subtle p-3 ${
                      row.isMe ? 'arena-podium-row--me ring-1 ring-[color:var(--dp-accent-border)]' : ''
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      data-arena-xp-bar={podiumTier}
                      className="arena-podium__xp-bar pointer-events-none absolute inset-x-0 bottom-0 z-0 h-1 overflow-hidden"
                    >
                      <span className="arena-podium__xp-fill block h-full rounded-r-full" />
                    </span>
                    <div className="relative z-10 flex min-w-0 items-center gap-3">
                      <span className="arena-podium__rank-wrap relative inline-flex shrink-0 items-center justify-center">
                        <span
                          className={`arena-podium__rank arena-podium__rank--${podiumTone} inline-flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums`}
                          aria-label={`Rank ${row.rank}`}
                        >
                          #{row.rank}
                        </span>
                        {podiumTier === 1 && (
                          <span
                            className="arena-podium__crown pointer-events-none absolute -right-1.5 -top-2 inline-flex h-4 w-4 items-center justify-center"
                            aria-hidden="true"
                          >
                            <svg
                              viewBox="0 0 24 24"
                              className="h-3.5 w-3.5"
                              fill="none"
                              focusable="false"
                              aria-hidden="true"
                            >
                              <path
                                d="M4 8.5 7.6 11 12 5.4 16.4 11 20 8.5l-1.7 8.3H5.7L4 8.5Z"
                                fill="currentColor"
                              />
                              <circle cx="12" cy="4" r="1.3" fill="currentColor" />
                            </svg>
                            <span className="arena-podium__spark" aria-hidden="true" />
                          </span>
                        )}
                      </span>
                      <UserProfileLink
                        userId={row.id}
                        ariaLabel={`View ${row.name}'s profile`}
                        className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                        content={
                          <span
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-[var(--dp-card-bg-solid)] font-label-sm font-semibold text-secondary-text"
                            aria-hidden="true"
                          >
                            {initialsForName(row.name)}
                          </span>
                        }
                      />
                      <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <UserProfileLink
                            userId={row.id}
                            title={row.name}
                            content={
                              <span className="block truncate font-title-md text-primary-text transition-colors hover:text-primary-text/80">
                                {row.name}
                              </span>
                            }
                            className="block min-w-0 max-w-full rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                          />
                          {row.isMe && (
                            <span className="shrink-0 rounded-full bg-[var(--dp-card-bg-solid)] px-1.5 py-0.5 font-label-sm text-secondary-text">
                              You
                            </span>
                          )}
                        </div>
                        <p className="truncate font-label-sm text-secondary-text">{row.batch}</p>
                      </div>
                    </div>
                    <span className="relative z-10 shrink-0 whitespace-nowrap font-body-sm font-medium tabular-nums text-primary-text">
                      {row.xp.toLocaleString()} XP
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </Panel>
      </div>
    </div>
  );
};
