import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { SmartImage } from '@/shared/components/SmartImage';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import {
  BackButton,
  FOCUS_RING,
  Pill,
  PrimaryButton,
  SecondaryButton,
} from '../ui';
import {
  loadTypingLeaderboardData,
  type TypingLeaderboardData,
} from '../../data/typing-hub-service';
import {
  TYPING_LEADERBOARD_FILTERS,
  rankTypingScores,
  type TypingLeaderboardEntry,
  type TypingLeaderboardFilter,
} from '../../lib/typing-hub-analytics';

export interface TypingLeaderboardProps {
  onBack?: () => void;
  onStartSprint?: () => void;
}

interface PodiumStyle {
  border: string;
  badge: string;
  glow: string;
  caption: string;
}

const PODIUM_STYLES: Record<number, PodiumStyle> = {
  1: {
    border: 'border-amber-300/90',
    badge: 'bg-yellow text-on-yellow',
    glow: 'shadow-[0_22px_44px_-26px_rgba(217,119,6,0.55)]',
    caption: 'Champion',
  },
  2: {
    border: 'border-slate-300/90',
    badge: 'bg-soft-blue text-on-soft-blue',
    glow: 'shadow-[0_20px_40px_-28px_rgba(71,85,105,0.45)]',
    caption: 'Runner-up',
  },
  3: {
    border: 'border-orange-200/90',
    badge: 'bg-pink text-on-pink',
    glow: 'shadow-[0_20px_40px_-28px_rgba(217,83,30,0.42)]',
    caption: 'Third place',
  },
};

const RANK_BADGE_CLASS: Record<number, string> = {
  1: 'bg-yellow text-on-yellow',
  2: 'bg-soft-blue text-on-soft-blue',
  3: 'bg-pink text-on-pink',
};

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

function formatRecordedDate(value: string): string {
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return '—';
  try {
    return new Date(time).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '—';
  }
}

const LeaderboardAvatar: React.FC<{
  entry: TypingLeaderboardEntry;
  size?: 'md' | 'lg';
}> = ({ entry, size = 'md' }) => {
  const sizeClass =
    size === 'lg'
      ? 'h-14 w-14 text-sm'
      : 'h-9 w-9 text-[11px]';
  if (entry.avatar) {
    return (
      <SmartImage
        src={entry.avatar}
        alt=""
        className={`${sizeClass} shrink-0 rounded-full object-cover ring-2 ring-white`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--dp-accent-soft)] font-label-sm font-semibold text-[color:var(--dp-accent)] ring-2 ring-white`}
    >
      {initialsForName(entry.name)}
    </span>
  );
};

const LeaderboardSkeleton: React.FC = () => (
  <div
    data-testid="leaderboard-loading"
    aria-busy="true"
    className="flex min-w-0 flex-col gap-4"
  >
    <span role="status" aria-live="polite" className="sr-only">
      Loading live typing leaderboard.
    </span>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="flex animate-pulse flex-col items-center gap-2 rounded-2xl border border-white/80 bg-white/70 p-4 motion-reduce:animate-none"
        >
          <div className="flex w-full justify-between">
            <div className="h-7 w-12 rounded-full bg-slate-200/80" />
            <div className="h-7 w-7 rounded-full bg-slate-200/70" />
          </div>
          <div className="h-14 w-14 rounded-full bg-slate-200/70" />
          <div className="h-4 w-28 rounded-full bg-slate-200/80" />
          <div className="h-7 w-20 rounded-full bg-slate-200/70" />
          <div className="h-5 w-36 rounded-full bg-slate-200/70" />
        </div>
      ))}
    </div>
    <div className="animate-pulse overflow-hidden rounded-2xl border border-white/80 bg-white/70 motion-reduce:animate-none">
      <div className="border-b border-slate-200/70 px-4 py-4 sm:px-5">
        <div className="h-4 w-40 rounded-full bg-slate-200/80" />
      </div>
      {[0, 1, 2, 3, 4].map((row) => (
        <div
          key={row}
          className="flex items-center gap-3 border-b border-slate-200/60 px-4 py-3 last:border-b-0 sm:px-5"
        >
          <div className="h-7 w-8 rounded-full bg-slate-200/70" />
          <div className="h-9 w-9 rounded-full bg-slate-200/70" />
          <div className="h-3.5 w-36 rounded-full bg-slate-200/80" />
          <div className="ml-auto h-3.5 w-12 rounded-full bg-slate-200/70" />
          <div className="h-3.5 w-12 rounded-full bg-slate-200/70" />
          <div className="h-3.5 w-16 rounded-full bg-slate-200/70" />
        </div>
      ))}
    </div>
  </div>
);

export const TypingLeaderboard: React.FC<TypingLeaderboardProps> = ({
  onBack,
  onStartSprint,
}) => {
  const [data, setData] = useState<TypingLeaderboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<TypingLeaderboardFilter>('all');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void loadTypingLeaderboardData()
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
            : 'The live typing leaderboard could not load.',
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

  const entries = useMemo(
    () =>
      rankTypingScores(
        data?.allScores ?? [],
        filter,
        data?.viewerId ?? null,
        data?.profiles ?? {},
      ),
    [data, filter],
  );
  const allEntries = useMemo(
    () =>
      rankTypingScores(
        data?.allScores ?? [],
        'all',
        data?.viewerId ?? null,
        data?.profiles ?? {},
      ),
    [data],
  );

  const loadingSkeleton = loading && !data;
  const errorMessage = error ?? data?.error ?? null;
  const hasAnyScores = (data?.allScores.length ?? 0) > 0;
  const myBest = allEntries.find((entry) => entry.isMe) ?? null;
  const showPinnedBest = myBest !== null && myBest.rank > 3;
  const activeFilterLabel =
    TYPING_LEADERBOARD_FILTERS.find((item) => item.id === filter)?.label ??
    'All Modes';
  const podium = entries.slice(0, 3);

  return (
    <div
      data-testid="typing-leaderboard"
      className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-4"
    >
      <div className="flex min-w-0 flex-col gap-3">
        {onBack && (
          <div>
            <BackButton label="Back to Overview" onClick={onBack} />
          </div>
        )}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-headline-md text-primary-text">
                Live Typing Leaderboard
              </h1>
              <Pill tone="mint">Live Supabase</Pill>
            </div>
            <p className="mt-1 max-w-2xl font-body-sm text-secondary-text">
              Live saved sprint scores from typing_sprint_scores — one best score per
              player, ranked by highest WPM, then accuracy.
            </p>
          </div>
          <SecondaryButton
            type="button"
            onClick={refresh}
            data-testid="leaderboard-refresh"
            aria-label="Refresh typing leaderboard"
            aria-busy={loading}
            disabled={loading}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              refresh
            </span>
            Refresh
          </SecondaryButton>
        </div>
      </div>

      <div
        role="group"
        aria-label="Leaderboard mode filter"
        className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/80 bg-white/70 p-1.5 shadow-xs backdrop-blur-md"
      >
        {TYPING_LEADERBOARD_FILTERS.map((item) => {
          const active = item.id === filter;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              data-testid={`leaderboard-filter-${item.id}`}
              onClick={() => setFilter(item.id)}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-label-sm transition-all duration-150 ${
                active
                  ? 'bg-dark-card text-white shadow-sm'
                  : 'border border-white/70 bg-white/70 text-secondary-text hover:bg-white hover:text-primary-text'
              } ${FOCUS_RING}`}
            >
              {item.label}
            </button>
          );
        })}
        {!loadingSkeleton && !errorMessage && (
          <span
            data-testid="leaderboard-count"
            className="ml-auto shrink-0 px-2 font-label-sm text-secondary-text tabular-nums"
          >
            {entries.length} player{entries.length === 1 ? '' : 's'} · {activeFilterLabel}
          </span>
        )}
      </div>

      {loadingSkeleton ? (
        <LeaderboardSkeleton />
      ) : errorMessage ? (
        <div
          role="alert"
          data-testid="leaderboard-error"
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
              <h2 className="font-title-md text-rose-900">
                Live leaderboard unavailable
              </h2>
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
      ) : !hasAnyScores ? (
        <div
          data-testid="leaderboard-empty"
          className="flex flex-col items-center gap-3 rounded-2xl border border-white/80 bg-white/75 p-6 text-center shadow-xs backdrop-blur-md sm:p-10"
        >
          <span
            className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[var(--dp-accent-soft)] text-[color:var(--dp-accent)]"
            aria-hidden="true"
          >
            <span className="material-symbols-outlined text-[28px]">leaderboard</span>
          </span>
          <div className="min-w-0">
            <h2 className="font-headline-md text-primary-text">No typing scores yet</h2>
            <p className="mx-auto mt-1 max-w-md break-words font-body-sm text-secondary-text">
              Be the first to set a live WPM. Complete a Sprint Mode run and your saved
              score will appear here from Supabase.
            </p>
          </div>
          {onStartSprint && (
            <PrimaryButton type="button" onClick={onStartSprint}>
              Start Sprint <span aria-hidden="true">→</span>
            </PrimaryButton>
          )}
        </div>
      ) : entries.length === 0 ? (
        <div
          data-testid="leaderboard-filter-empty"
          className="flex flex-col items-center gap-3 rounded-2xl border border-white/80 bg-white/75 p-6 text-center shadow-xs backdrop-blur-md"
        >
          <span
            className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/80 text-secondary-text"
            aria-hidden="true"
          >
            <span className="material-symbols-outlined text-[24px]">filter_alt_off</span>
          </span>
          <div className="min-w-0">
            <h2 className="font-title-md text-primary-text">
              No {activeFilterLabel} scores yet
            </h2>
            <p className="mt-1 font-body-sm text-secondary-text">
              Try another mode filter or be the first to save a score in this mode.
            </p>
          </div>
          <SecondaryButton type="button" onClick={() => setFilter('all')}>
            Show all modes
          </SecondaryButton>
        </div>
      ) : (
        <>
          <div
            data-testid="leaderboard-podium"
            className="grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            {podium.map((entry) => {
              const style = PODIUM_STYLES[entry.rank] ?? PODIUM_STYLES[3];
              return (
                <article
                  key={entry.userId}
                  data-testid={`podium-rank-${entry.rank}`}
                  data-me={entry.isMe ? 'true' : undefined}
                  className={`relative flex min-w-0 flex-col items-center gap-2 rounded-2xl border bg-white/80 p-4 text-center backdrop-blur-md ${
                    style.border
                  } ${style.glow} ${
                    entry.isMe ? 'ring-2 ring-[color:var(--dp-accent-border)]' : ''
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className={`inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-full px-2 font-label-sm font-bold tabular-nums ${style.badge}`}
                    >
                      <span
                        className="material-symbols-outlined text-[15px]"
                        aria-hidden="true"
                      >
                        emoji_events
                      </span>
                      #{entry.rank}
                    </span>
                    {entry.isMe && (
                      <span className="rounded-full bg-dark-card px-2 py-0.5 font-label-sm font-semibold text-white">
                        You
                      </span>
                    )}
                  </div>
                  <UserProfileLink
                    userId={entry.userId}
                    ariaLabel={`View ${entry.name}'s profile`}
                    className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--dp-accent)]"
                    content={<LeaderboardAvatar entry={entry} size="lg" />}
                  />
                  <div className="min-w-0 max-w-full">
                    <p
                      className="truncate font-title-md text-primary-text"
                      title={entry.name}
                    >
                      <UserProfileLink
                        userId={entry.userId}
                        content={
                          <span className="transition-colors hover:text-[color:var(--dp-accent)]">
                            {entry.name}
                          </span>
                        }
                        className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--dp-accent)]"
                      />
                    </p>
                    <p className="truncate font-label-sm text-secondary-text">
                      {style.caption}
                      {entry.batch ? ` · ${entry.batch}` : ''}
                    </p>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="font-mono text-3xl font-bold tabular-nums text-primary-text">
                      {entry.wpm}
                    </span>
                    <span className="font-label-sm uppercase tracking-[0.12em] text-secondary-text">
                      WPM
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <Pill tone="mint" className="tabular-nums">
                      {entry.accuracy}% accuracy
                    </Pill>
                    <Pill tone="lavender">{entry.modeLabel}</Pill>
                  </div>
                </article>
              );
            })}
          </div>

          {showPinnedBest && myBest && (
            <div
              data-testid="leaderboard-your-best-rank"
              className="arena-lb-pinned sticky bottom-2 z-10 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[color:var(--dp-accent-border)] bg-[var(--dp-accent-soft)] px-4 py-3 shadow-[0_14px_30px_-20px_rgba(68,48,30,0.45)] backdrop-blur-md"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="material-symbols-outlined text-[18px] text-[color:var(--dp-accent)]"
                  aria-hidden="true"
                >
                  push_pin
                </span>
                <p className="font-title-md text-primary-text">Your Best Rank</p>
                <Pill tone="lavender" className="hidden sm:inline-flex">
                  Across all modes
                </Pill>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-label-sm text-primary-text">
                <span className="font-mono text-lg font-bold tabular-nums">
                  #{myBest.rank}
                </span>
                <span className="tabular-nums">{myBest.wpm} WPM</span>
                <span className="tabular-nums">{myBest.accuracy}% acc</span>
                <Pill tone="neutral">{myBest.modeLabel}</Pill>
              </div>
            </div>
          )}

          <section
            aria-labelledby="typing-leaderboard-table-heading"
            className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/80 bg-white/80 shadow-xs backdrop-blur-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <h2
                  id="typing-leaderboard-table-heading"
                  className="font-title-md text-primary-text"
                >
                  Ranked Players
                </h2>
                <p className="mt-0.5 font-label-sm text-secondary-text tabular-nums">
                  {entries.length} player{entries.length === 1 ? '' : 's'} · best score
                  per player · {activeFilterLabel}
                </p>
              </div>
              <Pill tone="lavender">Live scores</Pill>
            </div>
            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <caption className="sr-only">
                  Live typing leaderboard ranked by highest WPM then accuracy
                </caption>
                <thead>
                  <tr className="border-b border-slate-200/70 bg-white/55 font-label-sm uppercase tracking-[0.08em] text-secondary-text">
                    <th scope="col" className="px-4 py-3 sm:px-5">
                      Rank
                    </th>
                    <th scope="col" className="px-4 py-3 sm:px-5">
                      Player
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      WPM
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Accuracy
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Mode
                    </th>
                    <th scope="col" className="px-4 py-3 pr-4 text-right sm:pr-5">
                      Recorded
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 font-body-sm">
                  {entries.map((entry) => (
                    <tr
                      key={entry.userId}
                      data-testid="leaderboard-row"
                      data-user-id={entry.userId}
                      data-rank={entry.rank}
                      data-me={entry.isMe ? 'true' : undefined}
                      className={
                        entry.isMe
                          ? 'bg-[var(--dp-accent-soft)]/80 font-medium'
                          : 'hover:bg-white/70'
                      }
                    >
                      <td className="px-4 py-3 sm:px-5">
                        <span
                          className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 font-label-sm font-semibold tabular-nums ${
                            RANK_BADGE_CLASS[entry.rank] ??
                            'bg-white/75 text-secondary-text ring-1 ring-slate-200/70'
                          }`}
                        >
                          #{entry.rank}
                        </span>
                      </td>
                      <td className="max-w-[240px] px-4 py-3 sm:max-w-[300px] sm:px-5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <UserProfileLink
                            userId={entry.userId}
                            ariaLabel={`View ${entry.name}'s profile`}
                            className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--dp-accent)]"
                            content={<LeaderboardAvatar entry={entry} />}
                          />
                          <div className="min-w-0">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <p
                                className="truncate text-primary-text"
                                title={entry.name}
                              >
                                <UserProfileLink
                                  userId={entry.userId}
                                  content={
                                    <span className="transition-colors hover:text-[color:var(--dp-accent)]">
                                      {entry.name}
                                    </span>
                                  }
                                  className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--dp-accent)]"
                                />
                              </p>
                              {entry.isMe && (
                                <span className="shrink-0 rounded-full bg-dark-card px-2 py-0.5 font-label-sm font-semibold text-white">
                                  You
                                </span>
                              )}
                            </div>
                            {entry.batch && (
                              <p className="truncate font-label-sm text-secondary-text">
                                {entry.batch}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-sm font-bold tabular-nums text-primary-text">
                        {entry.wpm}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-primary-text">
                        {entry.accuracy}%
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="inline-flex max-w-full items-center rounded-full border border-slate-200/80 bg-white/70 px-2 py-0.5 font-label-sm text-secondary-text">
                          {entry.modeLabel}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 pr-4 text-right font-label-sm text-secondary-text tabular-nums sm:pr-5">
                        {formatRecordedDate(entry.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
