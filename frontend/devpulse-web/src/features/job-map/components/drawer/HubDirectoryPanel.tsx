import { memo, useMemo } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { CompanyLogo, cleanCompanyName } from '@/components/ui/CompanyLogo';
import {
  getPastelChipClass,
  PASTEL_PILL_CLASSES,
} from '@/features/career-hub/lib/pastel-tokens';
import {
  type ITDomainId,
  matchesITDomainAndQuery,
  normalizeStackLabel,
} from '../../constants/it-domains';
import type { EnrichedJob } from '../../types/job';

interface HubDirectoryPanelProps {
  hubTitle: string;
  searchPlaceholder?: string;
  jobs: EnrichedJob[];
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  isHubSelected: boolean;
  searchQuery: string;
  selectedDomain: ITDomainId;
  onSearchChange: (value: string) => void;
  onChangeDomain: (domain: ITDomainId) => void;
  onClearHubSelection: () => void;
  onSelectJob: (job: EnrichedJob) => void;
  compact?: boolean;
}

const EXP_SHORT: Record<EnrichedJob['experienceLevel'], string> = {
  fresher_intern: 'Internship',
  '1_3_yrs': '1-3 Yrs',
  '3_plus_yrs': '3+ Yrs',
};

const MODE_SHORT: Record<EnrichedJob['workMode'], string> = {
  onsite: 'Onsite',
  hybrid: 'Hybrid',
  remote: 'Remote',
};

interface DirectoryJobCardProps {
  job: EnrichedJob;
  onSelectJob: (job: EnrichedJob) => void;
}

/**
 * Memoised so hovering or selecting a map pin never re-renders the whole
 * directory list — only cards whose job data actually changed.
 */
const DirectoryJobCard = memo(function DirectoryJobCard({
  job,
  onSelectJob,
}: DirectoryJobCardProps) {
  const matchPct = job.matchPct;
  const companyName = cleanCompanyName(job.company.name);
  const allTags = [
    EXP_SHORT[job.experienceLevel],
    ...job.techStack.map(normalizeStackLabel),
  ];
  const MAX_VISIBLE_TAGS = 2;
  const visibleTags = allTags.slice(0, MAX_VISIBLE_TAGS);
  const extraTagCount = Math.max(0, allTags.length - MAX_VISIBLE_TAGS);

  return (
    <article className="rounded-2xl border border-border bg-light-surface p-4 sm:p-5 transition-colors hover:border-accent-border">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <CompanyLogo
            name={companyName}
            logoUrl={job.company.logoUrl}
            websiteUrl={job.company.websiteUrl}
            hrEmail={job.hrEmail}
            size="md"
          />
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-primary-text">
              {job.title}
            </h3>
            <p className="mt-0.5 truncate text-sm text-secondary-text">
              {companyName} • {job.company.hubName} • {MODE_SHORT[job.workMode]}
            </p>
          </div>
        </div>
      </div>

      {/* Mint Green Salary + Match Pills */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {job.salaryRange && (
          <span
            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${PASTEL_PILL_CLASSES.mint}`}
          >
            {job.salaryRange}
          </span>
        )}
        {matchPct !== null && matchPct > 0 && (
          <span
            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${PASTEL_PILL_CLASSES.mint}`}
          >
            {matchPct}% Match
          </span>
        )}
      </div>

      {/* Stack tags (Max 2 + N, single line) + Details -> trigger */}
      <div className="mt-3 flex items-center justify-between gap-2 pt-2.5 border-t border-border">
        <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-hidden">
          {visibleTags.map((tag, index) => (
            <span
              key={`${tag}-${index}`}
              className={`min-w-0 truncate whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${getPastelChipClass(
                tag,
              )}`}
            >
              {tag}
            </span>
          ))}
          {extraTagCount > 0 && (
            <span className="shrink-0 rounded-full border border-border bg-workspace px-2 py-0.5 text-xs font-medium text-secondary-text tabular-nums">
              +{extraTagCount}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSelectJob(job)}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-light-surface px-3 py-1.5 text-xs font-semibold text-primary-text hover:bg-workspace cursor-pointer"
        >
          <span>Details</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
});

export function HubDirectoryPanel({
  hubTitle,
  jobs,
  isLoading = false,
  error = null,
  onRetry,
  isHubSelected,
  searchQuery,
  selectedDomain,
  onSearchChange,
  onChangeDomain,
  onClearHubSelection,
  onSelectJob,
  compact = false,
}: HubDirectoryPanelProps) {
  const visibleJobs = useMemo(() => {
    return jobs.filter((job) =>
      matchesITDomainAndQuery(
        {
          title: job.title,
          techStack: job.techStack,
          companyName: job.company.name,
          city: job.company.city,
          hubName: job.company.hubName,
          itDomain: job.itDomain,
        },
        selectedDomain,
        searchQuery,
      ),
    );
  }, [jobs, selectedDomain, searchQuery]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-light-surface">
      {/* Clean Header matching Dashboard */}
      <div
        className={
          compact
            ? 'px-5 pt-2 pb-3.5 border-b border-border'
            : 'px-5 py-4 border-b border-sky-100/80 bg-sky-50/40'
        }
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="truncate text-base font-semibold text-primary-text">
              {hubTitle} · {visibleJobs.length}{' '}
              {visibleJobs.length === 1 ? 'Role' : 'Roles'}
            </h2>
            {isHubSelected && (
              <button
                type="button"
                onClick={onClearHubSelection}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-light-surface px-2.5 py-1 text-xs font-medium text-primary-text hover:bg-workspace hover:text-primary-text cursor-pointer"
              >
                <span>All Hubs</span>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Scrollable Hub Jobs List */}
      <div className="jm-scroll-thin flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3">
        {isLoading && jobs.length === 0 ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-32 rounded-2xl border border-border bg-light-surface p-4 animate-pulse flex flex-col justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-light-surface-subtle" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 w-2/3 rounded bg-light-surface-subtle" />
                    <div className="h-3 w-1/2 rounded bg-light-surface-subtle" />
                  </div>
                </div>
                <div className="h-5 w-1/2 rounded bg-light-surface-subtle" />
              </div>
            ))}
          </div>
        ) : error && jobs.length === 0 ? (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50/60 p-6 text-center"
          >
            <p className="text-base font-semibold text-primary-text">
              Unable to load live map roles
            </p>
            <p className="mt-1 text-sm text-secondary-text">{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-3 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast hover:opacity-90 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        ) : visibleJobs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-workspace p-6 text-center">
            <p className="text-base font-semibold text-primary-text">
              No roles match this hub filter
            </p>
            <p className="mt-1 text-sm text-secondary-text">
              Reset filters or clear your search to view all hub roles.
            </p>
            <button
              type="button"
              onClick={() => {
                onChangeDomain('all');
                onSearchChange('');
              }}
              className="mt-3 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast cursor-pointer"
            >
              Reset Directory Filter
            </button>
          </div>
        ) : (
          visibleJobs.map((job) => (
            <DirectoryJobCard
              key={job.id}
              job={job}
              onSelectJob={onSelectJob}
            />
          ))
        )}
      </div>
    </div>
  );
}
