import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Briefcase,
  Check,
  Code2,
  Copy,
  FileText,
  Link2,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { useAuth } from '@/features/auth/context/AuthContext';
import type { UserProfile } from '@/features/auth/types';
import {
  fetchSavedProfileResume,
  saveProfileResume,
} from '@/features/job-map/lib/supabase-client';
import { AvatarVaultModal } from '@/features/settings/components/AvatarVaultModal';
import {
  GlidingSegmentedControl,
  InteractiveBentoCard,
  SmoothAccordionRow,
} from '@/features/settings/components/InteractivePrimitives';
import { UserAvatar } from '@/features/settings/components/UserAvatar';
import { VoxelAvatar } from '@/features/settings/components/VoxelAvatar';
import { useUserSettings } from '@/features/settings/context/SettingsContext';
import { deleteSavedResumeEverywhere } from '@/features/settings/lib/settings-service';
import {
  getNextAvatarUnlock,
  getRankTitleForXp,
  getVaultProgress,
  isAvatarUnlocked,
  parseVoxelAvatar,
  VOXEL_AVATARS,
} from '@/features/settings/lib/voxel-avatars';
import {
  HOME_CITY_SUGGESTIONS,
  SKILL_SUGGESTIONS,
  type QuickMailTone,
} from '@/features/settings/types';
import { cn } from '@/utils/cn';
import type { ActivityLogEntry, ProfileProject } from '../api/profile.api';
import {
  useProfileActivity,
  useProfileProjects,
  useProfileRank,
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
const BIO_LIMIT = 160;

const fieldInputClass =
  'h-10 w-full rounded-xl border border-border bg-light-surface px-3.5 text-[13.5px] text-primary-text placeholder:text-secondary-text outline-none transition-colors duration-150 focus:border-primary-text';

const fieldLabelClass = 'mb-1.5 block text-[13.5px] font-semibold text-primary-text';
const helperClass = 'mt-1 text-[12.5px] leading-relaxed text-secondary-text';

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
  if (count <= 0) return 'border border-border bg-light-surface';
  if (count === 1) return 'bg-primary-text/20';
  if (count <= 3) return 'bg-primary-text/45';
  return 'bg-primary-text/75';
}

function completionItems(
  profile: UserProfile,
  formPortfolioUrl: string,
): Array<{ label: string; done: boolean }> {
  return [
    { label: 'Full name', done: profile.full_name.trim().length >= 2 },
    { label: 'Profile avatar', done: Boolean(profile.avatar_url?.trim()) },
    { label: 'Short bio', done: profile.bio.trim().length >= 20 },
    { label: 'Home city', done: Boolean(profile.city?.trim()) },
    { label: 'At least one skill', done: profile.skills.length > 0 },
    { label: 'GitHub profile', done: Boolean(profile.github_url.trim()) },
    { label: 'LinkedIn profile', done: Boolean(profile.linkedin_url.trim()) },
    { label: 'Portfolio link', done: Boolean(formPortfolioUrl.trim()) },
  ];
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

function roleLabelFor(role: string | undefined | null): 'Student' | 'Mentor' {
  return role === 'mentor' ? 'Mentor' : 'Student';
}

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

/* ----------------------------------------------------------------------------
   Identity tab cards
---------------------------------------------------------------------------- */

function VaultCard({
  xp,
  avatarUrl,
  onOpenVault,
  index,
}: {
  xp: number;
  avatarUrl: string;
  onOpenVault: () => void;
  index: number;
}) {
  const rank = getRankTitleForXp(xp);
  const nextUnlock = getNextAvatarUnlock(xp);
  const progress = getVaultProgress(xp);
  const unlockedCount = VOXEL_AVATARS.filter((avatar) =>
    isAvatarUnlocked(avatar, xp),
  ).length;
  const equipped = parseVoxelAvatar(avatarUrl);
  const gap = nextUnlock ? Math.max(0, nextUnlock.requiredXp - xp) : 0;

  return (
    <InteractiveBentoCard index={index} className="p-5">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-secondary-text">
              Avatar Progression Vault
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="text-[15px] font-semibold text-primary-text">
                {rank}
              </h2>
              <span className="text-[22px] font-semibold leading-none tracking-tight tabular-nums text-primary-text">
                {xp.toLocaleString()} XP
              </span>
              <span className="text-[12.5px] text-secondary-text">
                {unlockedCount} / {VOXEL_AVATARS.length} avatars unlocked
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenVault}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-accent px-4 text-[13px] font-semibold text-accent-contrast transition-opacity duration-150 hover:opacity-90 active:scale-[0.985]"
          >
            View All 20 Avatars
          </button>
        </div>

        <div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-light-surface-subtle">
            <div
              className="h-full rounded-full bg-primary-text transition-[width] duration-500 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
            <p className="text-[12.5px] leading-relaxed text-secondary-text">
              {nextUnlock ? (
                <>
                  Earn{' '}
                  <span className="font-semibold tabular-nums text-primary-text">
                    {gap.toLocaleString()} more XP
                  </span>{' '}
                  in Arena &amp; Learning Hub to unlock{' '}
                  <span className="font-semibold text-primary-text">
                    {nextUnlock.rankTitle}
                  </span>
                </>
              ) : (
                'Every avatar is unlocked. Pick the one that fits you best.'
              )}
            </p>
            <span className="text-[11.5px] font-semibold tabular-nums text-secondary-text">
              {progress}% to next unlock
            </span>
          </div>
        </div>

        <div className="grid grid-cols-10 gap-1.5 sm:gap-2">
          {VOXEL_AVATARS.map((avatar) => {
            const unlocked = isAvatarUnlocked(avatar, xp);
            const isEquipped = unlocked && equipped?.id === avatar.id;
            return (
              <button
                key={avatar.id}
                type="button"
                onClick={onOpenVault}
                title={
                  unlocked
                    ? `${avatar.name} · ${avatar.rankTitle}`
                    : `${avatar.name} · unlocks at ${avatar.requiredXp.toLocaleString()} XP`
                }
                aria-label={
                  unlocked
                    ? `${avatar.name} — unlocked`
                    : `${avatar.name} — locked until ${avatar.requiredXp.toLocaleString()} XP`
                }
                className={cn(
                  'dp-avatar-tile relative aspect-square overflow-hidden rounded-lg border bg-light-surface-subtle outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40',
                  unlocked ? 'border-border' : 'border-border/70 opacity-55',
                  isEquipped && 'border-primary-text ring-1 ring-primary-text/50',
                )}
              >
                <VoxelAvatar
                  source={avatar}
                  label={`${avatar.name} preview`}
                  animate={false}
                />
                {!unlocked && (
                  <span className="absolute inset-0 flex items-center justify-center bg-light-surface/35">
                    <Lock
                      className="h-3 w-3 text-primary-text"
                      aria-hidden="true"
                    />
                  </span>
                )}
                {isEquipped && (
                  <span className="absolute right-0.5 top-0.5 flex h-3 w-3 items-center justify-center rounded-full bg-primary-text text-accent-contrast">
                    <Check className="h-2 w-2" aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </InteractiveBentoCard>
  );
}

function PersonalDetailsCard({
  roleLabel,
  index,
}: {
  roleLabel: 'Student' | 'Mentor';
  index: number;
}) {
  const {
    profileForm,
    updateProfileForm,
    loading,
  } = useUserSettings();
  const [linksOpen, setLinksOpen] = useState(false);
  const linksFilled = [
    profileForm.githubUrl,
    profileForm.linkedinUrl,
    profileForm.portfolioUrl,
  ].filter((value) => value.trim()).length;

  return (
    <InteractiveBentoCard index={index} className="p-5">
      <div className="flex flex-col gap-4">
        <div>
          <h2 className="text-[15px] font-semibold text-primary-text">
            Personal Details
          </h2>
          <p className={cn(helperClass, 'mt-0.5')}>
            How teammates and mentors see you across DevPulse. Changes save when
            you confirm from the bar below.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="profile-full-name" className={fieldLabelClass}>
              Full Name
            </label>
            <input
              id="profile-full-name"
              name="fullName"
              type="text"
              autoComplete="name"
              value={profileForm.fullName}
              onChange={(event) =>
                updateProfileForm({ fullName: event.target.value })
              }
              placeholder="Your name"
              maxLength={80}
              disabled={loading}
              className={fieldInputClass}
            />
          </div>

          <div>
            <label htmlFor="profile-username" className={fieldLabelClass}>
              Username
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[13.5px] text-secondary-text">
                @
              </span>
              <input
                id="profile-username"
                name="username"
                type="text"
                autoComplete="username"
                value={profileForm.username}
                onChange={(event) =>
                  updateProfileForm({
                    username: event.target.value
                      .replace(/\s+/g, '')
                      .replace(/^@/, ''),
                  })
                }
                placeholder="yourhandle"
                maxLength={30}
                disabled={loading}
                className={cn(fieldInputClass, 'pl-8')}
              />
            </div>
            <p className={helperClass}>Shown on your public profile.</p>
          </div>

          <div>
            <label htmlFor="profile-home-city" className={fieldLabelClass}>
              Home City
            </label>
            <input
              id="profile-home-city"
              name="city"
              type="text"
              list="profile-home-city-suggestions"
              value={profileForm.city}
              onChange={(event) =>
                updateProfileForm({ city: event.target.value })
              }
              placeholder="Kochi, Kerala"
              disabled={loading}
              className={fieldInputClass}
            />
            <datalist id="profile-home-city-suggestions">
              {HOME_CITY_SUGGESTIONS.map((city) => (
                <option key={city} value={city} />
              ))}
            </datalist>
          </div>

          <div>
            <span className={fieldLabelClass}>Role</span>
            <div className="flex h-10 items-center justify-between gap-2 rounded-xl border border-border bg-light-surface-subtle px-3.5">
              <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-primary-text">
                <Lock className="h-3.5 w-3.5 text-secondary-text" aria-hidden="true" />
                {roleLabel}
              </span>
              <span className="text-[12px] text-secondary-text">
                Read-only
              </span>
            </div>
            <p className={helperClass}>Assigned by your cohort admin.</p>
          </div>

          <div className="sm:col-span-2">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="profile-bio"
                className="text-[13.5px] font-semibold text-primary-text"
              >
                Bio
              </label>
              <span className="text-[12px] tabular-nums text-secondary-text">
                {profileForm.bio.length}/{BIO_LIMIT}
              </span>
            </div>
            <textarea
              id="profile-bio"
              name="bio"
              value={profileForm.bio}
              onChange={(event) =>
                updateProfileForm({
                  bio: event.target.value.slice(0, BIO_LIMIT),
                })
              }
              maxLength={BIO_LIMIT}
              rows={3}
              placeholder="Full-stack developer building calm, useful interfaces."
              disabled={loading}
              className="w-full resize-y rounded-xl border border-border bg-light-surface px-3.5 py-2.5 text-[13.5px] leading-relaxed text-primary-text placeholder:text-secondary-text outline-none transition-colors duration-150 focus:border-primary-text disabled:opacity-60"
            />
            <p className={helperClass}>
              A short introduction — where you are, what you build, and what you
              want to learn next.
            </p>
          </div>
        </div>

        <SmoothAccordionRow
          id="profile-developer-links"
          open={linksOpen}
          onToggle={() => setLinksOpen((prev) => !prev)}
          title="Developer Links"
          description="GitHub, LinkedIn, and Portfolio"
          summary={linksFilled > 0 ? `${linksFilled} linked` : 'None added yet'}
          actionLabel="Edit"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="profile-github" className={fieldLabelClass}>
                GitHub
              </label>
              <div className="relative">
                <Code2
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary-text"
                  aria-hidden="true"
                />
                <input
                  id="profile-github"
                  name="githubUrl"
                  type="url"
                  value={profileForm.githubUrl}
                  onChange={(event) =>
                    updateProfileForm({ githubUrl: event.target.value })
                  }
                  placeholder="github.com/yourhandle"
                  disabled={loading}
                  className={cn(fieldInputClass, 'pl-8 text-[12.5px]')}
                />
              </div>
            </div>
            <div>
              <label htmlFor="profile-linkedin" className={fieldLabelClass}>
                LinkedIn
              </label>
              <div className="relative">
                <Briefcase
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary-text"
                  aria-hidden="true"
                />
                <input
                  id="profile-linkedin"
                  name="linkedinUrl"
                  type="url"
                  value={profileForm.linkedinUrl}
                  onChange={(event) =>
                    updateProfileForm({ linkedinUrl: event.target.value })
                  }
                  placeholder="linkedin.com/in/yourhandle"
                  disabled={loading}
                  className={cn(fieldInputClass, 'pl-8 text-[12.5px]')}
                />
              </div>
            </div>
            <div>
              <label htmlFor="profile-portfolio" className={fieldLabelClass}>
                Portfolio
              </label>
              <div className="relative">
                <Link2
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary-text"
                  aria-hidden="true"
                />
                <input
                  id="profile-portfolio"
                  name="portfolioUrl"
                  type="url"
                  value={profileForm.portfolioUrl}
                  onChange={(event) =>
                    updateProfileForm({ portfolioUrl: event.target.value })
                  }
                  placeholder="yourportfolio.dev"
                  disabled={loading}
                  className={cn(fieldInputClass, 'pl-8 text-[12.5px]')}
                />
              </div>
            </div>
          </div>
          <p className={helperClass}>
            Shared publicly only when enabled in Privacy.
          </p>
        </SmoothAccordionRow>
      </div>
    </InteractiveBentoCard>
  );
}

function ProfileSaveBar() {
  const { pushToast } = useDevPulse();
  const {
    profileDirty,
    profileForm,
    saveProfileChanges,
    discardProfileChanges,
    loading,
  } = useUserSettings();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!profileDirty && !error) return null;

  const handleSave = async () => {
    if (saving) return;
    if (!profileForm.fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    setSaving(true);
    setError(null);
    const result = await saveProfileChanges();
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? 'Could not save your profile.');
      return;
    }
    pushToast(
      result.error
        ? 'Profile saved on this device — cloud sync is unavailable'
        : 'Profile saved',
    );
  };

  return (
    <div className="sticky bottom-4 z-30 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-light-surface px-4 py-3 shadow-xl">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-[13.5px] font-semibold text-primary-text">
          <span
            className="h-1.5 w-1.5 rounded-full bg-primary-text"
            aria-hidden="true"
          />
          {error ?? 'Unsaved profile changes'}
        </p>
        {error && (
          <p className="mt-0.5 text-[12px] text-danger-text" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setError(null);
            discardProfileChanges();
          }}
          disabled={loading || saving}
          className="inline-flex h-9 items-center rounded-xl px-3.5 text-[13px] font-medium text-secondary-text transition-colors duration-150 hover:bg-light-surface-subtle hover:text-primary-text active:scale-[0.985] disabled:opacity-50"
        >
          Discard
        </button>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={loading || saving}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-accent px-4 text-[13px] font-semibold text-accent-contrast transition-opacity duration-150 hover:opacity-90 active:scale-[0.985] disabled:opacity-50"
        >
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------------
   Career & Resume tab cards
---------------------------------------------------------------------------- */

interface SavedResumeState {
  text: string;
  fileName: string | null;
  source: 'profile' | 'local' | 'none';
}

const EMPTY_RESUME: SavedResumeState = {
  text: '',
  fileName: null,
  source: 'none',
};

function SavedResumeCard({ index }: { index: number }) {
  const { pushToast } = useDevPulse();
  const [resume, setResume] = useState<SavedResumeState>(EMPTY_RESUME);
  const [loadingResume, setLoadingResume] = useState(true);
  const [readingFile, setReadingFile] = useState(false);
  const [editing, setEditing] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [savingText, setSavingText] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const saved = await fetchSavedProfileResume();
      if (!active) return;
      setResume({
        text: saved.text,
        fileName: saved.fileName,
        source: saved.source,
      });
      setLoadingResume(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleFile = async (file: File | undefined) => {
    if (!file || readingFile) return;
    setReadingFile(true);
    try {
      const { extractTextFromResumeFile } = await import(
        '@/features/career-hub/lib/pdf-resume-parser'
      );
      const parsed = await extractTextFromResumeFile(file);
      if (parsed.isScannedEmpty) {
        pushToast('That PDF looks scanned — paste your resume text instead');
        return;
      }
      const saveTarget = await saveProfileResume({
        text: parsed.text,
        fileName: parsed.fileName,
      });
      setResume({
        text: parsed.text,
        fileName: parsed.fileName,
        source: saveTarget === 'profile' ? 'profile' : 'local',
      });
      setDraftText(parsed.text);
      setEditing(false);
      pushToast(
        saveTarget === 'profile'
          ? `Resume saved privately · ${parsed.fileName}`
          : `Resume saved on this device · ${parsed.fileName}`,
      );
    } catch {
      pushToast('Could not read that file. Upload a .pdf or .txt resume.');
    } finally {
      setReadingFile(false);
    }
  };

  const handleSaveText = async () => {
    const text = draftText.trim();
    if (!text || savingText) return;
    setSavingText(true);
    try {
      const saveTarget = await saveProfileResume({
        text,
        fileName: resume.fileName,
      });
      setResume((prev) => ({
        ...prev,
        text,
        source: saveTarget === 'profile' ? 'profile' : 'local',
      }));
      setEditing(false);
      pushToast('Resume text saved');
    } catch {
      pushToast('Could not save the resume text');
    } finally {
      setSavingText(false);
    }
  };

  const handleDeleteResume = async () => {
    setDeleting(true);
    const result = await deleteSavedResumeEverywhere();
    setDeleting(false);
    setConfirmingDelete(false);
    if (!result.ok) {
      pushToast(result.error ?? 'Could not delete the saved resume');
      return;
    }
    setResume(EMPTY_RESUME);
    setEditing(false);
    setPreviewOpen(false);
    pushToast('Saved resume deleted');
  };

  const wordCount = countWords(resume.text);

  return (
    <InteractiveBentoCard index={index} className="p-5">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-primary-text">
              Saved Resume
            </h2>
            <p className={cn(helperClass, 'mt-0.5')}>
              Powers Best Fit matching and the Prep Kit.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-light-surface-subtle px-2.5 py-1 text-[11px] font-semibold text-primary-text">
            <Lock className="h-3 w-3" aria-hidden="true" />
            Private
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.txt,.md"
          className="hidden"
          onChange={(event) => {
            void handleFile(event.target.files?.[0]);
            event.target.value = '';
          }}
        />

        {loadingResume ? (
          <div className="h-24 animate-pulse rounded-xl bg-light-surface-subtle" />
        ) : resume.text ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-start gap-3 rounded-xl border border-border bg-light-surface-subtle p-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-light-surface text-secondary-text">
                <FileText className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-semibold text-primary-text">
                  {resume.fileName ?? 'Saved resume text'}
                </p>
                <p className="mt-0.5 text-[12px] text-secondary-text">
                  {wordCount.toLocaleString()} words ·{' '}
                  {resume.source === 'profile'
                    ? 'Synced to your profile'
                    : 'Saved on this device'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={readingFile}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-light-surface px-3 text-[12px] font-semibold text-primary-text transition-colors duration-150 hover:bg-light-surface-subtle active:scale-[0.985] disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {readingFile ? 'Reading…' : 'Replace'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  aria-label="Delete saved resume"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-secondary-text transition-colors duration-150 hover:border-danger-border hover:bg-danger-surface hover:text-danger-text active:scale-[0.985]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {confirmingDelete && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger-border bg-danger-surface px-3.5 py-2.5">
                <p className="text-[12.5px] font-medium text-danger-text">
                  Delete the saved resume from your profile and this device?
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    disabled={deleting}
                    className="h-8 rounded-lg px-3 text-[12px] font-medium text-danger-text transition-colors duration-150 hover:bg-light-surface disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteResume()}
                    disabled={deleting}
                    className="h-8 rounded-lg bg-danger-strong px-3 text-[12px] font-semibold text-workspace transition-opacity duration-150 hover:opacity-90 active:scale-[0.985] disabled:opacity-50"
                  >
                    {deleting ? 'Deleting…' : 'Delete Resume'}
                  </button>
                </div>
              </div>
            )}

            <SmoothAccordionRow
              id="career-resume-preview"
              open={previewOpen}
              onToggle={() => setPreviewOpen((prev) => !prev)}
              title="Preview & Edit"
              description={`${wordCount.toLocaleString()} words extracted`}
              summary={editing ? 'Editing' : resume.fileName ?? 'Resume text'}
              actionLabel="Preview"
            >
              {editing ? (
                <div>
                  <label htmlFor="profile-resume-text" className="sr-only">
                    Resume text
                  </label>
                  <textarea
                    id="profile-resume-text"
                    name="resumeText"
                    value={draftText}
                    onChange={(event) => setDraftText(event.target.value)}
                    rows={7}
                    className="w-full resize-y rounded-xl border border-border bg-light-surface px-3.5 py-3 text-[12.5px] leading-relaxed text-primary-text outline-none transition-colors duration-150 focus:border-primary-text"
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSaveText()}
                      disabled={savingText || !draftText.trim()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-[12px] font-semibold text-accent-contrast transition-opacity duration-150 hover:opacity-90 active:scale-[0.985] disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      {savingText ? 'Saving…' : 'Save text'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="h-8 rounded-lg px-3 text-[12px] font-medium text-secondary-text transition-colors duration-150 hover:bg-light-surface hover:text-primary-text"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl border border-border bg-light-surface p-3 text-[12.5px] leading-relaxed text-secondary-text">
                    {resume.text}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftText(resume.text);
                      setEditing(true);
                    }}
                    className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-light-surface px-3 text-[12px] font-semibold text-primary-text transition-colors duration-150 hover:bg-light-surface-subtle active:scale-[0.985]"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit resume text
                  </button>
                </div>
              )}
            </SmoothAccordionRow>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2.5 rounded-xl border border-dashed border-border bg-light-surface-subtle px-5 py-7 text-center">
            <FileText className="h-5 w-5 text-secondary-text" aria-hidden="true" />
            <p className="text-[13.5px] font-semibold text-primary-text">
              No resume saved yet
            </p>
            <p className="max-w-sm text-[12.5px] leading-relaxed text-secondary-text">
              Upload a text-based PDF to unlock personalized Best Fit scores.
              The file stays private to your account.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={readingFile}
              className="mt-1 inline-flex h-9 items-center gap-1.5 rounded-xl bg-accent px-4 text-[13px] font-semibold text-accent-contrast transition-opacity duration-150 hover:opacity-90 active:scale-[0.985] disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {readingFile ? 'Reading…' : 'Upload PDF'}
            </button>
          </div>
        )}
      </div>
    </InteractiveBentoCard>
  );
}

function CoreTechStackCard({ index }: { index: number }) {
  const { pushToast } = useDevPulse();
  const { settings, updateSettings, syncProfileSkills } = useUserSettings();
  const [addingSkill, setAddingSkill] = useState(false);
  const [skillDraft, setSkillDraft] = useState('');

  const currentSkills = settings.career.skills;

  const applySkills = (next: string[]) => {
    updateSettings((prev) => ({
      ...prev,
      career: { ...prev.career, skills: next },
    }));
    void syncProfileSkills(next);
  };

  const addSkill = (raw: string) => {
    const skill = raw.trim();
    if (!skill) return;
    if (
      currentSkills.some((item) => item.toLowerCase() === skill.toLowerCase())
    ) {
      pushToast(`${skill} is already in your skills`);
      return;
    }
    applySkills([...currentSkills, skill]);
    setSkillDraft('');
    setAddingSkill(false);
  };

  const removeSkill = (skill: string) => {
    applySkills(currentSkills.filter((item) => item !== skill));
  };

  const suggestions = SKILL_SUGGESTIONS.filter(
    (suggestion) =>
      !currentSkills.some(
        (skill) => skill.toLowerCase() === suggestion.toLowerCase(),
      ),
  );

  return (
    <InteractiveBentoCard index={index} className="p-5">
      <div className="flex flex-col gap-4">
        <div>
          <h2 className="text-[15px] font-semibold text-primary-text">
            Core Tech Stack
          </h2>
          <p className={cn(helperClass, 'mt-0.5')}>
            Used for Best Fit before a resume is added. Synced to your profile.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentSkills.map((skill) => (
            <span
              key={skill}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-light-surface-subtle py-1 pl-3 pr-2 text-[13px] font-medium text-primary-text"
            >
              {skill}
              <button
                type="button"
                onClick={() => removeSkill(skill)}
                aria-label={`Remove ${skill}`}
                className="flex h-[18px] w-[18px] items-center justify-center rounded-full text-secondary-text transition-colors duration-150 hover:bg-danger-surface hover:text-danger-text"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}

          {addingSkill ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-light-surface px-2 py-1">
              <input
                autoFocus
                value={skillDraft}
                onChange={(event) => setSkillDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addSkill(skillDraft);
                  }
                  if (event.key === 'Escape') {
                    setAddingSkill(false);
                    setSkillDraft('');
                  }
                }}
                placeholder="Skill name"
                aria-label="New skill"
                className="h-6 w-28 bg-transparent px-1 text-[13px] text-primary-text outline-none placeholder:text-secondary-text"
              />
              <button
                type="button"
                onClick={() => addSkill(skillDraft)}
                disabled={!skillDraft.trim()}
                className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-accent-contrast transition-opacity duration-150 hover:opacity-90 disabled:opacity-40"
                aria-label="Add skill"
              >
                <Check className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setAddingSkill(true)}
              className="inline-flex h-7 items-center gap-1 rounded-full border border-dashed border-border px-3 text-[13px] font-medium text-secondary-text transition-colors duration-150 hover:border-primary-text/30 hover:text-primary-text active:scale-[0.985]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add skill
            </button>
          )}
        </div>

        {suggestions.length > 0 && (
          <div>
            <p className="mb-1.5 text-[12.5px] font-semibold text-secondary-text">
              Suggestions
            </p>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.slice(0, 10).map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => addSkill(suggestion)}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-border bg-light-surface px-3 text-[12px] font-medium text-primary-text transition-colors duration-150 hover:bg-light-surface-subtle active:scale-[0.985]"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </InteractiveBentoCard>
  );
}

const WORK_MODE_OPTIONS = [
  { value: 'any', label: 'Any' },
  { value: 'onsite', label: 'Onsite' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'remote', label: 'Remote' },
] as const;

const REGION_OPTIONS = [
  { value: 'all-india', label: 'All India' },
  { value: 'south-india', label: 'South India' },
  { value: 'kerala', label: 'Kerala' },
] as const;

const TONE_OPTIONS: ReadonlyArray<{ value: QuickMailTone; label: string }> = [
  { value: 'direct', label: 'Direct' },
  { value: 'warm', label: 'Warm' },
  { value: 'formal', label: 'Formal' },
];

function CareerDefaultsCard({ index }: { index: number }) {
  const { settings, updateSettings } = useUserSettings();
  const [openRow, setOpenRow] = useState<string | null>(null);

  const workModeLabel =
    WORK_MODE_OPTIONS.find(
      (option) => option.value === settings.career.defaultWorkMode,
    )?.label ?? 'Any';
  const regionLabel =
    REGION_OPTIONS.find(
      (option) => option.value === settings.career.defaultMapRegion,
    )?.label ?? 'All India';
  const toneLabel =
    TONE_OPTIONS.find(
      (option) => option.value === settings.career.quickMailTone,
    )?.label ?? 'Direct';

  const toggleRow = (id: string) =>
    setOpenRow((prev) => (prev === id ? null : id));

  return (
    <InteractiveBentoCard index={index} className="p-5">
      <div className="flex flex-col gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-primary-text">
            Job Discovery &amp; Map Defaults
          </h2>
          <p className={cn(helperClass, 'mt-0.5')}>
            How Career Hub and the India job map open for you.
          </p>
        </div>

        <div className="flex flex-col">
          <SmoothAccordionRow
            id="career-work-mode"
            open={openRow === 'work-mode'}
            onToggle={() => toggleRow('work-mode')}
            title="Default Work Mode"
            description="Pre-selected work mode on Career Hub."
            summary={`Currently ${workModeLabel}`}
            actionLabel="Change"
          >
            <GlidingSegmentedControl
              ariaLabel="Default work mode"
              options={WORK_MODE_OPTIONS}
              value={settings.career.defaultWorkMode}
              onChange={(value) =>
                updateSettings((prev) => ({
                  ...prev,
                  career: { ...prev.career, defaultWorkMode: value },
                }))
              }
              size="sm"
            />
          </SmoothAccordionRow>

          <SmoothAccordionRow
            id="career-map-region"
            open={openRow === 'map-region'}
            onToggle={() => toggleRow('map-region')}
            title="Default Map Region"
            description="Starting viewport for the job map."
            summary={`Currently ${regionLabel}`}
            actionLabel="Change"
          >
            <GlidingSegmentedControl
              ariaLabel="Default map region"
              options={REGION_OPTIONS}
              value={settings.career.defaultMapRegion}
              onChange={(value) =>
                updateSettings((prev) => ({
                  ...prev,
                  career: { ...prev.career, defaultMapRegion: value },
                }))
              }
              size="sm"
            />
          </SmoothAccordionRow>

          <SmoothAccordionRow
            id="career-radius"
            open={openRow === 'radius'}
            onToggle={() => toggleRow('radius')}
            title="Opt-in Radius Filter"
            description="Distance filtering stays off until you choose it."
            summary={
              settings.career.radiusEnabledByDefault
                ? `On · ${settings.career.defaultRadiusKm} km`
                : 'Off until you opt in'
            }
            actionLabel="Change"
          >
            <div className="rounded-xl border border-border bg-light-surface p-3.5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-primary-text">
                    Enable radius filter by default
                  </p>
                  <p className={helperClass}>
                    Off keeps every hub visible until you opt in to distance
                    filtering.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  id="profile-radius-enabled"
                  aria-checked={settings.career.radiusEnabledByDefault}
                  aria-label="Enable radius filter by default"
                  onClick={() =>
                    updateSettings((prev) => ({
                      ...prev,
                      career: {
                        ...prev.career,
                        radiusEnabledByDefault:
                          !prev.career.radiusEnabledByDefault,
                      },
                    }))
                  }
                  className={cn(
                    'relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200',
                    settings.career.radiusEnabledByDefault
                      ? 'border-accent bg-accent'
                      : 'border-border bg-light-surface-subtle',
                  )}
                >
                  <span
                    className={cn(
                      'dp-switch-thumb inline-block h-[18px] w-[18px] rounded-full shadow-sm',
                      settings.career.radiusEnabledByDefault
                        ? 'translate-x-[22px] bg-accent-contrast'
                        : 'translate-x-[3px] bg-secondary-text',
                    )}
                  />
                </button>
              </div>
              <div className="mt-3">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="profile-default-radius"
                    className="text-[13px] font-semibold text-primary-text"
                  >
                    Default radius
                  </label>
                  <span className="text-[12px] font-semibold tabular-nums text-secondary-text">
                    {settings.career.defaultRadiusKm} km
                  </span>
                </div>
                <input
                  id="profile-default-radius"
                  name="defaultRadiusKm"
                  type="range"
                  min={5}
                  max={100}
                  step={5}
                  value={settings.career.defaultRadiusKm}
                  disabled={!settings.career.radiusEnabledByDefault}
                  onChange={(event) =>
                    updateSettings((prev) => ({
                      ...prev,
                      career: {
                        ...prev.career,
                        defaultRadiusKm: Number(event.target.value),
                      },
                    }))
                  }
                  className="mt-2 h-2 w-full cursor-pointer accent-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-40"
                />
                <div className="mt-0.5 flex justify-between text-[11px] text-secondary-text">
                  <span>5 km</span>
                  <span>100 km</span>
                </div>
              </div>
            </div>
          </SmoothAccordionRow>

          <SmoothAccordionRow
            id="career-quick-mail"
            open={openRow === 'quick-mail'}
            onToggle={() => toggleRow('quick-mail')}
            title="Quick Mail Tone"
            description="Default voice for recruiter outreach drafts."
            summary={`Currently ${toneLabel}`}
            actionLabel="Change"
          >
            <GlidingSegmentedControl
              ariaLabel="Default Quick Mail tone"
              options={TONE_OPTIONS}
              value={settings.career.quickMailTone}
              onChange={(value) =>
                updateSettings((prev) => ({
                  ...prev,
                  career: { ...prev.career, quickMailTone: value },
                }))
              }
              size="sm"
            />
          </SmoothAccordionRow>
        </div>
      </div>
    </InteractiveBentoCard>
  );
}

/* ----------------------------------------------------------------------------
   Profile page
---------------------------------------------------------------------------- */

export const ProfileView: React.FC = () => {
  const { setRoute, setCommunityTab, pushToast } = useDevPulse();
  const { user, profile, profileLoading, refreshProfile } = useAuth();
  const {
    profileForm,
    updateProfileForm,
    saveProfileChanges,
  } = useUserSettings();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const activeTab: 'identity' | 'career' =
    searchParams.get('tab') === 'career' ? 'career' : 'identity';

  const [vaultOpen, setVaultOpen] = useState(false);
  const avatarSavePendingRef = useRef(false);
  const [avatarSaveTick, setAvatarSaveTick] = useState(0);

  const userId = user?.id ?? null;

  // Pull the latest XP/streak/profile fields whenever this page opens.
  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  useEffect(() => {
    if (!avatarSavePendingRef.current) return;
    avatarSavePendingRef.current = false;
    void (async () => {
      const result = await saveProfileChanges();
      if (!result.ok) {
        pushToast(result.error ?? 'Could not save your avatar.');
      }
    })();
  }, [avatarSaveTick, saveProfileChanges, pushToast]);

  const activityQuery = useProfileActivity(userId);
  const rankQuery = useProfileRank(userId);
  const projectsQuery = useProfileProjects(userId);

  const logs = useMemo(() => activityQuery.data ?? [], [activityQuery.data]);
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

  if (profileLoading && !profile) {
    return (
      <div className="mx-auto w-full max-w-[1180px] pb-10">
        <div className="animate-pulse space-y-4">
          <div className="h-36 rounded-xl border border-border bg-light-surface" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-24 rounded-xl border border-border bg-light-surface"
              />
            ))}
          </div>
          <div className="h-72 rounded-xl border border-border bg-light-surface" />
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="mx-auto w-full max-w-[1180px] pb-10">
        <div className="rounded-xl border border-dashed border-border bg-light-surface p-10 text-center">
          <p className="text-[15px] font-semibold text-primary-text">
            We couldn&apos;t load your profile
          </p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-secondary-text">
            Check your connection and try again.
          </p>
          <button
            type="button"
            onClick={() => void refreshProfile()}
            className="mt-4 inline-flex h-9 items-center rounded-xl bg-accent px-4 text-[13px] font-semibold text-accent-contrast transition-opacity duration-150 hover:opacity-90 active:scale-[0.985]"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const totalXp = Number.isFinite(profile.total_xp)
    ? Math.max(0, profile.total_xp)
    : 0;
  const email = profile.email || user?.email || '';
  const displayName =
    profileForm.fullName || profile.full_name || 'DevPulse Member';
  const username =
    profileForm.username ||
    (email.split('@')[0] ?? '').replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase() ||
    'devpulse';
  const roleLabel = roleLabelFor(profileForm.role || profile.role);
  const rankTitle = getRankTitleForXp(totalXp);
  const homeCity = profileForm.city || profile.city || '';
  const avatarUrl = profileForm.avatarUrl || profile.avatar_url || '';
  const bio = profileForm.bio || profile.bio || '';

  const ownedCount = projects.filter((project) => project.isOwner).length;
  const joinedCount = projects.length - ownedCount;
  const featuredProjects = projects.slice(0, 2);

  const completion = completionItems(profile, profileForm.portfolioUrl);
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
    .map(
      (coord, index) =>
        `${index === 0 ? 'M' : 'L'}${coord.x.toFixed(1)} ${coord.y.toFixed(1)}`,
    )
    .join(' ');
  const areaPath = `${linePath} L ${chartRight} ${chartBottom} L ${chartLeft} ${chartBottom} Z`;

  const displaySkills =
    profile.skills.length > 0 ? profile.skills : profileForm.skills;

  const handleCopyProfileLink = async () => {
    if (typeof window === 'undefined') return;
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

  const handleAvatarApply = (nextAvatarUrl: string) => {
    updateProfileForm({ avatarUrl: nextAvatarUrl });
    avatarSavePendingRef.current = true;
    setAvatarSaveTick((tick) => tick + 1);
  };

  const setActiveTab = (next: 'identity' | 'career') => {
    if (next === activeTab) return;
    navigate(next === 'career' ? '/profile?tab=career' : '/profile');
  };

  const scrollToPersonalDetails = () => {
    document
      .getElementById('personal-details')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const statCards = [
    {
      label: 'Total XP',
      value: totalXp.toLocaleString(),
      helper: rankQuery.isPending
        ? 'Loading rank…'
        : rankQuery.isError
          ? 'Rank unavailable'
          : typeof rankQuery.data === 'number'
            ? `Rank #${rankQuery.data} on the leaderboard`
            : 'Not ranked yet',
    },
    {
      label: 'Current Streak',
      value: `${profile.current_streak}d`,
      helper: profile.last_active_date
        ? `Last active ${new Date(profile.last_active_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
        : 'No activity logged yet',
    },
    {
      label: 'Challenges Solved',
      value: activityQuery.isPending ? '—' : String(challengesSolved),
      helper: 'From awarded Arena activity',
    },
    {
      label: 'Team Projects',
      value: projectsQuery.isPending ? '—' : String(projects.length),
      helper: `${ownedCount} owned · ${joinedCount} joined`,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1180px] pb-10">
      {/* Profile Header */}
      <section className="dp-stagger mb-4 rounded-xl border border-border bg-light-surface p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex shrink-0 flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={() => setVaultOpen(true)}
                aria-label="Open Avatar Vault"
                title="Open Avatar Vault"
                className="rounded-full outline-none transition-transform duration-150 hover:scale-[1.02] active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-text/40"
              >
                <UserAvatar
                  avatarUrl={avatarUrl}
                  name={displayName}
                  size="xl"
                  alt={`${displayName} avatar`}
                />
              </button>
              <span className="text-[11px] font-medium text-secondary-text">
                Avatar Vault
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                <h1 className="text-[22px] font-semibold leading-tight tracking-tight text-primary-text">
                  {displayName}
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-light-surface-subtle px-2.5 py-0.5 text-[11.5px] font-semibold text-primary-text">
                  {roleLabel}
                </span>
              </div>
              <p className="mt-0.5 text-[13.5px] text-secondary-text">
                @{username} &middot; {rankTitle}
              </p>
              {bio && (
                <p className="mt-1.5 max-w-2xl text-[12.5px] leading-relaxed text-secondary-text">
                  {bio}
                </p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-secondary-text">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {homeCity || 'Add your home city'}
                </span>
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
            <button
              type="button"
              onClick={() => void handleCopyProfileLink()}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-border bg-light-surface px-3.5 text-[13px] font-semibold text-primary-text transition-colors duration-150 hover:bg-light-surface-subtle active:scale-[0.985]"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy Profile Link
            </button>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="dp-stagger mb-4" style={{ animationDelay: '35ms' }}>
        <GlidingSegmentedControl
          ariaLabel="Profile sections"
          ariaRole="tablist"
          options={[
            { value: 'identity', label: 'Overview & Identity' },
            { value: 'career', label: 'Career & Resume' },
          ]}
          value={activeTab}
          onChange={setActiveTab}
        />
      </div>

      {activeTab === 'identity' ? (
        <div
          role="tabpanel"
          aria-label="Overview & Identity"
          className="flex flex-col gap-4"
        >
          <VaultCard
            xp={totalXp}
            avatarUrl={avatarUrl}
            onOpenVault={() => setVaultOpen(true)}
            index={0}
          />

          {/* 4 Stat Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {statCards.map((stat, index) => (
              <div
                key={stat.label}
                className="dp-stagger dp-interactive-card rounded-xl border border-border bg-light-surface p-4"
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

          {/* Split Grid */}
          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
            <div className="flex flex-col gap-4 xl:col-span-8">
              <div id="personal-details" className="scroll-mt-4">
                <PersonalDetailsCard roleLabel={roleLabel} index={1} />
              </div>

              {/* Activity Graph */}
              <InteractiveBentoCard index={2} className="p-5">
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-[15px] font-semibold text-primary-text">
                        Activity &amp; Streak Graph
                      </h2>
                      <p className={cn(helperClass, 'mt-0.5')}>
                        {activityQuery.isPending
                          ? 'Loading your activity…'
                          : activityQuery.isError
                            ? 'Activity could not be loaded right now.'
                            : `${logs.length} awarded ${logs.length === 1 ? 'activity' : 'activities'} in the last 12 weeks`}
                      </p>
                    </div>
                    <span className="inline-flex items-center rounded-full border border-border bg-light-surface-subtle px-2.5 py-1 text-[12px] font-semibold tabular-nums text-primary-text">
                      {profile.current_streak}d Current Streak
                    </span>
                  </div>

                  {activityQuery.isError && (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-light-surface-subtle p-4">
                      <span className="text-[12.5px] text-secondary-text">
                        We couldn&apos;t load your activity history.
                      </span>
                      <button
                        type="button"
                        onClick={() => void activityQuery.refetch()}
                        className="inline-flex h-8 items-center rounded-lg border border-border bg-light-surface px-3 text-[12px] font-semibold text-primary-text transition-colors duration-150 hover:bg-light-surface-subtle active:scale-[0.985]"
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  <div className="flex flex-col gap-2 rounded-xl border border-border bg-light-surface-subtle p-3.5">
                    <div
                      className="grid grid-cols-12 gap-1.5"
                      role="img"
                      aria-label="12-week activity heatmap"
                    >
                      {Array.from({ length: 12 }, (_, columnIndex) => (
                        <div
                          key={columnIndex}
                          className="flex flex-col gap-1.5"
                        >
                          {Array.from({ length: 7 }, (_, rowIndex) => {
                            const day =
                              activityDays[columnIndex * 7 + rowIndex];
                            if (!day) {
                              return (
                                <span key={rowIndex} className="h-3 rounded-sm" />
                              );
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
                      <span className="text-[12px] text-secondary-text">
                        12 weeks ago
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12px] text-secondary-text">
                          Less
                        </span>
                        <span className="h-3 w-3 rounded-sm border border-border bg-light-surface" />
                        <span className="h-3 w-3 rounded-sm bg-primary-text/20" />
                        <span className="h-3 w-3 rounded-sm bg-primary-text/45" />
                        <span className="h-3 w-3 rounded-sm bg-primary-text/75" />
                        <span className="text-[12px] text-secondary-text">
                          More
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-semibold text-primary-text">
                        Weekly XP Trend
                      </span>
                      <span className="inline-flex items-center rounded-full border border-border bg-light-surface-subtle px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-primary-text">
                        +{weeklyXp} XP this week
                      </span>
                    </div>
                    <svg
                      viewBox="0 0 560 104"
                      className="h-24 w-full"
                      role="img"
                      aria-label="Daily XP earned over the last seven days"
                    >
                      <line
                        x1="20"
                        y1="78"
                        x2="540"
                        y2="78"
                        className="stroke-border"
                        strokeWidth="1"
                      />
                      <line
                        x1="20"
                        y1="44"
                        x2="540"
                        y2="44"
                        className="stroke-border"
                        strokeWidth="1"
                        strokeDasharray="4 4"
                      />
                      {logs.length > 0 && (
                        <>
                          <path
                            d={areaPath}
                            className="fill-primary-text"
                            fillOpacity="0.08"
                          />
                          <path
                            d={linePath}
                            fill="none"
                            className="stroke-primary-text"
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
                          className={
                            coord.day.points > 0
                              ? 'fill-primary-text stroke-light-surface'
                              : 'fill-border'
                          }
                          strokeWidth={coord.day.points > 0 ? 1 : 0}
                        />
                      ))}
                      {chartCoords.map((coord) => (
                        <text
                          key={coord.day.key}
                          x={coord.x}
                          y="98"
                          textAnchor="middle"
                          className="fill-secondary-text"
                          fontSize="10"
                          fontWeight="500"
                        >
                          {coord.day.date.toLocaleDateString(undefined, {
                            weekday: 'short',
                          })}
                        </text>
                      ))}
                    </svg>
                  </div>
                </div>
              </InteractiveBentoCard>

              {/* Skills */}
              <InteractiveBentoCard index={3} className="p-5">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[15px] font-semibold text-primary-text">
                      Skills &amp; Stack
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('career')}
                      className="text-[12.5px] font-semibold text-primary-text underline underline-offset-2 transition-opacity duration-150 hover:opacity-70"
                    >
                      Edit skills
                    </button>
                  </div>
                  {displaySkills.length === 0 ? (
                    <p className="text-[12.5px] leading-relaxed text-secondary-text">
                      No skills added yet. Add the technologies you work with to
                      help teammates find you for projects.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {displaySkills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded-full border border-border bg-light-surface-subtle px-3 py-1 text-[12.5px] font-medium text-primary-text"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </InteractiveBentoCard>

              {/* Featured Projects */}
              <InteractiveBentoCard index={4} className="p-5">
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[15px] font-semibold text-primary-text">
                      Featured Projects
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setRoute('community');
                        setCommunityTab('my-projects');
                      }}
                      className="text-[12.5px] font-semibold text-secondary-text transition-colors duration-150 hover:text-primary-text"
                    >
                      View all
                    </button>
                  </div>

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
                    <div className="rounded-xl border border-dashed border-border bg-light-surface-subtle p-4 text-center">
                      <p className="text-[12.5px] text-secondary-text">
                        Couldn&apos;t load your projects.
                      </p>
                      <button
                        type="button"
                        onClick={() => void projectsQuery.refetch()}
                        className="mt-2 inline-flex h-8 items-center rounded-lg border border-border bg-light-surface px-3.5 text-[12px] font-semibold text-primary-text transition-colors duration-150 hover:bg-light-surface-subtle active:scale-[0.985]"
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  {!projectsQuery.isPending &&
                    !projectsQuery.isError &&
                    featuredProjects.length === 0 && (
                      <div className="rounded-xl border border-dashed border-border bg-light-surface-subtle p-4 text-center">
                        <p className="text-[12.5px] leading-relaxed text-secondary-text">
                          No projects yet. Pitch an idea or join a team to
                          showcase your work here.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setRoute('community');
                            setCommunityTab('opportunities');
                          }}
                          className="mt-2 inline-flex h-8 items-center rounded-lg bg-accent px-3.5 text-[12px] font-semibold text-accent-contrast transition-opacity duration-150 hover:opacity-90 active:scale-[0.985]"
                        >
                          Browse opportunities
                        </button>
                      </div>
                    )}

                  {!projectsQuery.isPending &&
                    !projectsQuery.isError &&
                    featuredProjects.length > 0 && (
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        {featuredProjects.map((project) => (
                          <button
                            key={project.id}
                            type="button"
                            onClick={() => {
                              setRoute('community');
                              setCommunityTab('my-projects');
                            }}
                            className="dp-interactive-card flex flex-col justify-between gap-3 rounded-xl border border-border bg-light-surface-subtle p-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                          >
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
                              <p className="line-clamp-2 text-[12.5px] leading-relaxed text-secondary-text">
                                {project.description}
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
                          </button>
                        ))}
                      </div>
                    )}
                </div>
              </InteractiveBentoCard>
            </div>

            {/* Right Column: Completion, Account, Recent Activity */}
            <aside className="flex flex-col gap-4 xl:col-span-4">
              <InteractiveBentoCard index={3} className="p-5">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-[15px] font-semibold text-primary-text">
                        Profile Completion
                      </h2>
                      <p className={cn(helperClass, 'mt-0.5')}>
                        Finish your profile to stand out to teams and mentors
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-border bg-light-surface-subtle px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-primary-text">
                      {completionPct}%
                    </span>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-light-surface-subtle">
                    <div
                      className="h-full rounded-full bg-primary-text transition-all duration-500 ease-out"
                      style={{ width: `${completionPct}%` }}
                    />
                  </div>

                  {missingItems.length === 0 ? (
                    <p className="rounded-xl border border-success-border bg-success-surface px-3 py-2 text-[12.5px] text-success-text">
                      Your profile is complete. Nice work!
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <p className="text-[12.5px] font-semibold text-secondary-text">
                        Still missing ({missingItems.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {missingItems.map((item) => (
                          <span
                            key={item.label}
                            className="rounded-full border border-border bg-light-surface-subtle px-2.5 py-0.5 text-[11.5px] text-secondary-text"
                          >
                            {item.label}
                          </span>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={scrollToPersonalDetails}
                        className="mt-1 inline-flex h-9 items-center justify-center rounded-xl border border-border bg-light-surface text-[13px] font-semibold text-primary-text transition-colors duration-150 hover:bg-light-surface-subtle active:scale-[0.985]"
                      >
                        Complete profile
                      </button>
                    </div>
                  )}
                </div>
              </InteractiveBentoCard>

              <InteractiveBentoCard index={4} className="p-5">
                <h2 className="text-[15px] font-semibold text-primary-text">
                  Account
                </h2>
                <dl className="mt-3 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-[12.5px] font-medium text-secondary-text">
                      Email
                    </dt>
                    <dd className="max-w-[62%] truncate text-[12.5px] text-primary-text">
                      {email || '—'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-[12.5px] font-medium text-secondary-text">
                      Role
                    </dt>
                    <dd className="text-[12.5px] font-semibold text-primary-text">
                      {roleLabel}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-[12.5px] font-medium text-secondary-text">
                      Member since
                    </dt>
                    <dd className="text-[12.5px] text-primary-text">
                      {formatMemberSince(profile.created_at)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-[12.5px] font-medium text-secondary-text">
                      Last active
                    </dt>
                    <dd className="text-[12.5px] text-primary-text">
                      {profile.last_active_date
                        ? new Date(profile.last_active_date).toLocaleDateString(
                            undefined,
                            {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            },
                          )
                        : '—'}
                    </dd>
                  </div>
                </dl>
              </InteractiveBentoCard>

              <InteractiveBentoCard index={5} className="p-5">
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[15px] font-semibold text-primary-text">
                      Recent Activity
                    </h2>
                    {activityQuery.isSuccess && (
                      <span className="text-[12px] tabular-nums text-secondary-text">
                        {logs.length} total
                      </span>
                    )}
                  </div>
                  {activityQuery.isPending && (
                    <div className="space-y-2" aria-hidden="true">
                      {[0, 1, 2].map((index) => (
                        <div
                          key={index}
                          className="h-10 animate-pulse rounded-lg bg-light-surface-subtle"
                        />
                      ))}
                    </div>
                  )}
                  {activityQuery.isError && (
                    <p className="text-[12.5px] leading-relaxed text-secondary-text">
                      Activity history is unavailable right now.
                    </p>
                  )}
                  {activityQuery.isSuccess && logs.length === 0 && (
                    <p className="text-[12.5px] leading-relaxed text-secondary-text">
                      No activity logged yet. Solve a challenge, ask a question,
                      or share a community post to get started.
                    </p>
                  )}
                  {activityQuery.isSuccess && logs.length > 0 && (
                    <ul className="flex flex-col gap-2">
                      {logs.slice(0, 6).map((log) => (
                        <li
                          key={log.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-border bg-light-surface-subtle px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[12.5px] font-medium text-primary-text">
                              {formatActivityLabel(log.action_type)}
                            </p>
                            <p className="text-[11.5px] text-secondary-text">
                              {new Date(log.created_at).toLocaleDateString(
                                undefined,
                                { month: 'short', day: 'numeric' },
                              )}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full border border-border bg-light-surface px-2.5 py-0.5 text-[11.5px] font-semibold tabular-nums text-primary-text">
                            +{log.points} XP
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </InteractiveBentoCard>
            </aside>
          </div>
        </div>
      ) : (
        <div
          role="tabpanel"
          aria-label="Career & Resume"
          className="flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SavedResumeCard index={0} />
            <CoreTechStackCard index={1} />
          </div>
          <CareerDefaultsCard index={2} />
        </div>
      )}

      <div className="mt-4">
        <ProfileSaveBar />
      </div>

      <AvatarVaultModal
        open={vaultOpen}
        onClose={() => setVaultOpen(false)}
        avatarUrl={avatarUrl}
        xp={totalXp}
        onApply={handleAvatarApply}
      />
    </div>
  );
};
