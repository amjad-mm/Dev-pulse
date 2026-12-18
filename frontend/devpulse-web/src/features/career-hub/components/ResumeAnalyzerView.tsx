import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  Copy,
  FileText,
  Info,
  Mail,
  Upload,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { CompanyLogo } from '@/components/ui/CompanyLogo';
import { HoverNeonAIButton } from '@/components/ui/HoverNeonAIButton';
import { usePlatformControls } from '@/features/super-admin/lib/platform-controls-public';
import {
  type HrEmailOutput,
  resetCareerAiSession,
  type ResumeAnalysisOutput,
  runDraftHrEmail,
  runResumeAnalysis,
  runTailorCV,
  type TailoredCVOutput,
  type TargetJobContext,
  useActiveAiEngine,
} from '@/shared/lib/ai-engine';
import {
  fetchSavedProfileResume,
  saveProfileResume,
} from '@/features/job-map/lib/supabase-client';
import type { QuickMailTone } from '@/features/settings/types';
import type { JobListing } from '@/shared/types/devpulse';
import {
  getPastelChipClass,
  PASTEL_PILL_CLASSES,
} from '../lib/pastel-tokens';
import { ResumeBuilder } from './ResumeBuilder';

interface ResumeAnalyzerViewProps {
  jobs: JobListing[];
  jobsLoading?: boolean;
  jobsError?: string | null;
  onRetryJobs?: () => void;
  targetRoleId: string;
  onChangeTargetRoleId: (id: string) => void;
  onToast: (message: string) => void;
  onResumeTextChange?: (text: string) => void;
  /** Career settings default for the first Quick Mail draft. */
  initialTone?: QuickMailTone;
}

type StudioMode = 'match' | 'email';

type ResumeSource = 'profile' | 'local' | 'none';

interface AttachedResumeFile {
  name: string;
  sizeBytes: number | null;
  pageCount: number | null;
}


const MIN_RESUME_CHARS_FOR_EMAIL = 20;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Returns a trimmed, syntactically valid HR email or an empty string. */
function normalizeHrEmail(value?: string | null): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed || /^(nan|null|undefined|none)$/i.test(trimmed)) return '';
  return EMAIL_PATTERN.test(trimmed) ? trimmed : '';
}

const TONE_CYCLE: ReadonlyArray<'direct' | 'concise' | 'warm'> = [
  'direct',
  'concise',
  'warm',
];

/** Settings uses "formal"; the mail API calls the same voice "concise". */
const TONE_INDEX_BY_SETTING: Record<QuickMailTone, number> = {
  direct: 0,
  formal: 1,
  warm: 2,
};

/** Collapses whitespace; the shared API client already strips provider names. */
function toCleanErrorMessage(err: unknown, fallback: string): string {
  const raw =
    err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const cleaned = raw.replace(/\s{2,}/g, ' ').trim();
  return cleaned || fallback;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function toTargetJobContext(job: JobListing | undefined): TargetJobContext | null {
  if (!job) return null;
  return {
    id: job.id,
    title: job.title,
    company: job.company,
    location: job.location,
    skills: job.skills,
    requirements: job.requirements,
    summary: job.summary,
    hrEmail: job.hrEmail,
  };
}

function buildMailtoHref(to: string, subject: string, body: string): string {
  const trimmedTo = to.trim();
  const safeAddress = trimmedTo
    ? trimmedTo
        .split('@')
        .map((part) => encodeURIComponent(part))
        .join('@')
    : '';
  const query: string[] = [];
  if (subject.trim()) query.push(`subject=${encodeURIComponent(subject)}`);
  if (body.trim()) query.push(`body=${encodeURIComponent(body)}`);
  return `mailto:${safeAddress}${query.length > 0 ? `?${query.join('&')}` : ''}`;
}

export function ResumeAnalyzerView({
  jobs,
  jobsLoading = false,
  jobsError = null,
  onRetryJobs,
  targetRoleId,
  onChangeTargetRoleId,
  onToast,
  onResumeTextChange,
  initialTone = 'direct',
}: ResumeAnalyzerViewProps) {
  const navigate = useNavigate();
  const platformControls = usePlatformControls();
  const activeEngine = useActiveAiEngine();
  const careerHubPaused = !platformControls.enable_career_hub;
  const prepKitAiPaused = !platformControls.enable_prep_kit_ai;
  const aiPaused = careerHubPaused || prepKitAiPaused;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const inputShellRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<StudioMode>('match');
  const [attachedFile, setAttachedFile] = useState<AttachedResumeFile | null>(
    null,
  );
  const [showTextEditor, setShowTextEditor] = useState(true);
  const [resumeInputMode, setResumeInputMode] = useState<'upload' | 'create'>(
    'upload',
  );
  const [readingFile, setReadingFile] = useState(false);
  const [pdfHint, setPdfHint] = useState<string | null>(null);
  const [resumeText, setResumeText] = useState('');
  const [resumeSource, setResumeSource] = useState<ResumeSource>('none');
  const [hasUnsavedResume, setHasUnsavedResume] = useState(false);
  const [savingToProfile, setSavingToProfile] = useState(false);

  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] =
    useState<ResumeAnalysisOutput | null>(null);

  const [tailoring, setTailoring] = useState(false);
  const [tailorError, setTailorError] = useState<string | null>(null);
  const [tailorNonce, setTailorNonce] = useState(0);
  const [tailoredCV, setTailoredCV] = useState<TailoredCVOutput | null>(null);
  const [copiedBullets, setCopiedBullets] = useState(false);

  const [draftingEmail, setDraftingEmail] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [toneIndex, setToneIndex] = useState(
    () => TONE_INDEX_BY_SETTING[initialTone],
  );
  const [hrEmailDraft, setHrEmailDraft] = useState<HrEmailOutput | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [toEmail, setToEmail] = useState('');

  const targetJob = useMemo(
    () => jobs.find((j) => j.id === targetRoleId) ?? jobs[0],
    [jobs, targetRoleId],
  );
  const targetContext = useMemo(
    () => toTargetJobContext(targetJob),
    [targetJob],
  );
  const targetHrEmail = useMemo(
    () => normalizeHrEmail(targetJob?.hrEmail),
    [targetJob?.hrEmail],
  );

  useEffect(() => {
    setToneIndex(TONE_INDEX_BY_SETTING[initialTone]);
  }, [initialTone]);

  // Auto-grow the textarea within the CSS min/max height bounds.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(Math.max(el.scrollHeight, 148), 290);
    el.style.height = `${nextHeight}px`;
  }, [resumeText, showTextEditor]);

  // One-time profile resume import, with a device-local fallback.
  useEffect(() => {
    let active = true;
    void (async () => {
      const saved = await fetchSavedProfileResume();
      if (!active || !saved.text.trim()) return;
      setResumeText(saved.text);
      setResumeSource(saved.source === 'profile' ? 'profile' : 'local');
      setHasUnsavedResume(false);
      if (saved.fileName) {
        setAttachedFile({
          name: saved.fileName,
          sizeBytes: null,
          pageCount: null,
        });
        setShowTextEditor(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Keep the Career Hub Best Fit in sync with the active resume text.
  useEffect(() => {
    if (!onResumeTextChange) return;
    const handle = window.setTimeout(() => {
      onResumeTextChange(resumeText);
    }, 300);
    return () => window.clearTimeout(handle);
  }, [resumeText, onResumeTextChange]);

  // Reset role-specific outputs cleanly when target job changes
  useEffect(() => {
    setAnalysisResult(null);
    setAnalysisError(null);
    setTailoredCV(null);
    setTailorError(null);
    setHrEmailDraft(null);
    setEmailError(null);
  }, [targetRoleId]);

  // Pre-fill Quick Mail's To: field from the selected Target Job's HR email
  // and reset/update it whenever the user switches Target Job.
  useEffect(() => {
    setToEmail(targetHrEmail);
  }, [targetRoleId, targetHrEmail]);

  const resetResumeOutputs = () => {
    setAnalysisResult(null);
    setAnalysisError(null);
    setTailoredCV(null);
    setTailorError(null);
    setHrEmailDraft(null);
    setEmailError(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setReadingFile(true);
    setPdfHint(null);
    resetResumeOutputs();

    try {
      const { extractTextFromResumeFile } = await import(
        '../lib/pdf-resume-parser'
      );
      const parsed = await extractTextFromResumeFile(file);
      if (parsed.isScannedEmpty) {
        setResumeText('');
        setAttachedFile(null);
        setShowTextEditor(true);
        setResumeSource('none');
        setHasUnsavedResume(false);
        setPdfHint(
          'This PDF looks like a scanned image — upload a text-based PDF or type your skills below.',
        );
        onToast('That PDF looks scanned — type or paste your resume');
        window.setTimeout(() => textareaRef.current?.focus(), 0);
      } else {
        setResumeText(parsed.text);
        setAttachedFile({
          name: parsed.fileName,
          sizeBytes: parsed.sizeBytes,
          pageCount: parsed.pageCount,
        });
        setShowTextEditor(false);
        setResumeSource('none');
        setHasUnsavedResume(true);
        onToast(`Loaded ${parsed.fileName}`);
      }
    } catch (err) {
      setAttachedFile(null);
      setShowTextEditor(true);
      setPdfHint(
        toCleanErrorMessage(
          err,
          'Could not read that file. Upload a .pdf or .txt resume.',
        ),
      );
      window.setTimeout(() => textareaRef.current?.focus(), 0);
    } finally {
      setReadingFile(false);
      e.target.value = '';
    }
  };

  const handleEditText = () => {
    setShowTextEditor(true);
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const handleRemoveResume = () => {
    setResumeText('');
    setAttachedFile(null);
    setShowTextEditor(true);
    setPdfHint(null);
    setResumeSource('none');
    setHasUnsavedResume(false);
    resetResumeOutputs();
    if (textareaRef.current) textareaRef.current.style.height = '';
  };

  const handleResumeTextChange = (value: string) => {
    setResumeText(value);
    setHasUnsavedResume(true);
  };

  const handleApplyCreatedResume = async (
    plainText: string,
    fileName: string,
  ) => {
    const text = plainText.trim();
    if (!text) {
      onToast('Add a few details to your resume first');
      return;
    }
    resetResumeOutputs();
    setPdfHint(null);
    setResumeText(text);
    setAttachedFile({ name: fileName, sizeBytes: null, pageCount: null });
    setShowTextEditor(false);
    setResumeSource('none');
    setHasUnsavedResume(true);
    setResumeInputMode('upload');
    onResumeTextChange?.(text);
    try {
      const savedTo = await saveProfileResume({ text, fileName });
      setResumeSource(savedTo === 'profile' ? 'profile' : 'local');
      setHasUnsavedResume(false);
      onToast(
        savedTo === 'profile'
          ? 'Resume saved to your profile'
          : 'Resume saved on this device',
      );
    } catch {
      onToast('Resume created — save it to your profile from the resume panel');
    }
  };

  const handleSaveToProfile = async () => {
    const text = resumeText.trim();
    if (!text || savingToProfile) return;
    setSavingToProfile(true);
    try {
      const savedTo = await saveProfileResume({
        text,
        fileName: attachedFile?.name ?? null,
      });
      setResumeSource(savedTo === 'profile' ? 'profile' : 'local');
      setHasUnsavedResume(false);
      onToast(
        savedTo === 'profile'
          ? 'Resume saved to your profile'
          : 'Resume saved on this device',
      );
    } catch {
      onToast('Could not save your resume right now');
    } finally {
      setSavingToProfile(false);
    }
  };

  const handleRunAnalysis = async () => {
    if (aiPaused) {
      onToast('Prep Kit AI is paused by a Super Admin');
      return;
    }
    if (!resumeText.trim() || !targetContext || analyzing) return;
    resetCareerAiSession();
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const result = await runResumeAnalysis(resumeText, targetContext);
      setAnalysisResult(result);
    } catch (err) {
      setAnalysisResult(null);
      setAnalysisError(
        toCleanErrorMessage(err, 'Unable to check this resume right now.'),
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleRegenerateBullets = async () => {
    if (aiPaused) {
      onToast('Prep Kit AI is paused by a Super Admin');
      return;
    }
    if (tailoring || !targetContext || !resumeText.trim()) return;
    resetCareerAiSession();
    const nextNonce = tailorNonce + 1;
    setTailorNonce(nextNonce);
    setTailoring(true);
    setTailorError(null);
    try {
      const cv = await runTailorCV(resumeText, targetContext, nextNonce);
      setTailoredCV(cv);
      onToast('Updated resume points');
    } catch (err) {
      setTailorError(
        toCleanErrorMessage(err, 'Unable to draft resume points.'),
      );
    } finally {
      setTailoring(false);
    }
  };

  const draftHrEmail = async (tone: 'direct' | 'concise' | 'warm') => {
    if (aiPaused) {
      onToast('Prep Kit AI is paused by a Super Admin');
      return;
    }
    if (!targetContext || !resumeText.trim() || draftingEmail) return;
    resetCareerAiSession();
    setDraftingEmail(true);
    setEmailError(null);
    try {
      const email = await runDraftHrEmail(resumeText, targetContext, tone);
      const realHrEmail = normalizeHrEmail(targetContext.hrEmail);
      setHrEmailDraft(realHrEmail ? { ...email, to: realHrEmail } : email);
      setToEmail((prev) => realHrEmail || prev || normalizeHrEmail(email.to));
      setMode('email');
    } catch (err) {
      setEmailError(toCleanErrorMessage(err, 'Unable to draft the mail.'));
    } finally {
      setDraftingEmail(false);
    }
  };

  const handleWriteHrEmail = async () => {
    setMode('email');
    if (aiPaused) {
      onToast('Prep Kit AI is paused by a Super Admin');
      return;
    }
    if (resumeText.trim().length < MIN_RESUME_CHARS_FOR_EMAIL) {
      onToast(
        `Paste at least ${MIN_RESUME_CHARS_FOR_EMAIL} characters of resume text to draft a mail`,
      );
      return;
    }
    await draftHrEmail(TONE_CYCLE[toneIndex]);
  };

  const handleRegenerateEmail = async () => {
    if (draftingEmail || !targetContext || !resumeText.trim()) return;
    const nextIdx = (toneIndex + 1) % TONE_CYCLE.length;
    setToneIndex(nextIdx);
    await draftHrEmail(TONE_CYCLE[nextIdx]);
  };

  const handleCopyBullets = async () => {
    if (!tailoredCV) return;
    const text = tailoredCV.bullets.map((b) => `• ${b.after}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBullets(true);
      onToast('Copied resume points');
      window.setTimeout(() => setCopiedBullets(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyEmail = async () => {
    if (!hrEmailDraft) return;
    const recipient = toEmail.trim();
    const recipientLine = recipient ? `To: ${recipient}\n` : '';
    const full = `${recipientLine}Subject: ${hrEmailDraft.subject}\n\n${hrEmailDraft.body}`;
    try {
      await navigator.clipboard.writeText(full);
      setCopiedEmail(true);
      onToast('Copied mail');
      window.setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const canRunAi = Boolean(targetContext && resumeText.trim()) && !aiPaused;
  const canWriteEmail =
    Boolean(
      targetContext &&
        resumeText.trim().length >= MIN_RESUME_CHARS_FOR_EMAIL,
    ) && !aiPaused;
  const atsScore = analysisResult?.atsScore ?? 0;
  const resumeWordCount = resumeText.trim()
    ? resumeText.trim().split(/\s+/).length
    : 0;
  const isShortResume = resumeWordCount < 15;
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset =
    circumference - (Math.min(100, Math.max(0, atsScore)) / 100) * circumference;

  const trimmedToEmail = toEmail.trim();
  // With a draft, send the full mailto; without one, still let the user open
  // their mail app as soon as a recipient is prefilled or typed.
  const mailtoHref = hrEmailDraft
    ? buildMailtoHref(
        trimmedToEmail,
        hrEmailDraft.subject,
        hrEmailDraft.body,
      )
    : trimmedToEmail
      ? buildMailtoHref(trimmedToEmail, '', '')
      : '';

  const targetJobSelector = (
    <div>
      <label
        htmlFor="target-job-select"
        className="mb-2 block text-sm font-semibold text-[var(--dp-text)]"
      >
        Target Job
      </label>
      {jobsError && jobs.length === 0 ? (
        <div
          role="alert"
          className="ch-alert-danger flex items-center justify-between gap-2 rounded-xl px-4 py-3 text-sm"
        >
          <span className="truncate">{jobsError}</span>
          {onRetryJobs && (
            <button
              type="button"
              onClick={onRetryJobs}
              className="dp-btn-primary shrink-0 cursor-pointer px-4 py-1.5 text-xs font-semibold"
            >
              Retry
            </button>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-3">
          {targetContext && (
            <CompanyLogo
              name={targetContext.company}
              logoUrl={targetJob?.logoUrl}
              websiteUrl={targetJob?.websiteUrl}
              hrEmail={targetJob?.hrEmail}
              size="sm"
            />
          )}
          <select
            id="target-job-select"
            name="targetJobId"
            value={targetJob?.id ?? targetRoleId}
            disabled={jobsLoading && jobs.length === 0}
            onChange={(e) => onChangeTargetRoleId(e.target.value)}
            className="career-select dp-input h-10 min-w-0 flex-1 px-3.5 text-sm font-medium disabled:opacity-60"
          >
            {jobs.length === 0 ? (
              <option value="">
                {jobsLoading ? 'Loading live roles...' : 'No live roles available'}
              </option>
            ) : (
              jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.company} — {j.title} ({j.location.split(',')[0]})
                </option>
              ))
            )}
          </select>
        </div>
      )}
      {targetContext && targetContext.skills.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {targetContext.skills.slice(0, 4).map((skill) => (
            <span
              key={skill}
              className={`rounded-full px-3 py-1 text-xs font-medium ${getPastelChipClass(
                skill,
              )}`}
            >
              {skill}
            </span>
          ))}
          {targetContext.skills.length > 4 && (
            <span className="dp-inset rounded-full px-2.5 py-1 text-xs font-medium text-[var(--dp-text-secondary)] tabular-nums">
              +{targetContext.skills.length - 4}
            </span>
          )}
        </div>
      )}
    </div>
  );

  const modeTabClass = (active: boolean) =>
    `rounded-full px-4 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
      active
        ? 'bg-[var(--dp-accent-deep)] text-white shadow-sm'
        : 'text-[var(--dp-text-secondary)] hover:text-[var(--dp-text)]'
    }`;

  const resumeInputTabClass = (active: boolean) =>
    `rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
      active
        ? 'bg-[var(--dp-accent-soft)] text-[var(--dp-accent)]'
        : 'text-[var(--dp-text-secondary)] hover:text-[var(--dp-text)]'
    }`;

  return (
    <div className="space-y-5">
      {aiPaused && (
        <div
          role="status"
          className="ch-alert-warning flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm leading-relaxed"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {careerHubPaused
              ? 'Career Hub is paused by a Super Admin — existing results stay readable.'
              : 'Prep Kit AI is paused by a Super Admin — existing results stay readable.'}
          </span>
        </div>
      )}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: target role + resume input, always beside the output */}
        <section className="dp-card xl:col-span-6 overflow-hidden">
          <div className="flex items-start gap-3 border-b border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-6 py-4">
            <FileText
              className="mt-1 h-4 w-4 shrink-0 text-[var(--dp-accent)]"
              aria-hidden="true"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-[var(--dp-text)]">
                  Prep Kit
                </h2>
                {resumeSource !== 'none' && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${PASTEL_PILL_CLASSES.mint}`}
                  >
                    <Check className="h-3 w-3" aria-hidden="true" />
                    {resumeSource === 'profile'
                      ? 'Saved in Profile'
                      : 'Saved on Device'}
                  </span>
                )}
                <span
                  title="Active AI engine"
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    activeEngine.isPersonal
                      ? 'dp-pill-xp'
                      : 'dp-inset text-[var(--dp-text-secondary)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${
                      activeEngine.isPersonal
                        ? 'bg-[var(--dp-accent)]'
                        : 'bg-[var(--dp-text-secondary)]'
                    }`}
                  />
                  {activeEngine.label}
                </span>
              </div>
              <p className="text-xs text-[var(--dp-text-secondary)]">
                Paste or upload once — reuse for fit checks and Quick Mail.
              </p>
            </div>
          </div>

          <div className="p-6 space-y-5">
            {targetJobSelector}

            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--dp-text)]">
                    Resume
                  </span>
                  <div
                    role="tablist"
                    aria-label="Resume input method"
                    className="inline-flex rounded-full border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] p-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      id="resume-upload-tab"
                      aria-selected={resumeInputMode === 'upload'}
                      aria-controls="resume-upload-panel"
                      onClick={() => setResumeInputMode('upload')}
                      className={resumeInputTabClass(
                        resumeInputMode === 'upload',
                      )}
                    >
                      Upload PDF
                    </button>
                    <button
                      type="button"
                      role="tab"
                      id="resume-create-tab"
                      aria-selected={resumeInputMode === 'create'}
                      aria-controls="resume-create-panel"
                      onClick={() => {
                        setPdfHint(null);
                        setResumeInputMode('create');
                      }}
                      className={resumeInputTabClass(
                        resumeInputMode === 'create',
                      )}
                    >
                      Create Resume
                    </button>
                  </div>
                </div>
                <span className="text-xs text-[var(--dp-text-secondary)]">
                  {readingFile
                    ? 'Reading PDF...'
                    : attachedFile
                      ? `${attachedFile.name}${
                          attachedFile.sizeBytes !== null
                            ? ` · ${formatFileSize(attachedFile.sizeBytes)}`
                            : ''
                        }`
                      : resumeText.trim()
                        ? `${resumeText.trim().split(/\s+/).length} words`
                        : 'No resume yet'}
                </span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.txt,.md"
                onChange={handleFileChange}
                className="hidden"
              />

              {resumeInputMode === 'create' ? (
                <div
                  role="tabpanel"
                  id="resume-create-panel"
                  aria-labelledby="resume-create-tab"
                  className="dp-inset rounded-2xl p-4 sm:p-5"
                >
                  <ResumeBuilder
                    onApplyResume={(text, fileName) => {
                      void handleApplyCreatedResume(text, fileName);
                    }}
                  />
                </div>
              ) : (
                <div
                  role="tabpanel"
                  id="resume-upload-panel"
                  aria-labelledby="resume-upload-tab"
                >
                  <div
                    ref={inputShellRef}
                    className="ai-input-shell ch-ai-input"
                onPointerMove={(e) => {
                  const el = inputShellRef.current;
                  if (!el) return;
                  const rect = el.getBoundingClientRect();
                  el.style.setProperty('--mx', `${Math.round(e.clientX - rect.left)}px`);
                  el.style.setProperty('--my', `${Math.round(e.clientY - rect.top)}px`);
                }}
              >
                <span aria-hidden="true" className="ai-glow-halo" />
                <span aria-hidden="true" className="ai-glow-border" />
                <div className="ai-input-surface">
                  {readingFile ? (
                    <div className="flex min-h-[148px] flex-1 items-center justify-center gap-2.5 px-4 py-6 text-sm font-medium text-[var(--dp-text-secondary)]">
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 rounded-full border-2 border-[var(--dp-inset-border)] border-t-[var(--dp-accent)] animate-spin"
                      />
                      <span>Reading PDF...</span>
                    </div>
                  ) : attachedFile && !showTextEditor ? (
                    <div className="flex min-h-[148px] flex-1 items-center gap-3 px-4 py-5">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--dp-accent-soft)] text-[var(--dp-accent)]">
                        <FileText className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[var(--dp-text)]">
                          {attachedFile.name}
                          {attachedFile.sizeBytes !== null && (
                            <>
                              {' '}
                              <span className="font-normal text-[var(--dp-text-secondary)]">
                                ·
                              </span>{' '}
                              {formatFileSize(attachedFile.sizeBytes)}
                            </>
                          )}{' '}
                          <span className="font-normal text-[var(--dp-text-secondary)]">·</span>{' '}
                          <span className="ch-text-success font-medium">
                            Ready
                          </span>
                        </p>
                        <p className="mt-0.5 truncate text-xs text-[var(--dp-text-secondary)]">
                          {attachedFile.pageCount !== null &&
                          attachedFile.pageCount > 0
                            ? `${attachedFile.pageCount} page${
                                attachedFile.pageCount === 1 ? '' : 's'
                              } · `
                            : ''}
                          {resumeText.trim()
                            ? `${resumeText.trim().split(/\s+/).length} words extracted`
                            : 'Saved resume'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleEditText}
                        className="inline-flex h-8 shrink-0 items-center rounded-full border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-3 text-xs font-medium text-[var(--dp-text-secondary)] transition-colors hover:border-[var(--dp-accent-border)] hover:text-[var(--dp-text)] cursor-pointer"
                      >
                        Edit text
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveResume}
                        aria-label="Remove resume"
                        title="Remove resume"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--dp-text-secondary)] transition-colors hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)] cursor-pointer"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <textarea
                      ref={textareaRef}
                      id="resume-text-input"
                      name="resumeText"
                      value={resumeText}
                      onChange={(e) => handleResumeTextChange(e.target.value)}
                      aria-label="Resume text content"
                      placeholder="Type or paste your resume — skills, projects, experience, education..."
                      spellCheck={false}
                      className="ai-input-textarea"
                    />
                  )}

                  <div className="flex items-center justify-between gap-2 border-t border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-3.5 py-2.5">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={readingFile}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-3 text-xs font-medium text-[var(--dp-text-secondary)] transition-colors hover:border-[var(--dp-accent-border)] hover:text-[var(--dp-text)] disabled:opacity-50 cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Upload .pdf / .txt</span>
                      </button>

                      {attachedFile && showTextEditor && (
                        <button
                          type="button"
                          onClick={() => setShowTextEditor(false)}
                          className="inline-flex h-8 shrink-0 items-center rounded-full px-2.5 text-xs font-medium text-[var(--dp-text-secondary)] transition-colors hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)] cursor-pointer"
                        >
                          View summary
                        </button>
                      )}

                      {hasUnsavedResume && resumeText.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={handleSaveToProfile}
                          disabled={savingToProfile}
                          className="inline-flex h-8 shrink-0 items-center rounded-full px-2.5 text-xs font-medium text-[var(--dp-text-secondary)] transition-colors hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)] disabled:opacity-50 cursor-pointer"
                        >
                          {savingToProfile ? 'Saving...' : 'Save to Profile'}
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={
                        mode === 'match' ? handleRunAnalysis : handleWriteHrEmail
                      }
                      disabled={
                        mode === 'match'
                          ? !canRunAi || analyzing
                          : !canWriteEmail || draftingEmail
                      }
                      aria-label={mode === 'match' ? 'Check Fit' : 'Draft Mail'}
                      title={mode === 'match' ? 'Check Fit' : 'Draft Mail'}
                      className="dp-btn-primary inline-flex h-10 w-10 shrink-0 items-center justify-center disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                    >
                      {(mode === 'match' ? analyzing : draftingEmail) ? (
                        <span
                          aria-hidden="true"
                          className="h-3.5 w-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin"
                        />
                      ) : (
                        <ArrowUp className="h-5 w-5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

                  {pdfHint && (
                    <p
                      role="status"
                      className="ch-alert-warning mt-2 rounded-xl px-3 py-2 text-xs"
                    >
                      {pdfHint}
                    </p>
                  )}

                  <p className="mt-2 text-xs text-[var(--dp-text-secondary)]">
                    Upload a PDF or type your skills — save once to reuse.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: tabbed output panel (moves, never dead-ends) */}
        <aside className="dp-card xl:col-span-6 overflow-hidden flex flex-col justify-between">
          <div>
            <div className="border-b border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-6 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label="Prep Kit output"
                  className="inline-flex rounded-full border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    id="resume-match-tab"
                    aria-controls="resume-match-panel"
                    aria-selected={mode === 'match'}
                    onClick={() => setMode('match')}
                    className={modeTabClass(mode === 'match')}
                  >
                    Fit Check
                  </button>
                  <button
                    type="button"
                    role="tab"
                    id="resume-email-tab"
                    aria-controls="resume-email-panel"
                    aria-selected={mode === 'email'}
                    onClick={() => setMode('email')}
                    className={modeTabClass(mode === 'email')}
                  >
                    Quick Mail
                  </button>
                </div>
                <span
                  title="Active AI engine"
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    activeEngine.isPersonal
                      ? 'dp-pill-xp'
                      : 'dp-inset text-[var(--dp-text-secondary)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${
                      activeEngine.isPersonal
                        ? 'bg-[var(--dp-accent)]'
                        : 'bg-[var(--dp-text-secondary)]'
                    }`}
                  />
                  {activeEngine.label}
                </span>
              </div>
              <p className="mt-2.5 min-w-0 truncate text-xs font-medium text-[var(--dp-text-secondary)]">
                {targetContext
                  ? `Target: ${targetContext.company} · ${targetContext.title}`
                  : 'Select a target role to begin.'}
              </p>
            </div>

            {mode === 'match' ? (
              <div
                role="tabpanel"
                id="resume-match-panel"
                aria-labelledby="resume-match-tab"
                className="p-6"
              >
                {analyzing ? (
                  <div className="space-y-4 py-4">
                    <div className="mx-auto h-32 w-32 rounded-full bg-[var(--dp-inset-bg)] animate-pulse" />
                    <div className="h-16 rounded-xl bg-[var(--dp-inset-bg)] animate-pulse" />
                    <div className="h-24 rounded-xl bg-[var(--dp-inset-bg)] animate-pulse" />
                  </div>
                ) : analysisError ? (
                  <div
                    role="alert"
                    className="ch-alert-danger rounded-xl px-6 py-10 text-center flex flex-col items-center gap-3"
                  >
                    <p className="text-base font-semibold">
                      Fit check failed
                    </p>
                    <p className="max-w-sm text-sm leading-relaxed opacity-90">
                      {analysisError}
                    </p>
                    <button
                      type="button"
                      onClick={handleRunAnalysis}
                      disabled={!canRunAi}
                      className="dp-btn-primary mt-1 inline-flex h-10 items-center px-5 text-sm font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : !analysisResult ? (
                  <div className="rounded-2xl border border-dashed border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-6 py-10 text-center flex flex-col items-center gap-2">
                    <p className="text-base font-semibold text-[var(--dp-text)]">
                      Ready to check your resume
                    </p>
                    <p className="max-w-sm text-sm text-[var(--dp-text-secondary)] leading-relaxed">
                      Paste or upload your resume on the left, then tap Check Fit.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {/* Circular ATS Match Score Ring */}
                    <div className="flex flex-col items-center pt-1 pb-2">
                      <div className="relative h-32 w-32 flex items-center justify-center">
                        <svg
                          viewBox="0 0 120 120"
                          className="h-full w-full -rotate-90"
                          aria-hidden="true"
                        >
                          <defs>
                            <linearGradient
                              id="ch-ats-ring-gradient"
                              x1="0%"
                              y1="0%"
                              x2="100%"
                              y2="100%"
                            >
                              <stop
                                offset="0%"
                                style={{ stopColor: 'var(--dp-accent-hover)' }}
                              />
                              <stop
                                offset="100%"
                                style={{ stopColor: 'var(--dp-accent)' }}
                              />
                            </linearGradient>
                          </defs>
                          <circle
                            cx="60"
                            cy="60"
                            r={radius}
                            fill="none"
                            style={{ stroke: 'var(--dp-inset-border)' }}
                            strokeWidth="10"
                          />
                          <circle
                            cx="60"
                            cy="60"
                            r={radius}
                            fill="none"
                            stroke="url(#ch-ats-ring-gradient)"
                            strokeWidth="10"
                            strokeLinecap="round"
                            strokeDasharray={circumference}
                            strokeDashoffset={strokeOffset}
                            className="transition-[stroke-dashoffset] duration-500 ease-out"
                          />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                          <span className="text-2xl font-bold text-[var(--dp-text)] tabular-nums">
                            {analysisResult.atsScore}%
                          </span>
                          <span className="text-xs font-medium text-[var(--dp-text-secondary)]">
                            ATS Match
                          </span>
                        </div>
                      </div>
                      <span
                        className={`-mt-2 rounded-full px-3 py-1 text-xs font-semibold ${PASTEL_PILL_CLASSES.mint}`}
                      >
                        {analysisResult.statusLabel}
                      </span>
                    </div>

                    {atsScore === 0 && (
                      <div
                        role="status"
                        className="ch-alert-warning space-y-1 rounded-xl px-4 py-3 text-sm leading-relaxed"
                      >
                        {isShortResume && (
                          <p>
                            Short resume detected — paste your full resume for a
                            better breakdown.
                          </p>
                        )}
                        <p>
                          0% Fit — no matching tech skills detected. Add
                          languages, frameworks, or projects.
                        </p>
                      </div>
                    )}

                    {/* Matched Skills */}
                    <div>
                      <h3 className="mb-2 text-sm font-semibold text-[var(--dp-text)]">
                        Matched Skills ({analysisResult.matchedSkills.length})
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {analysisResult.matchedSkills.map((skill) => (
                          <span
                            key={skill}
                            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ${PASTEL_PILL_CLASSES.mint}`}
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{skill}</span>
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Clickable Skill Gaps -> Arena / Learning Hub */}
                    <div>
                      <h3 className="mb-2 text-sm font-semibold text-[var(--dp-text)]">
                        Skill Gaps
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {analysisResult.skillGaps.map((gap) => (
                          <button
                            key={gap.skill}
                            type="button"
                            onClick={() => navigate(gap.practiceRoute)}
                            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-all hover:brightness-95 cursor-pointer ${PASTEL_PILL_CLASSES.yellow}`}
                          >
                            <span>
                              {gap.skill} → {gap.practiceLabel}
                            </span>
                            <ArrowUpRight
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Key Recommendations */}
                    <div>
                      <h3 className="mb-2 text-sm font-semibold text-[var(--dp-text)]">
                        Recommendations
                      </h3>
                      <ul className="space-y-1.5 list-disc pl-5 text-sm text-[var(--dp-text-secondary)] leading-relaxed">
                        {analysisResult.recommendations.map((rec, i) => (
                          <li key={i}>{rec}</li>
                        ))}
                      </ul>
                    </div>

                    {/* Resume Points — only after a successful check */}
                    {resumeText.trim().length > 0 && (
                      <div className="border-t border-[var(--dp-inset-border)] pt-5">
                      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-[var(--dp-text)]">
                            Resume Points
                          </h3>
                          <p className="mt-0.5 text-xs text-[var(--dp-text-secondary)]">
                            {targetContext
                              ? `Points aligned to ${targetContext.title}.`
                              : 'Select a target role.'}
                          </p>
                        </div>
                        <HoverNeonAIButton
                          className="ch-ai-glow"
                          size="sm"
                          loading={tailoring}
                          disabled={!canRunAi}
                          onClick={handleRegenerateBullets}
                        >
                          {tailoring
                            ? 'Drafting...'
                            : tailoredCV
                              ? 'Refresh'
                              : 'Draft Points'}
                        </HoverNeonAIButton>
                      </div>

                      {tailoring && !tailoredCV ? (
                        <div className="space-y-3 py-1">
                          {Array.from({ length: 3 }).map((_, idx) => (
                            <div
                              key={idx}
                              className="h-14 rounded-xl bg-[var(--dp-inset-bg)] animate-pulse"
                            />
                          ))}
                        </div>
                      ) : tailoredCV ? (
                        <div className="space-y-3">
                          {tailorError && (
                            <p
                              role="alert"
                              className="ch-alert-danger rounded-xl px-4 py-2.5 text-sm"
                            >
                              {tailorError}
                            </p>
                          )}
                          <ul className="space-y-3">
                            {tailoredCV.bullets.map((item, idx) => (
                              <li
                                key={idx}
                                className="rounded-xl border border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] p-4 text-sm font-medium text-[var(--dp-text)] leading-relaxed flex items-start gap-3"
                              >
                                <span
                                  className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--dp-accent)]"
                                  aria-hidden="true"
                                />
                                <span>{item.after}</span>
                              </li>
                            ))}
                          </ul>
                          <div className="flex flex-wrap items-center justify-between gap-2.5">
                            <button
                              type="button"
                              onClick={handleCopyBullets}
                              disabled={!tailoredCV}
                              className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-4 text-xs font-medium text-[var(--dp-text)] hover:bg-[var(--dp-inset-bg)] disabled:opacity-50 cursor-pointer"
                            >
                              {copiedBullets ? (
                                <>
                                  <Check className="ch-text-success h-3.5 w-3.5" />
                                  <span className="ch-text-success">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copy Points</span>
                                </>
                              )}
                            </button>
                            <span className="text-xs text-[var(--dp-text-secondary)]">
                              {tailoredCV.bullets.length} points ready
                            </span>
                          </div>
                        </div>
                      ) : tailorError ? (
                        <div
                          role="alert"
                          className="ch-alert-danger rounded-xl p-5 text-center space-y-2"
                        >
                          <p className="text-sm font-semibold">
                            Could not generate points
                          </p>
                          <p className="text-sm opacity-90">{tailorError}</p>
                          <button
                            type="button"
                            onClick={handleRegenerateBullets}
                            className="dp-btn-primary mt-1 inline-flex h-9 items-center px-4 text-xs font-semibold cursor-pointer"
                          >
                            Retry
                          </button>
                        </div>
                      ) : (
                        <div className="rounded-2xl border border-dashed border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-6 py-5 text-center">
                          <p className="text-xs text-[var(--dp-text-secondary)]">
                            Draft points to rewrite your strongest work for this role.
                          </p>
                        </div>
                      )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div
                role="tabpanel"
                id="resume-email-panel"
                aria-labelledby="resume-email-tab"
                className="p-6 space-y-4 transition-opacity duration-200"
              >
                {/* Recipient — auto-filled from the selected Target Job's HR email */}
                <div className="flex items-center gap-2 rounded-xl border border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-4 py-2.5 text-sm text-[var(--dp-text)]">
                  <label
                    htmlFor="hr-email-to"
                    className="shrink-0 font-semibold text-[var(--dp-text)]"
                  >
                    To:
                  </label>
                  <input
                    id="hr-email-to"
                    name="hrEmailTo"
                    type="email"
                    value={toEmail}
                    onChange={(e) => setToEmail(e.target.value)}
                    placeholder="Enter email address"
                    className="min-w-0 flex-1 bg-transparent text-sm text-[var(--dp-text)] placeholder:text-[var(--dp-text-secondary)] focus:outline-none"
                  />
                </div>

                {draftingEmail && !hrEmailDraft ? (
                  <div className="h-72 rounded-xl bg-[var(--dp-inset-bg)] animate-pulse" />
                ) : emailError && !hrEmailDraft ? (
                  <div
                    role="alert"
                    className="ch-alert-danger rounded-xl p-6 text-center space-y-3"
                  >
                    <p className="text-base font-semibold">
                      Could not draft the mail
                    </p>
                    <p className="text-sm opacity-90">{emailError}</p>
                    <button
                      type="button"
                      onClick={handleWriteHrEmail}
                      className="dp-btn-primary inline-flex h-10 items-center px-5 text-sm font-semibold cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : hrEmailDraft ? (
                  <div className="space-y-3">
                    {emailError && (
                      <p
                        role="alert"
                        className="ch-alert-danger rounded-xl px-4 py-2.5 text-sm"
                      >
                        {emailError}
                      </p>
                    )}
                    <div className="overflow-hidden rounded-xl border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)]">
                      <div className="border-b border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-4 py-3 text-sm text-[var(--dp-text)]">
                        <span className="font-semibold text-[var(--dp-text)]">
                          Subject:
                        </span>{' '}
                        <span>{hrEmailDraft.subject}</span>
                      </div>
                      <textarea
                        rows={11}
                        value={hrEmailDraft.body}
                        onChange={(e) =>
                          setHrEmailDraft((prev) =>
                            prev ? { ...prev, body: e.target.value } : prev,
                          )
                        }
                        aria-label="Mail body"
                        className="w-full resize-y bg-[var(--dp-card-bg-solid)] p-4 text-sm text-[var(--dp-text)] leading-relaxed focus:outline-none"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-6 py-10 text-center">
                    <p className="text-base font-semibold text-[var(--dp-text)]">
                      No draft yet
                    </p>
                    <p className="mt-1 text-sm text-[var(--dp-text-secondary)] leading-relaxed">
                      {canWriteEmail
                        ? 'Draft a ready-to-send outreach mail from your resume.'
                        : `Paste ${MIN_RESUME_CHARS_FOR_EMAIL}+ characters of resume on the left to draft.`}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {mode === 'email' && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--dp-inset-border)] px-6 pt-4 pb-6">
              <div className="flex flex-wrap items-center gap-2">
                {mailtoHref ? (
                  <a
                    href={mailtoHref}
                    className="dp-btn-primary inline-flex h-10 items-center gap-2 px-5 text-sm font-semibold transition-colors"
                  >
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    <span>Open Mail App</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="dp-btn-primary inline-flex h-10 items-center gap-2 px-5 text-sm font-semibold opacity-50"
                  >
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    <span>Open Mail App</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  disabled={!hrEmailDraft}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-5 text-sm font-medium text-[var(--dp-text)] hover:bg-[var(--dp-inset-bg)] disabled:opacity-50 cursor-pointer"
                >
                  {copiedEmail ? (
                    <>
                      <Check className="ch-text-success h-4 w-4" />
                      <span className="ch-text-success">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>Copy Mail</span>
                    </>
                  )}
                </button>
              </div>

              <HoverNeonAIButton
                className="ch-ai-glow"
                loading={draftingEmail}
                disabled={!canWriteEmail}
                onClick={
                  hrEmailDraft ? handleRegenerateEmail : handleWriteHrEmail
                }
              >
                {draftingEmail
                  ? 'Drafting...'
                  : hrEmailDraft
                    ? 'Rewrite'
                    : 'Draft Mail'}
              </HoverNeonAIButton>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
