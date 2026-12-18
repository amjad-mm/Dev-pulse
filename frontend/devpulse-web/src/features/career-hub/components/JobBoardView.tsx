import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bookmark,
  Briefcase,
  Check,
  ChevronDown,
  Copy,
  Globe,
  Laptop,
  Layers,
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
import { CardListSkeleton, InlinePulseDots } from '@/shared/ui/LoadingState';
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
  /** Live total active roles from the filtered exact count query. */
  totalCount?: number;
  /** True while more server pages remain for infinite scroll. */
  hasMore?: boolean;
  /** True while the next 18-role batch is loading. */
  loadingMore?: boolean;
  /** Requests the next 18-role batch. */
  onLoadMore?: () => void;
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
  totalCount = 0,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}: JobBoardViewProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSearchQuery = searchParams.get('q') ?? '';
  const [searchQuery, setSearchQuery] = useState(urlSearchQuery);

  useEffect(() => {
    setSearchQuery((prev) => (prev === urlSearchQuery ? prev : urlSearchQuery));
  }, [urlSearchQuery]);

  const updateSearchQuery = (value: string) => {
    setSearchQuery(value);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set('q', value);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );
  };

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
  const [postApplyPrompt, setPostApplyPrompt] = useState<{
    jobId: string;
    title: string;
    company: string;
  } | null>(null);
  const [loadMoreSentinelNode, setLoadMoreSentinelNode] =
    useState<HTMLDivElement | null>(null);
  const [loadMoreVisible, setLoadMoreVisible] = useState(false);

  const filtersRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!loadMoreSentinelNode || typeof IntersectionObserver === 'undefined') {
      return;
    }
    setLoadMoreVisible(false);
    const observer = new IntersectionObserver(
      (entries) => {
        setLoadMoreVisible(Boolean(entries[0]?.isIntersecting));
      },
      { rootMargin: '320px 0px' },
    );
    observer.observe(loadMoreSentinelNode);
    return () => observer.disconnect();
  }, [loadMoreSentinelNode]);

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

  // Auto-append the next 18-role batch only when matches are visible so an
  // empty client-filtered list can't trigger a runaway fetch loop.
  useEffect(() => {
    if (!loadMoreVisible) return;
    if (filteredJobs.length === 0) return;
    if (!hasMore || loadingMore || liveLoading || liveError) return;
    onLoadMore?.();
  }, [
    loadMoreVisible,
    filteredJobs.length,
    hasMore,
    loadingMore,
    liveLoading,
    liveError,
    onLoadMore,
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

  const postApplyPromptJob = postApplyPrompt
    ? (enrichedJobs.find((job) => job.id === postApplyPrompt.jobId) ?? null)
    : null;

  const handleExternalApplyClick = (job: JobListing) => {
    if (trackedJobIds.has(job.id)) return;
    setPostApplyPrompt({
      jobId: job.id,
      title: job.title,
      company: cleanCompanyName(job.company),
    });
    // Let the link's default mailto/tel/new-tab action fire before closing.
    window.setTimeout(() => {
      setSelectedJobId((prev) => (prev === job.id ? null : prev));
    }, 0);
  };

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
    updateSearchQuery('');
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
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--dp-text-secondary)]"
              aria-hidden="true"
            />
            <input
              id="job-board-search"
              name="jobBoardSearch"
              type="search"
              value={searchQuery}
              onChange={(e) => updateSearchQuery(e.target.value)}
              placeholder="Search roles, companies, skills..."
              aria-label="Search roles, companies, or skills"
              className="dp-input ch-input-pill h-10 w-full pl-10 pr-4 text-sm placeholder:text-[var(--dp-text-secondary)]"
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
                  ? 'border-[var(--dp-accent-border)] bg-[var(--dp-accent-soft)] text-[var(--dp-text)]'
                  : 'border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] text-[var(--dp-text)] hover:border-[var(--dp-accent-border)] hover:bg-[var(--dp-inset-bg)]',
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
                className="dp-card absolute right-0 top-12 z-40 w-[360px] max-w-[calc(100vw-2rem)] p-5 shadow-xl space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[var(--dp-text)]">
                    Filter Opportunities
                  </h3>
                  <div className="flex items-center gap-2">
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={resetAllBoardFilters}
                        className="text-xs font-medium text-[var(--dp-text-secondary)] hover:text-[var(--dp-text)] cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setFiltersOpen(false)}
                      aria-label="Close filters"
                      className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--dp-text-secondary)] hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)] cursor-pointer"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Source */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-[var(--dp-text)]">
                    Role Source
                  </span>
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] p-1">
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
                            ? 'bg-[var(--dp-accent-deep)] text-white'
                            : 'text-[var(--dp-text-secondary)] hover:text-[var(--dp-text)]',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* IT Domains */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-[var(--dp-text)]">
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
                  <span className="block text-xs font-semibold text-[var(--dp-text)]">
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
                            ? 'border-transparent bg-[var(--dp-accent-deep)] text-white font-semibold'
                            : 'border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] text-[var(--dp-text)] hover:bg-[var(--dp-inset-bg)]',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Work Mode */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-[var(--dp-text)]">
                    Work Mode
                  </span>
                  <div className="grid grid-cols-4 gap-1 rounded-xl border border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] p-1">
                    {WORK_MODE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={workModeFilter === opt.id}
                        onClick={() => setWorkModeFilter(opt.id)}
                        className={cn(
                          'rounded-lg px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                          workModeFilter === opt.id
                            ? 'bg-[var(--dp-accent-deep)] text-white font-semibold'
                            : 'text-[var(--dp-text-secondary)] hover:text-[var(--dp-text)]',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Saved Toggle */}
                <div className="flex items-center justify-between border-t border-[var(--dp-inset-border)] pt-3">
                  <span className="text-sm font-medium text-[var(--dp-text)]">
                    Saved Roles Only ({savedJobs.length})
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={savedOnly}
                    aria-label="Filter saved roles only"
                    onClick={() => setSavedOnly((prev) => !prev)}
                    className={cn(
                      'relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors cursor-pointer',
                      savedOnly
                        ? 'border-transparent bg-[var(--dp-accent-deep)]'
                        : 'border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)]',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-block h-4.5 w-4.5 rounded-full shadow-xs transition-transform',
                        savedOnly
                          ? 'translate-x-4.5 bg-[#ffffff]'
                          : 'translate-x-0.5 bg-[var(--dp-text-secondary)]',
                      )}
                    />
                  </button>
                </div>
              </div>
            )}
          </div>

          <HoverNeonAIButton
            className="ch-ai-glow"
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
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-3.5 py-2.5 text-xs text-[var(--dp-text-secondary)]">
          <span className="min-w-0">
            Showing top verified IT roles — add your resume in Prep Kit for personalized matching
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            {onOpenPrepKit && (
              <button
                type="button"
                onClick={onOpenPrepKit}
                className="dp-btn-primary px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Open Prep Kit →
              </button>
            )}
            <button
              type="button"
              onClick={() => setBestFitHintDismissed(true)}
              aria-label="Dismiss Best Fit hint"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--dp-text-secondary)] hover:bg-[var(--dp-card-bg-solid)] hover:text-[var(--dp-text)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {postApplyPrompt && !trackedJobIds.has(postApplyPrompt.jobId) && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--dp-accent-border)] bg-[var(--dp-accent-soft)] px-3.5 py-2.5 text-xs text-[var(--dp-text)]"
        >
          <span className="min-w-0 font-medium">
            Applied to {postApplyPrompt.title} at {postApplyPrompt.company}?
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (postApplyPromptJob) {
                  onTrackApplication(postApplyPromptJob);
                }
                setPostApplyPrompt(null);
              }}
              className="dp-btn-primary px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              Track in Applications
            </button>
            <button
              type="button"
              onClick={() => setPostApplyPrompt(null)}
              className="rounded-full border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-3 py-1.5 text-xs font-semibold text-[var(--dp-text)] transition-colors hover:bg-[var(--dp-inset-bg)] cursor-pointer"
            >
              Dismiss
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
            <div role="status" aria-live="polite" className="space-y-4">
              <span className="sr-only">Loading live roles...</span>
              <CardListSkeleton
                count={3}
                className="space-y-4"
                itemClassName="h-44 rounded-2xl"
              />
            </div>
          ) : liveError && jobs.length === 0 ? (
            <div
              role="alert"
              className="ch-alert-danger rounded-2xl p-8 text-center"
            >
              <p className="text-base font-semibold">
                Unable to load live opportunities
              </p>
              <p className="mt-1.5 text-sm opacity-90">{liveError}</p>
              <button
                type="button"
                onClick={onRetryLiveJobs}
                className="dp-btn-primary mt-4 h-10 px-5 text-sm font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : filteredJobs.length === 0 ? (
            onlySaved && savedJobs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] p-10 text-center">
                <p className="text-base font-semibold text-[var(--dp-text)]">
                  Nothing saved yet
                </p>
                <p className="mt-1.5 text-sm text-[var(--dp-text-secondary)]">
                  No saved roles yet — bookmark any role from Jobs or India Map
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] p-10 text-center">
                <p className="text-base font-semibold text-[var(--dp-text)]">
                  No matching roles for this filter
                </p>
                <p className="mt-1.5 text-sm text-[var(--dp-text-secondary)]">
                  Adjust your search, location, or active filters to see more roles.
                </p>
                <button
                  type="button"
                  onClick={resetAllBoardFilters}
                  className="dp-btn-primary mt-4 h-10 px-5 text-sm font-semibold cursor-pointer"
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
              const visibleSkills = job.skills.slice(0, 3);
              const extraSkillsCount = Math.max(0, job.skills.length - 3);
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
                  className="dp-card dp-card-interactive p-5 sm:p-6"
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
                        <h2 className="text-base sm:text-lg font-semibold text-[var(--dp-text)] leading-snug">
                          {job.title}
                        </h2>
                        <p className="mt-1 text-sm text-[var(--dp-text-secondary)] flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-medium text-[var(--dp-text)]">
                            {companyName}
                          </span>
                          <span aria-hidden="true">•</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            {job.location}
                          </span>
                          {job.distanceKm !== undefined && (
                            <>
                              <span aria-hidden="true">•</span>
                              <span className="ch-text-success font-medium">
                                {Math.round(job.distanceKm)} km away
                              </span>
                            </>
                          )}
                        </p>

                        {/* Secondary metadata as quiet icon + label items */}
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--dp-text-secondary)]">
                          <span className="inline-flex items-center gap-1">
                            <Laptop
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            {job.workMode}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Briefcase
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            {job.type}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Layers
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            {domainLabel}
                          </span>
                        </div>

                        {/* Max 2 pills: compensation + stack match */}
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <span
                            className={
                              job.compensation === 'Not disclosed'
                                ? 'dp-inset inline-flex items-center rounded-full px-3 py-1 text-xs font-medium text-[var(--dp-text-secondary)]'
                                : `inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${PASTEL_PILL_CLASSES.mint}`
                            }
                          >
                            {job.compensation}
                          </span>
                          {job.computedMatch !== null && job.computedMatch > 0 && (
                            <span
                              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${PASTEL_PILL_CLASSES.mint}`}
                            >
                              {job.computedMatch}% Match
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Top-right Actions */}
                    <div className="flex items-center gap-2 shrink-0 self-start">
                      <button
                        type="button"
                        onClick={() => setSelectedJobId(job.id)}
                        className="dp-btn-primary inline-flex h-10 items-center justify-center px-5 text-sm font-semibold transition-colors cursor-pointer"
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
                            ? 'border-transparent bg-[var(--dp-accent-deep)] text-white'
                            : 'border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] text-[var(--dp-text)] hover:bg-[var(--dp-inset-bg)]'
                        }`}
                      >
                        <Bookmark
                          className="h-4 w-4"
                          fill={job.saved ? 'currentColor' : 'none'}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Quiet skills + inline apply-channel metadata + timestamp */}
                  <div className="mt-4 flex flex-wrap items-start justify-between gap-3 pt-3.5 border-t border-[var(--dp-inset-border)]">
                    <div className="space-y-2.5">
                      {visibleSkills.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {visibleSkills.map((skill) => (
                            <span
                              key={skill}
                              className="dp-inset rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--dp-text-secondary)]"
                            >
                              {skill}
                            </span>
                          ))}
                          {extraSkillsCount > 0 && (
                            <span className="dp-inset rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--dp-text-secondary)] tabular-nums">
                              +{extraSkillsCount}
                            </span>
                          )}
                        </div>
                      )}
                      {hasApplyChannels && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-[var(--dp-text-secondary)]">
                          {cardHasHrEmail && (
                            <span className="inline-flex items-center gap-1">
                              <Mail
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              Direct HR Email
                            </span>
                          )}
                          {cardHasHrPhone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              HR Phone
                            </span>
                          )}
                          {cardHasPortal && (
                            <span className="inline-flex items-center gap-1">
                              <Globe
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              Official Site
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <span className="text-xs text-[var(--dp-text-muted)] tabular-nums">
                      {job.postedAgo}
                    </span>
                  </div>
                </article>
              );
            })
          )}
          {jobs.length > 0 && (
            <div
              ref={setLoadMoreSentinelNode}
              className="flex flex-col items-center gap-2 pt-1 pb-1 text-center"
            >
              {loadingMore ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="w-full space-y-3"
                >
                  <span className="sr-only">Loading more roles...</span>
                  <CardListSkeleton
                    count={2}
                    className="space-y-4"
                    itemClassName="h-36 rounded-2xl"
                  />
                  <InlinePulseDots
                    label="Loading more roles"
                    className="justify-center"
                  />
                </div>
              ) : hasMore ? (
                filteredJobs.length > 0 ? (
                  <>
                    {totalCount > 0 && (
                      <p className="text-xs text-[var(--dp-text-muted)] tabular-nums">
                        Loaded {Math.min(jobs.length, totalCount)} of{' '}
                        {totalCount} live roles
                      </p>
                    )}
                    <InlinePulseDots
                      label="Scroll to load more roles"
                      className="justify-center"
                    />
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onLoadMore?.()}
                    className="dp-btn-primary px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Load more roles
                  </button>
                )
              ) : !liveLoading && !liveError ? (
                <p className="text-xs text-[var(--dp-text-muted)] tabular-nums">
                  Loaded {jobs.length}
                  {totalCount > jobs.length ? ` of ${totalCount}` : ''} live
                  roles · end of results
                </p>
              ) : null}
            </div>
          )}
      </section>

      {/* Job Detail Slide-Over Modal / Drawer */}
      {selectedJob && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[rgba(15,16,19,0.55)] backdrop-blur-[1px]"
          onClick={() => setSelectedJobId(null)}
        >
          <aside
            aria-label="Role details"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col border-l border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] text-[var(--dp-text)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--dp-inset-border)] px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <CompanyLogo
                  name={selectedJob.company}
                  logoUrl={selectedJob.logoUrl}
                  websiteUrl={selectedJob.websiteUrl}
                  hrEmail={selectedJob.hrEmail}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-[var(--dp-text)]">
                    {cleanCompanyName(selectedJob.company)}
                  </p>
                  <p className="truncate text-sm text-[var(--dp-text-secondary)] flex items-center gap-1">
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
                      ? 'border-transparent bg-[var(--dp-accent-deep)] text-white'
                      : 'border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] text-[var(--dp-text)] hover:bg-[var(--dp-inset-bg)]'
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
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--dp-inset-border)] text-[var(--dp-text-secondary)] hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-[var(--dp-text)] leading-snug">
                  {selectedJob.title}
                </h2>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span
                    className={`rounded-full px-3 py-1 text-xs ${
                      selectedJob.compensation === 'Not disclosed'
                        ? 'dp-inset font-medium text-[var(--dp-text-secondary)]'
                        : `font-semibold ${PASTEL_PILL_CLASSES.mint}`
                    }`}
                  >
                    {selectedJob.compensation}
                  </span>
                  {selectedJob.computedMatch !== null &&
                    selectedJob.computedMatch > 0 && (
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${PASTEL_PILL_CLASSES.mint}`}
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
                      className="dp-inset rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--dp-text-secondary)]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}

              <p className="text-sm text-[var(--dp-text-secondary)] leading-relaxed">
                {selectedJob.summary}
              </p>

              {selectedJob.requirements.length > 0 && (
                <div className="dp-inset rounded-xl p-4 space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--dp-text)]">
                    Key Qualifications
                  </h3>
                  <ul className="list-disc pl-4 space-y-1.5 text-sm text-[var(--dp-text-secondary)] leading-relaxed">
                    {selectedJob.requirements.map((req, idx) => (
                      <li key={idx}>{req}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* How to Apply — crystal-clear primary channels */}
              <div className="overflow-hidden rounded-2xl border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)]">
                <div className="flex items-center justify-between border-b border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-4 py-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--dp-text)]">
                    How to Apply
                  </h3>
                  {trackedJobIds.has(selectedJob.id) && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${PASTEL_PILL_CLASSES.mint}`}
                    >
                      Tracked
                    </span>
                  )}
                </div>

                <div className="divide-y divide-[var(--dp-inset-border)]">
                  {selectedDirectApplyMailto && selectedJob.hrEmail && (
                    <div className="space-y-2.5 px-4 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5 font-mono text-xs text-[var(--dp-text)]">
                          <Mail
                            className="h-3.5 w-3.5 shrink-0 text-[var(--dp-text-secondary)]"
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
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-2.5 py-1 text-xs font-medium text-[var(--dp-text)] hover:bg-[var(--dp-inset-bg)] cursor-pointer"
                        >
                          {copiedField === 'email' ? (
                            <>
                              <Check className="ch-text-success h-3.5 w-3.5" />
                              <span className="ch-text-success">Copied</span>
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
                        onClick={() => handleExternalApplyClick(selectedJob)}
                        className="dp-btn-primary flex w-full items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold transition-colors"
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
                        className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[var(--dp-text)] underline-offset-2 hover:underline"
                      >
                        <Phone
                          className="h-3.5 w-3.5 shrink-0 text-[var(--dp-text-secondary)]"
                          aria-hidden="true"
                        />
                        <span className="truncate">Call HR · {selectedHrPhone}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyContact(selectedHrPhone, 'phone')}
                        aria-label="Copy HR phone number"
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-2.5 py-1 text-xs font-medium text-[var(--dp-text)] hover:bg-[var(--dp-inset-bg)] cursor-pointer"
                      >
                        {copiedField === 'phone' ? (
                          <>
                            <Check className="ch-text-success h-3.5 w-3.5" />
                            <span className="ch-text-success">Copied</span>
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
                      onClick={() => handleExternalApplyClick(selectedJob)}
                      className="flex w-full items-center justify-center gap-1.5 px-4 py-3 text-sm font-medium text-[var(--dp-text)] hover:bg-[var(--dp-inset-bg)]"
                    >
                      <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{selectedOfficialPortal.label}</span>
                    </a>
                  )}

                  {!selectedDirectApplyMailto &&
                    !selectedHrPhone &&
                    !selectedOfficialPortal && (
                      <p className="px-4 py-3 text-xs text-[var(--dp-text-secondary)]">
                        No direct contact channel listed — use Track Application below.
                      </p>
                    )}

                  <div className="grid grid-cols-2 gap-2 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => {
                        onAnalyzeResume(selectedJob);
                        setSelectedJobId(null);
                      }}
                      className="h-10 rounded-full border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-3 text-sm font-semibold text-[var(--dp-text)] hover:bg-[var(--dp-inset-bg)] cursor-pointer"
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
                          ? 'dp-inset text-[var(--dp-text-secondary)] cursor-default'
                          : 'dp-btn-primary hover:opacity-90 cursor-pointer'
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
