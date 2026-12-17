import { useEffect, useMemo } from 'react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { useAuth } from '@/features/auth/context/AuthContext';
import { SmartImage } from '@/shared/components/SmartImage';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import type { DashboardActivityItem } from '../api/dashboard.api';
import {
  useDashboardActivity,
  useDashboardChallenges,
  useDashboardLeaderboard,
  useDashboardPosts,
  useDashboardProjectTeams,
} from '../hooks/useDashboardData';

const DAY_MS = 86_400_000;
const HEATMAP_DAYS = 84;

interface ActivityDay {
  key: string;
  label: string;
  count: number;
  points: number;
}

function localDayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildActivityDays(logs: DashboardActivityItem[]): ActivityDay[] {
  const byDay = new Map<string, { count: number; points: number }>();
  for (const log of logs) {
    const created = new Date(log.created_at);
    if (Number.isNaN(created.getTime())) continue;
    const key = localDayKey(created);
    const current = byDay.get(key) ?? { count: 0, points: 0 };
    current.count += 1;
    current.points += log.points;
    byDay.set(key, current);
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days: ActivityDay[] = [];
  for (let offset = HEATMAP_DAYS - 1; offset >= 0; offset -= 1) {
    const date = new Date(today.getTime() - offset * DAY_MS);
    const key = localDayKey(date);
    const stats = byDay.get(key);
    days.push({
      key,
      label: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      count: stats?.count ?? 0,
      points: stats?.points ?? 0,
    });
  }
  return days;
}

function heatmapCellClass(count: number): string {
  if (count <= 0) return 'bg-workspace border border-border';
  if (count === 1) return 'bg-mint';
  if (count <= 3) return 'bg-green/60';
  return 'bg-green';
}

function formatActivityLabel(actionType: string): string {
  return actionType
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function roleLabel(role: string): string {
  if (!role) return 'Developer';
  if (role === 'super_admin') return 'Super Admin';
  return role.charAt(0).toUpperCase() + role.slice(1);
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
  const activityDays = useMemo(() => buildActivityDays(logs), [logs]);
  const weekDays = useMemo(() => activityDays.slice(-7), [activityDays]);
  const weekStartIso = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - 6);
    return start.toISOString();
  }, []);
  const weeklyXp = useMemo(
    () =>
      logs
        .filter((log) => Date.parse(log.created_at) >= Date.parse(weekStartIso))
        .reduce((total, log) => total + log.points, 0),
    [logs, weekStartIso],
  );
  const challengesSolved = useMemo(
    () => logs.filter((log) => log.action_type === 'challenge_solved').length,
    [logs],
  );

  const maxPoints = Math.max(1, ...weekDays.map((day) => day.points));
  const chartLeft = 30;
  const chartRight = 530;
  const chartTop = 14;
  const chartBottom = 70;
  const chartStep = (chartRight - chartLeft) / 6;
  const chartCoords = weekDays.map((day, index) => ({
    x: chartLeft + index * chartStep,
    y: chartBottom - (day.points / maxPoints) * (chartBottom - chartTop),
    day,
  }));
  const linePath = chartCoords
    .map((coord, index) => `${index === 0 ? 'M' : 'L'}${coord.x.toFixed(1)} ${coord.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${chartRight} ${chartBottom} L ${chartLeft} ${chartBottom} Z`;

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
    <main className="flex-1 p-4 sm:p-6 flex flex-col gap-5">
      {/* Welcome Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-headline-lg text-primary-text">
            Welcome back, {firstName}
          </h1>
          <p className="font-body-sm text-secondary-text">
            Bridgeon Skillversity • {profile.batch_code ?? 'Batch not set'} •{' '}
            {profile.domain ?? 'Developer track'}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-label-sm tabular-nums ${
            profile.current_streak > 0
              ? 'bg-mint text-on-mint'
              : 'bg-light-surface-subtle border border-border text-secondary-text'
          }`}
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            local_fire_department
          </span>
          {profile.current_streak > 0
            ? `${profile.current_streak}-Day Streak`
            : 'Start your streak today'}
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 flex flex-col gap-5">
          {/* Real Stat Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-border bg-lavender/40 p-4">
              <span className="font-label-sm text-secondary-text">Total XP</span>
              <p className="font-stat-lg text-primary-text tabular-nums mt-1">
                {profile.total_xp.toLocaleString()}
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
            <div className="rounded-2xl border border-border bg-yellow/50 p-4">
              <span className="font-label-sm text-secondary-text">Current Streak</span>
              <p className="font-stat-lg text-primary-text tabular-nums mt-1">
                {profile.current_streak}d
              </p>
              <span className="font-label-sm text-primary-text">
                {profile.last_active_date
                  ? `Last active ${new Date(profile.last_active_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
                  : 'No activity logged yet'}
              </span>
            </div>
            <div className="rounded-2xl border border-border bg-mint/50 p-4">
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
            <div className="rounded-2xl border border-border bg-soft-blue/50 p-4">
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

          {/* Activity Graph */}
          <section className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-headline-md text-primary-text">Learning Activity</h2>
                <p className="font-body-sm text-secondary-text">
                  Your awarded XP and activity from the last 12 weeks
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoute('profile')}
                className="font-label-sm text-primary-text border border-border rounded-full px-3 py-1 hover:bg-light-surface-subtle transition-colors"
              >
                Full profile
              </button>
            </div>

            {activityQuery.isError && renderErrorRow("We couldn't load your activity.", () => void activityQuery.refetch())}

            {!activityQuery.isError && (
              <>
                <div className="rounded-xl border border-border bg-light-surface-subtle p-3.5 flex flex-col gap-2">
                  <div
                    className="grid grid-cols-12 gap-1.5"
                    role="img"
                    aria-label="12-week activity heatmap"
                  >
                    {Array.from({ length: 12 }, (_, columnIndex) => (
                      <div key={columnIndex} className="flex flex-col gap-1.5">
                        {Array.from({ length: 7 }, (_, rowIndex) => {
                          const day = activityDays[columnIndex * 7 + rowIndex];
                          if (!day) {
                            return <span key={rowIndex} className="h-3 rounded-sm" />;
                          }
                          return (
                            <span
                              key={day.key}
                              title={`${day.label}: ${day.count} ${day.count === 1 ? 'activity' : 'activities'}, ${day.points} XP`}
                              className={`h-3 rounded-sm ${heatmapCellClass(day.count)}`}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="font-label-sm text-secondary-text">12 weeks ago</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-label-sm text-secondary-text">Less</span>
                      <span className="w-3 h-3 rounded-sm bg-workspace border border-border" />
                      <span className="w-3 h-3 rounded-sm bg-mint" />
                      <span className="w-3 h-3 rounded-sm bg-green" />
                      <span className="font-label-sm text-secondary-text">More</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-title-md text-primary-text">Weekly XP Trend</span>
                    <span className="font-label-sm bg-mint text-on-mint rounded-full px-2.5 py-0.5 tabular-nums">
                      +{weeklyXp} XP this week
                    </span>
                  </div>
                  <svg
                    viewBox="0 0 560 96"
                    className="w-full h-24"
                    role="img"
                    aria-label="Daily XP earned over the last seven days"
                  >
                    <line x1="20" y1="70" x2="540" y2="70" stroke="#ECECF2" strokeWidth="1" />
                    <line x1="20" y1="42" x2="540" y2="42" stroke="#ECECF2" strokeWidth="1" strokeDasharray="4 4" />
                    {logs.length > 0 && (
                      <>
                        <path d={areaPath} fill="#C7F2DF" opacity="0.55" />
                        <path
                          d={linePath}
                          fill="none"
                          stroke="#29C99A"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </>
                    )}
                    {chartCoords.map((coord) => (
                      <circle
                        key={coord.day.key}
                        cx={coord.x}
                        cy={coord.y}
                        r={coord.day.points > 0 ? 3.5 : 2.5}
                        fill={coord.day.points > 0 ? '#29C99A' : '#C7D2E2'}
                        stroke="#080808"
                        strokeWidth={coord.day.points > 0 ? 1 : 0}
                      />
                    ))}
                    {chartCoords.map((coord) => (
                      <text
                        key={coord.day.key}
                        x={coord.x}
                        y="90"
                        textAnchor="middle"
                        fill="#646470"
                        fontSize="10"
                        fontWeight="500"
                      >
                        {new Date(`${coord.day.key}T00:00:00`).toLocaleDateString(undefined, {
                          weekday: 'short',
                        })}
                      </text>
                    ))}
                  </svg>
                </div>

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
                        <span className="font-label-sm bg-mint text-on-mint rounded-full px-2.5 py-0.5 tabular-nums shrink-0">
                          +{log.points} XP
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {activityQuery.isSuccess && logs.length === 0 && (
                  <p className="font-body-sm text-secondary-text">
                    No awarded activity in the last 12 weeks yet. Solve a
                    challenge or post in the community to start your history.
                  </p>
                )}
              </>
            )}
          </section>

          {/* Arena Challenges */}
          <section className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-4">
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
          <section className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-3">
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
                            <SmartImage
                              src={post.author_avatar_url ?? undefined}
                              alt={post.author_name}
                              className="h-8 w-8 shrink-0 rounded-full object-cover border border-border"
                              fallbackIcon="person"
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
                            • {roleLabel(post.author_role)} •{' '}
                            {timeAgo(post.created_at)}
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
          <section className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-3.5">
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
                  return (
                    <li
                      key={row.id}
                      className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 ${
                        isMe
                          ? 'bg-lavender/70 border border-lavender'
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
                          <SmartImage
                            src={row.avatar_url ?? undefined}
                            alt={row.full_name}
                            className="h-8 w-8 shrink-0 rounded-full object-cover border border-border"
                            fallbackIcon="person"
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
                          {row.batch_code ?? 'No batch'} • {row.current_streak}d streak
                        </p>
                      </div>
                      <span className="font-label-sm font-semibold text-primary-text tabular-nums shrink-0">
                        {row.total_xp.toLocaleString()} XP
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-3.5">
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
