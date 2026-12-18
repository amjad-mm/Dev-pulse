import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Briefcase,
  Check,
  Code2,
  Copy,
  Crown,
  ExternalLink,
  FileText,
  Flag,
  Flame,
  Gem,
  Link2,
  MapPin,
  Pencil,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { useAuth } from '@/features/auth/context/AuthContext';
import type { ProfileRole } from '@/features/auth/types';
import { UserAvatar } from '@/features/settings/components/UserAvatar';
import {
  ACHIEVEMENTS,
  isAchievementUnlocked,
  type Achievement,
  type AchievementAccent,
} from '@/features/settings/lib/achievements';
import { fetchProfileShowsPublicLinks } from '@/features/settings/lib/settings-service';
import { getRankTitleForXp } from '@/features/settings/lib/voxel-avatars';
import { toSafeHttpUrl } from '@/utils/career-safety';
import { cn } from '@/utils/cn';
import {
  isValidProfileUserId,
  type ProfileProject,
  type PublicProfile,
} from '../api/profile.api';
import {
  useProfileProjects,
  useProfileRank,
  usePublicProfile,
  usePublicProfileStats,
} from '../hooks/useProfileData';

const ACHIEVEMENT_ICONS: Record<AchievementAccent, LucideIcon> = {
  violet: Flag,
  amber: Flame,
  emerald: FileText,
  sky: Trophy,
  gold: Crown,
  indigo: Gem,
};

const helperClass = 'mt-1 text-[11.5px] text-[var(--dp-text-muted)]';

function UnlockedAchievementBadge({
  achievement,
}: {
  achievement: Achievement;
}) {
  const Icon = ACHIEVEMENT_ICONS[achievement.accent] ?? Trophy;

  return (
    <div
      role="img"
      aria-label={`${achievement.title} achievement — unlocked`}
      data-accent={achievement.accent}
      data-unlocked="true"
      className="dp-achievement-sticker relative flex h-full flex-col items-center rounded-2xl border px-2.5 pb-3 pt-4 text-center transition-transform duration-200"
    >
      <span
        className="dp-achievement-medal relative inline-flex h-14 w-14 shrink-0 items-center justify-center"
        aria-hidden="true"
      >
        <span className="dp-achievement-medal-ring" />
        <span className="dp-achievement-medal-core">
          <Icon className="h-[19px] w-[19px]" strokeWidth={2.1} />
        </span>
        <span className="dp-achievement-state absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2">
          <Check className="h-2.5 w-2.5" strokeWidth={3} />
        </span>
      </span>
      <span className="mt-3 block w-full text-[12.5px] font-semibold leading-tight text-primary-text">
        {achievement.title}
      </span>
      <span className="mt-1 block w-full text-[10.5px] leading-snug text-secondary-text">
        {achievement.description}
      </span>
      <span className="dp-achievement-xp mt-auto inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums">
        +{achievement.xpReward} XP
      </span>
    </div>
  );
}

function formatMemberSince(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

function formatActiveDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatShortDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function roleLabelFor(role: ProfileRole): string {
  if (role === 'mentor') return 'Mentor';
  if (role === 'super_admin') return 'Admin';
  return 'Student';
}

/** Returns only safe http(s) URLs for public developer links. */
function safeExternalUrl(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('//')) return undefined;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return toSafeHttpUrl(trimmed);
  }
  return toSafeHttpUrl(`https://${trimmed}`);
}

function linkDisplayText(url: string): string {
  try {
    const parsed = new URL(url);
    const path = `${parsed.pathname}${parsed.search}`.replace(/\/$/, '');
    return `${parsed.hostname.replace(/^www\./i, '')}${path === '/' ? '' : path}`;
  } catch {
    return url;
  }
}

interface PublicLink {
  label: string;
  href: string;
  icon: typeof Code2;
}

function buildPublicLinks(profile: PublicProfile): PublicLink[] {
  const candidates: Array<{
    label: string;
    raw: string | null;
    icon: typeof Code2;
  }> = [
    { label: 'GitHub', raw: profile.github_url, icon: Code2 },
    { label: 'LinkedIn', raw: profile.linkedin_url, icon: Briefcase },
    { label: 'LeetCode', raw: profile.leetcode_url, icon: Code2 },
    { label: 'Portfolio', raw: profile.portfolio_url, icon: Link2 },
  ];

  return candidates.flatMap((candidate) => {
    const href = safeExternalUrl(candidate.raw);
    return href ? [{ label: candidate.label, href, icon: candidate.icon }] : [];
  });
}

function PublicProfileSkeleton() {
  return (
    <div
      className="mx-auto w-full max-w-[1180px] pb-10"
      role="status"
      aria-label="Loading public profile"
    >
      <div className="animate-pulse space-y-4" aria-hidden="true">
        <div className="h-36 rounded-xl border border-border bg-light-surface" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-24 rounded-xl border border-border bg-light-surface"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="flex flex-col gap-4 xl:col-span-8">
            <div className="h-40 rounded-xl border border-border bg-light-surface" />
            <div className="h-28 rounded-xl border border-border bg-light-surface" />
            <div className="h-56 rounded-xl border border-border bg-light-surface" />
          </div>
          <div className="flex flex-col gap-4 xl:col-span-4">
            <div className="h-64 rounded-xl border border-border bg-light-surface" />
            <div className="h-44 rounded-xl border border-border bg-light-surface" />
          </div>
        </div>
      </div>
      <span className="sr-only">Loading profile…</span>
    </div>
  );
}

function PublicProfileMessageCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-[1180px] pb-10">
      <div className="dp-card border-dashed p-10 text-center">
        <span
          className="material-symbols-outlined text-[30px] text-secondary-text"
          aria-hidden="true"
        >
          person_off
        </span>
        <p className="mt-2 text-[15px] font-semibold text-primary-text">
          {title}
        </p>
        <p className="mx-auto mt-1 max-w-md text-[12px] text-[var(--dp-text-secondary)]">
          {description}
        </p>
        {children && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {children}
          </div>
        )}
      </div>
    </div>
  );
}

function ProjectPreviewCard({ project }: { project: ProfileProject }) {
  return (
    <div className="dp-inset flex flex-col justify-between gap-3 rounded-xl p-4">
      <div>
        <div className="mb-1 flex items-start justify-between gap-2">
          <h3 className="text-[13.5px] font-semibold text-primary-text">
            {project.title}
          </h3>
          <span
            className={cn(
              'shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
              project.isOpen
                ? 'border-success-border bg-success-surface text-success-text'
                : 'border-border bg-light-surface text-secondary-text',
            )}
          >
            {project.isOpen ? 'Open' : 'Closed'}
          </span>
        </div>
        <p className="line-clamp-2 text-[12px] leading-relaxed text-[var(--dp-text-secondary)]">
          {project.description || 'No description.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {project.techStack.slice(0, 3).map((technology) => (
          <span
            key={technology}
            className="rounded-full border border-border bg-light-surface px-2.5 py-0.5 text-[11px] font-medium text-primary-text"
          >
            {technology}
          </span>
        ))}
        <span className="ml-auto text-[11.5px] text-secondary-text">
          {project.isOwner ? 'Owner' : 'Team member'}
        </span>
      </div>
    </div>
  );
}

export const PublicProfilePage: React.FC = () => {
  const { userId } = useParams<{ userId: string }>();
  const { user } = useAuth();
  const { pushToast } = useDevPulse();
  const rawId = userId?.trim() ?? '';
  const validId = isValidProfileUserId(rawId);

  const profileQuery = usePublicProfile(validId ? rawId : null);
  const profile = profileQuery.data ?? null;
  const loadedProfileId = profile?.id ?? null;
  const isOwnProfile =
    Boolean(user?.id) && Boolean(loadedProfileId) && user?.id === loadedProfileId;

  // Dependent queries only run after a real, non-banned profile is loaded.
  const rankQuery = useProfileRank(loadedProfileId);
  const statsQuery = usePublicProfileStats(loadedProfileId);
  const projectsQuery = useProfileProjects(loadedProfileId);

  // Other viewers only see external links when the profile owner allows it.
  // Own links always render; failed/legacy column reads fail open.
  const [publicLinksState, setPublicLinksState] = useState<{
    profileId: string | null;
    allowed: boolean | null;
    resolved: boolean;
  }>({ profileId: null, allowed: null, resolved: false });

  useEffect(() => {
    if (!loadedProfileId || isOwnProfile) {
      setPublicLinksState({
        profileId: loadedProfileId,
        allowed: isOwnProfile ? true : null,
        resolved: Boolean(loadedProfileId && isOwnProfile),
      });
      return;
    }
    let cancelled = false;
    setPublicLinksState({
      profileId: loadedProfileId,
      allowed: null,
      resolved: false,
    });
    void fetchProfileShowsPublicLinks(loadedProfileId)
      .then((value) => {
        if (!cancelled) {
          setPublicLinksState({
            profileId: loadedProfileId,
            allowed: value,
            resolved: true,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPublicLinksState({
            profileId: loadedProfileId,
            allowed: null,
            resolved: true,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loadedProfileId, isOwnProfile]);

  const links = useMemo(
    () => (profile ? buildPublicLinks(profile) : []),
    [profile],
  );
  const publicLinksChecked =
    publicLinksState.profileId === loadedProfileId && publicLinksState.resolved;
  const linksHiddenForViewer =
    !isOwnProfile &&
    Boolean(loadedProfileId) &&
    publicLinksChecked &&
    publicLinksState.allowed === false;
  const linksPendingForViewer =
    !isOwnProfile && Boolean(loadedProfileId) && !publicLinksChecked;
  const featuredProjects = useMemo(
    () => (projectsQuery.data ?? []).slice(0, 4),
    [projectsQuery.data],
  );

  const handleCopyProfileLink = async () => {
    if (!profile || typeof window === 'undefined') return;
    const url = `${window.location.origin}/profile/${profile.id}`;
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

  if (!validId) {
    return (
      <PublicProfileMessageCard
        title="Profile not found"
        description="Invalid or unavailable profile link."
      >
        <Link
          to="/dashboard"
          className="dp-btn-primary inline-flex h-9 items-center gap-1.5 px-4 text-[13px] font-semibold"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Dashboard
        </Link>
      </PublicProfileMessageCard>
    );
  }

  if (profileQuery.isPending) {
    return <PublicProfileSkeleton />;
  }

  if (profileQuery.isError) {
    return (
      <PublicProfileMessageCard
        title="We couldn't load this profile"
        description="Check your connection."
      >
        <button
          type="button"
          onClick={() => void profileQuery.refetch()}
          className="dp-btn-primary inline-flex h-9 items-center px-4 text-[13px] font-semibold"
        >
          Retry
        </button>
        <Link
          to="/dashboard"
          className="dp-inset inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-[var(--dp-text)]"
        >
          Back to Dashboard
        </Link>
      </PublicProfileMessageCard>
    );
  }

  if (!profile) {
    return (
      <PublicProfileMessageCard
        title="Profile not found"
        description="This profile is unavailable."
      >
        <Link
          to="/dashboard"
          className="dp-btn-primary inline-flex h-9 items-center gap-1.5 px-4 text-[13px] font-semibold"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Dashboard
        </Link>
      </PublicProfileMessageCard>
    );
  }

  const totalXp = profile.total_xp;
  const rankTitle = getRankTitleForXp(totalXp);
  const roleLabel = roleLabelFor(profile.role);
  const stats = statsQuery.data ?? null;
  const lastActiveLabel = formatActiveDate(profile.last_active_date);
  const lastActiveShort = formatShortDate(profile.last_active_date);
  const safeSkills = profile.skills.filter((skill) => skill.trim().length > 0);
  const hasStatsError = statsQuery.isError;
  const hasRankError = rankQuery.isError;
  // Only public-safe criteria are evaluated here; saved-resume state stays
  // private and never leaks through the public achievements strip.
  const publicAchievements = ACHIEVEMENTS.filter((achievement) =>
    isAchievementUnlocked(achievement, {
      totalXp,
      streakDays: profile.current_streak,
      hasProfileSetup:
        profile.full_name.trim().length >= 2 &&
        (profile.username ?? '').trim().replace(/^@/, '').length >= 2 &&
        (profile.city ?? '').trim().length >= 2 &&
        profile.bio.trim().length >= 20 &&
        safeSkills.length > 0,
      hasSavedResume: false,
    }),
  );

  const rankHelper = rankQuery.isPending
    ? 'Loading rank…'
    : rankQuery.isError
      ? 'Rank unavailable'
      : typeof rankQuery.data === 'number'
        ? `Rank #${rankQuery.data} on the leaderboard`
        : 'Not ranked yet';

  const statCards = [
    {
      label: 'Total XP',
      value: totalXp.toLocaleString(),
      helper: rankHelper,
    },
    {
      label: 'Current Streak',
      value: `${profile.current_streak}d`,
      helper: lastActiveShort
        ? `Last active ${lastActiveShort}`
        : 'No activity logged yet',
    },
    {
      label: 'Challenges Solved',
      value: statsQuery.isPending || hasStatsError || !stats
        ? '—'
        : stats.challengesSolved.toLocaleString(),
      helper: statsQuery.isPending
        ? 'Loading challenge stats…'
        : hasStatsError
          ? 'Stats unavailable'
          : 'Challenges passed',
    },
    {
      label: 'Team Projects',
      value: statsQuery.isPending || hasStatsError || !stats
        ? '—'
        : stats.totalProjects.toLocaleString(),
      helper: statsQuery.isPending
        ? 'Loading project stats…'
        : hasStatsError || !stats
          ? 'Stats unavailable'
          : `${stats.ownedProjects} owned · ${stats.joinedProjects} joined`,
    },
  ];

  const detailRows: Array<{ label: string; value: string }> = [
    { label: 'Role', value: roleLabel },
  ];
  if (profile.username) {
    detailRows.push({ label: 'Username', value: profile.username });
  }
  if (profile.domain) {
    detailRows.push({ label: 'Domain', value: profile.domain });
  }
  if (profile.batch_code) {
    detailRows.push({ label: 'Batch', value: profile.batch_code });
  }
  if (profile.city) {
    detailRows.push({ label: 'City', value: profile.city });
  }
  detailRows.push({
    label: 'Member since',
    value: formatMemberSince(profile.created_at),
  });
  detailRows.push({
    label: 'Last active',
    value: lastActiveLabel ?? '—',
  });

  return (
    <div className="mx-auto w-full max-w-[1180px] pb-10">
      {/* Public profile header */}
      <section className="dp-card dp-stagger mb-4 p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex shrink-0 flex-col items-center gap-1.5">
              <UserAvatar
                avatarUrl={profile.avatar_url}
                name={profile.full_name}
                size="xl"
                alt={`${profile.full_name} avatar`}
              />
              <span className="text-[11px] font-medium text-secondary-text">
                Public profile
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                <h1 className="text-[22px] font-semibold leading-tight tracking-tight text-primary-text">
                  {profile.full_name}
                </h1>
                <span className="dp-inset inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--dp-text)]">
                  {roleLabel}
                </span>
              </div>
              <p className="mt-0.5 text-[13.5px] text-secondary-text">
                {profile.username ? `${profile.username} · ` : ''}
                {rankTitle}
              </p>
              {profile.bio && (
                <p className="mt-1.5 max-w-2xl whitespace-pre-line text-[12.5px] leading-relaxed text-secondary-text">
                  {profile.bio}
                </p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-secondary-text">
                {profile.city && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {profile.city}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <span className="font-semibold tabular-nums text-primary-text">
                    {totalXp.toLocaleString()} XP
                  </span>
                  &middot; {rankTitle}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isOwnProfile && (
              <Link
                to="/profile"
                className="dp-btn-primary inline-flex h-9 items-center justify-center gap-1.5 px-3.5 text-[13px] font-semibold"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit your profile
              </Link>
            )}
            <button
              type="button"
              onClick={() => void handleCopyProfileLink()}
              className="dp-inset inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold text-[var(--dp-text)] transition-colors duration-150 active:scale-[0.985]"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy Profile Link
            </button>
          </div>
        </div>
      </section>

      {/* Stat cards */}
      <div className="dp-stagger mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statCards.map((stat, index) => (
          <div
            key={stat.label}
            className="dp-card dp-card-interactive p-4"
            style={{ animationDelay: `${(index + 1) * 35}ms` }}
          >
            <span className="text-[12.5px] font-medium text-secondary-text">
              {stat.label}
            </span>
            <p className="mt-1 text-[22px] font-semibold leading-none tracking-tight tabular-nums text-primary-text">
              {stat.value}
            </p>
            <span className="mt-1.5 block text-[12px] leading-relaxed text-secondary-text">
              {stat.helper}
            </span>
          </div>
        ))}
      </div>

      {(hasStatsError || hasRankError) && (
        <div className="dp-inset mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border-dashed px-4 py-3">
          <span className="text-[12px] text-[var(--dp-text-secondary)]">
            Some stats couldn&apos;t load.
          </span>
          <button
            type="button"
            onClick={() => {
              if (hasRankError) void rankQuery.refetch();
              if (hasStatsError) void statsQuery.refetch();
            }}
            className="dp-btn-dark inline-flex h-8 items-center px-3.5 text-[12px] font-semibold"
          >
            Retry stats
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <div className="flex flex-col gap-4 xl:col-span-8">
          {/* About */}
          <section className="dp-card dp-card-interactive p-5">
            <div className="flex flex-col gap-2">
              <h2 className="text-[15px] font-semibold text-[var(--dp-text)]">
                About
              </h2>
              {profile.bio ? (
                <p className="whitespace-pre-line text-[13px] leading-relaxed text-[var(--dp-text-secondary)]">
                  {profile.bio}
                </p>
              ) : (
                <p className="text-[12px] text-[var(--dp-text-secondary)]">
                  No bio yet.
                </p>
              )}
            </div>
          </section>

          {/* Skills */}
          <section className="dp-card dp-card-interactive p-5">
            <div className="flex flex-col gap-4">
              <h2 className="text-[15px] font-semibold text-[var(--dp-text)]">
                Skills &amp; Stack
              </h2>
              {safeSkills.length === 0 ? (
                <p className="text-[12px] text-[var(--dp-text-secondary)]">
                  No skills yet.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {safeSkills.map((skill) => (
                    <span
                      key={skill}
                      className="dp-inset rounded-full px-3 py-1 text-[12.5px] font-medium text-[var(--dp-text)]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Achievements (unlocked only) */}
          <section className="dp-card dp-card-interactive p-5">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold text-[var(--dp-text)]">
                  Achievements
                </h2>
                <span className="dp-pill-xp inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums">
                  {publicAchievements.length} unlocked
                </span>
              </div>

              {publicAchievements.length === 0 ? (
                <p className="text-[12px] text-[var(--dp-text-secondary)]">
                  No achievements unlocked yet.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                  {publicAchievements.map((achievement) => (
                    <UnlockedAchievementBadge
                      key={achievement.id}
                      achievement={achievement}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Featured projects preview (counts come from the aggregate RPC) */}
          <section className="dp-card dp-card-interactive p-5">
            <div className="flex flex-col gap-3">
              <h2 className="text-[15px] font-semibold text-[var(--dp-text)]">
                Featured Projects
              </h2>

              {projectsQuery.isPending && (
                <div
                  className="grid grid-cols-1 gap-3 md:grid-cols-2"
                  aria-hidden="true"
                >
                  {[0, 1].map((index) => (
                    <div
                      key={index}
                      className="h-32 animate-pulse rounded-xl border border-border bg-light-surface-subtle"
                    />
                  ))}
                </div>
              )}

              {!projectsQuery.isPending && projectsQuery.isError && (
                <div className="dp-inset rounded-xl border-dashed p-4 text-center">
                  <p className="text-[12px] text-[var(--dp-text-secondary)]">
                    Couldn&apos;t load projects.
                  </p>
                  <button
                    type="button"
                    onClick={() => void projectsQuery.refetch()}
                    className="dp-btn-dark mt-2 inline-flex h-8 items-center px-3.5 text-[12px] font-semibold"
                  >
                    Retry
                  </button>
                </div>
              )}

              {!projectsQuery.isPending &&
                !projectsQuery.isError &&
                featuredProjects.length === 0 && (
                  <div className="dp-inset rounded-xl border-dashed p-4 text-center">
                    <p className="text-[12px] text-[var(--dp-text-secondary)]">
                      No projects yet.
                    </p>
                  </div>
                )}

              {!projectsQuery.isPending &&
                !projectsQuery.isError &&
                featuredProjects.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {featuredProjects.map((project) => (
                      <ProjectPreviewCard key={project.id} project={project} />
                    ))}
                  </div>
                )}
            </div>
          </section>
        </div>

        {/* Right column: public details and safe external links */}
        <aside className="flex flex-col gap-4 xl:col-span-4">
          <section className="dp-card dp-card-interactive p-5">
            <h2 className="text-[15px] font-semibold text-[var(--dp-text)]">
              Profile Details
            </h2>
            <dl className="mt-3 flex flex-col gap-2.5">
              {detailRows.map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between gap-3"
                >
                  <dt className="text-[12.5px] font-medium text-secondary-text">
                    {row.label}
                  </dt>
                  <dd className="max-w-[62%] truncate text-right text-[12.5px] text-primary-text">
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="dp-card dp-card-interactive p-5">
            <h2 className="text-[15px] font-semibold text-[var(--dp-text)]">
              Developer Links
            </h2>
            {linksHiddenForViewer ? (
              <p className={cn(helperClass, 'mt-2')}>
                Links are hidden by this developer&apos;s privacy settings.
              </p>
            ) : linksPendingForViewer ? (
              <p className={cn(helperClass, 'mt-2')}>Loading links…</p>
            ) : links.length === 0 ? (
              <p className={cn(helperClass, 'mt-2')}>
                No public links yet.
              </p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {links.map((link) => {
                  const Icon = link.icon;
                  return (
                    <li key={link.label}>
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="dp-inset group flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-colors duration-150 hover:border-[var(--dp-accent-border)]"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Icon
                            className="h-3.5 w-3.5 shrink-0 text-secondary-text"
                            aria-hidden="true"
                          />
                          <span className="min-w-0">
                            <span className="block text-[12.5px] font-semibold text-primary-text">
                              {link.label}
                            </span>
                            <span className="block truncate text-[11.5px] text-secondary-text">
                              {linkDisplayText(link.href)}
                            </span>
                          </span>
                        </span>
                        <ExternalLink
                          className="h-3.5 w-3.5 shrink-0 text-secondary-text transition-colors group-hover:text-primary-text"
                          aria-hidden="true"
                        />
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
};
