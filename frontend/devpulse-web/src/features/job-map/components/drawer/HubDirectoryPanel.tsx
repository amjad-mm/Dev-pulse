import { memo, useMemo } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { CompanyLogo, cleanCompanyName } from '@/components/ui/CompanyLogo';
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
  const stackLabels = job.techStack.map(normalizeStackLabel);
  const MAX_VISIBLE_TAGS = 2;
  const visibleTags = stackLabels.slice(0, MAX_VISIBLE_TAGS);
  const extraTagCount = Math.max(0, stackLabels.length - MAX_VISIBLE_TAGS);
  const hasMetaRow =
    Boolean(job.salaryRange) || (matchPct !== null && matchPct > 0);

  return (
    <article className="rounded-2xl border border-[var(--dp-card-stroke)] bg-[var(--dp-card-bg-solid)] p-4 transition-colors hover:border-[var(--dp-accent)]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <CompanyLogo
            name={companyName}
            logoUrl={job.company.logoUrl}
            websiteUrl={job.company.websiteUrl}
            hrEmail={job.hrEmail}
            size="md"
          />
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-[var(--dp-text)]">
              {job.title}
            </h3>
            <p className="mt-0.5 truncate text-xs text-[var(--dp-text-secondary)]">
              {companyName} · {job.company.hubName} · {MODE_SHORT[job.workMode]}
            </p>
          </div>
        </div>
      </div>

      {/* High-signal salary / match pills only — everything else is quiet text */}
      {hasMetaRow && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {job.salaryRange && (
            <span className="rounded-full border border-success-border bg-success-surface px-2.5 py-0.5 text-xs font-semibold tabular-nums text-success-text">
              {job.salaryRange}
            </span>
          )}
          {matchPct !== null && matchPct > 0 && (
            <span className="rounded-full border border-[var(--dp-accent-border)] bg-[var(--dp-accent-soft)] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[var(--jm-accent-text)]">
              {matchPct}% Match
            </span>
          )}
        </div>
      )}

      {/* Compact metadata line + Details action (no pastel badge pileup) */}
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--dp-inset-border)] pt-2">
        <p className="flex min-w-0 flex-1 items-center gap-1 truncate text-xs text-[var(--dp-text-secondary)]">
          <span className="shrink-0 whitespace-nowrap">
            {EXP_SHORT[job.experienceLevel]}
          </span>
          {visibleTags.map((tag, index) => (
            <span key={`${tag}-${index}`} className="contents">
              <span
                aria-hidden="true"
                className="shrink-0 text-[var(--dp-text-muted)]"
              >
                ·
              </span>
              <span className="min-w-0 truncate whitespace-nowrap">{tag}</span>
            </span>
          ))}
          {extraTagCount > 0 && (
            <span className="shrink-0 whitespace-nowrap text-[var(--dp-text-muted)] tabular-nums">
              +{extraTagCount} more
            </span>
          )}
        </p>

        <button
          type="button"
          onClick={() => onSelectJob(job)}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[var(--jm-accent-text)] transition-colors hover:bg-[var(--dp-accent-soft)] cursor-pointer"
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
    <div className="flex h-full min-h-0 flex-col bg-[var(--dp-card-bg-solid)] text-[var(--dp-text)]">
      {/* Clean Header matching Dashboard */}
      <div
        className={
          compact
            ? 'border-b border-[var(--dp-inset-border)] px-5 pt-2 pb-3.5'
            : 'border-b border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-5 py-4'
        }
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="truncate text-base font-semibold text-[var(--dp-text)]">
              {hubTitle} · {visibleJobs.length}{' '}
              {visibleJobs.length === 1 ? 'Role' : 'Roles'}
            </h2>
            {isHubSelected && (
              <button
                type="button"
                onClick={onClearHubSelection}
                className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--jm-accent-text)] transition-colors hover:underline cursor-pointer"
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
                className="flex h-32 animate-pulse flex-col justify-between rounded-2xl border border-[var(--dp-card-stroke)] bg-[var(--dp-card-bg-solid)] p-4"
              >
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-[var(--dp-inset-bg)]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-2/3 rounded bg-[var(--dp-inset-bg)]" />
                    <div className="h-3 w-1/2 rounded bg-[var(--dp-inset-bg)]" />
                  </div>
                </div>
                <div className="h-5 w-1/2 rounded bg-[var(--dp-inset-bg)]" />
              </div>
            ))}
          </div>
        ) : error && jobs.length === 0 ? (
          <div
            role="alert"
            className="rounded-2xl border border-danger-border bg-danger-surface p-6 text-center"
          >
            <p className="text-base font-semibold text-[var(--dp-text)]">
              Unable to load live map roles
            </p>
            <p className="mt-1 text-sm text-[var(--dp-text-secondary)]">
              {error}
            </p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="dp-btn-primary mt-3 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        ) : visibleJobs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] p-6 text-center">
            <p className="text-base font-semibold text-[var(--dp-text)]">
              No roles match this hub filter
            </p>
            <p className="mt-1 text-sm text-[var(--dp-text-secondary)]">
              Reset filters or clear your search to view all hub roles.
            </p>
            <button
              type="button"
              onClick={() => {
                onChangeDomain('all');
                onSearchChange('');
              }}
              className="dp-btn-primary mt-3 px-4 py-2 text-xs font-semibold cursor-pointer"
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
