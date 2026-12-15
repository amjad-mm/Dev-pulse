import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  Copy,
  Globe,
  Mail,
  MapPin,
  Phone,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { CompanyLogo, cleanCompanyName } from '@/components/ui/CompanyLogo';
import { HoverNeonAIButton } from '@/components/ui/HoverNeonAIButton';
import {
  classifyJobDomain,
  computeJobSkillMatchPct,
  extractRealTechStack,
  getITDomainLabel,
  IT_DOMAIN_OPTIONS,
  type ITDomainId,
  matchesITDomainAndQuery,
} from '@/features/job-map/constants/it-domains';
import { haversineKm } from '@/features/job-map/lib/filter-engine';
import type { JobListing } from '@/shared/types/devpulse';
import { buildDirectApplyMailto, toSafeHttpUrl } from '@/utils/career-safety';
import { cn } from '@/utils/cn';
import type { NearMeLocation } from '../hooks/usePriorityLocation';
import {
  getITDomainChipClass,
  getPastelChipClass,
  PASTEL_PILL_CLASSES,
} from '../lib/pastel-tokens';
import { PriorityLocationBar } from './PriorityLocationBar';
import { SilentIssueReportControl } from './SilentIssueReportControl';

type ExperienceFilter = 'all' | 'fresher' | '1-3' | '3+';
type WorkModeFilter = 'all' | 'Onsite' | 'Hybrid' | 'Remote';

interface JobBoardViewProps {
  jobs: JobListing[];
  userSkills: string[];
  resumeText?: string;
  trackedJobIds: Set<string>;
  liveLoading: boolean;
  liveError: string | null;
  onRetryLiveJobs: () => void;
  jobSource: 'all' | 'bridgeon';
  onChangeJobSource: (source: 'all' | 'bridgeon') => void;
  selectedDomain: ITDomainId;
  onChangeDomain: (domain: ITDomainId) => void;
  nearMe: NearMeLocation | null;
  interestedPlaces: string[];
  activePlaceChip: string | null;
  locating: boolean;
  locationError: string | null;
  onConnectBrowserLocation: () => Promise<NearMeLocation | null>;
  onSelectNearMePlace: (
    label: string,
    lat: number,
    lng: number,
    radiusKm?: number,
  ) => void;
  onChangeNearMeRadius: (radiusKm: number) => void;
  onClearNearMe: () => void;
  onTogglePlaceChip: (place: string) => void;
  onAddInterestedPlace: (place: string) => void;
  onRemoveInterestedPlace: (place: string) => void;
  onToggleBookmark: (job: JobListing) => void;
  onAnalyzeResume: (job: JobListing) => void;
  onTrackApplication: (job: JobListing) => void;
  onToast: (message: string) => void;
  /** Opens Prep Kit so the user can add a resume for personalized matching. */
  onOpenPrepKit?: () => void;
  /** Saved-tab mode: shows only bookmarked roles with a dedicated empty state. */
  onlySaved?: boolean;
  /** Career settings default work mode; null/'any' means no default filter. */
  defaultWorkMode?: 'onsite' | 'hybrid' | 'remote' | null;
}

const EXPERIENCE_OPTIONS: ReadonlyArray<{ id: ExperienceFilter; label: string }> = [
  { id: 'all', label: 'All Levels' },
  { id: 'fresher', label: 'Fresher / Intern' },
  { id: '1-3', label: '1–3 Yrs' },
  { id: '3+', label: '3+ Yrs' },
];

const WORK_MODE_OPTIONS: ReadonlyArray<{ id: WorkModeFilter; label: string }> = [
  { id: 'all', label: 'All Modes' },
  { id: 'Onsite', label: 'Onsite' },
  { id: 'Hybrid', label: 'Hybrid' },
  { id: 'Remote', label: 'Remote' },
];

function isValidEmail(value?: string | null): boolean {
  const trimmed = (value ?? '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

function sanitizeContactValue(value?: string | null): string | null {
  const trimmed = (value ?? '').trim();
  if (!trimmed || /^(nan|null|undefined|none)$/i.test(trimmed)) return null;
  return trimmed;
}

function computeSmartMatchScore(
  job: JobListing,
  realSkills: string[],
  userSkills: string[],
  resumeText = '',
): number | null {
  return computeJobSkillMatchPct(realSkills, job.title, userSkills, resumeText);
}

/**
 * Fallback ordering for "Best Fit" when there is no resume/skills signal:
 * surface roles with verified, directly actionable hiring contacts first.
 */
function computeVerifiedRoleScore(job: JobListing): number {
  let score = 0;
  if (isValidEmail(job.hrEmail)) score += 4;
  if (sanitizeContactValue(job.hrPhone)) score += 2;
  if (toSafeHttpUrl(job.applyUrl)) score += 2;
  if (
    /fresher|intern|trainee|junior/i.test(`${job.title} ${job.type}`)
  ) {
    score += 2;
  }
  return score;
}

function matchesExperienceFilter(
  job: JobListing,
  exp: ExperienceFilter,
): boolean {
  if (exp === 'all') return true;
  const text = `${job.title} ${job.type} ${job.requirements.join(' ')}`.toLowerCase();
  if (exp === 'fresher') {
    return (
      job.type.toLowerCase().includes('intern') ||
      /fresher|intern|0-1|0-2|entry|junior|trainee/.test(text)
    );
  }
  if (exp === '1-3') {
    return /1-3|1\+|2\+|1 to 3|mid/.test(text);
  }
  return /3\+|4\+|5\+|senior|lead|staff|architect/.test(text);
}

export function JobBoardView({
  jobs,
  userSkills,
  resumeText = '',
  trackedJobIds,
  liveLoading,
  liveError,
  onRetryLiveJobs,
  jobSource,
  onChangeJobSource,
  selectedDomain,
  onChangeDomain,
  nearMe,
  interestedPlaces,
  activePlaceChip,
  locating,
  locationError,
  onConnectBrowserLocation,
  onSelectNearMePlace,
  onChangeNearMeRadius,
  onClearNearMe,
  onTogglePlaceChip,
  onAddInterestedPlace,
  onRemoveInterestedPlace,
  onToggleBookmark,
  onAnalyzeResume,
  onTrackApplication,
  onToast,
  onOpenPrepKit,
  onlySaved = false,
  defaultWorkMode = null,
}: JobBoardViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [experienceFilter, setExperienceFilter] = useState<ExperienceFilter>('all');
  const [workModeFilter, setWorkModeFilter] = useState<WorkModeFilter>(() => {
    if (defaultWorkMode === 'onsite') return 'Onsite';
    if (defaultWorkMode === 'hybrid') return 'Hybrid';
    if (defaultWorkMode === 'remote') return 'Remote';
    return 'all';
  });

  useEffect(() => {
    if (defaultWorkMode === 'onsite') setWorkModeFilter('Onsite');
    else if (defaultWorkMode === 'hybrid') setWorkModeFilter('Hybrid');
    else if (defaultWorkMode === 'remote') setWorkModeFilter('Remote');
    else setWorkModeFilter('all');
  }, [defaultWorkMode]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [smartMatchActive, setSmartMatchActive] = useState(false);
  const [bestFitHintDismissed, setBestFitHintDismissed] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'email' | 'phone' | null>(null);

  const filtersRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!filtersOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (filtersRef.current && !filtersRef.current.contains(e.target as Node)) {
        setFiltersOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFiltersOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [filtersOpen]);

  const savedJobs = useMemo(() => jobs.filter((j) => j.saved), [jobs]);

  // "Best Fit" is only honest when the user supplied real skills or a resume.
  // Without a signal it ranks top verified roles instead of hiding everything.
  const hasMatchSignal = useMemo(
    () =>
      userSkills.some((skill) => skill.trim().length > 0) ||
      resumeText.trim().length > 0,
    [userSkills, resumeText],
  );
  const effectiveSmartMatch = smartMatchActive && hasMatchSignal;

  const enrichedJobs = useMemo(() => {
    return jobs.map((job) => {
      const distanceKm =
        nearMe && typeof job.lat === 'number' && typeof job.lng === 'number'
          ? haversineKm(nearMe.lat, nearMe.lng, job.lat, job.lng)
          : undefined;
      const realSkills = extractRealTechStack(job.title, job.skills);
      const computedMatch = computeSmartMatchScore(
        job,
        realSkills,
        userSkills,
        resumeText,
      );
      const resolvedDomain = classifyJobDomain(
        job.title,
        realSkills,
        undefined,
        job.summary,
      );
      return {
        ...job,
        skills: realSkills,
        requiredSkills: realSkills,
        distanceKm,
        computedMatch,
        verifiedScore: computeVerifiedRoleScore(job),
        resolvedDomain,
      };
    });
  }, [jobs, nearMe, userSkills, resumeText]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (jobSource !== 'all') count += 1;
    if (selectedDomain !== 'all') count += 1;
    if (experienceFilter !== 'all') count += 1;
    if (workModeFilter !== 'all') count += 1;
    if (savedOnly) count += 1;
    return count;
  }, [jobSource, selectedDomain, experienceFilter, workModeFilter, savedOnly]);

  const filteredJobs = useMemo(() => {
    const placeFilter = activePlaceChip?.trim().toLowerCase() ?? '';

    const list = enrichedJobs.filter((job) => {
      if ((onlySaved || savedOnly) && !job.saved) return false;

      if (jobSource === 'bridgeon') {
        const isPartner =
          /bridgeon|google|vodafone|tcs|zoho|ibs/i.test(job.company);
        if (!isPartner) return false;
      }

      if (workModeFilter !== 'all') {
        if (workModeFilter === 'Remote') {
          if (!job.remote && job.workMode !== 'Remote') return false;
        } else if (job.workMode !== workModeFilter) {
          return false;
        }
      }

      if (!matchesExperienceFilter(job, experienceFilter)) {
        return false;
      }

      if (nearMe && placeFilter !== 'remote') {
        if (job.distanceKm === undefined || job.distanceKm > nearMe.radiusKm) {
          return false;
        }
      }

      if (placeFilter) {
        if (placeFilter === 'remote') {
          if (!job.remote && job.workMode !== 'Remote') return false;
        } else {
          const hay = `${job.location} ${job.hubName ?? ''} ${job.companyLine}`.toLowerCase();
          if (!hay.includes(placeFilter)) return false;
        }
      }

      if (
        !matchesITDomainAndQuery(
          {
            title: job.title,
            techStack: job.skills,
            companyName: job.company,
            city: job.location,
            hubName: job.hubName,
            summary: job.summary,
            itDomain: job.resolvedDomain,
          },
          selectedDomain,
          searchQuery,
        )
      ) {
        return false;
      }

      if (
        effectiveSmartMatch &&
        (job.computedMatch === null || job.computedMatch <= 0)
      ) {
        return false;
      }

      return true;
    });

    list.sort((a, b) => {
      const matchA = a.computedMatch ?? -1;
      const matchB = b.computedMatch ?? -1;
      if (smartMatchActive && !hasMatchSignal) {
        if (b.verifiedScore !== a.verifiedScore) {
          return b.verifiedScore - a.verifiedScore;
        }
      } else if (effectiveSmartMatch && matchB !== matchA) {
        return matchB - matchA;
      }
      if (nearMe) {
        const da = a.distanceKm ?? Number.POSITIVE_INFINITY;
        const db = b.distanceKm ?? Number.POSITIVE_INFINITY;
        if (Math.abs(da - db) > 2) return da - db;
      }
      return matchB - matchA;
    });

    return list;
  }, [
    enrichedJobs,
    savedOnly,
    onlySaved,
    jobSource,
    workModeFilter,
    experienceFilter,
    activePlaceChip,
    selectedDomain,
    searchQuery,
    smartMatchActive,
    hasMatchSignal,
    effectiveSmartMatch,
    nearMe,
  ]);

  const selectedJob = useMemo(
    () => enrichedJobs.find((j) => j.id === selectedJobId) ?? null,
    [enrichedJobs, selectedJobId],
  );
  const selectedDirectApplyMailto = selectedJob
    ? buildDirectApplyMailto({
        hrEmail: selectedJob.hrEmail,
        jobTitle: selectedJob.title,
        companyName: selectedJob.company,
      })
    : null;
  const selectedHrPhone = sanitizeContactValue(selectedJob?.hrPhone);
  const selectedTelHref = selectedHrPhone
    ? `tel:${selectedHrPhone.replace(/[^\d+]/g, '')}`
    : null;
  const selectedSafeApplyUrl = toSafeHttpUrl(selectedJob?.applyUrl);
  const selectedSafeWebsiteUrl = toSafeHttpUrl(selectedJob?.websiteUrl);
  const selectedOfficialPortal = selectedSafeApplyUrl
    ? { url: selectedSafeApplyUrl, label: 'Official Site ↗' }
    : selectedSafeWebsiteUrl
      ? { url: selectedSafeWebsiteUrl, label: 'Company Website ↗' }
      : null;

  const handleCopyContact = async (value: string, field: 'email' | 'phone') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 1800);
    } catch {
      // Clipboard blocked cleanly ignored
    }
  };

  const resetAllBoardFilters = () => {
    onChangeJobSource('all');
    onChangeDomain('all');
    setExperienceFilter('all');
    setWorkModeFilter('all');
    setSavedOnly(false);
    setSearchQuery('');
    setSmartMatchActive(false);
    if (nearMe) onClearNearMe();
    if (activePlaceChip) onTogglePlaceChip(activePlaceChip);
  };

  return (
    <div className="space-y-5">
      {/* Single-Row Unified Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Search + Compact Location Popover */}
        <div className="flex flex-1 min-w-[260px] flex-wrap items-center gap-2.5">
          <div className="relative flex flex-1 min-w-[210px] max-w-md items-center">
            <Search
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-secondary-text"
              aria-hidden="true"
            />
            <input
              id="job-board-search"
              name="jobBoardSearch"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search roles, companies, skills..."
              aria-label="Search roles, companies, or skills"
              className="h-10 w-full rounded-full border border-border bg-light-surface pl-10 pr-4 text-sm text-primary-text placeholder:text-secondary-text focus:border-accent-border focus:outline-none"
            />
          </div>

          <PriorityLocationBar
            nearMe={nearMe}
            interestedPlaces={interestedPlaces}
            activePlaceChip={activePlaceChip}
            locating={locating}
            locationError={locationError}
            onConnectBrowserLocation={onConnectBrowserLocation}
            onSelectNearMePlace={onSelectNearMePlace}
            onChangeNearMeRadius={onChangeNearMeRadius}
            onClearNearMe={onClearNearMe}
            onTogglePlaceChip={onTogglePlaceChip}
            onAddInterestedPlace={onAddInterestedPlace}
            onRemoveInterestedPlace={onRemoveInterestedPlace}
          />
        </div>

        {/* Right: Filters Popover + Best Fit */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div ref={filtersRef} className="relative">
            <button
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              aria-expanded={filtersOpen}
              aria-haspopup="dialog"
              className={cn(
                'inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap',
                filtersOpen || activeFilterCount > 0
                  ? 'border-accent bg-accent text-accent-contrast'
                  : 'border-border bg-light-surface text-primary-text hover:bg-workspace',
              )}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>
                {activeFilterCount > 0 ? `Filters (${activeFilterCount})` : 'Filters'}
              </span>
              <ChevronDown
                className={cn(
                  'h-4 w-4 transition-transform',
                  filtersOpen && 'rotate-180',
                )}
                aria-hidden="true"
              />
            </button>

            {filtersOpen && (
              <div
                role="dialog"
                aria-label="Job filters"
                className="absolute right-0 top-12 z-40 w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-light-surface p-5 shadow-xl space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-primary-text">
                    Filter Opportunities
                  </h3>
                  <div className="flex items-center gap-2">
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={resetAllBoardFilters}
                        className="text-xs font-medium text-secondary-text hover:text-primary-text cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setFiltersOpen(false)}
                      aria-label="Close filters"
                      className="flex h-7 w-7 items-center justify-center rounded-full text-secondary-text hover:bg-light-surface-subtle hover:text-primary-text cursor-pointer"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Source */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-primary-text">
                    Role Source
                  </span>
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-workspace p-1">
                    {(
                      [
                        { id: 'all', label: 'All IT Roles' },
                        { id: 'bridgeon', label: 'Bridgeon Partners' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={jobSource === opt.id}
                        onClick={() => onChangeJobSource(opt.id)}
                        className={cn(
                          'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                          jobSource === opt.id
                            ? 'bg-accent text-accent-contrast'
                            : 'text-secondary-text hover:text-primary-text',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* IT Domains */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-primary-text">
                    IT Domain
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {IT_DOMAIN_OPTIONS.map((domain) => {
                      const active = selectedDomain === domain.id;
                      return (
                        <button
                          key={domain.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onChangeDomain(domain.id)}
                          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${getITDomainChipClass(
                            domain.id,
                            active,
                          )}`}
                        >
                          {domain.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Experience */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-primary-text">
                    Experience
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {EXPERIENCE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={experienceFilter === opt.id}
                        onClick={() => setExperienceFilter(opt.id)}
                        className={cn(
                          'rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                          experienceFilter === opt.id
                            ? 'border-accent bg-accent text-accent-contrast font-semibold'
                            : 'border-border bg-light-surface text-primary-text hover:bg-workspace',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Work Mode */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-primary-text">
                    Work Mode
                  </span>
                  <div className="grid grid-cols-4 gap-1 rounded-xl border border-border bg-workspace p-1">
                    {WORK_MODE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={workModeFilter === opt.id}
                        onClick={() => setWorkModeFilter(opt.id)}
                        className={cn(
                          'rounded-lg px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                          workModeFilter === opt.id
                            ? 'bg-accent text-accent-contrast font-semibold'
                            : 'text-secondary-text hover:text-primary-text',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Saved Toggle */}
                <div className="flex items-center justify-between border-t border-border pt-3">
                  <span className="text-sm font-medium text-primary-text">
                    Saved Roles Only ({savedJobs.length})
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={savedOnly}
                    aria-label="Filter saved roles only"
                    onClick={() => setSavedOnly((prev) => !prev)}
                    className={cn(
                      'relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors cursor-pointer',
                      savedOnly ? 'bg-accent' : 'bg-border',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-block h-4.5 w-4.5 rounded-full shadow-xs transition-transform',
                      savedOnly ? 'bg-accent-contrast' : 'bg-white',
                        savedOnly ? 'translate-x-4.5' : 'translate-x-0.5',
                      )}
                    />
                  </button>
                </div>
              </div>
            )}
          </div>

          <HoverNeonAIButton
            aria-pressed={smartMatchActive}
            active={smartMatchActive}
            onClick={() => {
              setSmartMatchActive((prev) => {
                const next = !prev;
                onToast(
                  next
                    ? hasMatchSignal
                      ? 'Best Fit on — prioritizing high stack alignment'
                      : 'Best Fit on — showing top verified IT roles'
                    : 'Showing all matching roles',
                );
                return next;
              });
            }}
          >
            {smartMatchActive ? 'Best Fit · On' : 'Best Fit'}
          </HoverNeonAIButton>
        </div>
      </div>

      {smartMatchActive && !hasMatchSignal && !bestFitHintDismissed && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-workspace px-3.5 py-2.5 text-xs text-primary-text">
          <span className="min-w-0">
            Showing top verified IT roles — add your resume in Prep Kit for personalized skill matching
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            {onOpenPrepKit && (
              <button
                type="button"
                onClick={onOpenPrepKit}
                className="rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                Open Prep Kit →
              </button>
            )}
            <button
              type="button"
              onClick={() => setBestFitHintDismissed(true)}
              aria-label="Dismiss Best Fit hint"
              className="flex h-7 w-7 items-center justify-center rounded-full text-secondary-text hover:bg-light-surface-subtle hover:text-primary-text cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Full-width, balanced readable job list */}
      <section
        aria-label="Open IT opportunities"
        className="mx-auto w-full max-w-5xl space-y-4"
      >
          {liveLoading && jobs.length === 0 ? (
            Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-44 rounded-2xl border border-border bg-light-surface p-6 animate-pulse flex flex-col justify-between"
              >
                <div className="flex items-center gap-3.5">
                  <div className="h-11 w-11 rounded-xl bg-light-surface-subtle" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 w-1/2 rounded bg-light-surface-subtle" />
                    <div className="h-3.5 w-1/3 rounded bg-light-surface-subtle" />
                  </div>
                </div>
                <div className="h-6 w-2/3 rounded bg-light-surface-subtle" />
              </div>
            ))
          ) : liveError && jobs.length === 0 ? (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50/50 p-8 text-center"
            >
              <p className="text-base font-semibold text-primary-text">
                Unable to load live opportunities
              </p>
              <p className="mt-1.5 text-sm text-secondary-text">{liveError}</p>
              <button
                type="button"
                onClick={onRetryLiveJobs}
                className="mt-4 h-10 rounded-full bg-accent px-5 text-sm font-semibold text-accent-contrast hover:opacity-90 cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : filteredJobs.length === 0 ? (
            onlySaved && savedJobs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-light-surface p-10 text-center">
                <p className="text-base font-semibold text-primary-text">
                  Nothing saved yet
                </p>
                <p className="mt-1.5 text-sm text-secondary-text">
                  No saved roles yet — bookmark any role from Jobs or India Map
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-border bg-light-surface p-10 text-center">
                <p className="text-base font-semibold text-primary-text">
                  No matching roles for this filter
                </p>
                <p className="mt-1.5 text-sm text-secondary-text">
                  Adjust your search, location, or active filters to see more roles.
                </p>
                <button
                  type="button"
                  onClick={resetAllBoardFilters}
                  className="mt-4 h-10 rounded-full bg-accent px-5 text-sm font-semibold text-accent-contrast hover:opacity-90 cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            )
          ) : (
            filteredJobs.map((job) => {
              const isTracked = trackedJobIds.has(job.id);
              const companyName = cleanCompanyName(job.company);
              const domainLabel = getITDomainLabel(job.resolvedDomain, false);
              const visibleSkills = job.skills.slice(0, 4);
              const extraSkillsCount = Math.max(0, job.skills.length - 4);
              const cardHasHrEmail = isValidEmail(job.hrEmail);
              const cardHasHrPhone = Boolean(sanitizeContactValue(job.hrPhone));
              const cardHasPortal = Boolean(
                toSafeHttpUrl(job.applyUrl) || toSafeHttpUrl(job.websiteUrl),
              );
              const hasApplyChannels =
                cardHasHrEmail || cardHasHrPhone || cardHasPortal;

              return (
                <article
                  key={job.id}
                  className="rounded-2xl border border-border bg-light-surface p-5 sm:p-6 transition-colors hover:border-accent-border"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex items-start gap-4 min-w-0">
                      <CompanyLogo
                        name={companyName}
                        logoUrl={job.logoUrl}
                        websiteUrl={job.websiteUrl}
                        hrEmail={job.hrEmail}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <h2 className="text-base sm:text-lg font-semibold text-primary-text leading-snug">
                          {job.title}
                        </h2>
                        <p className="mt-1 text-sm text-secondary-text flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-medium text-primary-text">
                            {companyName}
                          </span>
                          <span aria-hidden="true">•</span>
                          <span>{job.location}</span>
                          <span aria-hidden="true">•</span>
                          <span>{job.workMode}</span>
                          {job.distanceKm !== undefined && (
                            <>
                              <span aria-hidden="true">•</span>
                              <span className="text-emerald-700 font-medium">
                                {Math.round(job.distanceKm)} km away
                              </span>
                            </>
                          )}
                        </p>

                        {/* Salary + Match + Type + Domain Pills */}
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold tabular-nums ${
                              job.compensation === 'Not disclosed'
                                ? 'border-border bg-workspace text-secondary-text font-medium'
                                : PASTEL_PILL_CLASSES.mint
                            }`}
                          >
                            {job.compensation}
                          </span>
                          {job.computedMatch !== null && job.computedMatch > 0 && (
                            <span
                              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold tabular-nums ${PASTEL_PILL_CLASSES.mint}`}
                            >
                              {job.computedMatch}% Match
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${getPastelChipClass(
                              job.type,
                            )}`}
                          >
                            {job.type}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${getITDomainChipClass(
                              job.resolvedDomain,
                              false,
                            )}`}
                          >
                            {domainLabel}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Top-right Actions */}
                    <div className="flex items-center gap-2 shrink-0 self-start">
                      <button
                        type="button"
                        onClick={() => setSelectedJobId(job.id)}
                        className="inline-flex h-10 items-center justify-center rounded-full bg-accent px-5 text-sm font-semibold text-accent-contrast hover:opacity-90 transition-colors cursor-pointer"
                      >
                        {isTracked ? 'Tracked' : 'View & Apply'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleBookmark(job)}
                        aria-label={
                          job.saved
                            ? `Remove ${job.title} from Saved Roles`
                            : `Save ${job.title}`
                        }
                        aria-pressed={job.saved}
                        className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                          job.saved
                            ? 'border-accent bg-accent text-accent-contrast'
                            : 'border-border bg-light-surface text-primary-text hover:bg-workspace'
                        }`}
                      >
                        <Bookmark
                          className="h-4 w-4"
                          fill={job.saved ? 'currentColor' : 'none'}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Stack Chips + Apply Channel Indicators + Timestamp */}
                  <div className="mt-4 flex flex-wrap items-start justify-between gap-3 pt-3.5 border-t border-border">
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {visibleSkills.map((skill) => (
                          <span
                            key={skill}
                            className={`rounded-full px-3 py-1 text-xs font-medium ${getPastelChipClass(
                              skill,
                            )}`}
                          >
                            {skill}
                          </span>
                        ))}
                        {extraSkillsCount > 0 && (
                          <span className="rounded-full border border-border bg-workspace px-2.5 py-1 text-xs font-medium text-secondary-text tabular-nums">
                            +{extraSkillsCount}
                          </span>
                        )}
                      </div>
                      {hasApplyChannels && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {cardHasHrEmail && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-700">
                              <Mail className="h-3 w-3" aria-hidden="true" />
                              Direct HR Email
                            </span>
                          )}
                          {cardHasHrPhone && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700">
                              <Phone className="h-3 w-3" aria-hidden="true" />
                              HR Phone
                            </span>
                          )}
                          {cardHasPortal && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-workspace px-2.5 py-1 text-[11px] font-medium text-secondary-text">
                              <Globe className="h-3 w-3" aria-hidden="true" />
                              Official Site
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <span className="text-xs text-secondary-text tabular-nums">
                      {job.postedAgo}
                    </span>
                  </div>
                </article>
              );
            })
          )}
      </section>

      {/* Job Detail Slide-Over Modal / Drawer */}
      {selectedJob && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-[1px]"
          onClick={() => setSelectedJobId(null)}
        >
          <aside
            aria-label="Role details"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col border-l border-border bg-light-surface shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <CompanyLogo
                  name={selectedJob.company}
                  logoUrl={selectedJob.logoUrl}
                  websiteUrl={selectedJob.websiteUrl}
                  hrEmail={selectedJob.hrEmail}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-primary-text">
                    {cleanCompanyName(selectedJob.company)}
                  </p>
                  <p className="truncate text-sm text-secondary-text flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{selectedJob.location}</span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onToggleBookmark(selectedJob)}
                  aria-label="Bookmark role"
                  className={`flex h-9 w-9 items-center justify-center rounded-full border cursor-pointer ${
                    selectedJob.saved
                      ? 'border-accent bg-accent text-accent-contrast'
                      : 'border-border bg-light-surface text-primary-text hover:bg-workspace'
                  }`}
                >
                  <Bookmark
                    className="h-4 w-4"
                    fill={selectedJob.saved ? 'currentColor' : 'none'}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedJobId(null)}
                  aria-label="Close role details"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-border text-secondary-text hover:bg-workspace cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-primary-text leading-snug">
                  {selectedJob.title}
                </h2>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${PASTEL_PILL_CLASSES.mint}`}
                  >
                    {selectedJob.compensation}
                  </span>
                  {selectedJob.computedMatch !== null &&
                    selectedJob.computedMatch > 0 && (
                      <span
                        className={`rounded-full border px-3 py-1 text-xs font-semibold ${PASTEL_PILL_CLASSES.mint}`}
                      >
                        {selectedJob.computedMatch}% Stack Match
                      </span>
                    )}
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${getPastelChipClass(
                      selectedJob.workMode,
                    )}`}
                  >
                    {selectedJob.workMode}
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${getPastelChipClass(
                      selectedJob.type,
                    )}`}
                  >
                    {selectedJob.type}
                  </span>
                </div>
              </div>

              {selectedJob.skills.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedJob.skills.map((skill) => (
                    <span
                      key={skill}
                      className={`rounded-full px-3 py-1 text-xs font-medium ${getPastelChipClass(
                        skill,
                      )}`}
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}

              <p className="text-sm text-secondary-text leading-relaxed">
                {selectedJob.summary}
              </p>

              {selectedJob.requirements.length > 0 && (
                <div className="rounded-xl border border-border bg-workspace p-4 space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-primary-text">
                    Key Qualifications
                  </h3>
                  <ul className="list-disc pl-4 space-y-1.5 text-sm text-secondary-text leading-relaxed">
                    {selectedJob.requirements.map((req, idx) => (
                      <li key={idx}>{req}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* How to Apply — crystal-clear primary channels */}
              <div className="overflow-hidden rounded-xl border border-border bg-light-surface">
                <div className="flex items-center justify-between border-b border-border bg-workspace px-4 py-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-primary-text">
                    How to Apply
                  </h3>
                  {trackedJobIds.has(selectedJob.id) && (
                    <span className="rounded-full border border-emerald-200/70 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      Tracked
                    </span>
                  )}
                </div>

                <div className="divide-y divide-border">
                  {selectedDirectApplyMailto && selectedJob.hrEmail && (
                    <div className="space-y-2.5 px-4 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5 font-mono text-xs text-primary-text">
                          <Mail
                            className="h-3.5 w-3.5 shrink-0 text-secondary-text"
                            aria-hidden="true"
                          />
                          <span className="truncate">{selectedJob.hrEmail}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyContact(selectedJob.hrEmail!, 'email')
                          }
                          aria-label="Copy HR email"
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-primary-text hover:bg-workspace cursor-pointer"
                        >
                          {copiedField === 'email' ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-700" />
                              <span className="text-emerald-700">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy Email</span>
                            </>
                          )}
                        </button>
                      </div>
                      <a
                        href={selectedDirectApplyMailto}
                        className="flex w-full items-center justify-center gap-1.5 rounded-full bg-accent px-3.5 py-2 text-xs font-semibold text-accent-contrast hover:opacity-90 transition-colors"
                      >
                        <Mail
                          className="h-3.5 w-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Apply via Email</span>
                      </a>
                    </div>
                  )}

                  {selectedHrPhone && selectedTelHref && (
                    <div className="flex items-center justify-between gap-2 px-4 py-3">
                      <a
                        href={selectedTelHref}
                        className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-primary-text underline-offset-2 hover:text-accent-border hover:underline"
                      >
                        <Phone
                          className="h-3.5 w-3.5 shrink-0 text-secondary-text"
                          aria-hidden="true"
                        />
                        <span className="truncate">Call HR · {selectedHrPhone}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyContact(selectedHrPhone, 'phone')}
                        aria-label="Copy HR phone number"
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-primary-text hover:bg-workspace cursor-pointer"
                      >
                        {copiedField === 'phone' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                            <span className="text-emerald-700">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy Phone</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {selectedOfficialPortal && (
                    <a
                      href={selectedOfficialPortal.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center justify-center gap-1.5 px-4 py-3 text-sm font-medium text-primary-text hover:bg-workspace"
                    >
                      <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{selectedOfficialPortal.label}</span>
                    </a>
                  )}

                  {!selectedDirectApplyMailto &&
                    !selectedHrPhone &&
                    !selectedOfficialPortal && (
                      <p className="px-4 py-3 text-xs text-secondary-text">
                        No direct contact channel listed for this role. Use Track
                        Application to log your application.
                      </p>
                    )}

                  <div className="grid grid-cols-2 gap-2 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => {
                        onAnalyzeResume(selectedJob);
                        setSelectedJobId(null);
                      }}
                      className="h-10 rounded-full border border-border bg-light-surface px-3 text-sm font-semibold text-primary-text hover:bg-workspace cursor-pointer"
                    >
                      Analyze Resume
                    </button>
                    <button
                      type="button"
                      disabled={trackedJobIds.has(selectedJob.id)}
                      onClick={() => {
                        onTrackApplication(selectedJob);
                        setSelectedJobId(null);
                      }}
                      className={`h-10 rounded-full px-3 text-sm font-semibold ${
                        trackedJobIds.has(selectedJob.id)
                          ? 'bg-emerald-50 text-emerald-700 cursor-default'
                          : 'bg-accent text-accent-contrast hover:opacity-90 cursor-pointer'
                      }`}
                    >
                      {trackedJobIds.has(selectedJob.id)
                        ? 'Tracked'
                        : 'Track Application'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Silent Issue Report */}
              <div className="pt-1">
                <SilentIssueReportControl
                  jobId={selectedJob.id}
                  jobTitle={selectedJob.title}
                  companyName={selectedJob.company}
                />
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
