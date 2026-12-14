import { useState } from 'react';
import {
  ArrowUpRight,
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
import { formatCityDistrict, toSafeHttpUrl } from '@/utils/career-safety';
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
  onSilentReportToast: (message: string) => void;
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
  onSilentReportToast,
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
  const hasContactInfo = Boolean(job.hrEmail || job.hrPhone);
  const matchPct = job.matchPct;
  const safeApplyUrl = toSafeHttpUrl(job.applyUrl);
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
              companyName={pin.company.name}
              logoUrl={pin.company.logoUrl}
              size="lg"
            />
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-slate-900">
                {pin.company.name}
              </h3>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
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
                ? 'border-[#111827] bg-[#111827] text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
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
            <p className="text-xs font-medium text-slate-500 mb-1.5">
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
                        ? 'border-[#111827] bg-[#111827] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900'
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
          <h4 className="text-lg font-semibold leading-snug tracking-tight text-slate-900">
            {job.title}
          </h4>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {job.salaryRange ? (
              <span className="rounded-full bg-[#DCFCE7] px-2.5 py-1 text-xs font-semibold text-[#166534]">
                {job.salaryRange}
              </span>
            ) : (
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-500">
                Salary: Not disclosed
              </span>
            )}
            {matchPct !== null && matchPct > 0 && (
              <span className="inline-flex items-center rounded-full bg-[#DCFCE7] px-2.5 py-1 text-xs font-semibold text-[#166534]">
                {matchPct}% Stack Match
              </span>
            )}
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">
              {EXP_LABEL[job.experienceLevel]}
            </span>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">
              {MODE_LABEL[job.workMode]}
            </span>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">
              Closes {formatDeadline(job.applicationDeadline)}
            </span>
          </div>

          {/* Tech stack pills */}
          {job.techStack.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {job.techStack.map((stack) => {
                const highlighted = activeStackSet.has(stack.toLowerCase());
                return (
                  <span
                    key={stack}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                      highlighted
                        ? 'bg-[#111827] text-white'
                        : 'border border-slate-200 bg-white text-slate-700'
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
            <h5 className="text-xs font-semibold uppercase tracking-wide text-slate-800 mb-2">
              Key Qualifications
            </h5>
            <ul className="space-y-1.5 text-sm text-slate-600 list-disc pl-4">
              {job.qualifications.map((item, idx) => (
                <li key={idx} className="leading-relaxed">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Application Steps */}
        {job.applicationSteps.length > 0 && (
          <div>
            <h5 className="text-xs font-semibold uppercase tracking-wide text-slate-800 mb-2">
              How to Apply
            </h5>
            <ol className="space-y-1.5 text-sm text-slate-600 list-decimal pl-4">
              {job.applicationSteps.map((step, idx) => (
                <li key={idx} className="leading-relaxed">
                  {step}
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* Direct HR Contact card */}
        {hasContactInfo && (
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <h5 className="text-xs font-semibold text-slate-800">
                Direct HR Contact
              </h5>
            </div>

            <div className="divide-y divide-slate-100">
              {job.hrEmail && (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-400">Email</p>
                    <p className="truncate font-mono text-xs font-medium text-slate-900 flex items-center gap-1.5 mt-0.5">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{job.hrEmail}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(job.hrEmail, 'email')}
                    aria-label="Copy HR email"
                    className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {copiedField === 'email' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#166534]" />
                        <span className="text-[#166534]">Copied</span>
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

              {job.hrPhone && (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-400">Phone</p>
                    <p className="truncate font-mono text-xs font-medium text-slate-900 flex items-center gap-1.5 mt-0.5">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{job.hrPhone}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(job.hrPhone, 'phone')}
                    aria-label="Copy HR phone number"
                    className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {copiedField === 'phone' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#166534]" />
                        <span className="text-[#166534]">Copied</span>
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

        {/* Silent Issue Reporting (Invisible to Public Users) */}
        <div className="flex flex-col gap-2 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">
              {locationLabel}
            </span>
          </div>
          <SilentIssueReportControl
            jobId={job.id}
            companyId={pin.company.id}
            sourceView="job_map"
            onSubmitted={onSilentReportToast}
          />
        </div>
      </div>

      {/* Career Hub & External Apply Sticky Footer */}
      <div className="border-t border-slate-200 bg-white px-5 py-3.5 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onAnalyzeResume?.(job)}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#DCFCE7] px-3 text-xs font-semibold text-[#166534] hover:bg-[#DCFCE7]/80 transition-colors cursor-pointer"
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
                ? 'border border-[#BBF7D0] bg-[#DCFCE7] text-[#166534] cursor-default'
                : 'bg-[#111827] text-white hover:bg-[#1F2937] cursor-pointer'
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

        {safeApplyUrl && (
          <a
            href={safeApplyUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onApplyClick?.(job)}
            className="flex w-full items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
          >
            <span>Apply Externally</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
}
