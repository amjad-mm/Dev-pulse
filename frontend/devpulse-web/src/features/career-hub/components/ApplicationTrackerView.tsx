import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, X } from 'lucide-react';
import { CompanyLogo } from '@/components/ui/CompanyLogo';
import { HoverNeonAIButton } from '@/components/ui/HoverNeonAIButton';
import {
  type InterviewPrepOutput,
  resetCareerAiSession,
  runInterviewPrep,
  type TargetJobContext,
} from '@/features/job-map/lib/career-ai-client';
import type { JobApplication, JobListing } from '@/shared/types/devpulse';
import { filterRealApplications } from '../lib/application-records';
import {
  getPastelChipClass,
  PASTEL_PILL_CLASSES,
} from '../lib/pastel-tokens';

interface ApplicationTrackerViewProps {
  applications: JobApplication[];
  jobs: JobListing[];
  studentSkills: string[];
  onUpdateStage: (appId: string, stage: JobApplication['stage']) => void;
  onClearApplications?: () => void;
  onToast: (message: string) => void;
}

const STAGE_STYLE: Record<JobApplication['stage'], string> = {
  Applied: 'border-sky-200/70 bg-sky-50 text-sky-700',
  Shortlisted: 'border-emerald-200/70 bg-emerald-50 text-emerald-700',
  Interview: 'border-amber-200/70 bg-amber-50 text-amber-800',
  Offer: 'border-emerald-200/70 bg-emerald-50 text-emerald-700',
  Rejected: 'border-rose-200/70 bg-rose-50 text-rose-700',
};

function buildPrepJobContext(
  app: JobApplication,
  matchedJob?: JobListing,
  fallbackSkills: string[] = [],
): TargetJobContext {
  if (matchedJob) {
    return {
      id: matchedJob.id,
      title: matchedJob.title,
      company: matchedJob.company,
      location: matchedJob.location,
      skills: matchedJob.skills,
      requirements: matchedJob.requirements,
      summary: matchedJob.summary,
      hrEmail: matchedJob.hrEmail,
    };
  }
  return {
    id: app.jobId,
    title: app.role,
    company: app.company,
    location: '',
    skills: fallbackSkills.slice(0, 5),
    requirements: [],
    summary: `${app.role} at ${app.company}`,
  };
}

export function ApplicationTrackerView({
  applications,
  jobs,
  studentSkills,
  onUpdateStage,
  onClearApplications,
  onToast,
}: ApplicationTrackerViewProps) {
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [loadingPrep, setLoadingPrep] = useState(false);
  const [prepErrorByAppId, setPrepErrorByAppId] = useState<
    Record<string, string | null>
  >({});
  const [prepByAppId, setPrepByAppId] = useState<
    Record<string, InterviewPrepOutput>
  >({});
  const [expandedHints, setExpandedHints] = useState<Record<number, boolean>>(
    {},
  );

  const trackedApplications = useMemo(
    () => filterRealApplications(applications),
    [applications],
  );

  const jobById = useMemo(
    () => new Map(jobs.map((j) => [j.id, j])),
    [jobs],
  );

  const activeApp = useMemo(
    () => trackedApplications.find((a) => a.id === selectedAppId) ?? null,
    [trackedApplications, selectedAppId],
  );

  const activeJob = activeApp ? jobById.get(activeApp.jobId) : undefined;
  const activePrep = activeApp ? prepByAppId[activeApp.id] ?? null : null;
  const activePrepError = activeApp ? prepErrorByAppId[activeApp.id] ?? null : null;

  const handleConfirmClear = () => {
    onClearApplications?.();
    setConfirmingClear(false);
    setSelectedAppId(null);
    setPrepByAppId({});
    setPrepErrorByAppId({});
    setExpandedHints({});
    onToast('Cleared all tracked applications');
  };

  const handleOpenPrep = async (app: JobApplication) => {
    setSelectedAppId(app.id);
    setExpandedHints({});
    if (prepByAppId[app.id]) return;

    resetCareerAiSession();
    setLoadingPrep(true);
    setPrepErrorByAppId((prev) => ({ ...prev, [app.id]: null }));
    try {
      const ctx = buildPrepJobContext(
        app,
        jobById.get(app.jobId),
        studentSkills,
      );
      const res = await runInterviewPrep(ctx, studentSkills, []);
      setPrepByAppId((prev) => ({ ...prev, [app.id]: res }));
    } catch (err) {
      setPrepErrorByAppId((prev) => ({
        ...prev,
        [app.id]:
          err instanceof Error
            ? err.message
            : 'Unable to load AI interview prep questions.',
      }));
    } finally {
      setLoadingPrep(false);
    }
  };

  const handleGenerateMore = async () => {
    if (!activeApp || loadingPrep) return;
    resetCareerAiSession();
    setLoadingPrep(true);
    setExpandedHints({});
    setPrepErrorByAppId((prev) => ({ ...prev, [activeApp.id]: null }));
    try {
      const prevQuestions = (prepByAppId[activeApp.id]?.questions ?? []).map(
        (q) => q.question,
      );
      const ctx = buildPrepJobContext(
        activeApp,
        jobById.get(activeApp.jobId),
        studentSkills,
      );
      const res = await runInterviewPrep(ctx, studentSkills, prevQuestions);
      setPrepByAppId((prev) => ({ ...prev, [activeApp.id]: res }));
      onToast('Generated fresh technical prep questions');
    } catch (err) {
      setPrepErrorByAppId((prev) => ({
        ...prev,
        [activeApp.id]:
          err instanceof Error
            ? err.message
            : 'Unable to generate technical prep questions.',
      }));
    } finally {
      setLoadingPrep(false);
    }
  };

  const toggleHint = (idx: number) => {
    setExpandedHints((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const stageCounts = useMemo(() => {
    let applied = 0;
    let interview = 0;
    let shortlistedOrOffer = 0;
    for (const app of trackedApplications) {
      if (app.stage === 'Applied') applied += 1;
      else if (app.stage === 'Interview') interview += 1;
      else if (app.stage === 'Shortlisted' || app.stage === 'Offer') {
        shortlistedOrOffer += 1;
      }
    }
    return { applied, interview, shortlistedOrOffer };
  }, [trackedApplications]);

  return (
    <div className="space-y-5">
      {/* Pastel Pipeline Summary Strip matching Dashboard */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-violet-200/70 bg-violet-50/60 px-5 py-4">
          <p className="text-xs font-medium text-violet-700">Total Tracked</p>
          <p className="mt-1 text-2xl font-bold text-primary-text tabular-nums">
            {trackedApplications.length}
          </p>
        </div>
        <div className="rounded-2xl border border-sky-200/70 bg-sky-50/60 px-5 py-4">
          <p className="text-xs font-medium text-sky-700">Applied</p>
          <p className="mt-1 text-2xl font-bold text-primary-text tabular-nums">
            {stageCounts.applied}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200/70 bg-amber-50/60 px-5 py-4">
          <p className="text-xs font-medium text-amber-800">Interviews</p>
          <p className="mt-1 text-2xl font-bold text-primary-text tabular-nums">
            {stageCounts.interview}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/60 px-5 py-4">
          <p className="text-xs font-medium text-emerald-700">
            Shortlisted &amp; Offers
          </p>
          <p className="mt-1 text-2xl font-bold text-primary-text tabular-nums">
            {stageCounts.shortlistedOrOffer}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Tracked Applications Card */}
        <section
          aria-label="Tracked applications"
          className={`${
            activeApp ? 'lg:col-span-7' : 'lg:col-span-12'
          } rounded-2xl border border-violet-200/70 bg-light-surface overflow-hidden`}
        >
          <div className="border-b border-violet-100/80 bg-violet-50/60 px-6 py-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-violet-950">
                Tracked Applications
              </h2>
              <p className="mt-0.5 text-sm text-secondary-text">
                {trackedApplications.length}{' '}
                {trackedApplications.length === 1
                  ? 'active application'
                  : 'active applications'}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {trackedApplications.length > 0 &&
                onClearApplications &&
                (confirmingClear ? (
                  <div
                    role="group"
                    aria-label="Confirm clearing tracked applications"
                    className="flex items-center gap-1.5"
                  >
                    <span className="text-xs font-medium text-rose-700">
                      Clear all?
                    </span>
                    <button
                      type="button"
                      onClick={handleConfirmClear}
                      className="inline-flex h-7 items-center rounded-full bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                    >
                      Yes, clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingClear(false)}
                      className="inline-flex h-7 items-center rounded-full border border-border bg-light-surface px-3 text-xs font-medium text-secondary-text hover:bg-workspace cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingClear(true)}
                    className="inline-flex h-7 items-center rounded-full border border-border bg-light-surface px-3 text-xs font-medium text-secondary-text transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                  >
                    Clear All
                  </button>
                ))}
              <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full border border-violet-200/70 bg-light-surface px-3 text-xs font-semibold text-violet-700 tabular-nums">
                {trackedApplications.length}
              </span>
            </div>
          </div>

          {trackedApplications.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-base font-semibold text-primary-text">
                No tracked applications yet
              </p>
              <p className="mt-1.5 text-sm text-secondary-text">
                Track any role from Jobs or India Map to manage stages and practice interview prep.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {trackedApplications.map((app) => {
                const matchedJob = jobById.get(app.jobId);
                const isSelected = activeApp?.id === app.id;
                const metaParts = [
                  matchedJob?.location,
                  matchedJob?.workMode,
                  matchedJob?.compensation,
                ].filter(Boolean);
                const skills = matchedJob?.skills ?? [];
                const visibleSkills = skills.slice(0, 4);
                const extraSkillsCount = Math.max(0, skills.length - 4);

                return (
                  <div
                    key={app.id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-6 py-5 transition-colors ${
                      isSelected ? 'bg-violet-50/40' : 'hover:bg-light-surface-subtle'
                    }`}
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <CompanyLogo
                        name={app.company}
                        logoUrl={matchedJob?.logoUrl}
                        websiteUrl={matchedJob?.websiteUrl}
                        hrEmail={matchedJob?.hrEmail}
                        size="md"
                      />
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-semibold text-primary-text">
                          {app.company} — {app.role}
                        </h3>
                        {metaParts.length > 0 && (
                          <p className="mt-0.5 truncate text-sm text-secondary-text">
                            {metaParts.join(' • ')}
                          </p>
                        )}
                        {visibleSkills.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {visibleSkills.map((skill) => (
                              <span
                                key={skill}
                                className={`rounded-full px-3 py-0.5 text-xs font-medium ${getPastelChipClass(
                                  skill,
                                )}`}
                              >
                                {skill}
                              </span>
                            ))}
                            {extraSkillsCount > 0 && (
                              <span className="rounded-full border border-border bg-workspace px-2.5 py-0.5 text-xs font-medium text-secondary-text tabular-nums">
                                +{extraSkillsCount}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-center">
                      <select
                        aria-label={`Stage for ${app.role}`}
                        value={app.stage}
                        onChange={(e) =>
                          onUpdateStage(
                            app.id,
                            e.target.value as JobApplication['stage'],
                          )
                        }
                        className={`h-9 rounded-full border px-3.5 text-xs font-semibold cursor-pointer focus:outline-none ${STAGE_STYLE[app.stage]}`}
                      >
                        <option value="Applied">Applied</option>
                        <option value="Shortlisted">Shortlisted</option>
                        <option value="Interview">Interview</option>
                        <option value="Offer">Offer</option>
                        <option value="Rejected">Rejected</option>
                      </select>

                      <HoverNeonAIButton
                        size="sm"
                        active={isSelected}
                        onClick={() => handleOpenPrep(app)}
                      >
                        AI Prep
                      </HoverNeonAIButton>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Slide-Over Drawer / Panel: Technical Prep */}
        {activeApp && (
          <aside
            aria-label="Technical interview prep"
            className="lg:col-span-5 overflow-hidden rounded-2xl border border-violet-200/70 bg-light-surface flex flex-col shadow-sm"
          >
            <div className="flex items-start justify-between gap-3 border-b border-violet-100/80 bg-violet-50/60 px-6 py-4">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-semibold text-violet-950">
                  Technical Prep — {activeApp.company}
                </h2>
                <p className="mt-0.5 truncate text-sm text-secondary-text">
                  {activeApp.role.split('(')[0].trim()} •{' '}
                  {activeJob?.location ?? 'India'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activePrep && (
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-semibold tabular-nums ${PASTEL_PILL_CLASSES.mint}`}
                  >
                    {activePrep.skillMatchPct}% Match
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedAppId(null)}
                  aria-label="Close technical prep drawer"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-secondary-text hover:bg-light-surface/70 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-6 flex flex-col gap-4">
              {loadingPrep && !activePrep ? (
                <div className="space-y-3 py-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-16 rounded-xl bg-violet-50/40 animate-pulse"
                    />
                  ))}
                </div>
              ) : activePrepError && !activePrep ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50/60 p-6 text-center space-y-3"
                >
                  <p className="text-base font-semibold text-primary-text">
                    Unable to load interview prep
                  </p>
                  <p className="text-sm text-secondary-text">{activePrepError}</p>
                  <button
                    type="button"
                    onClick={handleGenerateMore}
                    className="inline-flex h-10 items-center rounded-full bg-accent px-5 text-sm font-semibold text-accent-contrast hover:opacity-90 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              ) : activePrep ? (
                <div className="space-y-3.5 max-h-[520px] overflow-y-auto pr-1">
                  {activePrep.questions.map((item, idx) => {
                    const isOpen = Boolean(expandedHints[idx]);
                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-border/80 bg-light-surface-subtle p-4 space-y-2"
                      >
                        <span
                          className={`inline-flex items-center rounded-full px-3 py-0.5 text-xs font-semibold ${getPastelChipClass(
                            item.category,
                          )}`}
                        >
                          {item.category}
                        </span>
                        <p className="text-sm text-primary-text leading-relaxed">
                          {idx + 1}. {item.question}
                        </p>
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => toggleHint(idx)}
                          className="inline-flex items-center gap-1 pt-0.5 text-xs font-semibold text-secondary-text hover:text-primary-text cursor-pointer"
                        >
                          {isOpen ? (
                            <ChevronDown className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                          )}
                          <span>{isOpen ? 'Hide Hint' : 'View Hint'}</span>
                        </button>
                        {isOpen && (
                          <p className="rounded-xl border border-border bg-light-surface px-3.5 py-2.5 text-sm text-primary-text leading-relaxed">
                            {item.hint}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : null}

              <HoverNeonAIButton
                fullWidth
                loading={loadingPrep}
                onClick={handleGenerateMore}
              >
                {loadingPrep ? 'Generating Questions...' : 'Generate More Questions'}
              </HoverNeonAIButton>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
