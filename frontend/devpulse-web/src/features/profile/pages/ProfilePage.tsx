import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { useAuth } from '@/features/auth/context/AuthContext';
import type { EditableProfilePatch, UserProfile } from '@/features/auth/types';
import { SmartImage } from '@/shared/components/SmartImage';
import type { ActivityLogEntry, ProfileProject } from '../api/profile.api';
import {
  useProfileActivity,
  useProfileProjects,
  useProfileRank,
  useUpdateMyProfile,
} from '../hooks/useProfileData';

interface DayCell {
  date: Date;
  key: string;
  label: string;
  count: number;
  points: number;
}

const DAY_MS = 86_400_000;
const HEATMAP_DAYS = 84;

function localDayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function buildActivityDays(logs: ActivityLogEntry[]): DayCell[] {
  const byDay = new Map<string, { count: number; points: number }>();
  for (const log of logs) {
    const created = new Date(log.created_at);
    if (Number.isNaN(created.getTime())) continue;
    const key = localDayKey(created);
    const existing = byDay.get(key) ?? { count: 0, points: 0 };
    existing.count += 1;
    existing.points += log.points;
    byDay.set(key, existing);
  }

  const today = startOfDay(new Date());
  const days: DayCell[] = [];
  for (let offset = HEATMAP_DAYS - 1; offset >= 0; offset -= 1) {
    const date = new Date(today.getTime() - offset * DAY_MS);
    const key = localDayKey(date);
    const stats = byDay.get(key);
    days.push({
      date,
      key,
      label: date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      }),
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

function completionItems(profile: UserProfile): Array<{ label: string; done: boolean }> {
  return [
    { label: 'Full name', done: profile.full_name.trim().length >= 2 },
    { label: 'Profile photo', done: Boolean(profile.avatar_url?.trim()) },
    { label: 'Short bio', done: profile.bio.trim().length >= 20 },
    { label: 'Track / domain', done: Boolean(profile.domain?.trim()) },
    { label: 'Batch code', done: Boolean(profile.batch_code?.trim()) },
    { label: 'City', done: Boolean(profile.city?.trim()) },
    { label: 'At least one skill', done: profile.skills.length > 0 },
    { label: 'GitHub profile', done: Boolean(profile.github_url.trim()) },
    { label: 'LinkedIn profile', done: Boolean(profile.linkedin_url.trim()) },
    { label: 'LeetCode profile', done: Boolean(profile.leetcode_url.trim()) },
  ];
}

function safeExternalUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const url = new URL(withProtocol);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

function prettyLink(value: string): string {
  return value.replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

function formatMemberSince(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

function formatActivityLabel(actionType: string): string {
  return actionType
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export const ProfileView: React.FC = () => {
  const {
    setRoute,
    setCommunityTab,
    pushToast,
  } = useDevPulse();
  const { user, profile, profileLoading, refreshProfile } = useAuth();

  const [editOpen, setEditOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fullNameInput, setFullNameInput] = useState('');
  const [domainInput, setDomainInput] = useState('');
  const [batchInput, setBatchInput] = useState('');
  const [cityInput, setCityInput] = useState('');
  const [bioInput, setBioInput] = useState('');
  const [avatarInput, setAvatarInput] = useState('');
  const [skillsInput, setSkillsInput] = useState('');
  const [githubInput, setGithubInput] = useState('');
  const [linkedinInput, setLinkedinInput] = useState('');
  const [leetcodeInput, setLeetcodeInput] = useState('');

  const userId = user?.id ?? null;

  // Pull the latest XP/streak/profile fields whenever this page opens.
  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const activityQuery = useProfileActivity(userId);
  const rankQuery = useProfileRank(userId);
  const projectsQuery = useProfileProjects(userId);
  const updateMutation = useUpdateMyProfile(userId);

  const logs = useMemo(
    () => activityQuery.data ?? [],
    [activityQuery.data],
  );
  const activityDays = useMemo(() => buildActivityDays(logs), [logs]);
  const weekDays = useMemo(() => activityDays.slice(-7), [activityDays]);
  const weekStartIso = useMemo(() => {
    const start = startOfDay(new Date());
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
  const projects = useMemo<ProfileProject[]>(
    () => projectsQuery.data ?? [],
    [projectsQuery.data],
  );
  const ownedCount = projects.filter((project) => project.isOwner).length;
  const joinedCount = projects.length - ownedCount;
  const featuredProjects = projects.slice(0, 2);

  if (profileLoading && !profile) {
    return (
      <main className="flex-1 p-4 sm:p-6">
        <div className="animate-pulse space-y-5">
          <div className="h-44 rounded-2xl border border-border bg-light-surface" />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="h-28 rounded-2xl border border-border bg-light-surface" />
            ))}
          </div>
          <div className="h-80 rounded-2xl border border-border bg-light-surface" />
        </div>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="flex-1 p-4 sm:p-6">
        <div className="rounded-2xl border border-dashed border-border bg-light-surface p-10 text-center">
          <span className="material-symbols-outlined text-[30px] text-secondary-text" aria-hidden="true">
            person_off
          </span>
          <p className="mt-2 font-title-md text-primary-text">
            We couldn't load your profile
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

  const completion = completionItems(profile);
  const completedCount = completion.filter((item) => item.done).length;
  const completionPct = Math.round((completedCount / completion.length) * 100);
  const missingItems = completion.filter((item) => !item.done);

  const maxPoints = Math.max(1, ...weekDays.map((day) => day.points));
  const chartLeft = 34;
  const chartRight = 534;
  const chartTop = 16;
  const chartBottom = 78;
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

  const openEditModal = () => {
    setFullNameInput(profile.full_name);
    setDomainInput(profile.domain ?? '');
    setBatchInput(profile.batch_code ?? '');
    setCityInput(profile.city ?? '');
    setBioInput(profile.bio);
    setAvatarInput(profile.avatar_url ?? '');
    setSkillsInput(profile.skills.join(', '));
    setGithubInput(profile.github_url);
    setLinkedinInput(profile.linkedin_url);
    setLeetcodeInput(profile.leetcode_url);
    setFormError(null);
    setEditOpen(true);
  };

  const handleCopyProfileLink = async () => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/profile`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        pushToast('Profile link copied!');
      } else {
        throw new Error('Clipboard unavailable');
      }
    } catch {
      pushToast('Could not copy the link from this browser.');
    }
  };

  const handleSaveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (updateMutation.isPending) return;
    setFormError(null);

    const trimmedName = fullNameInput.trim();
    if (trimmedName.length < 2) {
      setFormError('Please enter your full name.');
      return;
    }

    const skills = skillsInput
      .split(',')
      .map((skill) => skill.trim())
      .filter(Boolean);

    const patch: EditableProfilePatch = {
      full_name: trimmedName,
      domain: domainInput.trim() || null,
      batch_code: batchInput.trim() || null,
      city: cityInput.trim() || null,
      bio: bioInput.trim(),
      avatar_url: avatarInput.trim() || null,
      skills,
      github_url: githubInput.trim(),
      linkedin_url: linkedinInput.trim(),
      leetcode_url: leetcodeInput.trim(),
    };

    try {
      await updateMutation.mutateAsync(patch);
      pushToast('Profile updated!');
      setEditOpen(false);
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'Unable to save your profile changes. Please try again.',
      );
    }
  };

  const renderExternalLink = (label: string, value: string, icon: string) => {
    const href = safeExternalUrl(value);
    if (!href) return null;
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 rounded-full border border-border bg-light-surface-subtle px-3 py-1 font-label-sm text-primary-text transition-colors hover:bg-sidebar"
      >
        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
          {icon}
        </span>
        {label}: {prettyLink(value)}
      </a>
    );
  };

  return (
    <main className="flex-1 p-4 sm:p-6 flex flex-col gap-5">
      {/* Identity Hero Card */}
      <section className="rounded-2xl border border-border bg-light-surface p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <SmartImage
            src={profile.avatar_url ?? undefined}
            alt={profile.full_name}
            className="w-20 h-20 rounded-full object-cover border-2 border-lavender shrink-0 bg-lavender text-on-lavender flex items-center justify-center"
            fallbackIcon="person"
          />
          <div className="flex flex-col gap-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-headline-lg text-primary-text">
                {profile.full_name}
              </h1>
              {profile.role === 'super_admin' && (
                <span className="font-label-sm bg-lavender text-on-lavender rounded-full px-2.5 py-0.5">
                  Super Admin
                </span>
              )}
              {profile.role === 'mentor' && (
                <span className="font-label-sm bg-soft-blue text-on-soft-blue rounded-full px-2.5 py-0.5">
                  Mentor
                </span>
              )}
              {profile.batch_code && (
                <span className="font-label-sm bg-mint text-on-mint rounded-full px-2.5 py-0.5">
                  {profile.batch_code}
                </span>
              )}
              {profile.domain && (
                <span className="font-label-sm bg-lavender text-on-lavender rounded-full px-2.5 py-0.5">
                  {profile.domain}
                </span>
              )}
            </div>
            <p className="font-body-md text-secondary-text max-w-2xl">
              {profile.bio.trim() || 'Add a short bio so teammates know what you build.'}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {renderExternalLink('GitHub', profile.github_url, 'code')}
              {renderExternalLink('LinkedIn', profile.linkedin_url, 'link')}
              {renderExternalLink('LeetCode', profile.leetcode_url, 'terminal')}
              {profile.city && (
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-light-surface-subtle px-3 py-1 font-label-sm text-secondary-text">
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    location_on
                  </span>
                  {profile.city}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyProfileLink()}
            className="h-9 inline-flex items-center justify-center gap-1.5 rounded-full border border-border bg-light-surface px-4 font-body-sm text-primary-text hover:bg-light-surface-subtle"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              link
            </span>
            <span>Copy Profile Link</span>
          </button>
          <button
            type="button"
            onClick={openEditModal}
            className="h-9 inline-flex items-center justify-center gap-1.5 rounded-full bg-dark-card text-white px-5 font-body-sm hover:bg-[#202124]"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              edit
            </span>
            <span>Edit Profile</span>
          </button>
        </div>
      </section>

      {/* 4 Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-border bg-lavender/40 p-4">
          <span className="font-label-sm text-secondary-text">Total XP</span>
          <p className="font-stat-lg text-primary-text tabular-nums mt-1">
            {profile.total_xp.toLocaleString()}
          </p>
          <span className="font-label-sm text-primary-text">
            {rankQuery.isPending
              ? 'Loading rank…'
              : rankQuery.isError
                ? 'Rank unavailable'
                : typeof rankQuery.data === 'number'
                  ? `Rank #${rankQuery.data} on the leaderboard`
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
          <span className="font-label-sm text-secondary-text">Challenges Solved</span>
          <p className="font-stat-lg text-primary-text tabular-nums mt-1">
            {activityQuery.isPending ? '—' : challengesSolved}
          </p>
          <span className="font-label-sm text-primary-text">
            From awarded Arena activity
          </span>
        </div>
        <div className="rounded-2xl border border-border bg-soft-blue/50 p-4">
          <span className="font-label-sm text-secondary-text">Team Projects</span>
          <p className="font-stat-lg text-primary-text tabular-nums mt-1">
            {projectsQuery.isPending ? '—' : projects.length}
          </p>
          <span className="font-label-sm text-primary-text">
            {ownedCount} owned • {joinedCount} joined
          </span>
        </div>
      </div>

      {/* Split Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 flex flex-col gap-5">
          {/* Activity Graph */}
          <section className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-headline-md text-primary-text">Activity &amp; Streak Graph</h2>
                <p className="font-body-sm text-secondary-text">
                  {activityQuery.isPending
                    ? 'Loading your activity…'
                    : activityQuery.isError
                      ? 'Activity could not be loaded right now.'
                      : `${logs.length} awarded ${logs.length === 1 ? 'activity' : 'activities'} in the last 12 weeks`}
                </p>
              </div>
              <span className="font-label-sm bg-yellow text-on-yellow rounded-full px-3 py-1 tabular-nums">
                {profile.current_streak}d Current Streak
              </span>
            </div>

            {activityQuery.isError && (
              <div className="rounded-xl border border-dashed border-border bg-light-surface-subtle p-4 flex items-center justify-between gap-3">
                <span className="font-body-sm text-secondary-text">
                  We couldn't load your activity history.
                </span>
                <button
                  type="button"
                  onClick={() => void activityQuery.refetch()}
                  className="rounded-full border border-border px-3 py-1 font-label-sm text-primary-text"
                >
                  Retry
                </button>
              </div>
            )}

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
                viewBox="0 0 560 104"
                className="w-full h-24"
                role="img"
                aria-label="Daily XP earned over the last seven days"
              >
                <line x1="20" y1="78" x2="540" y2="78" stroke="#ECECF2" strokeWidth="1" />
                <line x1="20" y1="44" x2="540" y2="44" stroke="#ECECF2" strokeWidth="1" strokeDasharray="4 4" />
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
                    y="98"
                    textAnchor="middle"
                    fill="#646470"
                    fontSize="10"
                    fontWeight="500"
                  >
                    {coord.day.date.toLocaleDateString(undefined, { weekday: 'short' })}
                  </text>
                ))}
              </svg>
            </div>
          </section>

          {/* Skills */}
          <section className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline-md text-primary-text">Skills &amp; Stack</h2>
              <button
                type="button"
                onClick={openEditModal}
                className="font-label-sm text-primary-text underline"
              >
                Edit skills
              </button>
            </div>
            {profile.skills.length === 0 ? (
              <p className="font-body-sm text-secondary-text">
                No skills added yet. Add the technologies you work with to help
                teammates find you for projects.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {profile.skills.map((skill) => (
                  <span
                    key={skill}
                    className="font-label-sm bg-light-surface-subtle border border-border rounded-full px-3 py-1 text-primary-text"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Featured Projects */}
          <section className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline-md text-primary-text">Featured Projects</h2>
              <button
                type="button"
                onClick={() => {
                  setRoute('community');
                  setCommunityTab('my-projects');
                }}
                className="font-body-sm text-primary-text underline"
              >
                View all
              </button>
            </div>

            {projectsQuery.isPending && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3" aria-hidden="true">
                {[0, 1].map((index) => (
                  <div
                    key={index}
                    className="h-32 rounded-xl border border-border bg-light-surface-subtle animate-pulse"
                  />
                ))}
              </div>
            )}

            {!projectsQuery.isPending && projectsQuery.isError && (
              <div className="rounded-xl border border-dashed border-border bg-light-surface-subtle p-4 text-center">
                <p className="font-body-sm text-secondary-text">
                  Couldn't load your projects.
                </p>
                <button
                  type="button"
                  onClick={() => void projectsQuery.refetch()}
                  className="mt-2 rounded-full border border-border px-4 py-1.5 font-body-sm text-primary-text"
                >
                  Retry
                </button>
              </div>
            )}

            {!projectsQuery.isPending &&
              !projectsQuery.isError &&
              featuredProjects.length === 0 && (
                <div className="rounded-xl border border-dashed border-border bg-light-surface-subtle p-4 text-center">
                  <p className="font-body-sm text-secondary-text">
                    No projects yet. Pitch an idea or join a team to showcase
                    your work here.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setRoute('community');
                      setCommunityTab('opportunities');
                    }}
                    className="mt-2 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white"
                  >
                    Browse opportunities
                  </button>
                </div>
              )}

            {!projectsQuery.isPending &&
              !projectsQuery.isError &&
              featuredProjects.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {featuredProjects.map((project) => (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => {
                        setRoute('community');
                        setCommunityTab('my-projects');
                      }}
                      className="rounded-xl border border-border bg-light-surface-subtle p-4 flex flex-col justify-between gap-3 text-left hover:border-primary-text/30"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <h3 className="font-title-md text-primary-text">
                            {project.title}
                          </h3>
                          <span
                            className={`font-label-sm shrink-0 rounded-full px-2.5 py-0.5 ${
                              project.isOpen
                                ? 'bg-mint text-on-mint'
                                : 'bg-light-surface border border-border text-secondary-text'
                            }`}
                          >
                            {project.isOpen ? 'Open' : 'Closed'}
                          </span>
                        </div>
                        <p className="font-body-sm text-secondary-text line-clamp-2">
                          {project.description}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {project.techStack.slice(0, 3).map((technology) => (
                          <span
                            key={technology}
                            className="font-label-sm bg-light-surface border border-border rounded-full px-2.5 py-0.5 text-primary-text"
                          >
                            {technology}
                          </span>
                        ))}
                        <span className="font-label-sm text-secondary-text ml-auto">
                          {project.isOwner ? 'Owner' : 'Team member'}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
          </section>
        </div>

        {/* Right Column: Completion & Account */}
        <aside className="xl:col-span-4 flex flex-col gap-5">
          <section className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-headline-md text-primary-text">Profile Completion</h2>
                <p className="font-body-sm text-secondary-text">
                  Finish your profile to stand out to teams and mentors
                </p>
              </div>
              <span className="font-label-sm bg-lavender text-on-lavender rounded-full px-2.5 py-0.5 tabular-nums shrink-0">
                {completionPct}%
              </span>
            </div>

            <div className="h-2 w-full rounded-full bg-light-surface-subtle overflow-hidden">
              <div
                className="h-full rounded-full bg-green transition-all"
                style={{ width: `${completionPct}%` }}
              />
            </div>

            {missingItems.length === 0 ? (
              <p className="font-body-sm text-on-mint bg-mint rounded-xl px-3 py-2">
                Your profile is complete. Nice work!
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                <p className="font-label-sm text-secondary-text">
                  Still missing ({missingItems.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {missingItems.map((item) => (
                    <span
                      key={item.label}
                      className="font-label-sm bg-light-surface-subtle border border-border rounded-full px-2.5 py-0.5 text-secondary-text"
                    >
                      {item.label}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={openEditModal}
                  className="mt-1 h-9 rounded-full border border-border font-body-sm text-primary-text hover:bg-light-surface-subtle"
                >
                  Complete profile
                </button>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-3">
            <h2 className="font-headline-md text-primary-text">Account</h2>
            <dl className="flex flex-col gap-2.5 text-body-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="font-label-sm text-secondary-text">Email</dt>
                <dd className="font-body-sm text-primary-text truncate max-w-[60%]">
                  {profile.email || user?.email || '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="font-label-sm text-secondary-text">Role</dt>
                <dd className="font-body-sm text-primary-text capitalize">
                  {profile.role === 'super_admin' ? 'Super Admin' : profile.role}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="font-label-sm text-secondary-text">Member since</dt>
                <dd className="font-body-sm text-primary-text">
                  {formatMemberSince(profile.created_at)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="font-label-sm text-secondary-text">Last active</dt>
                <dd className="font-body-sm text-primary-text">
                  {profile.last_active_date
                    ? new Date(profile.last_active_date).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })
                    : '—'}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline-md text-primary-text">Recent Activity</h2>
              {activityQuery.isSuccess && (
                <span className="font-label-sm text-secondary-text tabular-nums">
                  {logs.length} total
                </span>
              )}
            </div>
            {activityQuery.isPending && (
              <div className="space-y-2" aria-hidden="true">
                {[0, 1, 2].map((index) => (
                  <div key={index} className="h-10 rounded-lg bg-light-surface-subtle animate-pulse" />
                ))}
              </div>
            )}
            {activityQuery.isError && (
              <p className="font-body-sm text-secondary-text">
                Activity history is unavailable right now.
              </p>
            )}
            {activityQuery.isSuccess && logs.length === 0 && (
              <p className="font-body-sm text-secondary-text">
                No activity logged yet. Solve a challenge, ask a question, or
                share a community post to get started.
              </p>
            )}
            {activityQuery.isSuccess && logs.length > 0 && (
              <ul className="flex flex-col gap-2">
                {logs.slice(0, 6).map((log) => (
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
          </section>
        </aside>
      </div>

      {/* Edit Profile Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4">
          <form
            onSubmit={handleSaveProfile}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-light-surface border border-border p-6 flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline-md text-primary-text">Edit Developer Profile</h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                disabled={updateMutation.isPending}
                aria-label="Close edit profile dialog"
                className="w-8 h-8 rounded-full border border-border inline-flex items-center justify-center disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <p className="font-label-sm text-secondary-text">
              XP, streak, and role are managed automatically and cannot be
              edited here.
            </p>

            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label-sm text-secondary-text">Full name</span>
                <input
                  type="text"
                  value={fullNameInput}
                  onChange={(e) => setFullNameInput(e.target.value)}
                  placeholder="Full name"
                  disabled={updateMutation.isPending}
                  className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label-sm text-secondary-text">Avatar URL</span>
                <input
                  type="url"
                  value={avatarInput}
                  onChange={(e) => setAvatarInput(e.target.value)}
                  placeholder="https://..."
                  disabled={updateMutation.isPending}
                  className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label-sm text-secondary-text">Developer bio</span>
                <textarea
                  rows={3}
                  value={bioInput}
                  onChange={(e) => setBioInput(e.target.value)}
                  placeholder="Tell teammates what you build"
                  disabled={updateMutation.isPending}
                  className="rounded-xl bg-light-surface-subtle border border-border p-3 font-body-sm text-primary-text disabled:opacity-60"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="font-label-sm text-secondary-text">Track / domain</span>
                  <input
                    type="text"
                    value={domainInput}
                    onChange={(e) => setDomainInput(e.target.value)}
                    placeholder="Full-Stack & Web"
                    disabled={updateMutation.isPending}
                    className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label-sm text-secondary-text">Batch code</span>
                  <input
                    type="text"
                    value={batchInput}
                    onChange={(e) => setBatchInput(e.target.value)}
                    placeholder="Batch B24"
                    disabled={updateMutation.isPending}
                    className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-label-sm text-secondary-text">City</span>
                <input
                  type="text"
                  value={cityInput}
                  onChange={(e) => setCityInput(e.target.value)}
                  placeholder="Kochi, Kerala"
                  disabled={updateMutation.isPending}
                  className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label-sm text-secondary-text">
                  Skills <span className="font-normal">(comma separated)</span>
                </span>
                <input
                  type="text"
                  value={skillsInput}
                  onChange={(e) => setSkillsInput(e.target.value)}
                  placeholder="React, TypeScript, PostgreSQL"
                  disabled={updateMutation.isPending}
                  className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="font-label-sm text-secondary-text">GitHub</span>
                  <input
                    type="text"
                    value={githubInput}
                    onChange={(e) => setGithubInput(e.target.value)}
                    placeholder="github.com/username"
                    disabled={updateMutation.isPending}
                    className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label-sm text-secondary-text">LinkedIn</span>
                  <input
                    type="text"
                    value={linkedinInput}
                    onChange={(e) => setLinkedinInput(e.target.value)}
                    placeholder="linkedin.com/in/username"
                    disabled={updateMutation.isPending}
                    className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label-sm text-secondary-text">LeetCode</span>
                  <input
                    type="text"
                    value={leetcodeInput}
                    onChange={(e) => setLeetcodeInput(e.target.value)}
                    placeholder="leetcode.com/u/username"
                    disabled={updateMutation.isPending}
                    className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
                  />
                </label>
              </div>
            </div>

            {formError && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 font-body-sm text-error">
                {formError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                disabled={updateMutation.isPending}
                className="h-9 rounded-full border border-border px-4 font-body-sm text-primary-text disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updateMutation.isPending}
                className="h-9 rounded-full bg-dark-card text-white px-5 font-body-sm disabled:opacity-60"
              >
                {updateMutation.isPending ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
};
