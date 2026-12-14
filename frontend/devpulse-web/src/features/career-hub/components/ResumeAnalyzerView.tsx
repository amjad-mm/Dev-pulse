import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  FileText,
  Mail,
  Upload,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { CompanyLogo } from '@/components/ui/CompanyLogo';
import { HoverNeonAIButton } from '@/components/ui/HoverNeonAIButton';
import {
  type HrEmailOutput,
  resetCareerAiSession,
  type ResumeAnalysisOutput,
  runDraftHrEmail,
  runResumeAnalysis,
  runTailorCV,
  type TailoredCVOutput,
  type TargetJobContext,
} from '@/features/job-map/lib/career-ai-client';
import type { JobListing, StudentProfileData } from '@/shared/types/devpulse';
import {
  getPastelChipClass,
  PASTEL_PILL_CLASSES,
} from '../lib/pastel-tokens';

interface ResumeAnalyzerViewProps {
  profile: StudentProfileData;
  jobs: JobListing[];
  jobsLoading?: boolean;
  jobsError?: string | null;
  onRetryJobs?: () => void;
  targetRoleId: string;
  onChangeTargetRoleId: (id: string) => void;
  onToast: (message: string) => void;
}

const TONE_CYCLE: ReadonlyArray<'direct' | 'concise' | 'warm'> = [
  'direct',
  'concise',
  'warm',
];

function isCleanReadableText(sample: string): boolean {
  if (!sample.trim()) return false;
  if (
    sample.startsWith('%PDF-') ||
    /\b(endobj|xref|stream|endstream)\b/.test(sample.slice(0, 1200))
  ) {
    return false;
  }
  let printable = 0;
  const checkLen = Math.min(sample.length, 2000);
  for (let i = 0; i < checkLen; i += 1) {
    const code = sample.charCodeAt(i);
    if (
      code === 9 ||
      code === 10 ||
      code === 13 ||
      (code >= 32 && code <= 126) ||
      (code >= 160 && code <= 8191)
    ) {
      printable += 1;
    }
  }
  return printable / checkLen >= 0.9;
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
  return `mailto:${safeAddress}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function ResumeAnalyzerView({
  profile,
  jobs,
  jobsLoading = false,
  jobsError = null,
  onRetryJobs,
  targetRoleId,
  onChangeTargetRoleId,
  onToast,
}: ResumeAnalyzerViewProps) {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [studioOpen, setStudioOpen] = useState(false);
  const [resumeFileName, setResumeFileName] = useState('');
  const [resumeFileSize, setResumeFileSize] = useState('');
  const [pdfHint, setPdfHint] = useState<string | null>(null);
  const [resumeText, setResumeText] = useState('');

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
  const [toneIndex, setToneIndex] = useState(0);
  const [hrEmailDraft, setHrEmailDraft] = useState<HrEmailOutput | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const targetJob = useMemo(
    () => jobs.find((j) => j.id === targetRoleId) ?? jobs[0],
    [jobs, targetRoleId],
  );
  const targetContext = useMemo(
    () => toTargetJobContext(targetJob),
    [targetJob],
  );

  // Reset role-specific outputs cleanly when target job changes
  useEffect(() => {
    setAnalysisResult(null);
    setAnalysisError(null);
    setTailoredCV(null);
    setTailorError(null);
    setHrEmailDraft(null);
    setEmailError(null);
  }, [targetRoleId]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setResumeFileName(file.name);
    setResumeFileSize(formatFileSize(file.size));
    setPdfHint(null);
    setAnalysisResult(null);
    setAnalysisError(null);
    setTailoredCV(null);
    setHrEmailDraft(null);

    const isPdf =
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf');

    try {
      const rawText = await file.text();
      if (isCleanReadableText(rawText)) {
        setResumeText(rawText);
        onToast(`Loaded text from ${file.name}`);
      } else {
        setResumeText('');
        setPdfHint(
          isPdf
            ? `Attached ${file.name}. Paste plain resume text below before scanning.`
            : `Attached ${file.name}. Paste plain UTF-8 resume text below before scanning.`,
        );
        onToast(`Attached ${file.name} — paste resume text below`);
      }
    } catch {
      setResumeText('');
      setPdfHint(
        `Attached ${file.name}. Paste your resume text below to analyze.`,
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleRunAnalysis = async () => {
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
        err instanceof Error
          ? err.message
          : 'Unable to analyze resume right now.',
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleOpenStudio = async () => {
    if (!targetContext || !resumeText.trim()) return;
    setStudioOpen(true);

    const needTailor = !tailoredCV;
    const needEmail = !hrEmailDraft;
    if (!needTailor && !needEmail) return;

    resetCareerAiSession();
    if (needTailor) {
      setTailoring(true);
      setTailorError(null);
    }
    if (needEmail) {
      setDraftingEmail(true);
      setEmailError(null);
    }

    const tailorPromise = needTailor
      ? runTailorCV(resumeText, targetContext, tailorNonce)
      : Promise.resolve(null);
    const emailPromise = needEmail
      ? runDraftHrEmail(
          resumeText,
          targetContext,
          {
            name: profile.name,
            github: profile.github,
            skills: profile.skills,
          },
          TONE_CYCLE[toneIndex],
        )
      : Promise.resolve(null);

    const [tailorRes, emailRes] = await Promise.allSettled([
      tailorPromise,
      emailPromise,
    ]);

    if (needTailor) {
      if (tailorRes.status === 'fulfilled' && tailorRes.value) {
        setTailoredCV(tailorRes.value);
      } else if (tailorRes.status === 'rejected') {
        setTailorError(
          tailorRes.reason instanceof Error
            ? tailorRes.reason.message
            : 'Unable to generate tailored CV bullets.',
        );
      }
      setTailoring(false);
    }

    if (needEmail) {
      if (emailRes.status === 'fulfilled' && emailRes.value) {
        setHrEmailDraft(emailRes.value);
      } else if (emailRes.status === 'rejected') {
        setEmailError(
          emailRes.reason instanceof Error
            ? emailRes.reason.message
            : 'Unable to draft HR outreach email.',
        );
      }
      setDraftingEmail(false);
    }
  };

  const handleRegenerateBullets = async () => {
    if (tailoring || !targetContext || !resumeText.trim()) return;
    resetCareerAiSession();
    const nextNonce = tailorNonce + 1;
    setTailorNonce(nextNonce);
    setTailoring(true);
    setTailorError(null);
    try {
      const cv = await runTailorCV(resumeText, targetContext, nextNonce);
      setTailoredCV(cv);
      onToast('Updated tailored CV bullets');
    } catch (err) {
      setTailorError(
        err instanceof Error
          ? err.message
          : 'Unable to regenerate tailored CV bullets.',
      );
    } finally {
      setTailoring(false);
    }
  };

  const handleRefineTone = async () => {
    if (draftingEmail || !targetContext || !resumeText.trim()) return;
    resetCareerAiSession();
    const nextIdx = (toneIndex + 1) % TONE_CYCLE.length;
    setToneIndex(nextIdx);
    const nextTone = TONE_CYCLE[nextIdx];
    setDraftingEmail(true);
    setEmailError(null);
    try {
      const email = await runDraftHrEmail(
        resumeText,
        targetContext,
        {
          name: profile.name,
          github: profile.github,
          skills: profile.skills,
        },
        nextTone,
      );
      setHrEmailDraft(email);
      onToast(`Refined email tone to ${nextTone}`);
    } catch (err) {
      setEmailError(
        err instanceof Error
          ? err.message
          : 'Unable to refine HR email draft.',
      );
    } finally {
      setDraftingEmail(false);
    }
  };

  const handleRetryEmail = async () => {
    if (draftingEmail || !targetContext || !resumeText.trim()) return;
    resetCareerAiSession();
    setDraftingEmail(true);
    setEmailError(null);
    try {
      const email = await runDraftHrEmail(
        resumeText,
        targetContext,
        {
          name: profile.name,
          github: profile.github,
          skills: profile.skills,
        },
        TONE_CYCLE[toneIndex],
      );
      setHrEmailDraft(email);
    } catch (err) {
      setEmailError(
        err instanceof Error
          ? err.message
          : 'Unable to draft HR outreach email.',
      );
    } finally {
      setDraftingEmail(false);
    }
  };

  const handleCopyBullets = async () => {
    if (!tailoredCV) return;
    const text = tailoredCV.bullets.map((b) => `• ${b.after}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBullets(true);
      onToast('Copied tailored resume bullets');
      window.setTimeout(() => setCopiedBullets(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyEmail = async () => {
    if (!hrEmailDraft) return;
    const recipientLine = hrEmailDraft.to.trim()
      ? `To: ${hrEmailDraft.to.trim()}\n`
      : '';
    const full = `${recipientLine}Subject: ${hrEmailDraft.subject}\n\n${hrEmailDraft.body}`;
    try {
      await navigator.clipboard.writeText(full);
      setCopiedEmail(true);
      onToast('Copied HR email draft');
      window.setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  // Screen 4: Clean CV & HR Email Studio Sub-view
  if (studioOpen && targetContext) {
    const mailtoHref = hrEmailDraft
      ? buildMailtoHref(
          hrEmailDraft.to,
          hrEmailDraft.subject,
          hrEmailDraft.body,
        )
      : '#';

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setStudioOpen(false)}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Alignment Analysis</span>
          </button>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          {/* Left Card: Tailored Resume Bullets */}
          <section className="xl:col-span-6 overflow-hidden rounded-2xl border border-violet-200/70 bg-white flex flex-col justify-between">
            <div>
              <div className="border-b border-violet-100/80 bg-violet-50/60 px-6 py-4">
                <h2 className="text-lg font-semibold text-violet-950">
                  Tailored Resume Bullets
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  Ready-to-copy impact bullets aligned to {targetContext.title}.
                </p>
              </div>

              <div className="p-6">
                {tailoring && !tailoredCV ? (
                  <div className="space-y-3 py-2">
                    {Array.from({ length: 3 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="h-16 rounded-xl bg-violet-50/40 animate-pulse"
                      />
                    ))}
                  </div>
                ) : tailorError && !tailoredCV ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50/60 p-6 text-center space-y-3"
                  >
                    <p className="text-base font-semibold text-slate-900">
                      Could not generate CV bullets
                    </p>
                    <p className="text-sm text-slate-600">{tailorError}</p>
                    <button
                      type="button"
                      onClick={handleRegenerateBullets}
                      className="inline-flex h-10 items-center rounded-full bg-[#111827] px-5 text-sm font-semibold text-white hover:bg-[#1F2937] cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {tailorError && (
                      <p
                        role="alert"
                        className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700"
                      >
                        {tailorError}
                      </p>
                    )}
                    <ul className="space-y-3">
                      {(tailoredCV?.bullets ?? []).map((item, idx) => (
                        <li
                          key={idx}
                          className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-sm font-medium text-slate-900 leading-relaxed flex items-start gap-3"
                        >
                          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-violet-500" aria-hidden="true" />
                          <span>{item.after}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 px-6 py-4 border-t border-slate-100">
              <button
                type="button"
                onClick={handleCopyBullets}
                disabled={!tailoredCV}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                {copiedBullets ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-700" />
                    <span className="text-emerald-700">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>Copy Bullets</span>
                  </>
                )}
              </button>

              <HoverNeonAIButton
                loading={tailoring}
                onClick={handleRegenerateBullets}
              >
                {tailoring ? 'Regenerating...' : 'Regenerate Bullets'}
              </HoverNeonAIButton>
            </div>
          </section>

          {/* Right Card: Clean HR Email Draft */}
          <section className="xl:col-span-6 overflow-hidden rounded-2xl border border-sky-200/70 bg-white flex flex-col justify-between">
            <div>
              <div className="border-b border-sky-100/80 bg-sky-50/60 px-6 py-4">
                <h2 className="text-lg font-semibold text-sky-950">
                  HR Email Draft
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  Tailored outreach to {targetContext.company}.
                </p>
              </div>

              <div className="p-6">
                {draftingEmail && !hrEmailDraft ? (
                  <div className="h-72 rounded-xl bg-sky-50/40 animate-pulse" />
                ) : emailError && !hrEmailDraft ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50/60 p-6 text-center space-y-3"
                  >
                    <p className="text-base font-semibold text-slate-900">
                      Could not draft HR email
                    </p>
                    <p className="text-sm text-slate-600">{emailError}</p>
                    <button
                      type="button"
                      onClick={handleRetryEmail}
                      className="inline-flex h-10 items-center rounded-full bg-[#111827] px-5 text-sm font-semibold text-white hover:bg-[#1F2937] cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : hrEmailDraft ? (
                  <div className="space-y-3">
                    {emailError && (
                      <p
                        role="alert"
                        className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700"
                      >
                        {emailError}
                      </p>
                    )}
                    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                      <div className="flex items-center gap-2 border-b border-slate-100 bg-sky-50/30 px-4 py-2.5 text-sm text-slate-700">
                        <label
                          htmlFor="hr-email-to"
                          className="font-semibold text-slate-900 shrink-0"
                        >
                          To:
                        </label>
                        <input
                          id="hr-email-to"
                          name="hrEmailTo"
                          type="email"
                          value={hrEmailDraft.to}
                          onChange={(e) =>
                            setHrEmailDraft((prev) =>
                              prev ? { ...prev, to: e.target.value } : prev,
                            )
                          }
                          placeholder="Enter HR email"
                          className="min-w-0 flex-1 bg-transparent font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                        />
                      </div>
                      <div className="border-b border-slate-100 bg-sky-50/20 px-4 py-3 text-sm text-slate-700">
                        <span className="font-semibold text-slate-900">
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
                        aria-label="HR email body"
                        className="w-full resize-y bg-white p-4 text-sm text-slate-800 leading-relaxed focus:outline-none"
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 px-6 py-4 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                {hrEmailDraft ? (
                  <a
                    href={mailtoHref}
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-[#111827] px-5 text-sm font-semibold text-white hover:bg-[#1F2937] transition-colors"
                  >
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    <span>Open in Mail</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-[#111827] px-5 text-sm font-semibold text-white opacity-50"
                  >
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    <span>Open in Mail</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  disabled={!hrEmailDraft}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  {copiedEmail ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-700" />
                      <span className="text-emerald-700">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>Copy Email</span>
                    </>
                  )}
                </button>
              </div>

              <HoverNeonAIButton
                loading={draftingEmail}
                onClick={handleRefineTone}
              >
                {draftingEmail
                  ? 'Refining...'
                  : `Refine Tone (${TONE_CYCLE[toneIndex]})`}
              </HoverNeonAIButton>
            </div>
          </section>
        </div>
      </div>
    );
  }

  // Screen 3: Alignment Check View
  const atsScore = analysisResult?.atsScore ?? 0;
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset =
    circumference - (Math.min(100, Math.max(0, atsScore)) / 100) * circumference;

  const canRunAi = Boolean(targetContext && resumeText.trim());

  return (
    <div className="space-y-5">
      {/* Pastel Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-violet-200/70 bg-violet-50/60 px-5 py-4">
          <p className="text-xs font-medium text-violet-700">Target Role</p>
          <p className="mt-1 truncate text-sm font-semibold text-slate-900">
            {targetContext
              ? `${targetContext.company} · ${targetContext.title}`
              : jobsLoading
                ? 'Loading live roles...'
                : 'Select a role below'}
          </p>
        </div>
        <div className="rounded-2xl border border-sky-200/70 bg-sky-50/60 px-5 py-4">
          <p className="text-xs font-medium text-sky-700">Active Resume</p>
          <p className="mt-1 truncate text-sm font-semibold text-slate-900">
            {resumeFileName
              ? `${resumeFileName} · ${resumeFileSize}`
              : resumeText.trim()
                ? `Pasted text · ${resumeText.trim().split(/\s+/).length} words`
                : 'No resume provided yet'}
          </p>
        </div>
        <div
          className={`rounded-2xl border px-5 py-4 ${
            analysisResult
              ? 'border-emerald-200/70 bg-emerald-50/60'
              : 'border-amber-200/70 bg-amber-50/60'
          }`}
        >
          <p
            className={`text-xs font-medium ${
              analysisResult ? 'text-emerald-700' : 'text-amber-800'
            }`}
          >
            ATS Alignment
          </p>
          <p className="mt-1 truncate text-sm font-semibold text-slate-900 tabular-nums">
            {analysisResult
              ? `${analysisResult.atsScore}% Match · ${analysisResult.statusLabel}`
              : 'Ready to scan'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left Card: Resume & Target Role */}
        <section className="xl:col-span-6 overflow-hidden rounded-2xl border border-sky-200/70 bg-white flex flex-col justify-between">
          <div>
            <div className="flex items-start gap-3 border-b border-sky-100/80 bg-sky-50/60 px-6 py-4">
              <FileText
                className="mt-1 h-4 w-4 text-sky-700 shrink-0"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-lg font-semibold text-sky-950">
                  Resume &amp; Target Role
                </h2>
                <p className="text-sm text-slate-600">
                  Check alignment against a specific role.
                </p>
              </div>
            </div>

            <div className="p-6 space-y-5">
              {/* Target Job Dropdown + Company Logo */}
              <div>
                <label
                  htmlFor="target-job-select"
                  className="block text-sm font-semibold text-slate-800 mb-2"
                >
                  Target Job
                </label>
                {jobsError && jobs.length === 0 ? (
                  <div
                    role="alert"
                    className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
                  >
                    <span className="truncate">{jobsError}</span>
                    {onRetryJobs && (
                      <button
                        type="button"
                        onClick={onRetryJobs}
                        className="shrink-0 rounded-full bg-[#111827] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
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
                        size="sm"
                      />
                    )}
                    <select
                      id="target-job-select"
                      name="targetJobId"
                      value={targetJob?.id ?? targetRoleId}
                      disabled={jobsLoading && jobs.length === 0}
                      onChange={(e) => onChangeTargetRoleId(e.target.value)}
                      className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 focus:border-slate-900 focus:outline-none disabled:opacity-60"
                    >
                      {jobs.length === 0 ? (
                        <option value="">
                          {jobsLoading
                            ? 'Loading live roles...'
                            : 'No live roles available'}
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
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 tabular-nums">
                        +{targetContext.skills.length - 4}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Upload / Edit Box */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-slate-800">
                    Resume Content
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.txt,.md"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/70 bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-700 hover:bg-sky-100/70 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Upload .pdf / .txt</span>
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                  {resumeFileName && (
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate font-semibold text-slate-900">
                        {resumeFileName}
                      </span>
                      <span className="shrink-0 text-xs font-medium text-emerald-700">
                        {resumeFileSize} · Attached
                      </span>
                    </div>
                  )}

                  {pdfHint && (
                    <p
                      role="status"
                      className="rounded-xl border border-amber-200/70 bg-amber-50 px-3 py-2 text-xs text-amber-800"
                    >
                      {pdfHint}
                    </p>
                  )}

                  <textarea
                    id="resume-text-input"
                    name="resumeText"
                    rows={8}
                    value={resumeText}
                    onChange={(e) => setResumeText(e.target.value)}
                    aria-label="Resume text content"
                    placeholder="Paste your skills, projects, experience, and education..."
                    className="w-full rounded-xl border border-slate-200 bg-white p-3.5 font-code text-sm text-slate-900 leading-relaxed focus:border-slate-900 focus:outline-none"
                  />
                  <p className="text-xs text-slate-500">
                    Tip: Paste your skills, projects, or upload a .pdf/.txt resume
                    (at least 40 characters) for accurate alignment feedback.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="px-6 pb-6">
            <HoverNeonAIButton
              fullWidth
              loading={analyzing}
              disabled={!canRunAi}
              onClick={handleRunAnalysis}
            >
              {analyzing ? 'Running Alignment Check...' : 'Run AI Alignment Check'}
            </HoverNeonAIButton>
          </div>
        </section>

        {/* Right Card: Alignment Feedback */}
        <aside className="xl:col-span-6 overflow-hidden rounded-2xl border border-violet-200/70 bg-white flex flex-col justify-between">
          <div>
            <div className="border-b border-violet-100/80 bg-violet-50/60 px-6 py-4">
              <h2 className="text-lg font-semibold text-violet-950">
                Alignment Feedback
              </h2>
              <p className="text-sm text-slate-600">
                {targetContext
                  ? `${targetContext.company} — ${targetContext.title}`
                  : 'Select a role and add your resume.'}
              </p>
            </div>

            <div className="p-6">
              {analyzing ? (
                <div className="space-y-4 py-4">
                  <div className="mx-auto h-32 w-32 rounded-full bg-violet-50 animate-pulse" />
                  <div className="h-16 rounded-xl bg-violet-50/60 animate-pulse" />
                  <div className="h-24 rounded-xl bg-violet-50/60 animate-pulse" />
                </div>
              ) : analysisError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50/60 px-6 py-10 text-center flex flex-col items-center gap-3"
                >
                  <p className="text-base font-semibold text-slate-900">
                    Alignment check failed
                  </p>
                  <p className="max-w-sm text-sm text-slate-600 leading-relaxed">
                    {analysisError}
                  </p>
                  <button
                    type="button"
                    onClick={handleRunAnalysis}
                    disabled={!canRunAi}
                    className="mt-1 inline-flex h-10 items-center rounded-full bg-[#111827] px-5 text-sm font-semibold text-white hover:bg-[#1F2937] disabled:opacity-50 cursor-pointer"
                  >
                    Retry Alignment Check
                  </button>
                </div>
              ) : !analysisResult ? (
                <div className="rounded-xl border border-dashed border-violet-200/80 bg-violet-50/40 px-6 py-12 text-center flex flex-col items-center gap-2">
                  <p className="text-base font-semibold text-slate-900">
                    Ready to scan your resume
                  </p>
                  <p className="max-w-sm text-sm text-slate-600 leading-relaxed">
                    Paste or upload your resume, then run the alignment check to score ATS fit and spot skill gaps.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Circular SVG ATS Match Score Ring */}
                  <div className="flex flex-col items-center pt-1 pb-2">
                    <div className="relative h-32 w-32 flex items-center justify-center">
                      <svg
                        viewBox="0 0 120 120"
                        className="h-full w-full -rotate-90"
                        aria-hidden="true"
                      >
                        <circle
                          cx="60"
                          cy="60"
                          r={radius}
                          fill="none"
                          stroke="#E2E8F0"
                          strokeWidth="10"
                        />
                        <circle
                          cx="60"
                          cy="60"
                          r={radius}
                          fill="none"
                          stroke="#10B981"
                          strokeWidth="10"
                          strokeLinecap="round"
                          strokeDasharray={circumference}
                          strokeDashoffset={strokeOffset}
                          className="transition-[stroke-dashoffset] duration-500 ease-out"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-2xl font-bold text-slate-900 tabular-nums">
                          {analysisResult.atsScore}%
                        </span>
                        <span className="text-xs font-medium text-slate-500">
                          ATS Match
                        </span>
                      </div>
                    </div>
                    <span
                      className={`-mt-2 rounded-full border px-3 py-1 text-xs font-semibold ${PASTEL_PILL_CLASSES.mint}`}
                    >
                      {analysisResult.statusLabel}
                    </span>
                  </div>

                  {/* Matched Skills */}
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 mb-2">
                      Matched Skills ({analysisResult.matchedSkills.length})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {analysisResult.matchedSkills.map((skill) => (
                        <span
                          key={skill}
                          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium ${PASTEL_PILL_CLASSES.mint}`}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{skill}</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Clickable Skill Gaps -> Arena / Learning Hub */}
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 mb-2">
                      Skill Gaps
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {analysisResult.skillGaps.map((gap) => (
                        <button
                          key={gap.skill}
                          type="button"
                          onClick={() => navigate(gap.practiceRoute)}
                          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium hover:brightness-95 transition-all cursor-pointer ${PASTEL_PILL_CLASSES.yellow}`}
                        >
                          <span>
                            {gap.skill} → {gap.practiceLabel}
                          </span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Key Recommendations */}
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 mb-2">
                      Recommendations
                    </h3>
                    <ul className="space-y-1.5 list-disc pl-5 text-sm text-slate-600 leading-relaxed">
                      {analysisResult.recommendations.map((rec, i) => (
                        <li key={i}>{rec}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="px-6 pb-6">
            <HoverNeonAIButton
              fullWidth
              disabled={!canRunAi}
              onClick={handleOpenStudio}
            >
              Open CV &amp; HR Email Studio
            </HoverNeonAIButton>
          </div>
        </aside>
      </div>
    </div>
  );
}
