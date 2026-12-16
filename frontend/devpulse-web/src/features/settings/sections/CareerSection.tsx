import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Check,
  ChevronDown,
  FileText,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import {
  fetchSavedProfileResume,
  saveProfileResume,
} from '@/features/job-map/lib/supabase-client';
import { cn } from '@/utils/cn';
import { useUserSettings } from '../context/SettingsContext';
import { deleteSavedResumeEverywhere } from '../lib/settings-service';
import { SKILL_SUGGESTIONS, type QuickMailTone } from '../types';
import {
  SegmentedControl,
  SettingsField,
  SettingsSectionHeading,
  SettingsToggle,
  settingsInputClass,
} from '../components/SettingsPrimitives';

interface SavedResumeState {
  text: string;
  fileName: string | null;
  source: 'profile' | 'local' | 'none';
}

const EMPTY_RESUME: SavedResumeState = { text: '', fileName: null, source: 'none' };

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

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function DefaultRow({
  id,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-light-surface-subtle/60">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={`career-panel-${id}`}
        className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-light-surface-subtle"
      >
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold text-primary-text">
            {title}
          </span>
          <span className="mt-0.5 block truncate text-[11px] text-secondary-text">
            {summary}
          </span>
        </span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-secondary-text transition-transform duration-300',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>
      <div
        id={`career-panel-${id}`}
        data-open={open}
        className="accordion-panel"
        role="region"
      >
        <div>
          <div className="px-3.5 pb-3.5">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function CareerSection() {
  const { pushToast } = useDevPulse();
  const {
    settings,
    updateSettings,
    syncProfileSkills,
  } = useUserSettings();

  const [resume, setResume] = useState<SavedResumeState>(EMPTY_RESUME);
  const [loadingResume, setLoadingResume] = useState(true);
  const [readingFile, setReadingFile] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [savingText, setSavingText] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [addingSkill, setAddingSkill] = useState(false);
  const [skillDraft, setSkillDraft] = useState('');
  const [openRow, setOpenRow] = useState<string | null>('work-mode');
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
    pushToast('Saved resume deleted');
  };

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
    if (currentSkills.some((item) => item.toLowerCase() === skill.toLowerCase())) {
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
      !currentSkills.some((skill) => skill.toLowerCase() === suggestion.toLowerCase()),
  );

  const wordCount = countWords(resume.text);

  const workModeLabel =
    WORK_MODE_OPTIONS.find((option) => option.value === settings.career.defaultWorkMode)
      ?.label ?? 'Any';
  const regionLabel =
    REGION_OPTIONS.find((option) => option.value === settings.career.defaultMapRegion)
      ?.label ?? 'All India';
  const toneLabel =
    TONE_OPTIONS.find((option) => option.value === settings.career.quickMailTone)
      ?.label ?? 'Direct';

  return (
    <div className="space-y-4">
      <SettingsSectionHeading
        title="Career"
        description="Resume, skills, and the defaults Career Hub and the job map open with."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Resume bento */}
        <section className="bento-card bento-enter">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold text-primary-text">
                Saved resume
              </h3>
              <p className="mt-0.5 text-sm text-secondary-text">
                Powers Best Fit matching and the Prep Kit.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-success-border bg-success-surface px-2.5 py-1 text-[11px] font-semibold text-success-text">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Private to you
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

          <div className="mt-4">
            {loadingResume ? (
              <div className="h-24 animate-pulse rounded-xl bg-light-surface-subtle" />
            ) : resume.text ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-start gap-3 rounded-xl border border-border bg-light-surface-subtle p-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-light-surface text-secondary-text">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-primary-text">
                      {resume.fileName ?? 'Saved resume text'}
                    </p>
                    <p className="mt-0.5 text-xs text-secondary-text">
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
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-light-surface px-3 text-xs font-semibold text-primary-text transition-colors hover:bg-light-surface-subtle disabled:opacity-50"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      {readingFile ? 'Reading…' : 'Replace'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftText(resume.text);
                        setEditing((prev) => !prev);
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-secondary-text transition-colors hover:bg-light-surface hover:text-primary-text"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(true)}
                      aria-label="Delete saved resume"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-secondary-text transition-colors hover:bg-danger-surface hover:text-danger-text"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {confirmingDelete && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger-border bg-danger-surface px-3.5 py-2.5">
                    <p className="text-xs font-medium text-danger-text">
                      Delete the saved resume from your profile and this device?
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmingDelete(false)}
                        disabled={deleting}
                        className="h-7 rounded-full px-3 text-xs font-medium text-danger-text hover:bg-light-surface disabled:opacity-50 max-sm:min-h-10"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteResume()}
                        disabled={deleting}
                        className="h-7 rounded-full bg-danger-strong px-3 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 max-sm:min-h-10"
                      >
                        {deleting ? 'Deleting…' : 'Delete'}
                      </button>
                    </div>
                  </div>
                )}

                {editing && (
                  <div>
                    <label htmlFor="settings-resume-text" className="sr-only">
                      Resume text
                    </label>
                    <textarea
                      id="settings-resume-text"
                      name="resumeText"
                      value={draftText}
                      onChange={(event) => setDraftText(event.target.value)}
                      rows={7}
                      className="w-full resize-y rounded-xl border border-border bg-light-surface px-3.5 py-3 text-sm leading-relaxed text-primary-text outline-none transition-colors focus:border-accent-border"
                    />
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSaveText()}
                        disabled={savingText || !draftText.trim()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3.5 text-xs font-semibold text-accent-contrast active:scale-[0.98] disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        {savingText ? 'Saving…' : 'Save text'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing(false)}
                        className="h-8 rounded-full px-3 text-xs font-medium text-secondary-text hover:bg-light-surface-subtle"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2.5 rounded-xl border border-dashed border-border bg-light-surface-subtle px-5 py-7 text-center">
                <FileText className="h-6 w-6 text-secondary-text" aria-hidden="true" />
                <p className="text-sm font-semibold text-primary-text">
                  No resume saved yet
                </p>
                <p className="max-w-sm text-xs leading-relaxed text-secondary-text">
                  Upload a text-based PDF to unlock personalized Best Fit scores.
                  The file stays private to your account.
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={readingFile}
                  className="mt-1 inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-semibold text-accent-contrast active:scale-[0.98] disabled:opacity-50"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  {readingFile ? 'Reading…' : 'Upload PDF'}
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Skills bento */}
        <section className="bento-card bento-enter bento-stagger-1">
          <h3 className="text-[15px] font-semibold text-primary-text">Skills</h3>
          <p className="mt-0.5 text-sm text-secondary-text">
            Used for Best Fit before a resume is added. Synced to your profile.
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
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
                  className="flex h-[18px] w-[18px] items-center justify-center rounded-full text-secondary-text transition-colors hover:bg-danger-surface hover:text-danger-text"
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
                  className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-accent-contrast disabled:opacity-40"
                  aria-label="Add skill"
                >
                  <Check className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setAddingSkill(true)}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-dashed border-border px-3 text-[13px] font-medium text-secondary-text transition-colors hover:border-accent-border hover:text-primary-text"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add skill
              </button>
            )}
          </div>

          {suggestions.length > 0 && (
            <div className="mt-4">
              <p className="mb-1.5 text-xs font-medium text-secondary-text">
                Suggestions
              </p>
              <div className="flex flex-wrap gap-1.5">
                {suggestions.slice(0, 10).map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => addSkill(suggestion)}
                    className="inline-flex h-7 items-center gap-1 rounded-full border border-border bg-light-surface px-3 text-xs font-medium text-primary-text transition-colors hover:bg-light-surface-subtle"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Four expandable defaults */}
      <section className="bento-card bento-enter bento-stagger-2">
        <h3 className="text-[15px] font-semibold text-primary-text">
          Job discovery defaults
        </h3>
        <p className="mt-0.5 text-sm text-secondary-text">
          How Career Hub and the India job map open for you.
        </p>

        <div className="mt-3 space-y-2">
          <DefaultRow
            id="work-mode"
            title="Default work mode"
            summary={`Currently ${workModeLabel}`}
            open={openRow === 'work-mode'}
            onToggle={() => setOpenRow((prev) => (prev === 'work-mode' ? null : 'work-mode'))}
          >
            <SegmentedControl
              ariaLabel="Default work mode"
              options={WORK_MODE_OPTIONS}
              value={settings.career.defaultWorkMode}
              onChange={(value) =>
                updateSettings((prev) => ({
                  ...prev,
                  career: { ...prev.career, defaultWorkMode: value },
                }))
              }
            />
          </DefaultRow>

          <DefaultRow
            id="map-region"
            title="Map region"
            summary={`Currently ${regionLabel}`}
            open={openRow === 'map-region'}
            onToggle={() => setOpenRow((prev) => (prev === 'map-region' ? null : 'map-region'))}
          >
            <SettingsField label="Region" htmlFor="settings-map-region">
              <select
                id="settings-map-region"
                name="defaultMapRegion"
                value={settings.career.defaultMapRegion}
                onChange={(event) =>
                  updateSettings((prev) => ({
                    ...prev,
                    career: {
                      ...prev.career,
                      defaultMapRegion: event.target.value as
                        | 'all-india'
                        | 'south-india'
                        | 'kerala',
                    },
                  }))
                }
                className={settingsInputClass}
              >
                {REGION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </SettingsField>
          </DefaultRow>

          <DefaultRow
            id="radius"
            title="Radius search"
            summary={
              settings.career.radiusEnabledByDefault
                ? `On · ${settings.career.defaultRadiusKm} km`
                : 'Off until you opt in'
            }
            open={openRow === 'radius'}
            onToggle={() => setOpenRow((prev) => (prev === 'radius' ? null : 'radius'))}
          >
            <div className="rounded-xl border border-border bg-light-surface px-3.5 pb-3 pt-1">
              <SettingsToggle
                id="settings-radius-enabled"
                checked={settings.career.radiusEnabledByDefault}
                label="Enable radius search by default"
                description="Off keeps every hub visible until you opt in to distance filtering."
                onChange={(checked) =>
                  updateSettings((prev) => ({
                    ...prev,
                    career: { ...prev.career, radiusEnabledByDefault: checked },
                  }))
                }
              />
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="settings-default-radius"
                    className="text-[13px] font-semibold text-primary-text"
                  >
                    Default radius
                  </label>
                  <span className="text-xs font-semibold tabular-nums text-secondary-text">
                    {settings.career.defaultRadiusKm} km
                  </span>
                </div>
                <input
                  id="settings-default-radius"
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
          </DefaultRow>

          <DefaultRow
            id="quick-mail"
            title="Quick Mail tone"
            summary={`Currently ${toneLabel}`}
            open={openRow === 'quick-mail'}
            onToggle={() => setOpenRow((prev) => (prev === 'quick-mail' ? null : 'quick-mail'))}
          >
            <SegmentedControl
              ariaLabel="Default Quick Mail tone"
              options={TONE_OPTIONS}
              value={settings.career.quickMailTone}
              onChange={(value) =>
                updateSettings((prev) => ({
                  ...prev,
                  career: { ...prev.career, quickMailTone: value },
                }))
              }
            />
          </DefaultRow>
        </div>
      </section>
    </div>
  );
}
