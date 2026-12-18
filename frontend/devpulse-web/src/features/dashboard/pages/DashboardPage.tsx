import { useEffect, useMemo, useState } from 'react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { useAuth } from '@/features/auth/context/AuthContext';
import { LearningActivityCard } from '@/features/profile/components/LearningActivityCard';
import { WeeklyXpTrendCard } from '@/features/profile/components/WeeklyXpTrendCard';
import {
  buildActivityCalendar,
  deriveStreakDays,
  deriveTotalXp,
} from '@/features/profile/lib/activity';
import { CompanionBot } from '@/features/settings/components/CompanionBot';
import { UserAvatar } from '@/features/settings/components/UserAvatar';
import {
  getBotIdFromAvatarUrl,
  getEquippedBotId,
  getHighestUnlockedBotId,
} from '@/features/settings/lib/bot-avatars';
import { useOptionalUserSettings } from '@/features/settings/context/SettingsContext';
import { fetchLeaderboardHiddenUserIds } from '@/features/settings/lib/settings-service';
import type { DashboardLeaderboardRow } from '../api/dashboard.api';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import {
  useDashboardActivity,
  useDashboardChallenges,
  useDashboardLeaderboard,
  useDashboardPosts,
  useDashboardProjectTeams,
} from '../hooks/useDashboardData';

const secondaryButtonClass =
  'inline-flex h-8 shrink-0 items-center rounded-full border border-[var(--dp-inset-border)] bg-[var(--dp-input-bg)] px-3 font-label-sm text-[var(--dp-text)] transition-colors hover:border-[var(--dp-accent-border)] hover:text-[var(--dp-accent)]';

function leaderboardBotId(row: DashboardLeaderboardRow): string {
  return (
    getBotIdFromAvatarUrl(row.avatar_url) ??
    getHighestUnlockedBotId(row.total_xp)
  );
}

function formatActivityLabel(actionType: string): string {
  return actionType
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function timeAgo(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diff = Math.max(0, Date.now() - ts);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const DashboardView: React.FC = () => {
  const {
    setRoute,
    setCommunityTab,
  } = useDevPulse();
  const { user, profile, profileLoading, refreshProfile } = useAuth();
  const userId = user?.id ?? null;
  const settingsContext = useOptionalUserSettings();
  const localLeaderboardVisible =
    settingsContext?.settings.privacy.leaderboardVisible;

  // Refresh the profile on mount so XP/streak changes from other modules show up.
  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const activityQuery = useDashboardActivity(userId);
  const leaderboardQuery = useDashboardLeaderboard(userId);
  const challengesQuery = useDashboardChallenges();
  const postsQuery = useDashboardPosts();
  const projectsQuery = useDashboardProjectTeams();

  const leaderboardIdsKey = (leaderboardQuery.data?.rows ?? [])
    .map((row) => row.id)
    .filter(Boolean)
    .join('|');
  const [hiddenLeaderboardIds, setHiddenLeaderboardIds] = useState<Set<string>>(
    () => new Set<string>(),
  );
  useEffect(() => {
    if (!leaderboardIdsKey) {
      setHiddenLeaderboardIds((prev) =>
        prev.size === 0 ? prev : new Set<string>(),
      );
      return;
    }
    let cancelled = false;
    void fetchLeaderboardHiddenUserIds(leaderboardIdsKey.split('|'))
      .then((result) => {
        if (!cancelled) setHiddenLeaderboardIds(result);
      })
      .catch(() => {
        // Fail open: keep leaderboard rows visible if privacy lookup fails.
      });
    return () => {
      cancelled = true;
    };
  }, [leaderboardIdsKey]);

  const logs = useMemo(() => activityQuery.data ?? [], [activityQuery.data]);
  const activityCalendar = useMemo(
    () => buildActivityCalendar(logs),
    [logs],
  );
  const challengesSolved = useMemo(
    () => logs.filter((log) => log.action_type === 'challenge_solved').length,
    [logs],
  );

  if (profileLoading && !profile) {
    return (
      <main className="flex-1 p-4 sm:p-6">
        <div className="animate-pulse space-y-5">
          <div className="dp-inset h-14 w-72 rounded-2xl" />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="dp-card h-28" />
            ))}
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="dp-card xl:col-span-8 h-80" />
            <div className="dp-card xl:col-span-4 h-80" />
          </div>
        </div>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="flex-1 p-4 sm:p-6">
        <div className="dp-card p-10 text-center">
          <span className="material-symbols-outlined text-[30px] text-[var(--dp-text-secondary)]" aria-hidden="true">
            cloud_off
          </span>
          <p className="mt-2 font-title-md text-[var(--dp-text)]">
            We couldn't load your dashboard
          </p>
          <p className="mt-1 font-body-sm text-[var(--dp-text-secondary)]">
            Check your connection and try again.
          </p>
          <button
            type="button"
            onClick={() => void refreshProfile()}
            className="dp-btn-primary mt-4 px-5 py-1.5 text-[13px] font-semibold"
          >
            Retry
          </button>
        </div>
      </main>
    );
  }

  const firstName = profile.full_name.split(' ')[0] || 'Developer';
  const profileXp = Number.isFinite(profile.total_xp)
    ? Math.max(0, profile.total_xp)
    : 0;
  const totalXp = deriveTotalXp(profileXp, activityCalendar);
  const streakDays = deriveStreakDays(
    profile.current_streak,
    activityCalendar,
  );
  const weeklyXp = activityCalendar.weeklyXp;
  const leaderboardData = leaderboardQuery.data;
  const allLeaderboardRows = leaderboardData?.rows ?? [];
  const effectiveHiddenIds = new Set(hiddenLeaderboardIds);
  if (localLeaderboardVisible === false && userId) {
    effectiveHiddenIds.add(userId);
  }
  const leaderboardRows = allLeaderboardRows.filter(
    (row) => !effectiveHiddenIds.has(row.id),
  );
  const viewerHidden =
    localLeaderboardVisible === false ||
    (userId ? hiddenLeaderboardIds.has(userId) : false);
  const myRank = leaderboardData?.myRank ?? null;
  const challenges = challengesQuery.data ?? [];
  const dailyChallenge = challenges.find((challenge) => challenge.is_daily) ?? challenges[0] ?? null;
  const otherChallenges = challenges.filter((challenge) => challenge.id !== dailyChallenge?.id);
  const posts = postsQuery.data ?? [];
  const projectTeams = projectsQuery.data?.teams ?? [];
  const openProjectCount = projectsQuery.data?.total ?? 0;

  const renderErrorRow = (message: string, onRetry: () => void) => (
    <div className="dp-inset rounded-xl border-dashed p-4 flex items-center justify-between gap-3">
      <span className="font-body-sm text-[var(--dp-text-secondary)]">{message}</span>
      <button
        type="button"
        onClick={onRetry}
        className="dp-btn-dark shrink-0 px-3 py-1 font-label-sm"
      >
        Retry
      </button>
    </div>
  );

  return (
    <main className="dp-dashboard flex-1 p-4 sm:p-6 flex flex-col gap-5">
      {/* Welcome Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-headline-lg text-[var(--dp-text)]">
            Welcome back, {firstName}
          </h1>
          <p className="font-body-sm text-[var(--dp-text-secondary)]">
            Bridgeon Skillversity • {profile.domain || 'Developer track'}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-label-sm tabular-nums ${
            streakDays > 0
              ? 'dp-streak-pill'
              : 'border border-[var(--dp-accent-border)] bg-[var(--dp-accent-soft)] text-[var(--dp-text-secondary)]'
          }`}
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            local_fire_department
          </span>
          {streakDays > 0
            ? `${streakDays}-Day Streak`
            : 'Start your streak today'}
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <div className="dp-card dp-card-interactive dp-dash-kpi p-4 sm:p-5">
          <span className="flex items-center gap-2 font-label-sm text-[var(--dp-text-secondary)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--dp-accent)]" aria-hidden="true" />
            Total XP
          </span>
          <p className="font-stat-lg text-[var(--dp-text)] tabular-nums mt-1">
            {totalXp.toLocaleString()}
          </p>
          <span className="font-label-sm text-[var(--dp-text-secondary)]">
            {leaderboardQuery.isPending
              ? 'Loading rank…'
              : leaderboardQuery.isError
                ? 'Rank unavailable'
                : viewerHidden
                  ? 'Hidden from leaderboard'
                  : myRank !== null
                    ? `Rank #${myRank} on the leaderboard`
                    : 'Not ranked yet'}
          </span>
        </div>
        <div className="dp-card dp-card-interactive dp-dash-kpi p-4 sm:p-5">
          <span className="flex items-center gap-2 font-label-sm text-[var(--dp-text-secondary)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--dp-accent)]" aria-hidden="true" />
            Current Streak
          </span>
          <p className="font-stat-lg text-[var(--dp-text)] tabular-nums mt-1">
            {streakDays}d
          </p>
          <span className="font-label-sm text-[var(--dp-text-secondary)]">
            {profile.last_active_date
              ? `Last active ${new Date(profile.last_active_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
              : 'No activity logged yet'}
          </span>
        </div>
        <div className="dp-card dp-card-interactive dp-dash-kpi p-4 sm:p-5">
          <span className="flex items-center gap-2 font-label-sm text-[var(--dp-text-secondary)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--dp-accent)]" aria-hidden="true" />
            XP This Week
          </span>
          <p className="font-stat-lg text-[var(--dp-text)] tabular-nums mt-1">
            {activityQuery.isPending ? '—' : `+${weeklyXp}`}
          </p>
          <span className="font-label-sm text-[var(--dp-text-secondary)]">
            {activityQuery.isSuccess
              ? `${logs.length} ${logs.length === 1 ? 'activity' : 'activities'} in 12 weeks`
              : 'Activity unavailable'}
          </span>
        </div>
        <div className="dp-card dp-card-interactive dp-dash-kpi p-4 sm:p-5">
          <span className="flex items-center gap-2 font-label-sm text-[var(--dp-text-secondary)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--dp-accent)]" aria-hidden="true" />
            Challenges Solved
          </span>
          <p className="font-stat-lg text-[var(--dp-text)] tabular-nums mt-1">
            {activityQuery.isPending ? '—' : challengesSolved}
          </p>
          <span className="font-label-sm text-[var(--dp-text-secondary)]">
            {challengesQuery.isSuccess
              ? `${challenges.length} active in Arena`
              : 'From awarded Arena activity'}
          </span>
        </div>
      </div>

      {/* Learning Activity + Weekly XP Trend */}
      <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-7">
          <LearningActivityCard
            weeks={activityCalendar.weeks}
            activityXp={activityCalendar.activityXp}
            activeDays={activityCalendar.activeDays}
            streakDays={streakDays}
            loading={activityQuery.isPending}
            error={activityQuery.isError}
            onRetry={() => void activityQuery.refetch()}
            actionLabel="Full profile"
            onAction={() => setRoute('profile')}
            index={1}
          />
        </div>
        <div className="min-w-0 xl:col-span-5">
          <WeeklyXpTrendCard
            dailyWeek={activityCalendar.dailyWeek}
            weeklyTotals={activityCalendar.weeklyTotals}
            weeklyXp={weeklyXp}
            index={2}
          />
        </div>
      </div>

      {/* Recent Activity */}
      <section className="dp-card p-5 sm:p-6 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline-md text-[var(--dp-text)]">Recent Activity</h2>
            <p className="font-body-sm text-[var(--dp-text-secondary)]">
              Last 12 weeks
            </p>
          </div>
          {activityQuery.isSuccess && logs.length > 0 && (
            <span className="dp-pill-xp font-label-sm px-2.5 py-0.5 tabular-nums shrink-0">
              {logs.length} {logs.length === 1 ? 'entry' : 'entries'}
            </span>
          )}
        </div>

        {activityQuery.isPending && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" aria-hidden="true">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="dp-inset h-14 rounded-xl animate-pulse" />
            ))}
          </div>
        )}

        {activityQuery.isError && renderErrorRow("We couldn't load your activity.", () => void activityQuery.refetch())}

        {activityQuery.isSuccess && logs.length === 0 && (
          <p className="font-body-sm text-[var(--dp-text-secondary)]">
            No activity yet. Solve a challenge to get started.
          </p>
        )}

        {activityQuery.isSuccess && logs.length > 0 && (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {logs.slice(0, 4).map((log) => (
              <li
                key={log.id}
                className="dp-inset flex items-center justify-between gap-3 rounded-xl px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="font-body-sm text-[var(--dp-text)] truncate">
                    {formatActivityLabel(log.action_type)}
                  </p>
                  <p className="font-label-sm text-[var(--dp-text-secondary)]">
                    {new Date(log.created_at).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </p>
                </div>
                <span className="dp-pill-xp font-label-sm rounded-full px-2.5 py-0.5 tabular-nums shrink-0">
                  +{log.points} XP
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 flex flex-col gap-5">
          {/* Arena Challenges */}
          <section className="dp-card p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-headline-md text-[var(--dp-text)]">Arena Challenges</h2>
                <p className="font-body-sm text-[var(--dp-text-secondary)]">
                  Active challenges
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoute('arena')}
                className={secondaryButtonClass}
              >
                Open Arena
              </button>
            </div>

            {challengesQuery.isPending && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3" aria-hidden="true">
                {[0, 1, 2].map((index) => (
                  <div key={index} className="dp-inset h-32 rounded-xl animate-pulse" />
                ))}
              </div>
            )}

            {challengesQuery.isError && renderErrorRow("We couldn't load challenges.", () => void challengesQuery.refetch())}

            {challengesQuery.isSuccess && challenges.length === 0 && (
              <div className="dp-inset rounded-xl border-dashed p-5 text-center">
                <p className="font-body-sm text-[var(--dp-text-secondary)]">
                  No active challenges right now.
                </p>
              </div>
            )}

            {challengesQuery.isSuccess && dailyChallenge && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <article className="dp-card-obsidian md:col-span-1 p-4 flex flex-col justify-between gap-3">
                  <header className="flex items-center justify-between gap-2">
                    <span className="font-label-sm font-semibold text-[var(--dp-obsidian-text)]">
                      {dailyChallenge.is_daily ? 'Daily Challenge' : 'Featured Challenge'}
                    </span>
                    <span
                      className="dp-pill-xp font-label-sm px-2 py-0.5 tabular-nums"
                      style={{ color: '#ffc4a3' }}
                    >
                      +{dailyChallenge.xp_reward} XP
                    </span>
                  </header>
                  <div>
                    <h3 className="font-title-md text-[var(--dp-obsidian-text)]">{dailyChallenge.title}</h3>
                    <p className="mt-1 font-label-sm text-[var(--dp-obsidian-muted)]">
                      {dailyChallenge.difficulty} • {dailyChallenge.duration_mins} min •{' '}
                      {dailyChallenge.category}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRoute('arena')}
                    className="dp-btn-primary w-full py-2 px-3 inline-flex items-center justify-center gap-1.5 text-[12.5px] font-semibold"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      code
                    </span>
                    <span>Open in Arena</span>
                  </button>
                </article>

                <div className="md:col-span-2 flex flex-col gap-2">
                  {otherChallenges.slice(0, 3).map((challenge) => (
                    <button
                      key={challenge.id}
                      type="button"
                      onClick={() => setRoute('arena')}
                      className="dp-inset dp-card-interactive rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-left"
                    >
                      <div className="min-w-0">
                        <p className="font-body-sm font-medium text-[var(--dp-text)] truncate">
                          {challenge.title}
                        </p>
                        <p className="font-label-sm text-[var(--dp-text-secondary)]">
                          {challenge.difficulty} • {challenge.duration_mins} min •{' '}
                          {challenge.category}
                        </p>
                      </div>
                      <span className="dp-pill-xp font-label-sm px-2.5 py-0.5 tabular-nums shrink-0">
                        +{challenge.xp_reward} XP
                      </span>
                    </button>
                  ))}
                  {otherChallenges.length === 0 && (
                    <div className="dp-inset h-full rounded-xl border-dashed p-4 flex items-center justify-center">
                      <p className="font-body-sm text-[var(--dp-text-secondary)] text-center">
                        Only one active challenge right now.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Community Posts */}
          <section className="dp-card p-5 sm:p-6 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-headline-md text-[var(--dp-text)]">Community Posts</h2>
                <p className="font-body-sm text-[var(--dp-text-secondary)]">
                  Latest from the community
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRoute('community');
                  setCommunityTab('feed');
                }}
                className={secondaryButtonClass}
              >
                Open Community
              </button>
            </div>

            {postsQuery.isPending && (
              <div className="space-y-2" aria-hidden="true">
                {[0, 1, 2].map((index) => (
                  <div key={index} className="dp-inset h-16 rounded-xl animate-pulse" />
                ))}
              </div>
            )}

            {postsQuery.isError && renderErrorRow("We couldn't load community posts.", () => void postsQuery.refetch())}

            {postsQuery.isSuccess && posts.length === 0 && (
              <div className="dp-inset rounded-xl border-dashed p-5 text-center">
                <p className="font-body-sm text-[var(--dp-text-secondary)]">
                  No posts yet.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setRoute('community');
                    setCommunityTab('feed');
                  }}
                  className="dp-btn-dark mt-2 px-4 py-1.5 text-[12px] font-semibold"
                >
                  Create a post
                </button>
              </div>
            )}

            {postsQuery.isSuccess && posts.length > 0 && (
              <ul className="flex flex-col gap-2">
                {posts.map((post) => (
                  <li key={post.id}>
                    <div className="dp-inset w-full rounded-xl px-3.5 py-3 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <UserProfileLink
                          userId={post.author_id}
                          ariaLabel={`View ${post.author_name}'s profile`}
                          className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent-border)]"
                          content={
                            <UserAvatar
                              avatarUrl={post.author_avatar_url}
                              name={post.author_name}
                              size="sm"
                              className="border border-[var(--dp-inset-border)]"
                            />
                          }
                        />
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => {
                              setRoute('community');
                              setCommunityTab('feed');
                            }}
                            className="block w-full rounded-sm text-left font-body-sm font-medium text-[var(--dp-text)] truncate hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent-border)]"
                          >
                            {post.title}
                          </button>
                          <p className="font-label-sm text-[var(--dp-text-secondary)] truncate">
                            <UserProfileLink
                              userId={post.author_id}
                              content={
                                <span className="transition-colors hover:text-[var(--dp-text)]">
                                  {post.author_name}
                                </span>
                              }
                              className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent-border)]"
                            />{' '}
                            · {timeAgo(post.created_at)}
                          </p>
                          <div className="mt-1.5 flex items-center gap-3 font-label-sm text-[var(--dp-text-secondary)] tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                favorite
                              </span>
                              {post.like_count}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                chat_bubble
                              </span>
                              {post.comment_count}
                            </span>
                          </div>
                        </div>
                      </div>
                      <span className="dp-pill-xp font-label-sm shrink-0 rounded-full px-2.5 py-0.5">
                        {post.tag}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Right Column: Leaderboard + Project Teams */}
        <aside className="xl:col-span-4 flex flex-col gap-5">
          <section className="dp-card p-5 sm:p-6 flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-headline-md text-[var(--dp-text)]">Leaderboard</h2>
                <p className="font-body-sm text-[var(--dp-text-secondary)]">
                  Top developers by XP
                </p>
              </div>
              {!viewerHidden && myRank !== null && (
                <span className="dp-pill-xp font-label-sm px-2.5 py-0.5 tabular-nums shrink-0">
                  You: #{myRank}
                </span>
              )}
            </div>

            {viewerHidden && (
              <p className="inline-flex max-w-full items-center self-start rounded-full border border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-3 py-1 font-label-sm text-[var(--dp-text-secondary)]">
                Hidden from leaderboard · Change in Settings → Privacy
              </p>
            )}

            {leaderboardQuery.isPending && (
              <div className="space-y-2" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((index) => (
                  <div key={index} className="dp-inset h-11 rounded-xl animate-pulse" />
                ))}
              </div>
            )}

            {leaderboardQuery.isError && renderErrorRow("We couldn't load the leaderboard.", () => void leaderboardQuery.refetch())}

            {leaderboardQuery.isSuccess && leaderboardRows.length === 0 && (
              <p className="font-body-sm text-[var(--dp-text-secondary)]">
                No ranked developers yet.
              </p>
            )}

            {leaderboardQuery.isSuccess && leaderboardRows.length > 0 && (
              <ol className="flex flex-col gap-1.5">
                {leaderboardRows.map((row) => {
                  const isMe = row.id === userId;
                  const rowTotalXp = isMe ? totalXp : row.total_xp;
                  const rowStreak = isMe ? streakDays : row.current_streak;
                  const botId = isMe
                    ? getEquippedBotId(profile.avatar_url, totalXp)
                    : leaderboardBotId(row);
                  const highlightRank = isMe || row.rank <= 3;
                  return (
                    <li
                      key={row.id}
                      className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 ${
                        isMe
                          ? 'dp-dash-highlight-row border border-[var(--dp-accent-border)] bg-[var(--dp-accent-soft)]'
                          : 'border border-transparent bg-[var(--dp-inset-bg)]'
                      }`}
                    >
                      <span
                        className={`inline-flex h-6 w-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold tabular-nums ${
                          highlightRank
                            ? 'border-[var(--dp-accent-border)] bg-[var(--dp-accent-soft)] text-[var(--dp-accent)]'
                            : 'border-transparent text-[var(--dp-text-secondary)]'
                        }`}
                      >
                        #{row.rank}
                      </span>
                      <UserProfileLink
                        userId={row.id}
                        ariaLabel={`View ${row.full_name}'s profile`}
                        className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent-border)]"
                        content={
                          <CompanionBot
                            botId={botId}
                            size="sm"
                            alt={`${row.full_name} companion`}
                          />
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-body-sm font-medium text-[var(--dp-text)] truncate">
                          <UserProfileLink
                            userId={row.id}
                            content={
                              <span className="transition-colors hover:text-[var(--dp-text-secondary)]">
                                {row.full_name}
                              </span>
                            }
                            className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent-border)]"
                          />
                          {isMe ? ' (You)' : ''}
                        </p>
                        <p className="font-label-sm text-[var(--dp-text-secondary)] truncate">
                          {rowStreak}d streak
                        </p>
                      </div>
                      <span className="dp-pill-xp font-label-sm font-semibold px-2 py-0.5 tabular-nums shrink-0">
                        {rowTotalXp.toLocaleString()} XP
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section className="dp-card p-5 sm:p-6 flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-headline-md text-[var(--dp-text)]">Project Teams</h2>
                <p className="font-body-sm text-[var(--dp-text-secondary)]">
                  {projectsQuery.isSuccess
                    ? `${openProjectCount} open ${openProjectCount === 1 ? 'team' : 'teams'}`
                    : 'Student-led builds'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRoute('community');
                  setCommunityTab('opportunities');
                }}
                className={secondaryButtonClass}
              >
                Explore
              </button>
            </div>

            {projectsQuery.isPending && (
              <div className="space-y-2" aria-hidden="true">
                {[0, 1, 2].map((index) => (
                  <div key={index} className="dp-inset h-16 rounded-xl animate-pulse" />
                ))}
              </div>
            )}

            {projectsQuery.isError && renderErrorRow("We couldn't load project teams.", () => void projectsQuery.refetch())}

            {projectsQuery.isSuccess && projectTeams.length === 0 && (
              <div className="dp-inset rounded-xl border-dashed p-4 text-center">
                <p className="font-body-sm text-[var(--dp-text-secondary)]">
                  No open teams yet.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setRoute('community');
                    setCommunityTab('opportunities');
                  }}
                  className="dp-btn-dark mt-2 px-4 py-1.5 text-[12px] font-semibold"
                >
                  Pitch a project
                </button>
              </div>
            )}

            {projectsQuery.isSuccess && projectTeams.length > 0 && (
              <ul className="flex flex-col gap-2">
                {projectTeams.map((team) => (
                  <li key={team.id}>
                    <div className="dp-inset w-full rounded-xl p-3.5">
                      <button
                        type="button"
                        onClick={() => {
                          setRoute('community');
                          setCommunityTab('opportunities');
                        }}
                        className="block w-full rounded-sm text-left font-title-md text-[var(--dp-text)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent-border)]"
                      >
                        {team.title}
                      </button>
                      <p className="mt-0.5 font-label-sm text-[var(--dp-text-secondary)]">
                        by{' '}
                        <UserProfileLink
                          userId={team.owner_id}
                          content={
                            <span className="transition-colors hover:text-[var(--dp-text)]">
                              {team.owner_name}
                            </span>
                          }
                          className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent-border)]"
                        />
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {team.tech_stack.slice(0, 3).map((tech) => (
                          <span
                            key={tech}
                            className="font-label-sm rounded-full border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-2.5 py-0.5 text-[var(--dp-text)]"
                          >
                            {tech}
                          </span>
                        ))}
                        {team.roles_needed.slice(0, 2).map((role) => (
                          <span
                            key={role}
                            className="dp-pill-xp font-label-sm rounded-full px-2.5 py-0.5"
                          >
                            Needs {role}
                          </span>
                        ))}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
};
