import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  Copy,
  Mail,
  MapPin,
  Phone,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { CompanyLogo } from '@/components/ui/CompanyLogo';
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
import type { JobApplication, JobListing } from '@/shared/types/devpulse';
import { toSafeHttpUrl } from '@/utils/career-safety';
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
  applications: JobApplication[];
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
  onOpenApplications: () => void;
  onToast: (message: string) => void;
}

const STAGE_BADGE: Record<JobApplication['stage'], string> = {
  Applied: 'border border-sky-200/70 bg-sky-50 text-sky-700',
  Shortlisted: 'border border-emerald-200/70 bg-emerald-50 text-emerald-700',
  Interview: 'border border-amber-200/70 bg-amber-50 text-amber-800',
  Offer: 'border border-emerald-200/70 bg-emerald-50 text-emerald-700',
  Rejected: 'border border-rose-200/70 bg-rose-50 text-rose-700',
};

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

function computeSmartMatchScore(
  job: JobListing,
  realSkills: string[],
  userSkills: string[],
  resumeText = '',
): number | null {
  return computeJobSkillMatchPct(realSkills, job.title, userSkills, resumeText);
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
  applications,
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
  onOpenApplications,
  onToast,
}: JobBoardViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [experienceFilter, setExperienceFilter] = useState<ExperienceFilter>('all');
  const [workModeFilter, setWorkModeFilter] = useState<WorkModeFilter>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [smartMatchActive, setSmartMatchActive] = useState(false);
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
      if (savedOnly && !job.saved) return false;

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

      if (smartMatchActive && (job.computedMatch === null || job.computedMatch <= 0)) {
        return false;
      }

      return true;
    });

    list.sort((a, b) => {
      const matchA = a.computedMatch ?? -1;
      const matchB = b.computedMatch ?? -1;
      if (smartMatchActive && matchB !== matchA) {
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
    jobSource,
    workModeFilter,
    experienceFilter,
    activePlaceChip,
    selectedDomain,
    searchQuery,
    smartMatchActive,
    nearMe,
  ]);

  const selectedJob = useMemo(
    () => enrichedJobs.find((j) => j.id === selectedJobId) ?? null,
    [enrichedJobs, selectedJobId],
  );
  const selectedSafeApplyUrl = toSafeHttpUrl(selectedJob?.applyUrl);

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
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400"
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
              className="h-10 w-full rounded-full border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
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

        {/* Right: Filters Popover + AI Smart Match */}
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
                  ? 'border-[#111827] bg-[#111827] text-white'
                  : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50',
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
                className="absolute right-0 top-12 z-40 w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-5 shadow-xl space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Filter Opportunities
                  </h3>
                  <div className="flex items-center gap-2">
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={resetAllBoardFilters}
                        className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setFiltersOpen(false)}
                      aria-label="Close filters"
                      className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Source */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-slate-700">
                    Role Source
                  </span>
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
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
                            ? 'bg-[#111827] text-white'
                            : 'text-slate-600 hover:text-slate-900',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* IT Domains */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-slate-700">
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
                  <span className="block text-xs font-semibold text-slate-700">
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
                            ? 'border-[#111827] bg-[#111827] text-white font-semibold'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Work Mode */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-slate-700">
                    Work Mode
                  </span>
                  <div className="grid grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
                    {WORK_MODE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={workModeFilter === opt.id}
                        onClick={() => setWorkModeFilter(opt.id)}
                        className={cn(
                          'rounded-lg px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                          workModeFilter === opt.id
                            ? 'bg-[#111827] text-white font-semibold'
                            : 'text-slate-600 hover:text-slate-900',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Saved Toggle */}
                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-sm font-medium text-slate-800">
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
                      savedOnly ? 'bg-[#111827]' : 'bg-slate-200',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform',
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
            onClick={() => {
              setSmartMatchActive((prev) => {
                const next = !prev;
                onToast(
                  next
                    ? 'AI Smart Match enabled — prioritizing high stack alignment'
                    : 'Showing all matching roles',
                );
                return next;
              });
            }}
            className={smartMatchActive ? 'ring-1 ring-slate-900' : undefined}
          >
            {smartMatchActive ? 'AI Smart Match · On' : 'AI Smart Match'}
          </HoverNeonAIButton>
        </div>
      </div>

      {/* Main 8/4 Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 8 Columns: Job List */}
        <section
          aria-label="Open IT opportunities"
          className="lg:col-span-8 space-y-4"
        >
          {liveLoading && jobs.length === 0 ? (
            Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-44 rounded-2xl border border-slate-200 bg-white p-6 animate-pulse flex flex-col justify-between"
              >
                <div className="flex items-center gap-3.5">
                  <div className="h-11 w-11 rounded-xl bg-slate-100" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 w-1/2 rounded bg-slate-100" />
                    <div className="h-3.5 w-1/3 rounded bg-slate-100" />
                  </div>
                </div>
                <div className="h-6 w-2/3 rounded bg-slate-100" />
              </div>
            ))
          ) : liveError && jobs.length === 0 ? (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50/50 p-8 text-center"
            >
              <p className="text-base font-semibold text-slate-900">
                Unable to load live opportunities
              </p>
              <p className="mt-1.5 text-sm text-slate-600">{liveError}</p>
              <button
                type="button"
                onClick={onRetryLiveJobs}
                className="mt-4 h-10 rounded-full bg-[#111827] px-5 text-sm font-semibold text-white hover:bg-[#1F2937] cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : filteredJobs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <p className="text-base font-semibold text-slate-900">
                No matching roles for this filter
              </p>
              <p className="mt-1.5 text-sm text-slate-500">
                Adjust your search, location, or active filters to see more roles.
              </p>
              <button
                type="button"
                onClick={resetAllBoardFilters}
                className="mt-4 h-10 rounded-full bg-[#111827] px-5 text-sm font-semibold text-white hover:bg-[#1F2937] cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            filteredJobs.map((job) => {
              const isTracked = trackedJobIds.has(job.id);
              const domainLabel = getITDomainLabel(job.resolvedDomain, false);
              const visibleSkills = job.skills.slice(0, 4);
              const extraSkillsCount = Math.max(0, job.skills.length - 4);

              return (
                <article
                  key={job.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 transition-colors hover:border-slate-300"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex items-start gap-4 min-w-0">
                      <CompanyLogo
                        companyName={job.company}
                        logoUrl={job.logoUrl}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <h2 className="text-base sm:text-lg font-semibold text-slate-900 leading-snug">
                          {job.title}
                        </h2>
                        <p className="mt-1 text-sm text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-medium text-slate-700">
                            {job.company}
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
                                ? 'border-slate-200 bg-slate-50 text-slate-500 font-medium'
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
                        className="inline-flex h-10 items-center justify-center rounded-full bg-[#111827] px-5 text-sm font-semibold text-white hover:bg-[#1F2937] transition-colors cursor-pointer"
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
                            ? 'border-[#111827] bg-[#111827] text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Bookmark
                          className="h-4 w-4"
                          fill={job.saved ? 'currentColor' : 'none'}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Stack Chips (Max 4 + N) + Timestamp Footer */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3.5 border-t border-slate-100">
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
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 tabular-nums">
                          +{extraSkillsCount}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-400 tabular-nums">
                      {job.postedAgo}
                    </span>
                  </div>
                </article>
              );
            })
          )}
        </section>

        {/* Right 4 Columns: Active Applications + Saved Roles */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="overflow-hidden rounded-2xl border border-violet-200/70 bg-white">
            <div className="flex items-center justify-between border-b border-violet-100/80 bg-violet-50/60 px-5 py-4">
              <h2 className="text-base font-semibold text-violet-950">
                Active Applications
              </h2>
              <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full border border-violet-200/70 bg-white px-2.5 text-xs font-semibold text-violet-700 tabular-nums">
                {applications.length}
              </span>
            </div>

            <div className="p-5">
              {applications.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No tracked applications yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {applications.slice(0, 3).map((app) => (
                    <div
                      key={app.id}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <p className="truncate font-medium text-slate-700">
                        <span className="text-slate-900 font-semibold">
                          {app.company}
                        </span>{' '}
                        — {app.role}
                      </p>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${STAGE_BADGE[app.stage]}`}
                      >
                        {app.stage}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={onOpenApplications}
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 hover:text-violet-700 cursor-pointer"
              >
                <span>View Application Tracker</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-sky-200/70 bg-white">
            <div className="flex items-center justify-between border-b border-sky-100/80 bg-sky-50/60 px-5 py-4">
              <div className="flex items-center gap-2">
                <Bookmark className="h-4 w-4 text-sky-700" aria-hidden="true" />
                <h2 className="text-base font-semibold text-sky-950">
                  Saved Roles
                </h2>
              </div>
              <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full border border-sky-200/70 bg-white px-2.5 text-xs font-semibold text-sky-700 tabular-nums">
                {savedJobs.length}
              </span>
            </div>

            <div className="p-5">
              {savedJobs.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Bookmark roles here or on the 3D Map.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {savedJobs.slice(0, 4).map((job) => (
                    <button
                      key={job.id}
                      type="button"
                      onClick={() => setSelectedJobId(job.id)}
                      className="block w-full truncate text-left text-sm text-slate-700 hover:text-slate-900 cursor-pointer"
                    >
                      <span className="font-semibold text-slate-900">
                        {job.company}
                      </span>{' '}
                      — {job.title}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => setSavedOnly((prev) => !prev)}
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 hover:text-sky-700 cursor-pointer"
              >
                <span>{savedOnly ? 'Show All Roles' : 'View Saved Roles'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Job Detail Slide-Over Modal / Drawer */}
      {selectedJob && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-[1px]"
          onClick={() => setSelectedJobId(null)}
        >
          <aside
            aria-label="Role details"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <CompanyLogo
                  companyName={selectedJob.company}
                  logoUrl={selectedJob.logoUrl}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-slate-900">
                    {selectedJob.company}
                  </p>
                  <p className="truncate text-sm text-slate-500 flex items-center gap-1">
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
                      ? 'border-[#111827] bg-[#111827] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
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
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 leading-snug">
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

              <p className="text-sm text-slate-600 leading-relaxed">
                {selectedJob.summary}
              </p>

              {selectedJob.requirements.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-800">
                    Key Qualifications
                  </h3>
                  <ul className="list-disc pl-4 space-y-1.5 text-sm text-slate-600 leading-relaxed">
                    {selectedJob.requirements.map((req, idx) => (
                      <li key={idx}>{req}</li>
                    ))}
                  </ul>
                </div>
              )}

              {(selectedJob.hrEmail || selectedJob.hrPhone) && (
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-800">
                    Direct HR Contact
                  </div>
                  <div className="divide-y divide-slate-100">
                    {selectedJob.hrEmail && (
                      <div className="flex items-center justify-between gap-2 px-4 py-3">
                        <span className="truncate font-mono text-xs text-slate-800 flex items-center gap-1.5">
                          <Mail className="h-3.5 w-3.5 text-slate-400" />
                          <span className="truncate">{selectedJob.hrEmail}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyContact(selectedJob.hrEmail!, 'email')
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          {copiedField === 'email' ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-700" />
                              <span className="text-emerald-700">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                    {selectedJob.hrPhone && (
                      <div className="flex items-center justify-between gap-2 px-4 py-3">
                        <span className="truncate font-mono text-xs text-slate-800 flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          <span className="truncate">{selectedJob.hrPhone}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyContact(selectedJob.hrPhone!, 'phone')
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          {copiedField === 'phone' ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-700" />
                              <span className="text-emerald-700">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Silent Issue Report */}
              <div className="pt-1">
                <SilentIssueReportControl
                  jobId={selectedJob.id}
                  companyId={selectedJob.companyId}
                  sourceView="job_board"
                  onSubmitted={onToast}
                />
              </div>
            </div>

            <div className="border-t border-slate-200 bg-white px-5 py-4 space-y-2">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onAnalyzeResume(selectedJob);
                    setSelectedJobId(null);
                  }}
                  className="h-10 rounded-full border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer"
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
                      : 'bg-[#111827] text-white hover:bg-[#1F2937] cursor-pointer'
                  }`}
                >
                  {trackedJobIds.has(selectedJob.id)
                    ? 'Tracked'
                    : 'Track Application'}
                </button>
              </div>
              {selectedSafeApplyUrl && (
                <a
                  href={selectedSafeApplyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  <span>Apply Externally</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
