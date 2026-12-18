import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, X } from 'lucide-react';
import { CompanyLogo } from '@/components/ui/CompanyLogo';
import { HoverNeonAIButton } from '@/components/ui/HoverNeonAIButton';
import {
  type InterviewPrepOutput,
  resetCareerAiSession,
  runInterviewPrep,
  type TargetJobContext,
  useActiveAiEngine,
} from '@/shared/lib/ai-engine';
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
  Applied: 'ch-stage ch-stage-applied',
  Shortlisted: 'ch-stage ch-stage-shortlisted',
  Interview: 'ch-stage ch-stage-interview',
  Offer: 'ch-stage ch-stage-offer',
  Rejected: 'ch-stage ch-stage-rejected',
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
  const activeEngine = useActiveAiEngine();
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
      {/* Theme-safe pipeline summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="dp-card px-5 py-4">
          <p className="text-xs font-medium text-[var(--dp-text-secondary)]">
            Total Tracked
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--dp-text)] tabular-nums">
            {trackedApplications.length}
          </p>
        </div>
        <div className="dp-card px-5 py-4">
          <p className="ch-text-info text-xs font-medium">Applied</p>
          <p className="mt-1 text-2xl font-bold text-[var(--dp-text)] tabular-nums">
            {stageCounts.applied}
          </p>
        </div>
        <div className="dp-card px-5 py-4">
          <p className="ch-text-warning text-xs font-medium">Interviews</p>
          <p className="mt-1 text-2xl font-bold text-[var(--dp-text)] tabular-nums">
            {stageCounts.interview}
          </p>
        </div>
        <div className="dp-card px-5 py-4">
          <p className="ch-text-success text-xs font-medium">
            Shortlisted &amp; Offers
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--dp-text)] tabular-nums">
            {stageCounts.shortlistedOrOffer}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Tracked Applications Card */}
        <section
          aria-label="Tracked applications"
          className={`dp-card overflow-hidden ${
            activeApp ? 'lg:col-span-7' : 'lg:col-span-12'
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-6 py-4">
            <div>
              <h2 className="text-lg font-semibold text-[var(--dp-text)]">
                Tracked Applications
              </h2>
              <p className="mt-0.5 text-sm text-[var(--dp-text-secondary)]">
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
                    <span className="ch-text-danger text-xs font-medium">
                      Clear all?
                    </span>
                    <button
                      type="button"
                      onClick={handleConfirmClear}
                      className="ch-btn-danger inline-flex h-7 items-center px-3 text-xs font-semibold cursor-pointer"
                    >
                      Yes, clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingClear(false)}
                      className="inline-flex h-7 items-center rounded-full border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-3 text-xs font-medium text-[var(--dp-text-secondary)] hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingClear(true)}
                    className="ch-btn-danger-ghost inline-flex h-7 items-center px-3 text-xs font-medium cursor-pointer"
                  >
                    Clear All
                  </button>
                ))}
              <span className="dp-pill-xp inline-flex h-7 min-w-7 items-center justify-center px-3 text-xs tabular-nums">
                {trackedApplications.length}
              </span>
            </div>
          </div>

          {trackedApplications.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-base font-semibold text-[var(--dp-text)]">
                No tracked applications yet
              </p>
              <p className="mt-1.5 text-sm text-[var(--dp-text-secondary)]">
                Track any role from Jobs or Map to follow stages and prep.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--dp-inset-border)]">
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
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-l-2 px-6 py-5 transition-colors ${
                      isSelected
                        ? 'border-l-[var(--dp-accent)] bg-[var(--dp-accent-soft)]'
                        : 'border-l-transparent hover:bg-[var(--dp-inset-bg)]'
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
                        <h3 className="truncate text-base font-semibold text-[var(--dp-text)]">
                          {app.company} — {app.role}
                        </h3>
                        {metaParts.length > 0 && (
                          <p className="mt-0.5 truncate text-sm text-[var(--dp-text-secondary)]">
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
                              <span className="dp-inset rounded-full px-2.5 py-0.5 text-xs font-medium text-[var(--dp-text-secondary)] tabular-nums">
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
                        className={`career-select h-9 rounded-full px-3.5 text-xs font-semibold cursor-pointer focus:outline-none ${STAGE_STYLE[app.stage]}`}
                      >
                        <option value="Applied">Applied</option>
                        <option value="Shortlisted">Shortlisted</option>
                        <option value="Interview">Interview</option>
                        <option value="Offer">Offer</option>
                        <option value="Rejected">Rejected</option>
                      </select>

                      <HoverNeonAIButton
                        className="ch-ai-glow"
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
            className="dp-card lg:col-span-5 overflow-hidden flex flex-col"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-6 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-lg font-semibold text-[var(--dp-text)]">
                    Technical Prep — {activeApp.company}
                  </h2>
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
                <p className="mt-0.5 truncate text-sm text-[var(--dp-text-secondary)]">
                  {activeApp.role.split('(')[0].trim()} •{' '}
                  {activeJob?.location ?? 'India'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activePrep && (
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${PASTEL_PILL_CLASSES.mint}`}
                  >
                    {activePrep.skillMatchPct}% Match
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedAppId(null)}
                  aria-label="Close technical prep drawer"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--dp-text-secondary)] hover:bg-[var(--dp-accent-soft)] hover:text-[var(--dp-text)] cursor-pointer"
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
                      className="h-16 rounded-xl bg-[var(--dp-inset-bg)] animate-pulse"
                    />
                  ))}
                </div>
              ) : activePrepError && !activePrep ? (
                <div
                  role="alert"
                  className="ch-alert-danger rounded-xl p-6 text-center space-y-3"
                >
                  <p className="text-base font-semibold">
                    Unable to load prep
                  </p>
                  <p className="text-sm opacity-90">{activePrepError}</p>
                  <button
                    type="button"
                    onClick={handleGenerateMore}
                    className="dp-btn-primary inline-flex h-10 items-center px-5 text-sm font-semibold cursor-pointer"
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
                        className="dp-inset rounded-xl p-4 space-y-2"
                      >
                        <span
                          className={`inline-flex items-center rounded-full px-3 py-0.5 text-xs font-semibold ${getPastelChipClass(
                            item.category,
                          )}`}
                        >
                          {item.category}
                        </span>
                        <p className="text-sm text-[var(--dp-text)] leading-relaxed">
                          {idx + 1}. {item.question}
                        </p>
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => toggleHint(idx)}
                          className="inline-flex items-center gap-1 pt-0.5 text-xs font-semibold text-[var(--dp-text-secondary)] hover:text-[var(--dp-text)] cursor-pointer"
                        >
                          {isOpen ? (
                            <ChevronDown className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                          )}
                          <span>{isOpen ? 'Hide Hint' : 'View Hint'}</span>
                        </button>
                        {isOpen && (
                          <p className="rounded-xl border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-3.5 py-2.5 text-sm text-[var(--dp-text)] leading-relaxed">
                            {item.hint}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : null}

              <HoverNeonAIButton
                className="ch-ai-glow"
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
