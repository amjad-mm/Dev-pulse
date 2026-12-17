import { useEffect, useMemo } from 'react';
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
import type { DashboardLeaderboardRow } from '../api/dashboard.api';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import {
  useDashboardActivity,
  useDashboardChallenges,
  useDashboardLeaderboard,
  useDashboardPosts,
  useDashboardProjectTeams,
} from '../hooks/useDashboardData';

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

  // Refresh the profile on mount so XP/streak changes from other modules show up.
  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const activityQuery = useDashboardActivity(userId);
  const leaderboardQuery = useDashboardLeaderboard(userId);
  const challengesQuery = useDashboardChallenges();
  const postsQuery = useDashboardPosts();
  const projectsQuery = useDashboardProjectTeams();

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
          <div className="h-14 w-72 rounded-2xl bg-light-surface" />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="h-28 rounded-2xl border border-border bg-light-surface" />
            ))}
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-8 h-80 rounded-2xl border border-border bg-light-surface" />
            <div className="xl:col-span-4 h-80 rounded-2xl border border-border bg-light-surface" />
          </div>
        </div>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="flex-1 p-4 sm:p-6">
        <div className="rounded-2xl border border-dashed border-border bg-light-surface p-10 text-center">
          <span className="material-symbols-outlined text-[30px] text-secondary-text" aria-hidden="true">
            cloud_off
          </span>
          <p className="mt-2 font-title-md text-primary-text">
            We couldn't load your dashboard
          </p>
          <p className="mt-1 font-body-sm text-secondary-text">
            Check your connection and try again.
          </p>
          <button
            type="button"
            onClick={() => void refreshProfile()}
            className="mt-4 rounded-full bg-dark-card px-5 py-1.5 font-body-sm text-white"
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
  const leaderboardRows = leaderboardData?.rows ?? [];
  const myRank = leaderboardData?.myRank ?? null;
  const challenges = challengesQuery.data ?? [];
  const dailyChallenge = challenges.find((challenge) => challenge.is_daily) ?? challenges[0] ?? null;
  const otherChallenges = challenges.filter((challenge) => challenge.id !== dailyChallenge?.id);
  const posts = postsQuery.data ?? [];
  const projectTeams = projectsQuery.data?.teams ?? [];
  const openProjectCount = projectsQuery.data?.total ?? 0;

  const renderErrorRow = (message: string, onRetry: () => void) => (
    <div className="rounded-xl border border-dashed border-border bg-light-surface-subtle p-4 flex items-center justify-between gap-3">
      <span className="font-body-sm text-secondary-text">{message}</span>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-full border border-border px-3 py-1 font-label-sm text-primary-text shrink-0"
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
          <h1 className="font-headline-lg text-primary-text">
            Welcome back, {firstName}
          </h1>
          <p className="font-body-sm text-secondary-text">
            Bridgeon Skillversity • {profile.domain || 'Developer track'}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-label-sm tabular-nums ${
            streakDays > 0
              ? 'dp-streak-pill'
              : 'bg-light-surface-subtle border border-border text-secondary-text'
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
        <div className="dp-dash-kpi rounded-2xl border border-border bg-lavender/40 p-4 sm:p-5">
          <span className="font-label-sm text-secondary-text">Total XP</span>
          <p className="font-stat-lg text-primary-text tabular-nums mt-1">
            {totalXp.toLocaleString()}
          </p>
          <span className="font-label-sm text-primary-text">
            {leaderboardQuery.isPending
              ? 'Loading rank…'
              : leaderboardQuery.isError
                ? 'Rank unavailable'
                : myRank !== null
                  ? `Rank #${myRank} on the leaderboard`
                  : 'Not ranked yet'}
          </span>
        </div>
        <div className="dp-dash-kpi rounded-2xl border border-border bg-yellow/50 p-4 sm:p-5">
          <span className="font-label-sm text-secondary-text">Current Streak</span>
          <p className="font-stat-lg text-primary-text tabular-nums mt-1">
            {streakDays}d
          </p>
          <span className="font-label-sm text-primary-text">
            {profile.last_active_date
              ? `Last active ${new Date(profile.last_active_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
              : 'No activity logged yet'}
          </span>
        </div>
        <div className="dp-dash-kpi rounded-2xl border border-border bg-mint/50 p-4 sm:p-5">
          <span className="font-label-sm text-secondary-text">XP This Week</span>
          <p className="font-stat-lg text-primary-text tabular-nums mt-1">
            {activityQuery.isPending ? '—' : `+${weeklyXp}`}
          </p>
          <span className="font-label-sm text-primary-text">
            {activityQuery.isSuccess
              ? `${logs.length} ${logs.length === 1 ? 'activity' : 'activities'} in 12 weeks`
              : 'Activity unavailable'}
          </span>
        </div>
        <div className="dp-dash-kpi rounded-2xl border border-border bg-soft-blue/50 p-4 sm:p-5">
          <span className="font-label-sm text-secondary-text">Challenges Solved</span>
          <p className="font-stat-lg text-primary-text tabular-nums mt-1">
            {activityQuery.isPending ? '—' : challengesSolved}
          </p>
          <span className="font-label-sm text-primary-text">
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
      <section className="rounded-2xl border border-border bg-light-surface p-5 sm:p-6 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline-md text-primary-text">Recent Activity</h2>
            <p className="font-body-sm text-secondary-text">
              Your latest awarded XP from the last 12 weeks
            </p>
          </div>
          {activityQuery.isSuccess && logs.length > 0 && (
            <span className="font-label-sm text-secondary-text tabular-nums shrink-0">
              {logs.length} {logs.length === 1 ? 'entry' : 'entries'}
            </span>
          )}
        </div>

        {activityQuery.isPending && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" aria-hidden="true">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="h-14 rounded-xl bg-light-surface-subtle animate-pulse" />
            ))}
          </div>
        )}

        {activityQuery.isError && renderErrorRow("We couldn't load your activity.", () => void activityQuery.refetch())}

        {activityQuery.isSuccess && logs.length === 0 && (
          <p className="font-body-sm text-secondary-text">
            No awarded activity in the last 12 weeks yet. Solve a challenge
            or post in the community to start your history.
          </p>
        )}

        {activityQuery.isSuccess && logs.length > 0 && (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {logs.slice(0, 4).map((log) => (
              <li
                key={log.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-light-surface-subtle px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="font-body-sm text-primary-text truncate">
                    {formatActivityLabel(log.action_type)}
                  </p>
                  <p className="font-label-sm text-secondary-text">
                    {new Date(log.created_at).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </p>
                </div>
                <span className="dp-violet-soft-pill font-label-sm rounded-full px-2.5 py-0.5 tabular-nums shrink-0">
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
          <section className="rounded-2xl border border-border bg-light-surface p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-headline-md text-primary-text">Arena Challenges</h2>
                <p className="font-body-sm text-secondary-text">
                  Live challenges from the Arena catalog
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoute('arena')}
                className="font-body-sm font-medium text-primary-text hover:underline"
              >
                Open Arena
              </button>
            </div>

            {challengesQuery.isPending && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3" aria-hidden="true">
                {[0, 1, 2].map((index) => (
                  <div key={index} className="h-32 rounded-xl bg-light-surface-subtle animate-pulse" />
                ))}
              </div>
            )}

            {challengesQuery.isError && renderErrorRow("We couldn't load challenges.", () => void challengesQuery.refetch())}

            {challengesQuery.isSuccess && challenges.length === 0 && (
              <div className="rounded-xl border border-dashed border-border bg-light-surface-subtle p-5 text-center">
                <p className="font-body-sm text-secondary-text">
                  No active challenges are published right now. Check back soon.
                </p>
              </div>
            )}

            {challengesQuery.isSuccess && dailyChallenge && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <article className="md:col-span-1 rounded-xl bg-dark-card text-white p-4 flex flex-col justify-between gap-3">
                  <header className="flex items-center justify-between gap-2">
                    <span className="font-label-sm font-semibold text-white">
                      {dailyChallenge.is_daily ? 'Daily Challenge' : 'Featured Challenge'}
                    </span>
                    <span className="font-label-sm bg-mint text-on-mint rounded-full px-2 py-0.5 tabular-nums">
                      +{dailyChallenge.xp_reward} XP
                    </span>
                  </header>
                  <div>
                    <h3 className="font-title-md text-white">{dailyChallenge.title}</h3>
                    <p className="mt-1 font-label-sm text-white/70">
                      {dailyChallenge.difficulty} • {dailyChallenge.duration_mins} min •{' '}
                      {dailyChallenge.category}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRoute('arena')}
                    className="w-full rounded-full bg-[#F6F6FB] text-[#202124] py-2 px-3 inline-flex items-center justify-center gap-1.5 font-label-sm hover:bg-lavender transition-colors"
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
                      className="rounded-xl border border-border bg-light-surface-subtle px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:border-primary-text/30 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-body-sm font-medium text-primary-text truncate">
                          {challenge.title}
                        </p>
                        <p className="font-label-sm text-secondary-text">
                          {challenge.difficulty} • {challenge.duration_mins} min •{' '}
                          {challenge.category}
                        </p>
                      </div>
                      <span className="font-label-sm bg-mint text-on-mint rounded-full px-2.5 py-0.5 tabular-nums shrink-0">
                        +{challenge.xp_reward} XP
                      </span>
                    </button>
                  ))}
                  {otherChallenges.length === 0 && (
                    <div className="h-full rounded-xl border border-dashed border-border bg-light-surface-subtle p-4 flex items-center justify-center">
                      <p className="font-body-sm text-secondary-text text-center">
                        That's the only active challenge right now.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Community Posts */}
          <section className="rounded-2xl border border-border bg-light-surface p-5 sm:p-6 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-headline-md text-primary-text">Community Posts</h2>
                <p className="font-body-sm text-secondary-text">
                  Latest conversations from Bridgeon developers
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRoute('community');
                  setCommunityTab('feed');
                }}
                className="font-body-sm font-medium text-primary-text hover:underline"
              >
                Open Community
              </button>
            </div>

            {postsQuery.isPending && (
              <div className="space-y-2" aria-hidden="true">
                {[0, 1, 2].map((index) => (
                  <div key={index} className="h-16 rounded-xl bg-light-surface-subtle animate-pulse" />
                ))}
              </div>
            )}

            {postsQuery.isError && renderErrorRow("We couldn't load community posts.", () => void postsQuery.refetch())}

            {postsQuery.isSuccess && posts.length === 0 && (
              <div className="rounded-xl border border-dashed border-border bg-light-surface-subtle p-5 text-center">
                <p className="font-body-sm text-secondary-text">
                  No community posts yet. Be the first to share a build log.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setRoute('community');
                    setCommunityTab('feed');
                  }}
                  className="mt-2 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white"
                >
                  Create a post
                </button>
              </div>
            )}

            {postsQuery.isSuccess && posts.length > 0 && (
              <ul className="flex flex-col gap-2">
                {posts.map((post) => (
                  <li key={post.id}>
                    <div className="w-full rounded-xl border border-border bg-light-surface-subtle px-3.5 py-3 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <UserProfileLink
                          userId={post.author_id}
                          ariaLabel={`View ${post.author_name}'s profile`}
                          className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                          content={
                            <UserAvatar
                              avatarUrl={post.author_avatar_url}
                              name={post.author_name}
                              size="sm"
                              className="border border-border"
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
                            className="block w-full rounded-sm text-left font-body-sm font-medium text-primary-text truncate hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                          >
                            {post.title}
                          </button>
                          <p className="font-label-sm text-secondary-text truncate">
                            <UserProfileLink
                              userId={post.author_id}
                              content={
                                <span className="transition-colors hover:text-primary-text">
                                  {post.author_name}
                                </span>
                              }
                              className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                            />{' '}
                            · {timeAgo(post.created_at)}
                          </p>
                          <div className="mt-1.5 flex items-center gap-3 font-label-sm text-secondary-text tabular-nums">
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
                      <span className="font-label-sm shrink-0 rounded-full bg-mint text-on-mint px-2.5 py-0.5">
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
          <section className="rounded-2xl border border-border bg-light-surface p-5 sm:p-6 flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-headline-md text-primary-text">Leaderboard</h2>
                <p className="font-body-sm text-secondary-text">
                  Top developers by total XP
                </p>
              </div>
              {myRank !== null && (
                <span className="font-label-sm bg-lavender text-on-lavender rounded-full px-2.5 py-0.5 tabular-nums shrink-0">
                  You: #{myRank}
                </span>
              )}
            </div>

            {leaderboardQuery.isPending && (
              <div className="space-y-2" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((index) => (
                  <div key={index} className="h-11 rounded-xl bg-light-surface-subtle animate-pulse" />
                ))}
              </div>
            )}

            {leaderboardQuery.isError && renderErrorRow("We couldn't load the leaderboard.", () => void leaderboardQuery.refetch())}

            {leaderboardQuery.isSuccess && leaderboardRows.length === 0 && (
              <p className="font-body-sm text-secondary-text">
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
                  return (
                    <li
                      key={row.id}
                      className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 ${
                        isMe
                          ? 'dp-dash-highlight-row bg-lavender/70 border border-lavender'
                          : 'bg-light-surface-subtle'
                      }`}
                    >
                      <span className="w-6 shrink-0 text-center font-label-sm font-semibold text-secondary-text tabular-nums">
                        #{row.rank}
                      </span>
                      <UserProfileLink
                        userId={row.id}
                        ariaLabel={`View ${row.full_name}'s profile`}
                        className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                        content={
                          <CompanionBot
                            botId={botId}
                            size="sm"
                            alt={`${row.full_name} companion`}
                          />
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-body-sm font-medium text-primary-text truncate">
                          <UserProfileLink
                            userId={row.id}
                            content={
                              <span className="transition-colors hover:text-primary-text/80">
                                {row.full_name}
                              </span>
                            }
                            className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                          />
                          {isMe ? ' (You)' : ''}
                        </p>
                        <p className="font-label-sm text-secondary-text truncate">
                          {rowStreak}d streak
                        </p>
                      </div>
                      <span className="font-label-sm font-semibold text-primary-text tabular-nums shrink-0">
                        {rowTotalXp.toLocaleString()} XP
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-light-surface p-5 sm:p-6 flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-headline-md text-primary-text">Project Teams</h2>
                <p className="font-body-sm text-secondary-text">
                  {projectsQuery.isSuccess
                    ? `${openProjectCount} open ${openProjectCount === 1 ? 'team' : 'teams'}`
                    : 'Student-led builds looking for teammates'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRoute('community');
                  setCommunityTab('opportunities');
                }}
                className="font-label-sm text-primary-text border border-border rounded-full px-3 py-1 hover:bg-light-surface-subtle transition-colors shrink-0"
              >
                Explore
              </button>
            </div>

            {projectsQuery.isPending && (
              <div className="space-y-2" aria-hidden="true">
                {[0, 1, 2].map((index) => (
                  <div key={index} className="h-16 rounded-xl bg-light-surface-subtle animate-pulse" />
                ))}
              </div>
            )}

            {projectsQuery.isError && renderErrorRow("We couldn't load project teams.", () => void projectsQuery.refetch())}

            {projectsQuery.isSuccess && projectTeams.length === 0 && (
              <div className="rounded-xl border border-dashed border-border bg-light-surface-subtle p-4 text-center">
                <p className="font-body-sm text-secondary-text">
                  No open teams right now. Pitch a project idea to get started.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setRoute('community');
                    setCommunityTab('opportunities');
                  }}
                  className="mt-2 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white"
                >
                  Pitch a project
                </button>
              </div>
            )}

            {projectsQuery.isSuccess && projectTeams.length > 0 && (
              <ul className="flex flex-col gap-2">
                {projectTeams.map((team) => (
                  <li key={team.id}>
                    <div className="w-full rounded-xl border border-border bg-light-surface-subtle p-3.5">
                      <button
                        type="button"
                        onClick={() => {
                          setRoute('community');
                          setCommunityTab('opportunities');
                        }}
                        className="block w-full rounded-sm text-left font-title-md text-primary-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                      >
                        {team.title}
                      </button>
                      <p className="mt-0.5 font-label-sm text-secondary-text">
                        by{' '}
                        <UserProfileLink
                          userId={team.owner_id}
                          content={
                            <span className="transition-colors hover:text-primary-text">
                              {team.owner_name}
                            </span>
                          }
                          className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                        />
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {team.tech_stack.slice(0, 3).map((tech) => (
                          <span
                            key={tech}
                            className="font-label-sm bg-light-surface border border-border rounded-full px-2.5 py-0.5 text-primary-text"
                          >
                            {tech}
                          </span>
                        ))}
                        {team.roles_needed.slice(0, 2).map((role) => (
                          <span
                            key={role}
                            className="font-label-sm bg-soft-blue text-on-soft-blue rounded-full px-2.5 py-0.5"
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
