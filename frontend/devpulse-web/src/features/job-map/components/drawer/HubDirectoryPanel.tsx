import { useMemo } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { CompanyLogo } from '@/components/ui/CompanyLogo';
import {
  getPastelChipClass,
  PASTEL_PILL_CLASSES,
} from '@/features/career-hub/lib/pastel-tokens';
import {
  type ITDomainId,
  matchesITDomainAndQuery,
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

function getMatchPercentage(job: EnrichedJob): number {
  return Math.min(98, Math.max(76, 76 + job.relevanceScore));
}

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
    <div className="flex h-full min-h-0 flex-col bg-white">
      {/* Clean Header matching Dashboard */}
      <div
        className={
          compact
            ? 'px-5 pt-2 pb-3.5 border-b border-slate-100'
            : 'px-5 py-4 border-b border-sky-100/80 bg-sky-50/40'
        }
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="truncate text-base font-semibold text-slate-900">
              {hubTitle} · {visibleJobs.length}{' '}
              {visibleJobs.length === 1 ? 'Role' : 'Roles'}
            </h2>
            {isHubSelected && (
              <button
                type="button"
                onClick={onClearHubSelection}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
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
                className="h-32 rounded-2xl border border-slate-200 bg-white p-4 animate-pulse flex flex-col justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-slate-100" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 w-2/3 rounded bg-slate-100" />
                    <div className="h-3 w-1/2 rounded bg-slate-100" />
                  </div>
                </div>
                <div className="h-5 w-1/2 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : error && jobs.length === 0 ? (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50/60 p-6 text-center"
          >
            <p className="text-base font-semibold text-slate-900">
              Unable to load live map roles
            </p>
            <p className="mt-1 text-sm text-slate-600">{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-3 rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937] cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        ) : visibleJobs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center">
            <p className="text-base font-semibold text-slate-800">
              No roles match this hub filter
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Reset filters or clear your search to view all hub roles.
            </p>
            <button
              type="button"
              onClick={() => {
                onChangeDomain('all');
                onSearchChange('');
              }}
              className="mt-3 rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Reset Directory Filter
            </button>
          </div>
        ) : (
          visibleJobs.map((job) => {
            const matchPct = getMatchPercentage(job);
            const allTags = [
              EXP_SHORT[job.experienceLevel],
              ...job.techStack,
            ];
            const visibleTags = allTags.slice(0, 4);
            const extraTagCount = Math.max(0, allTags.length - 4);

            return (
              <article
                key={job.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 transition-colors hover:border-slate-300"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <CompanyLogo
                      companyName={job.company.name}
                      logoUrl={job.company.logoUrl}
                      size="md"
                    />
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold text-slate-900">
                        {job.title}
                      </h3>
                      <p className="mt-0.5 truncate text-sm text-slate-500">
                        {job.company.name} • {job.company.hubName} •{' '}
                        {MODE_SHORT[job.workMode]}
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
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${PASTEL_PILL_CLASSES.mint}`}
                  >
                    {matchPct}% Match
                  </span>
                </div>

                {/* Stack tags (Max 4 + N) + Details -> trigger */}
                <div className="mt-3 flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    {visibleTags.map((tag) => (
                      <span
                        key={tag}
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${getPastelChipClass(
                          tag,
                        )}`}
                      >
                        {tag}
                      </span>
                    ))}
                    {extraTagCount > 0 && (
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
                        +{extraTagCount}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectJob(job)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer"
                  >
                    <span>Details</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
