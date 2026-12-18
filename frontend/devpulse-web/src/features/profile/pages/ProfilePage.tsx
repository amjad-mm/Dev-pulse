import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { createPortal } from 'react-dom';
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
import {
  fetchSavedProfileResume,
  saveProfileResume,
} from '@/features/job-map/lib/supabase-client';
import {
  GlidingSegmentedControl,
  InteractiveBentoCard,
  SmoothAccordionRow,
} from '@/features/settings/components/InteractivePrimitives';
import { UserAvatar } from '@/features/settings/components/UserAvatar';
import { useUserSettings } from '@/features/settings/context/SettingsContext';
import {
  buildBotAvatar,
  getBotAvatar,
  getEquippedBotId,
  isBotUnlocked,
  type BotAvatar,
} from '@/features/settings/lib/bot-avatars';
import { deleteSavedResumeEverywhere } from '@/features/settings/lib/settings-service';
import {
  HOME_CITY_SUGGESTIONS,
  type QuickMailTone,
} from '@/features/settings/types';
import { CORE_TECH_STACKS } from '@/shared/constants/tech-stacks';
import { cn } from '@/utils/cn';
import { CardListSkeleton, PageSkeleton } from '@/shared/ui/LoadingState';
import { ResumeBuilder } from '@/features/career-hub/components/ResumeBuilder';
import type { ProfileProject } from '../api/profile.api';
import { AchievementsCard } from '../components/AchievementsCard';
import { CompanionVaultCard } from '../components/CompanionVaultCard';
import { LearningActivityCard } from '../components/LearningActivityCard';
import { WeeklyXpTrendCard } from '../components/WeeklyXpTrendCard';
import {
  useProfileActivity,
  useProfileProjects,
  useProfileRank,
} from '../hooks/useProfileData';
import { buildActivityCalendar } from '../lib/activity';

const BIO_LIMIT = 160;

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

const fieldInputClass =
  'dp-input h-10 w-full px-3.5 text-[13.5px] placeholder:text-[var(--dp-text-muted)]';

const fieldLabelClass = 'mb-1.5 block text-[13.5px] font-semibold text-[var(--dp-text)]';
const helperClass = 'mt-1 text-[11.5px] text-[var(--dp-text-muted)]';

function completionItems({
  fullName,
  username,
  city,
  bio,
  hasSkills,
  hasSavedResume,
  githubUrl,
  linkedinUrl,
  portfolioUrl,
}: {
  fullName: string;
  username: string;
  city: string;
  bio: string;
  hasSkills: boolean;
  hasSavedResume: boolean;
  githubUrl: string;
  linkedinUrl: string;
  portfolioUrl: string;
}): Array<{ label: string; done: boolean }> {
  return [
    { label: 'Full Name', done: fullName.trim().length >= 2 },
    {
      label: 'Username',
      done: username.trim().replace(/^@/, '').length >= 2,
    },
    { label: 'Home City', done: city.trim().length >= 2 },
    { label: 'Short Bio', done: bio.trim().length >= 20 },
    { label: 'Core Skills', done: hasSkills },
    { label: 'Saved Resume', done: hasSavedResume },
    {
      label: 'Developer Links',
      done: [githubUrl, linkedinUrl, portfolioUrl].some(
        (value) => value.trim().length > 0,
      ),
    },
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

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

/* ----------------------------------------------------------------------------
   Identity tab cards
---------------------------------------------------------------------------- */

type PersonalAccordionId = 'personal' | 'links' | null;

function PersonalDetailsCard({
  index,
  openRow,
  onOpenRowChange,
}: {
  index: number;
  openRow: PersonalAccordionId;
  onOpenRowChange: (row: PersonalAccordionId) => void;
}) {
  const {
    profileForm,
    updateProfileForm,
    loading,
  } = useUserSettings();
  const toggleRow = (id: Exclude<PersonalAccordionId, null>) =>
    onOpenRowChange(openRow === id ? null : id);
  const profileFilledCount = [
    profileForm.fullName.trim(),
    profileForm.username.trim(),
    profileForm.city.trim(),
    profileForm.bio.trim().length >= 20 ? profileForm.bio.trim() : '',
  ].filter(Boolean).length;
  const linksFilled = [
    profileForm.githubUrl,
    profileForm.linkedinUrl,
    profileForm.portfolioUrl,
  ].filter((value) => value.trim()).length;

  return (
    <InteractiveBentoCard index={index} className="dp-card p-5 sm:p-6">
      <div className="flex flex-col gap-4">
        <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--dp-text)]">
          Profile Details
        </h2>

        <div className="flex flex-col gap-2">
          <SmoothAccordionRow
            id="profile-personal-details"
            open={openRow === 'personal'}
            onToggle={() => toggleRow('personal')}
            title="Personal Details"
            description="Full Name, Username, Home City, Short Bio"
            summary={
              profileFilledCount > 0
                ? `${profileFilledCount} / 4 filled`
                : 'Add your details'
            }
            actionLabel="Edit"
          >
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
                  className={fieldInputClass}
                />
                <p className={helperClass}>Shown publicly.</p>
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

              <div className="sm:col-span-2">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="profile-bio"
                    className="text-[13.5px] font-semibold text-primary-text"
                  >
                    Short Bio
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
                  className="dp-input w-full resize-y px-3.5 py-2.5 text-[13.5px] leading-relaxed placeholder:text-[var(--dp-text-muted)] disabled:opacity-60"
                />
              </div>
            </div>
          </SmoothAccordionRow>

          <SmoothAccordionRow
            id="profile-developer-links"
            open={openRow === 'links'}
            onToggle={() => toggleRow('links')}
            title="Developer Links"
            description="GitHub, LinkedIn, and Portfolio"
            summary={
              linksFilled > 0 ? `${linksFilled} linked` : 'None added yet'
            }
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
              Public only when enabled in Privacy.
            </p>
          </SmoothAccordionRow>
        </div>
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
    <div className="dp-card sticky bottom-4 z-30 flex flex-wrap items-center justify-between gap-3 px-4 py-3">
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
          className="dp-btn-primary inline-flex h-9 items-center gap-1.5 px-4 text-[13px] font-semibold disabled:opacity-50"
        >
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
}

function ProfileCompletionCard({
  index,
  completionPct,
  missingItems,
  onFocusMissing,
}: {
  index: number;
  completionPct: number;
  missingItems: Array<{ label: string; done: boolean }>;
  onFocusMissing: () => void;
}) {
  return (
    <InteractiveBentoCard index={index} className="dp-card h-full p-5 sm:p-6">
      <div className="flex h-full flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--dp-text)]">
              Profile Completion
            </h2>
            <p className={cn(helperClass, 'mt-0.5')}>
              Finish your profile
            </p>
          </div>
          <span className="dp-pill-xp shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold tabular-nums">
            {completionPct}%
          </span>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--dp-card-stroke)]">
          <div
            className="dp-vault-progress h-full rounded-full"
            style={{ width: `${completionPct}%` }}
          />
        </div>

        {missingItems.length === 0 ? (
          <p className="rounded-xl border border-success-border bg-success-surface px-3 py-2 text-[12.5px] text-success-text">
            Your profile is complete. Nice work!
          </p>
        ) : (
          <div className="flex flex-1 flex-col gap-2">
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
              onClick={onFocusMissing}
              className="mt-auto inline-flex h-9 items-center justify-center rounded-xl border border-border bg-light-surface text-[13px] font-semibold text-primary-text transition-colors duration-150 hover:bg-light-surface-subtle active:scale-[0.985]"
            >
              Complete profile
            </button>
          </div>
        )}
      </div>
    </InteractiveBentoCard>
  );
}

/* ----------------------------------------------------------------------------
   Career & Resume tab cards
---------------------------------------------------------------------------- */

function ResumeBuilderModal({
  onApplied,
  onClose,
}: {
  onApplied: (next: SavedResumeState) => void;
  onClose: () => void;
}) {
  const { pushToast } = useDevPulse();
  const { user } = useAuth();
  const { profileForm } = useUserSettings();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const handleApplyResume = async (plainText: string, fileName: string) => {
    if (saving) return;
    setSaving(true);
    try {
      const saveTarget = await saveProfileResume({ text: plainText, fileName });
      const source = saveTarget === 'profile' ? 'profile' : 'local';
      onApplied({ text: plainText, fileName, source });
      pushToast(
        source === 'profile'
          ? `Resume saved privately · ${fileName}`
          : `Resume saved on this device · ${fileName}`,
      );
      onClose();
    } catch {
      pushToast('Could not save the resume. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6">
      <button
        type="button"
        aria-label="Close resume builder"
        onClick={onClose}
        tabIndex={-1}
        className="absolute inset-0 cursor-default bg-black/45 backdrop-blur-md"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-resume-builder-title"
        className="dp-card relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden"
      >
        <header className="flex items-center justify-between gap-3 border-b border-[var(--dp-inset-border)] px-5 py-4">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--dp-text-secondary)]">
              Career &amp; Resume
            </p>
            <h2
              id="profile-resume-builder-title"
              className="mt-0.5 text-[17px] font-semibold tracking-[-0.015em] text-[var(--dp-text)]"
            >
              Create Resume
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close resume builder"
            className="dp-inset flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[var(--dp-text-secondary)] transition-colors hover:text-[var(--dp-text)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>
        <div className="overflow-y-auto p-4 sm:p-5">
          <ResumeBuilder
            initialProfile={{
              name: profileForm.fullName,
              email: user?.email ?? '',
              location: profileForm.city,
              github: profileForm.githubUrl,
              linkedin: profileForm.linkedinUrl,
              portfolio: profileForm.portfolioUrl,
              skills: profileForm.skills,
            }}
            onApplyResume={(text, fileName) => {
              void handleApplyResume(text, fileName);
            }}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}

function SavedResumeCard({
  index,
  resume,
  loadingResume,
  setResume,
}: {
  index: number;
  resume: SavedResumeState;
  loadingResume: boolean;
  setResume: Dispatch<SetStateAction<SavedResumeState>>;
}) {
  const { pushToast } = useDevPulse();
  const [readingFile, setReadingFile] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const closeBuilder = useCallback(() => setBuilderOpen(false), []);
  const [editing, setEditing] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [savingText, setSavingText] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    <InteractiveBentoCard index={index} className="dp-card p-5 sm:p-6">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--dp-text)]">
              Saved Resume
            </h2>
            <p className={cn(helperClass, 'mt-0.5')}>
              Used for job matching.
            </p>
          </div>
          <span className="dp-pill-xp inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold">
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
          <div className="dp-skeleton h-24 rounded-xl" aria-hidden="true" />
        ) : resume.text ? (
          <div className="flex flex-col gap-3">
            <div className="dp-inset flex flex-wrap items-start gap-3 rounded-xl p-3.5">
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
                  onClick={() => setBuilderOpen(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-light-surface px-3 text-[12px] font-semibold text-primary-text transition-colors duration-150 hover:bg-light-surface-subtle active:scale-[0.985]"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Create Resume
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
                    className="dp-input w-full resize-y px-3.5 py-3 text-[12.5px] leading-relaxed"
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSaveText()}
                      disabled={savingText || !draftText.trim()}
                      className="dp-btn-primary inline-flex h-8 items-center gap-1.5 px-3.5 text-[12px] font-semibold disabled:opacity-50"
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
                  <div className="dp-inset max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl p-3 text-[12.5px] leading-relaxed text-[var(--dp-text-secondary)]">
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
            <p className="max-w-sm text-[12px] text-[var(--dp-text-secondary)]">
              Upload a text-based PDF or build one in the ATS Resume Builder.
              Kept private.
            </p>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={readingFile}
                className="dp-btn-primary inline-flex h-9 items-center gap-1.5 px-4 text-[13px] font-semibold disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {readingFile ? 'Reading…' : 'Upload PDF'}
              </button>
              <button
                type="button"
                onClick={() => setBuilderOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-light-surface px-4 text-[13px] font-semibold text-primary-text transition-colors duration-150 hover:bg-light-surface-subtle active:scale-[0.985]"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                Create Resume
              </button>
            </div>
          </div>
        )}

        {builderOpen && (
          <ResumeBuilderModal
            onApplied={(next) => {
              setResume(next);
              setDraftText(next.text);
              setEditing(false);
            }}
            onClose={closeBuilder}
          />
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

  const suggestions = CORE_TECH_STACKS.filter(
    (suggestion) =>
      !currentSkills.some(
        (skill) => skill.toLowerCase() === suggestion.toLowerCase(),
      ),
  );

  return (
    <InteractiveBentoCard index={index} className="dp-card p-5 sm:p-6">
      <div className="flex flex-col gap-4">
        <div>
          <h2 className="text-[15px] font-semibold text-[var(--dp-text)]">
            Core Tech Stack
          </h2>
          <p className={cn(helperClass, 'mt-0.5')}>
            Used for job matching. Synced to your profile.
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
    <InteractiveBentoCard index={index} className="dp-card p-5 sm:p-6">
      <div className="flex flex-col gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-[var(--dp-text)]">
            Job Discovery &amp; Map Defaults
          </h2>
          <p className={cn(helperClass, 'mt-0.5')}>
            Defaults for Career Hub and Job Map.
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
                  <p className={helperClass}>Off until you opt in.</p>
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
                      'dp-switch-thumb inline-block h-[18px] w-[18px] rounded-full',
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
  const { pushToast } = useDevPulse();
  const { user, profile, profileLoading, refreshProfile } = useAuth();
  const {
    settings,
    profileForm,
    updateProfileForm,
    saveProfileChanges,
  } = useUserSettings();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const activeTab: 'identity' | 'career' =
    searchParams.get('tab') === 'career' ? 'career' : 'identity';

  const [resume, setResume] = useState<SavedResumeState>(EMPTY_RESUME);
  const [loadingResume, setLoadingResume] = useState(true);
  const [personalAccordion, setPersonalAccordion] =
    useState<PersonalAccordionId>(null);
  const avatarSavePendingRef = useRef(false);
  const pendingEquipNameRef = useRef<string | null>(null);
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
        pendingEquipNameRef.current = null;
        pushToast(result.error ?? 'Could not save your companion.');
        return;
      }
      const equippedName = pendingEquipNameRef.current;
      pendingEquipNameRef.current = null;
      if (result.error) {
        pushToast('Companion saved on this device — cloud sync is unavailable');
      } else if (equippedName) {
        pushToast(`${equippedName} equipped`);
      }
    })();
  }, [avatarSaveTick, saveProfileChanges, pushToast]);

  // Lift the saved resume so Career & Resume and Profile Completion stay in
  // lockstep even while the Career tab is unmounted.
  useEffect(() => {
    let active = true;
    setLoadingResume(true);
    void (async () => {
      try {
        const saved = await fetchSavedProfileResume();
        if (!active) return;
        setResume({
          text: saved.text,
          fileName: saved.fileName,
          source: saved.source,
        });
      } catch {
        if (!active) return;
        setResume(EMPTY_RESUME);
      } finally {
        if (active) setLoadingResume(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const activityQuery = useProfileActivity(userId);
  const rankQuery = useProfileRank(userId);
  const projectsQuery = useProfileProjects(userId);

  const logs = useMemo(() => activityQuery.data ?? [], [activityQuery.data]);
  const activityCalendar = useMemo(
    () => buildActivityCalendar(logs),
    [logs],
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
        <PageSkeleton label="Loading profile" />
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
          <p className="mt-1 text-[12px] text-[var(--dp-text-secondary)]">
            Check your connection.
          </p>
          <button
            type="button"
            onClick={() => void refreshProfile()}
            className="dp-btn-primary mt-4 inline-flex h-9 items-center px-4 text-[13px] font-semibold"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const profileXp = Number.isFinite(profile.total_xp)
    ? Math.max(0, profile.total_xp)
    : 0;
  const activityXp = activityCalendar.activityXp;
  const weeklyXp = activityCalendar.weeklyXp;
  // Authoritative ledger total from the Supabase profile row — never derived
  // from activity logs so the UI cannot invent or inflate XP.
  const totalXp = profileXp;
  const streakDays = Math.max(
    Number.isFinite(profile.current_streak)
      ? Math.max(0, profile.current_streak)
      : 0,
    activityCalendar.computedStreak,
  );
  const email = profile.email || user?.email || '';
  const displayName =
    profileForm.fullName || profile.full_name || 'DevPulse Member';
  const username =
    profileForm.username ||
    (email.split('@')[0] ?? '').replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase() ||
    'devpulse';
  const homeCity = profileForm.city || profile.city || '';
  const avatarUrl = profileForm.avatarUrl || profile.avatar_url || '';
  const equippedBot = getBotAvatar(getEquippedBotId(avatarUrl, totalXp));
  const bio = profileForm.bio || profile.bio || '';

  const ownedCount = projects.filter((project) => project.isOwner).length;
  const joinedCount = projects.length - ownedCount;

  const completionSkills =
    profileForm.skills.length > 0 ? profileForm.skills : settings.career.skills;
  const hasSavedResume = resume.text.trim().length > 0;
  const completion = completionItems({
    fullName: profileForm.fullName,
    username: profileForm.username,
    city: profileForm.city,
    bio: profileForm.bio,
    hasSkills: completionSkills.length > 0,
    hasSavedResume,
    githubUrl: profileForm.githubUrl,
    linkedinUrl: profileForm.linkedinUrl,
    portfolioUrl: profileForm.portfolioUrl,
  });
  const completedCount = completion.filter((item) => item.done).length;
  const completionPct = Math.round((completedCount / completion.length) * 100);
  const missingItems = completion.filter((item) => !item.done);
  const hasProfileSetup = completion
    .filter((item) =>
      ['Full Name', 'Username', 'Home City', 'Short Bio', 'Core Skills'].includes(
        item.label,
      ),
    )
    .every((item) => item.done);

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

  const handleEquipBot = (bot: BotAvatar) => {
    if (getEquippedBotId(avatarUrl, totalXp) === bot.id) return;
    if (!isBotUnlocked(bot, totalXp)) return;
    pendingEquipNameRef.current = bot.name;
    updateProfileForm({ avatarUrl: buildBotAvatar(bot.id) });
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

  const scrollToVault = () => {
    if (activeTab !== 'identity') {
      navigate('/profile');
      window.setTimeout(() => {
        document
          .getElementById('companion-vault')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      return;
    }
    document
      .getElementById('companion-vault')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const focusMissingCompletion = () => {
    const firstMissing = missingItems[0];
    if (!firstMissing) return;
    if (
      firstMissing.label === 'Saved Resume' ||
      firstMissing.label === 'Core Skills'
    ) {
      setActiveTab('career');
      window.setTimeout(() => {
        document
          .getElementById('profile-tabs')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      return;
    }
    setPersonalAccordion(
      firstMissing.label === 'Developer Links' ? 'links' : 'personal',
    );
    window.setTimeout(scrollToPersonalDetails, 80);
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
      value: `${streakDays}d`,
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
    <div className="dp-profile mx-auto w-full max-w-[1180px] pb-10">
      {/* Profile Header */}
      <section className="dp-card dp-stagger mb-5 p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex shrink-0 flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={scrollToVault}
                aria-label="Jump to Companion Vault"
                title="Jump to Companion Vault"
                className="rounded-full outline-none transition-transform duration-150 hover:scale-[1.02] active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-text/40"
              >
                <UserAvatar
                  avatarUrl={avatarUrl}
                  name={displayName}
                  size="xl"
                  alt={`${displayName} companion avatar`}
                />
              </button>
              <span className="text-[11px] font-medium text-secondary-text">
                {equippedBot.name}
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                <h1 className="text-[22px] font-semibold leading-tight tracking-tight text-primary-text">
                  {displayName}
                </h1>
              </div>
              <p className="mt-0.5 text-[13.5px] text-secondary-text">
                {username} &middot; Lv.{equippedBot.level}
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
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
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

      {/* Tabs */}
      <div className="dp-stagger mb-5" style={{ animationDelay: '35ms' }}>
        <GlidingSegmentedControl
          ariaLabel="Profile sections"
          ariaRole="tablist"
          options={[
            { value: 'identity', label: 'Overview & Companion' },
            { value: 'career', label: 'Career & Resume' },
          ]}
          value={activeTab}
          onChange={setActiveTab}
        />
      </div>

      {activeTab === 'identity' ? (
        <div
          role="tabpanel"
          aria-label="Overview & Companion"
          className="flex flex-col gap-5"
        >
          {/* 4 Stat Cards */}
          <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            {statCards.map((stat, index) => (
              <div
                key={stat.label}
                className="dp-card dp-card-interactive dp-stagger p-4 sm:p-5"
                style={{ animationDelay: `${index * 35}ms` }}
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

          {/* Companion Status + Profile Completion */}
          <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-12">
            <div
              id="companion-vault"
              className="min-w-0 scroll-mt-4 xl:col-span-7"
            >
              <CompanionVaultCard
                xp={totalXp}
                avatarUrl={avatarUrl}
                onEquip={handleEquipBot}
                index={0}
              />
            </div>
            <div className="min-w-0 xl:col-span-5">
              <ProfileCompletionCard
                index={1}
                completionPct={completionPct}
                missingItems={missingItems}
                onFocusMissing={focusMissingCompletion}
              />
            </div>
          </div>

          {/* Learning Activity + Weekly XP Trend */}
          <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-12">
            <div className="min-w-0 xl:col-span-7">
              <LearningActivityCard
                weeks={activityCalendar.weeks}
                activityXp={activityXp}
                activeDays={activityCalendar.activeDays}
                streakDays={streakDays}
                loading={activityQuery.isPending}
                error={activityQuery.isError}
                onRetry={() => void activityQuery.refetch()}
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

          <AchievementsCard
            totalXp={totalXp}
            streakDays={streakDays}
            hasProfileSetup={hasProfileSetup}
            hasSavedResume={hasSavedResume}
            index={3}
          />

          {/* Split Grid */}
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
            <div className="min-w-0 xl:col-span-7">
              <div id="personal-details" className="scroll-mt-4">
                <PersonalDetailsCard
                  openRow={personalAccordion}
                  onOpenRowChange={setPersonalAccordion}
                  index={4}
                />
              </div>
            </div>

            {/* Right Column: Account + Recent Activity */}
            <aside className="flex min-w-0 flex-col gap-5 xl:col-span-5">
              <InteractiveBentoCard index={5} className="dp-card p-5 sm:p-6">
                <h2 className="text-[15px] font-semibold text-[var(--dp-text)]">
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
                      Companion level
                    </dt>
                    <dd className="text-[12.5px] font-semibold tabular-nums text-primary-text">
                      Lv.{equippedBot.level}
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

              <InteractiveBentoCard index={6} className="dp-card p-5 sm:p-6">
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[15px] font-semibold text-[var(--dp-text)]">
                      Recent Activity
                    </h2>
                    {activityQuery.isSuccess && (
                      <span className="text-[12px] tabular-nums text-secondary-text">
                        {logs.length} total
                      </span>
                    )}
                  </div>
                  {activityQuery.isPending && (
                    <CardListSkeleton count={3} itemClassName="h-10 rounded-xl" />
                  )}
                  {activityQuery.isError && (
                    <p className="text-[12px] text-[var(--dp-text-secondary)]">
                      Activity unavailable.
                    </p>
                  )}
                  {activityQuery.isSuccess && logs.length === 0 && (
                    <p className="text-[12px] text-[var(--dp-text-secondary)]">
                      No activity yet.
                    </p>
                  )}
                  {activityQuery.isSuccess && logs.length > 0 && (
                    <ul className="flex flex-col gap-2">
                      {logs.slice(0, 6).map((log) => (
                        <li
                          key={log.id}
                          className="dp-inset flex items-center justify-between gap-3 rounded-xl px-3 py-2"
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
                          <span className="dp-pill-xp shrink-0 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold tabular-nums">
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
          className="flex flex-col gap-5"
        >
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <SavedResumeCard
              index={0}
              resume={resume}
              loadingResume={loadingResume}
              setResume={setResume}
            />
            <CoreTechStackCard index={1} />
          </div>
          <CareerDefaultsCard index={2} />
        </div>
      )}

      <div className="mt-5">
        <ProfileSaveBar />
      </div>
    </div>
  );
};
