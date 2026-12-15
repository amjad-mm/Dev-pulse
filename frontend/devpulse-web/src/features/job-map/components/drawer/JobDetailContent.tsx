import { useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  FileSearch,
  ListChecks,
  Mail,
  MapPin,
  Phone,
} from 'lucide-react';
import { CompanyLogo } from '@/components/ui/CompanyLogo';
import { SilentIssueReportControl } from '@/features/career-hub/components/SilentIssueReportControl';
import { normalizeStackLabel } from '@/features/job-map/constants/it-domains';
import {
  buildDirectApplyMailto,
  formatCityDistrict,
  toSafeHttpUrl,
} from '@/utils/career-safety';
import type { CompanyPin, EnrichedJob } from '../../types/job';

interface JobDetailContentProps {
  pin: CompanyPin;
  selectedJobIndex: number;
  activeStacks: string[];
  isBookmarked: (jobId: string) => boolean;
  isTracked?: (jobId: string) => boolean;
  onSelectJobIndex: (idx: number) => void;
  onToggleBookmark: (job: EnrichedJob) => void;
  onAnalyzeResume?: (job: EnrichedJob) => void;
  onTrackApplication?: (job: EnrichedJob) => void;
  onApplyClick?: (job: EnrichedJob) => void;
}

const EXP_LABEL: Record<EnrichedJob['experienceLevel'], string> = {
  fresher_intern: 'Fresher / 0-2 Yrs',
  '1_3_yrs': '1-3 Yrs',
  '3_plus_yrs': '3+ Yrs',
};

const MODE_LABEL: Record<EnrichedJob['workMode'], string> = {
  onsite: 'Onsite',
  hybrid: 'Hybrid',
  remote: 'Remote',
};

function formatDeadline(dateStr: string | null): string {
  if (!dateStr) return 'Rolling';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}

function sanitizePhone(value?: string | null): string | null {
  const trimmed = value?.trim();
  if (!trimmed || /^(nan|null|undefined|none)$/i.test(trimmed)) return null;
  return trimmed;
}

export function JobDetailContent({
  pin,
  selectedJobIndex,
  activeStacks,
  isBookmarked,
  isTracked,
  onSelectJobIndex,
  onToggleBookmark,
  onAnalyzeResume,
  onTrackApplication,
  onApplyClick,
}: JobDetailContentProps) {
  const [copiedField, setCopiedField] = useState<'email' | 'phone' | null>(null);

  const safeIndex =
    selectedJobIndex >= 0 && selectedJobIndex < pin.jobs.length
      ? selectedJobIndex
      : 0;
  const job = pin.jobs[safeIndex];

  if (!job) return null;

  const bookmarked = isBookmarked(job.id);
  const tracked = isTracked ? isTracked(job.id) : false;
  const activeStackSet = new Set(activeStacks.map((s) => s.toLowerCase()));
  const matchPct = job.matchPct;
  const directApplyMailto = buildDirectApplyMailto({
    hrEmail: job.hrEmail,
    jobTitle: job.title,
    companyName: pin.company.name,
  });
  const hrPhone = sanitizePhone(job.hrPhone);
  const telHref = hrPhone ? `tel:${hrPhone.replace(/[^\d+]/g, '')}` : null;
  const safeApplyUrl = toSafeHttpUrl(job.applyUrl);
  const safeCompanyWebsiteUrl = toSafeHttpUrl(pin.company.websiteUrl);
  const officialPortal = safeApplyUrl
    ? { url: safeApplyUrl, label: 'Official Site ↗' }
    : safeCompanyWebsiteUrl
      ? { url: safeCompanyWebsiteUrl, label: 'Company Website ↗' }
      : null;
  const locationLabel = formatCityDistrict(pin.company.city, pin.company.district);

  const handleCopy = async (value: string, field: 'email' | 'phone') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 1800);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="jm-scroll-thin flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {/* Company header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <CompanyLogo
              name={pin.company.name}
              logoUrl={pin.company.logoUrl}
              websiteUrl={pin.company.websiteUrl}
              hrEmail={job.hrEmail}
              size="lg"
            />
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-primary-text">
                {pin.company.name}
              </h3>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-secondary-text">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-secondary-text" />
                <span className="truncate">{pin.company.hubName}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleBookmark(job)}
            aria-label={bookmarked ? 'Remove from Saved Roles' : 'Bookmark to Saved Roles'}
            aria-pressed={bookmarked}
            title={bookmarked ? 'Saved in Career Hub' : 'Save to Career Hub'}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
              bookmarked
                ? 'border-accent bg-accent text-accent-contrast'
                : 'border-border bg-light-surface text-secondary-text hover:bg-workspace hover:text-primary-text'
            }`}
          >
            <Bookmark
              className="h-4 w-4"
              fill={bookmarked ? 'currentColor' : 'none'}
            />
          </button>
        </div>

        {/* Role switcher when company has multiple open vacancies */}
        {pin.jobs.length > 1 && (
          <div>
            <p className="text-xs font-medium text-secondary-text mb-1.5">
              {pin.jobs.length} Open Roles at {pin.company.name}
            </p>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {pin.jobs.map((item, idx) => {
                const isCurrent = idx === safeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectJobIndex(idx)}
                    className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium cursor-pointer ${
                      isCurrent
                        ? 'border-accent bg-accent text-accent-contrast'
                        : 'border-border bg-workspace text-secondary-text hover:text-primary-text'
                    }`}
                  >
                    {item.title.split('(')[0].trim()}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Role Title + Salary & Match Badges */}
        <div>
          <h4 className="text-lg font-semibold leading-snug tracking-tight text-primary-text">
            {job.title}
          </h4>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {job.salaryRange ? (
              <span className="rounded-full bg-success-surface px-2.5 py-1 text-xs font-semibold text-success-text">
                {job.salaryRange}
              </span>
            ) : (
              <span className="rounded-full border border-border bg-workspace px-2.5 py-1 text-xs font-medium text-secondary-text">
                Salary: Not disclosed
              </span>
            )}
            {matchPct !== null && matchPct > 0 && (
              <span className="inline-flex items-center rounded-full bg-success-surface px-2.5 py-1 text-xs font-semibold text-success-text">
                {matchPct}% Stack Match
              </span>
            )}
            <span className="rounded-full border border-border bg-workspace px-2.5 py-1 text-xs font-medium text-secondary-text">
              {EXP_LABEL[job.experienceLevel]}
            </span>
            <span className="rounded-full border border-border bg-workspace px-2.5 py-1 text-xs font-medium text-secondary-text">
              {MODE_LABEL[job.workMode]}
            </span>
            <span className="rounded-full border border-border bg-workspace px-2.5 py-1 text-xs font-medium text-secondary-text">
              Closes {formatDeadline(job.applicationDeadline)}
            </span>
          </div>

          {/* Tech stack pills */}
          {job.techStack.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {job.techStack.map((rawStack) => {
                const stack = normalizeStackLabel(rawStack);
                const highlighted = activeStackSet.has(stack.toLowerCase());
                return (
                  <span
                    key={rawStack}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                      highlighted
                        ? 'bg-accent text-accent-contrast'
                        : 'border border-border bg-light-surface text-primary-text'
                    }`}
                  >
                    {stack}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {/* Qualifications */}
        {job.qualifications.length > 0 && (
          <div>
            <h5 className="text-xs font-semibold uppercase tracking-wide text-primary-text mb-2">
              Key Qualifications
            </h5>
            <ul className="space-y-1.5 text-sm text-secondary-text list-disc pl-4">
              {job.qualifications.map((item, idx) => (
                <li key={idx} className="leading-relaxed">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* How to Apply — steps plus every direct channel in one place */}
        <div className="rounded-xl border border-border bg-light-surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-border bg-workspace px-3.5 py-2.5">
            <h5 className="text-xs font-semibold text-primary-text">
              How to Apply
            </h5>
            {tracked && (
              <span className="rounded-full border border-success-border bg-success-surface px-2.5 py-0.5 text-[11px] font-semibold text-success-text">
                Tracked
              </span>
            )}
          </div>

          <div className="divide-y divide-border">
            {job.applicationSteps.length > 0 && (
              <ol className="list-decimal space-y-1.5 py-3 pl-8 pr-3.5 text-sm leading-relaxed text-secondary-text">
                {job.applicationSteps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            )}

            {job.hrEmail && (
              <div className="space-y-2.5 px-3.5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5 font-mono text-xs text-primary-text">
                    <Mail
                      className="h-3.5 w-3.5 shrink-0 text-secondary-text"
                      aria-hidden="true"
                    />
                    <span className="truncate">{job.hrEmail}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(job.hrEmail, 'email')}
                    aria-label="Copy HR email"
                    className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-medium text-primary-text hover:bg-workspace cursor-pointer"
                  >
                    {copiedField === 'email' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-success-text" />
                        <span className="text-success-text">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Email</span>
                      </>
                    )}
                  </button>
                </div>

                {directApplyMailto && (
                  <a
                    href={directApplyMailto}
                    onClick={() => onApplyClick?.(job)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-full bg-accent px-3.5 py-2 text-xs font-semibold text-accent-contrast hover:opacity-90 transition-colors"
                  >
                    <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Apply via Email</span>
                  </a>
                )}
              </div>
            )}

            {hrPhone && telHref && (
              <div className="flex items-center justify-between gap-2 px-3.5 py-3">
                <a
                  href={telHref}
                  className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-primary-text underline-offset-2 hover:text-accent-border hover:underline"
                >
                  <Phone
                    className="h-3.5 w-3.5 shrink-0 text-secondary-text"
                    aria-hidden="true"
                  />
                  <span className="truncate">Call HR · {hrPhone}</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleCopy(hrPhone, 'phone')}
                  aria-label="Copy HR phone number"
                  className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-medium text-primary-text hover:bg-workspace cursor-pointer"
                >
                  {copiedField === 'phone' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-success-text" />
                      <span className="text-success-text">Copied</span>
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

            {officialPortal && (
              <a
                href={officialPortal.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onApplyClick?.(job)}
                className="flex w-full items-center justify-center gap-1.5 px-3.5 py-3 text-sm font-medium text-primary-text hover:bg-workspace"
              >
                <span>{officialPortal.label}</span>
              </a>
            )}

            {!job.hrEmail &&
              !hrPhone &&
              !officialPortal &&
              job.applicationSteps.length === 0 && (
                <p className="px-3.5 py-3 text-xs text-secondary-text">
                  No direct contact channel listed for this role. Use Track
                  Application to log your application.
                </p>
              )}

            <div className="px-3.5 py-3">
              <button
                type="button"
                disabled={tracked}
                onClick={() => onTrackApplication?.(job)}
                className={`inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors ${
                  tracked
                    ? 'border border-success-border bg-success-surface text-success-text cursor-default'
                    : 'bg-accent text-accent-contrast hover:opacity-90 cursor-pointer'
                }`}
              >
                {tracked ? (
                  <>
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Tracked</span>
                  </>
                ) : (
                  <>
                    <ListChecks
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Track Application</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Silent Issue Reporting (Invisible to Public Users) */}
        <div className="flex flex-col gap-2 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-xs text-secondary-text">
              {locationLabel}
            </span>
          </div>
          <SilentIssueReportControl
            jobId={job.id}
            jobTitle={job.title}
            companyName={pin.company.name}
          />
        </div>
      </div>

      {/* Career Hub & External Apply Sticky Footer */}
      <div className="border-t border-border bg-light-surface px-5 py-3.5 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onAnalyzeResume?.(job)}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-success-border bg-success-surface px-3 text-xs font-semibold text-success-text hover:bg-success-surface transition-colors cursor-pointer"
          >
            <FileSearch className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Analyze Resume</span>
          </button>

          <button
            type="button"
            disabled={tracked}
            onClick={() => onTrackApplication?.(job)}
            className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors ${
              tracked
                ? 'border border-success-border bg-success-surface text-success-text cursor-default'
                : 'bg-accent text-accent-contrast hover:opacity-90 cursor-pointer'
            }`}
          >
            {tracked ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Tracked ✓</span>
              </>
            ) : (
              <>
                <ListChecks className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Track Application</span>
              </>
            )}
          </button>
        </div>

        {officialPortal ? (
          <a
            href={officialPortal.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onApplyClick?.(job)}
            className="flex w-full items-center justify-center gap-1.5 rounded-full border border-border bg-light-surface px-4 py-2 text-xs font-medium text-primary-text hover:bg-workspace hover:text-primary-text transition-colors"
          >
            <span>{officialPortal.label}</span>
          </a>
        ) : directApplyMailto ? (
          <a
            href={directApplyMailto}
            onClick={() => onApplyClick?.(job)}
            className="flex w-full items-center justify-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast hover:opacity-90 transition-colors"
          >
            <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Apply via Email</span>
          </a>
        ) : telHref ? (
          <a
            href={telHref}
            className="flex w-full items-center justify-center gap-1.5 rounded-full border border-border bg-light-surface px-4 py-2 text-xs font-medium text-primary-text hover:bg-workspace hover:text-primary-text transition-colors"
          >
            <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Call HR</span>
          </a>
        ) : (
          <span
            aria-disabled="true"
            className="flex w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-full border border-border bg-workspace px-4 py-2 text-xs font-medium text-secondary-text"
          >
            Direct Contact Unavailable — Report Issue
          </span>
        )}
      </div>
    </div>
  );
}
