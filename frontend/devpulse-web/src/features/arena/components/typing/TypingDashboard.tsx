import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pill, PrimaryButton, SecondaryButton } from '../ui';
import {
  loadTypingDashboardData,
  type TypingDashboardData,
} from '../../data/typing-hub-service';
import type {
  TimeSpentRing,
  TypingDashboardMetrics,
} from '../../lib/typing-hub-analytics';

export type TypingHubDestination = 'sprint' | 'practice' | 'leaderboard';

export interface TypingDashboardProps {
  onNavigate: (view: TypingHubDestination) => void;
}

const MINI_KEY_ROWS: string[][] = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
];
const MINI_HOME_KEYS = new Set(['A', 'S', 'D', 'F', 'J', 'K', 'L', ';']);
const MINI_TARGET_KEY = 'F';

const MiniKeyboardPreview: React.FC = () => (
  <div
    aria-hidden="true"
    data-testid="practice-keyboard-preview"
    className="arena-mini-keyboard flex flex-col items-center gap-1 rounded-xl border border-white/80 bg-white/70 px-2.5 py-2 shadow-[inset_0_1px_2px_rgba(68,48,30,0.08)]"
  >
    {MINI_KEY_ROWS.map((row, rowIndex) => (
      <div key={rowIndex} className="flex w-full justify-center gap-1">
        {row.map((letter) => {
          const isTarget = letter === MINI_TARGET_KEY;
          const isHome = MINI_HOME_KEYS.has(letter);
          return (
            <span
              key={letter}
              data-mini-key={letter}
              data-active={isTarget ? 'true' : undefined}
              className={`arena-mini-key ${
                isTarget
                  ? 'arena-mini-key--active'
                  : isHome
                    ? 'arena-mini-key--home'
                    : ''
              }`.trim()}
            >
              {letter}
            </span>
          );
        })}
      </div>
    ))}
    <div className="mt-0.5 h-1.5 w-2/5 rounded-full bg-slate-300/70" />
  </div>
);

const StatSkeleton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    aria-hidden="true"
    className={`inline-block h-6 w-16 animate-pulse rounded-full bg-slate-200/80 motion-reduce:animate-none ${className}`.trim()}
  />
);

const TimeRing: React.FC<{
  label: string;
  ring: TimeSpentRing;
  testId: string;
  toneClass: string;
}> = ({ label, ring, testId, toneClass }) => {
  const percent = Math.max(0, Math.min(100, ring.percent));
  return (
    <div
      data-testid={testId}
      data-percent={percent}
      className="flex min-w-0 flex-col items-center gap-1 text-center"
    >
      <div className="relative h-24 w-24 sm:h-28 sm:w-28">
        <svg
          viewBox="0 0 120 120"
          className="h-full w-full -rotate-90"
          aria-hidden="true"
          focusable="false"
        >
          <circle
            cx="60"
            cy="60"
            r="48"
            pathLength={100}
            fill="none"
            strokeWidth="10"
            className="arena-ring__track"
          />
          <circle
            cx="60"
            cy="60"
            r="48"
            pathLength={100}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray="100"
            strokeDashoffset={100 - percent}
            className={`arena-ring__value ${toneClass}`}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-base font-bold tabular-nums text-primary-text sm:text-lg">
            {percent}%
          </span>
          <span className="font-label-sm uppercase tracking-[0.1em] text-secondary-text">
            goal
          </span>
        </div>
      </div>
      <p className="font-label-sm font-semibold uppercase tracking-[0.12em] text-secondary-text">
        {label}
      </p>
      <p
        data-testid={`${testId}-duration`}
        className="font-mono text-sm font-semibold tabular-nums text-primary-text"
      >
        {ring.spentLabel}
      </p>
      <p className="font-label-sm text-secondary-text">of {ring.goalLabel}</p>
    </div>
  );
};

const DashboardSkeleton: React.FC = () => (
  <div
    data-testid="dashboard-loading"
    aria-busy="true"
    className="flex min-w-0 flex-col gap-4"
  >
    <span role="status" aria-live="polite" className="sr-only">
      Loading live typing analytics.
    </span>
    {[0, 1, 2].map((index) => (
      <div
        key={index}
        className="animate-pulse rounded-2xl border border-white/80 bg-white/70 p-5 shadow-xs backdrop-blur-md motion-reduce:animate-none"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="h-4 w-32 rounded-full bg-slate-200/80" />
          <div className="h-8 w-8 rounded-full bg-slate-200/70" />
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3">
          {[0, 1, 2].map((cell) => (
            <div key={cell} className="flex flex-col items-center gap-2">
              <div className="h-20 w-20 rounded-full bg-slate-200/70 sm:h-24 sm:w-24" />
              <div className="h-3 w-14 rounded-full bg-slate-200/80" />
              <div className="h-3 w-10 rounded-full bg-slate-200/70" />
            </div>
          ))}
        </div>
      </div>
    ))}
  </div>
);

const SpeedBars: React.FC<{ metrics: TypingDashboardMetrics }> = ({
  metrics,
}) => {
  const bars = [
    {
      key: 'thisWeek',
      label: 'This Week',
      value: metrics.speed.thisWeek,
      barClass: 'arena-speed-bar--this',
    },
    {
      key: 'lastWeek',
      label: 'Last Week',
      value: metrics.speed.lastWeek,
      barClass: 'arena-speed-bar--last',
    },
    {
      key: 'lastMonth',
      label: 'Last Month',
      value: metrics.speed.lastMonth,
      barClass: 'arena-speed-bar--month',
    },
  ] as const;
  const max = Math.max(1, metrics.speed.max);

  return (
    <div
      data-testid="speed-card"
      className="rounded-2xl border border-white/80 bg-white/75 p-4 shadow-xs backdrop-blur-md sm:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-title-md text-primary-text">Speed (WPM)</h3>
          <p className="mt-0.5 font-body-sm text-secondary-text">
            Average WPM from saved sprints by period
          </p>
        </div>
        <span
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--dp-accent-soft)] text-[color:var(--dp-accent)]"
          aria-hidden="true"
        >
          <span className="material-symbols-outlined text-[18px]">speed</span>
        </span>
      </div>

      <div
        role="img"
        aria-label={`Average WPM chart. This Week ${metrics.speed.thisWeek}, Last Week ${metrics.speed.lastWeek}, Last Month ${metrics.speed.lastMonth}.`}
        className="mt-4 grid grid-cols-3 items-end gap-3 sm:gap-6"
      >
        {bars.map((bar) => {
          const heightPercent =
            bar.value > 0 ? Math.max(10, Math.round((bar.value / max) * 100)) : 4;
          return (
            <div
              key={bar.key}
              className="flex min-w-0 flex-col items-center gap-1.5"
            >
              <span
                data-testid={`speed-${bar.key}-value`}
                className="font-mono text-sm font-bold tabular-nums text-primary-text sm:text-base"
              >
                {bar.value}
              </span>
              <div className="flex h-28 w-full items-end justify-center rounded-xl border border-white/70 bg-white/60 px-2 pt-2 sm:h-32">
                <div
                  data-testid={`speed-${bar.key}-bar`}
                  data-value={bar.value}
                  style={{ height: `${heightPercent}%` }}
                  className={`arena-speed-bar w-full max-w-14 rounded-t-lg ${bar.barClass}`}
                />
              </div>
              <span className="text-center font-label-sm text-secondary-text">
                {bar.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const PerformanceCard: React.FC<{ metrics: TypingDashboardMetrics }> = ({
  metrics,
}) => {
  const perf = metrics.performance;
  const trend = perf.accuracyTrendDelta;
  const trendDirection = perf.accuracyTrendDirection;
  const trendText =
    trend === null
      ? 'No prior-week baseline yet'
      : `${trend > 0 ? '+' : ''}${trend}% vs last week`;
  const trendIcon =
    trendDirection === 'up'
      ? 'trending_up'
      : trendDirection === 'down'
        ? 'trending_down'
        : 'trending_flat';
  const trendTone =
    trendDirection === 'up'
      ? 'bg-mint/70 text-emerald-800'
      : trendDirection === 'down'
        ? 'bg-pink/70 text-rose-800'
        : 'bg-white/70 text-secondary-text';

  return (
    <div
      data-testid="performance-card"
      className="rounded-2xl border border-white/80 bg-white/75 p-4 shadow-xs backdrop-blur-md sm:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-title-md text-primary-text">Performance</h3>
          <p className="mt-0.5 font-body-sm text-secondary-text">
            Accuracy, best speed, sessions, and keyboard coverage
          </p>
        </div>
        <span
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--dp-accent-soft)] text-[color:var(--dp-accent)]"
          aria-hidden="true"
        >
          <span className="material-symbols-outlined text-[18px]">monitoring</span>
        </span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="min-w-0 rounded-xl border border-white/70 bg-white/65 px-3 py-3">
          <dt className="font-label-sm uppercase tracking-[0.1em] text-secondary-text">
            Accuracy
          </dt>
          <dd
            data-testid="performance-accuracy"
            className="mt-1 font-mono text-2xl font-bold tabular-nums text-primary-text"
          >
            {perf.accuracy}%
          </dd>
          <dd
            data-testid="accuracy-trend"
            data-direction={trendDirection ?? 'none'}
            className={`mt-1.5 inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 font-label-sm ${trendTone}`}
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              {trendIcon}
            </span>
            <span className="break-words">{trendText}</span>
          </dd>
        </div>

        <div className="min-w-0 rounded-xl border border-white/70 bg-white/65 px-3 py-3">
          <dt className="font-label-sm uppercase tracking-[0.1em] text-secondary-text">
            Best WPM
          </dt>
          <dd
            data-testid="performance-best-wpm"
            className="mt-1 font-mono text-2xl font-bold tabular-nums text-primary-text"
          >
            {perf.bestWpm}
          </dd>
          <dd className="mt-1.5 font-label-sm text-secondary-text">
            Personal sprint record
          </dd>
        </div>

        <div className="min-w-0 rounded-xl border border-white/70 bg-white/65 px-3 py-3">
          <dt className="font-label-sm uppercase tracking-[0.1em] text-secondary-text">
            Sessions Completed
          </dt>
          <dd
            data-testid="performance-sessions"
            className="mt-1 font-mono text-2xl font-bold tabular-nums text-primary-text"
          >
            {perf.sessionsCompleted}
          </dd>
          <dd className="mt-1.5 font-label-sm text-secondary-text">
            Saved live sprints
          </dd>
        </div>

        <div className="min-w-0 rounded-xl border border-white/70 bg-white/65 px-3 py-3">
          <dt className="font-label-sm uppercase tracking-[0.1em] text-secondary-text">
            Keyboard Coverage
          </dt>
          <dd
            data-testid="performance-coverage"
            className="mt-1 font-mono text-2xl font-bold tabular-nums text-primary-text"
          >
            {perf.keyboardCoverage}%
          </dd>
          <dd className="mt-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
              <div
                className="h-full rounded-full bg-[var(--dp-accent)] transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${Math.max(0, Math.min(100, perf.keyboardCoverage))}%` }}
              />
            </div>
          </dd>
        </div>
      </dl>

      <p className="mt-3 font-label-sm text-secondary-text">
        Keyboard coverage is estimated from saved sprint mode variety and active time.
      </p>
    </div>
  );
};

export const TypingDashboard: React.FC<TypingDashboardProps> = ({
  onNavigate,
}) => {
  const [data, setData] = useState<TypingDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void loadTypingDashboardData(new Date())
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setError(result.error);
        setLoading(false);
      })
      .catch((caught: unknown) => {
        if (cancelled) return;
        setError(
          caught instanceof Error
            ? caught.message
            : 'Live typing analytics could not load.',
        );
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const refresh = useCallback(() => {
    setReloadKey((value) => value + 1);
  }, []);

  const metrics = data?.metrics ?? null;
  const loadingSkeleton = loading && !data;
  const errorMessage = error ?? data?.error ?? null;
  const hasHistory = data?.hasHistory ?? false;
  const quick = metrics?.quickLaunch ?? {
    bestWpm: 0,
    totalSessions: 0,
    currentRank: null,
    topWpm: 0,
  };
  const viewerId = data?.viewerId ?? null;

  const speedSummary = useMemo(
    () =>
      metrics
        ? `This week ${metrics.speed.thisWeek} WPM, last week ${metrics.speed.lastWeek} WPM, last month ${metrics.speed.lastMonth} WPM`
        : '',
    [metrics],
  );

  return (
    <div
      data-testid="typing-dashboard"
      className="flex min-w-0 flex-col gap-4 sm:gap-5"
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        {/* Quick Launch */}
        <div className="flex min-w-0 flex-col gap-3 sm:gap-4 lg:col-span-5 xl:col-span-4">
          <div className="min-w-0">
            <h2 className="font-headline-md text-primary-text">Quick Launch</h2>
            <p className="mt-0.5 font-body-sm text-secondary-text">
              Jump straight into live sprints, 0 XP drills, and standings.
            </p>
          </div>

          {/* Sprint card */}
          <article
            data-testid="quick-sprint-card"
            className="arena-hub-card flex min-w-0 flex-col gap-3 rounded-2xl border border-white/80 bg-white/75 p-4 shadow-xs backdrop-blur-md sm:p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--dp-accent-soft)] text-[color:var(--dp-accent)]"
                  aria-hidden="true"
                >
                  <span className="material-symbols-outlined text-[21px]">keyboard</span>
                </span>
                <div className="min-w-0">
                  <p className="font-label-sm uppercase tracking-[0.12em] text-secondary-text">
                    Typing Sprint
                  </p>
                  <h3 className="font-title-md text-primary-text">Sprint Mode</h3>
                </div>
              </div>
              <Pill tone="yellow" className="shrink-0">
                20 XP daily
              </Pill>
            </div>
            <p className="font-body-sm text-secondary-text">
              Timed and word-count sprints with bundled passages. The first completed
              sprint each IST day awards 20 XP.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-white/70 bg-white/65 px-3 py-2">
                <p className="font-label-sm uppercase tracking-[0.1em] text-secondary-text">
                  Live Best WPM
                </p>
                {loadingSkeleton ? (
                  <StatSkeleton className="mt-1.5" />
                ) : (
                  <p
                    data-testid="quick-sprint-best-wpm"
                    className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-primary-text"
                  >
                    {quick.bestWpm}
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-white/70 bg-white/65 px-3 py-2">
                <p className="font-label-sm uppercase tracking-[0.1em] text-secondary-text">
                  Total Sessions
                </p>
                {loadingSkeleton ? (
                  <StatSkeleton className="mt-1.5" />
                ) : (
                  <p
                    data-testid="quick-sprint-sessions"
                    className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-primary-text"
                  >
                    {quick.totalSessions}
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end">
              <PrimaryButton
                type="button"
                data-testid="quick-start-sprint"
                onClick={() => onNavigate('sprint')}
                className="w-full sm:w-auto"
              >
                Start Sprint <span aria-hidden="true">→</span>
              </PrimaryButton>
            </div>
          </article>

          {/* Practice card */}
          <article
            data-testid="quick-practice-card"
            className="arena-hub-card flex min-w-0 flex-col gap-3 rounded-2xl border border-white/80 bg-white/75 p-4 shadow-xs backdrop-blur-md sm:p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint/70 text-on-mint"
                  aria-hidden="true"
                >
                  <span className="material-symbols-outlined text-[21px]">school</span>
                </span>
                <div className="min-w-0">
                  <p className="font-label-sm uppercase tracking-[0.12em] text-secondary-text">
                    Practice Mode
                  </p>
                  <h3 className="font-title-md text-primary-text">Touch-Typing Drills</h3>
                </div>
              </div>
              <Pill tone="lavender" className="shrink-0">
                0 XP
              </Pill>
            </div>
            <MiniKeyboardPreview />
            <p
              data-testid="quick-practice-xp"
              className="font-label-sm font-semibold text-[color:var(--dp-accent)]"
            >
              0 XP · Pure Touch-Typing Practice
            </p>
            <p className="font-body-sm text-secondary-text">
              Home-row, row-by-row, Shift, code symbol, and common word drills with an
              on-screen keyboard and hand guide.
            </p>
            <div className="flex justify-end">
              <SecondaryButton
                type="button"
                data-testid="quick-start-practice"
                onClick={() => onNavigate('practice')}
                className="w-full sm:w-auto"
              >
                Start Practice <span aria-hidden="true">→</span>
              </SecondaryButton>
            </div>
          </article>

          {/* Leaderboard card */}
          <article
            data-testid="quick-leaderboard-card"
            className="arena-hub-card flex min-w-0 flex-col gap-3 rounded-2xl border border-white/80 bg-white/75 p-4 shadow-xs backdrop-blur-md sm:p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-soft-blue/70 text-on-soft-blue"
                  aria-hidden="true"
                >
                  <span className="material-symbols-outlined text-[21px]">leaderboard</span>
                </span>
                <div className="min-w-0">
                  <p className="font-label-sm uppercase tracking-[0.12em] text-secondary-text">
                    Leaderboard
                  </p>
                  <h3 className="font-title-md text-primary-text">Live Typing Rankings</h3>
                </div>
              </div>
              <Pill tone="mint" className="shrink-0">
                Live
              </Pill>
            </div>
            <p className="font-body-sm text-secondary-text">
              Real saved sprint scores ranked by WPM and accuracy from Supabase.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-white/70 bg-white/65 px-3 py-2">
                <p className="font-label-sm uppercase tracking-[0.1em] text-secondary-text">
                  Current Rank
                </p>
                {loadingSkeleton ? (
                  <StatSkeleton className="mt-1.5" />
                ) : (
                  <p
                    data-testid="quick-rank"
                    className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-primary-text"
                  >
                    {quick.currentRank ? `#${quick.currentRank}` : '—'}
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-white/70 bg-white/65 px-3 py-2">
                <p className="font-label-sm uppercase tracking-[0.1em] text-secondary-text">
                  Top WPM
                </p>
                {loadingSkeleton ? (
                  <StatSkeleton className="mt-1.5" />
                ) : (
                  <p
                    data-testid="quick-top-wpm"
                    className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-primary-text"
                  >
                    {quick.topWpm}
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end">
              <SecondaryButton
                type="button"
                data-testid="quick-view-leaderboard"
                onClick={() => onNavigate('leaderboard')}
                className="w-full sm:w-auto"
              >
                View Leaderboard <span aria-hidden="true">→</span>
              </SecondaryButton>
            </div>
          </article>
        </div>

        {/* Live analytics */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-7 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-headline-md text-primary-text">Live Analytics</h2>
                <Pill tone="mint">Live Supabase</Pill>
              </div>
              <p className="mt-0.5 font-body-sm text-secondary-text">
                Your saved typing history only — no local mocks or sample data.
              </p>
            </div>
            <SecondaryButton
              type="button"
              onClick={refresh}
              data-testid="dashboard-refresh"
              aria-label="Refresh typing analytics"
              aria-busy={loading}
              disabled={loading}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                refresh
              </span>
              Refresh
            </SecondaryButton>
          </div>

          {loadingSkeleton ? (
            <DashboardSkeleton />
          ) : errorMessage ? (
            <div
              role="alert"
              data-testid="dashboard-error"
              className="flex flex-col items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50/90 p-4 text-rose-800 shadow-xs sm:p-5"
            >
              <div className="flex items-start gap-2.5">
                <span
                  className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700"
                  aria-hidden="true"
                >
                  <span className="material-symbols-outlined text-[18px]">error</span>
                </span>
                <div className="min-w-0">
                  <h3 className="font-title-md text-rose-900">
                    Live analytics unavailable
                  </h3>
                  <p className="mt-0.5 break-words font-body-sm text-rose-800">
                    {errorMessage}
                  </p>
                </div>
              </div>
              <SecondaryButton
                type="button"
                onClick={refresh}
                className="border-rose-300 bg-white/80 text-rose-800"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  refresh
                </span>
                Try again
              </SecondaryButton>
            </div>
          ) : metrics ? (
            <>
              {!hasHistory && (
                <div
                  data-testid="dashboard-empty"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color:var(--dp-accent-border)] bg-[var(--dp-accent-soft)] p-4 shadow-xs"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span
                      className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/80 text-[color:var(--dp-accent)]"
                      aria-hidden="true"
                    >
                      <span className="material-symbols-outlined text-[18px]">insights</span>
                    </span>
                    <div className="min-w-0">
                      <p className="font-title-md text-primary-text">
                        {viewerId
                          ? 'No saved typing sprints yet'
                          : 'Sign in to sync your typing analytics'}
                      </p>
                      <p className="mt-0.5 break-words font-body-sm text-secondary-text">
                        {viewerId
                          ? 'Finish a sprint in Sprint Mode and your live time, speed, and performance stats will appear here.'
                          : 'You can still practice and view the live leaderboard. Personal analytics appear after you sign in and save a sprint.'}
                      </p>
                    </div>
                  </div>
                  <PrimaryButton
                    type="button"
                    onClick={() => onNavigate('sprint')}
                    className="w-full sm:w-auto"
                  >
                    Start Sprint <span aria-hidden="true">→</span>
                  </PrimaryButton>
                </div>
              )}

              {/* Time Spent */}
              <div
                data-testid="time-spent-card"
                className="rounded-2xl border border-white/80 bg-white/75 p-4 shadow-xs backdrop-blur-md sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-title-md text-primary-text">Time Spent</h3>
                      <span
                        className="material-symbols-outlined text-[18px] text-[color:var(--dp-accent)]"
                        aria-hidden="true"
                      >
                        schedule
                      </span>
                    </div>
                    <p className="mt-0.5 font-body-sm text-secondary-text">
                      Active typing duration vs goals
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/70 bg-white/65 px-3 py-1.5 text-right">
                    <p className="font-label-sm uppercase tracking-[0.1em] text-secondary-text">
                      Overall active time
                    </p>
                    <p
                      data-testid="overall-active-time"
                      className="font-mono text-lg font-bold tabular-nums text-primary-text"
                    >
                      {metrics.timeSpent.overallFormatted}
                    </p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <TimeRing
                    label="Today"
                    ring={metrics.timeSpent.today}
                    testId="ring-today"
                    toneClass="arena-ring__value--today"
                  />
                  <TimeRing
                    label="This Week"
                    ring={metrics.timeSpent.thisWeek}
                    testId="ring-this-week"
                    toneClass="arena-ring__value--week"
                  />
                  <TimeRing
                    label="Last Week"
                    ring={metrics.timeSpent.lastWeek}
                    testId="ring-last-week"
                    toneClass="arena-ring__value--last"
                  />
                </div>
              </div>

              {/* Speed */}
              <SpeedBars metrics={metrics} />

              {/* Performance */}
              <PerformanceCard metrics={metrics} />

              <div className="flex justify-end">
                <SecondaryButton
                  type="button"
                  onClick={() => onNavigate('leaderboard')}
                  data-testid="dashboard-view-leaderboard"
                >
                  View Leaderboard <span aria-hidden="true">→</span>
                </SecondaryButton>
              </div>
            </>
          ) : null}

          {!loadingSkeleton && !errorMessage && metrics && (
            <p className="sr-only">{speedSummary}</p>
          )}
        </div>
      </div>
    </div>
  );
};
