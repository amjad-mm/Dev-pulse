import React, { useEffect, useState } from 'react';
import type { ArenaSnapshot } from '../types/arena';
import { SmartImage } from '@/shared/components/SmartImage';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import { useOptionalUserSettings } from '@/features/settings/context/SettingsContext';
import { fetchLeaderboardHiddenUserIds } from '@/features/settings/lib/settings-service';
import { BackButton, Panel, Pill, SecondaryButton } from './ui';
import { leaderboardRows } from '../store/arena-selectors';

const RANK_BADGE_CLASS: Record<number, string> = {
  1: 'bg-yellow text-on-yellow',
  2: 'bg-pink text-on-pink',
  3: 'bg-mint text-on-mint',
};

export const LeaderboardArena: React.FC<{
  snapshot: ArenaSnapshot | null;
  loading?: boolean;
  loadError?: string | null;
  onRetry?: () => void;
  onBack: () => void;
}> = ({ snapshot, loading, loadError, onRetry, onBack }) => {
  const settingsContext = useOptionalUserSettings();
  const localLeaderboardVisible =
    settingsContext?.settings.privacy.leaderboardVisible;
  const viewerId =
    (snapshot?.viewer as { id?: string } | undefined)?.id ?? null;
  const rowIdsKey = (snapshot?.leaderboard ?? [])
    .map((row) => row.id)
    .filter(Boolean)
    .join('|');
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(
    () => new Set<string>(),
  );

  useEffect(() => {
    if (!rowIdsKey) return;
    let cancelled = false;
    void fetchLeaderboardHiddenUserIds(rowIdsKey.split('|'))
      .then((result) => {
        if (!cancelled) setHiddenIds(result);
      })
      .catch(() => {
        // Fail open: keep the standings visible if privacy lookup fails.
      });
    return () => {
      cancelled = true;
    };
  }, [rowIdsKey]);

  if (!snapshot && loading) {
    return (
      <div className="flex min-w-0 flex-col gap-5">
        <BackButton onClick={onBack} />
        <Panel className="flex flex-col items-start gap-2" aria-label="Leaderboard loading">
          <p role="status" aria-live="polite" className="font-title-md text-primary-text">
            Loading cohort standings…
          </p>
          <p className="font-body-sm text-secondary-text">
            Fetching live rankings and XP from Supabase.
          </p>
        </Panel>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="flex min-w-0 flex-col gap-5">
        <BackButton onClick={onBack} />
        <Panel className="flex flex-col items-start gap-3">
          <div className="min-w-0">
            <h2 className="font-headline-md text-primary-text">
              Leaderboard could not load
            </h2>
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
      </div>
    );
  }

  const allRows = leaderboardRows(snapshot);
  const viewerRow =
    allRows.find((row) => row.isMe) ??
    (viewerId ? allRows.find((row) => row.id === viewerId) : undefined);
  const hidden = new Set(hiddenIds);
  if (localLeaderboardVisible === false) {
    if (viewerRow) hidden.add(viewerRow.id);
    else if (viewerId) hidden.add(viewerId);
  }
  const rows = allRows.filter((row) => !hidden.has(row.id));
  const viewerHidden =
    localLeaderboardVisible === false ||
    (viewerRow ? hidden.has(viewerRow.id) : false);
  const visibleViewerRow = rows.find((row) => row.isMe);
  const rank = visibleViewerRow
    ? visibleViewerRow.rank
    : rows.length > 0
      ? rows.length
      : 0;
  const leader = rows[0];

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <BackButton onClick={onBack} />
        </div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-headline-lg text-primary-text">Cohort Leaderboard</h1>
            <p className="mt-1 max-w-2xl font-body-sm text-secondary-text">
              Live cohort standings calculated from profiles and activity on the server.
            </p>
          </div>
          {viewerHidden ? (
            <p className="inline-flex max-w-full items-center rounded-full border border-[color:var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-3 py-1 font-label-sm text-secondary-text">
              Hidden from leaderboard · Change in Settings → Privacy
            </p>
          ) : (
            <Pill tone="lavender" className="shrink-0 tabular-nums">
              You are #{rank}
            </Pill>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Panel className="min-w-0 bg-yellow/60">
          <span className="font-body-sm text-on-yellow">Your XP</span>
          <p className="mt-1 font-stat-lg-mobile text-on-yellow tabular-nums xl:font-stat-lg">
            {snapshot.totalXp.toLocaleString()}
          </p>
        </Panel>
        <Panel className="min-w-0 bg-mint/60">
          <span className="font-body-sm text-on-mint">Earned in Arena</span>
          <p className="mt-1 font-stat-lg-mobile text-on-mint tabular-nums xl:font-stat-lg">
            +{snapshot.earnedXp}
          </p>
        </Panel>
        <Panel className="min-w-0 bg-pink/50">
          <span className="font-body-sm text-on-pink">Solved</span>
          <p className="mt-1 font-stat-lg-mobile text-on-pink tabular-nums xl:font-stat-lg">
            {snapshot.solvedChallengeIds.length}
          </p>
        </Panel>
        <Panel className="min-w-0 bg-[var(--dp-accent-soft)]">
          <span className="font-body-sm text-[color:var(--dp-text)]">Leader</span>
          <p
            className="mt-1 truncate font-title-md text-[color:var(--dp-text)]"
            title={leader?.name ?? undefined}
          >
            {leader ? (
              <UserProfileLink
                userId={leader.id}
                content={
                  <span className="transition-colors hover:text-[color:var(--dp-accent)]">
                    {leader.name}
                  </span>
                }
                className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--dp-accent)]"
              />
            ) : (
              '—'
            )}
          </p>
          <p className="truncate font-label-sm text-[color:var(--dp-text-secondary)] tabular-nums">
            {leader ? `${leader.xp.toLocaleString()} XP` : ''}
          </p>
        </Panel>
      </div>

      <section
        aria-labelledby="leaderboard-table-heading"
        className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-light-surface shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 id="leaderboard-table-heading" className="font-headline-md text-primary-text">
              Cohort standings
            </h2>
            <p className="mt-0.5 font-body-sm text-secondary-text">
              {rows.length} developer{rows.length === 1 ? '' : 's'} ranked by total XP
            </p>
          </div>
          <Pill tone="mint">Live</Pill>
        </div>

        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <span
              className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-light-surface-subtle text-secondary-text"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-[24px]">leaderboard</span>
            </span>
            <p className="font-title-md text-primary-text">No standings yet</p>
            <p className="max-w-sm font-body-sm text-secondary-text">
              Complete a challenge to appear on the leaderboard.
            </p>
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <caption className="sr-only">
                Cohort leaderboard ranked by total XP
              </caption>
              <thead>
                <tr className="border-b border-border bg-light-surface-subtle font-label-sm text-secondary-text">
                  <th scope="col" className="px-4 py-3 sm:px-5">
                    Rank
                  </th>
                  <th scope="col" className="px-4 py-3 sm:px-5">
                    Developer
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Track
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Streak
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Solved
                  </th>
                  <th scope="col" className="px-4 py-3 pr-4 text-right sm:pr-5">
                    Total XP
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-body-sm">
                {rows.map((row) => (
                  <tr
                    key={`${row.rank}-${row.name}`}
                    className={
                      row.isMe
                        ? 'bg-[var(--dp-accent-soft)] font-medium'
                        : 'hover:bg-light-surface-subtle/60'
                    }
                  >
                    <td className="px-4 py-3 sm:px-5">
                      <span
                        className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 font-label-sm font-semibold tabular-nums ${
                          RANK_BADGE_CLASS[row.rank] ??
                          'bg-light-surface-subtle text-secondary-text'
                        }`}
                      >
                        #{row.rank}
                      </span>
                      {row.isMe && <span className="sr-only"> (your position)</span>}
                    </td>
                    <td className="max-w-[220px] px-4 py-3 sm:max-w-[280px] sm:px-5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <UserProfileLink
                          userId={row.id}
                          ariaLabel={`View ${row.name}'s profile`}
                          className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                          content={
                            <SmartImage
                              src={row.avatar}
                              alt=""
                              className="h-8 w-8 shrink-0 rounded-full object-cover"
                            />
                          }
                        />
                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <p className="truncate text-primary-text" title={row.name}>
                              <UserProfileLink
                                userId={row.id}
                                content={
                                  <span className="transition-colors hover:text-primary-text/80">
                                    {row.name}
                                  </span>
                                }
                                className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                              />
                            </p>
                            {row.isMe && (
                              <span className="shrink-0 rounded-full bg-dark-card px-2 py-0.5 font-label-sm text-white">
                                You
                              </span>
                            )}
                          </div>
                          <p className="truncate font-label-sm text-secondary-text">
                            {row.batch}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="max-w-[180px] px-4 py-3 text-secondary-text">
                      <span className="block truncate" title={row.track}>
                        {row.track}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                      {row.streakDays}d
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                      {row.solved}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 pr-4 text-right font-semibold tabular-nums sm:pr-5">
                      {row.xp.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Panel className="min-w-0 bg-light-surface-subtle">
        <div className="flex items-start gap-2.5">
          <span
            className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--dp-card-bg-solid)] text-[color:var(--dp-text-secondary)]"
            aria-hidden="true"
          >
            <span className="material-symbols-outlined text-[14px]">info</span>
          </span>
          <div className="min-w-0">
            <p className="break-words font-body-sm text-secondary-text">
              Rankings and XP are computed server-side from live profiles and activity logs.
            </p>
            <p className="mt-2 break-words font-body-sm text-secondary-text">
              Solved counts are a known schema gap: leaderboard_view does not expose a
              solved-count column yet, so the Solved column shows 0 until that view is
              extended.
            </p>
            <p className="mt-2 font-label-sm text-secondary-text tabular-nums">
              Top {rows.length} active developer{rows.length === 1 ? '' : 's'} shown
            </p>
          </div>
        </div>
      </Panel>
    </div>
  );
};
