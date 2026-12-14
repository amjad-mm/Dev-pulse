import { useState } from 'react';
import { Flag } from 'lucide-react';
import {
  type IssueReportReason,
  submitIssueReportInSupabase,
} from '@/features/job-map/lib/supabase-client';

interface SilentIssueReportControlProps {
  jobId: string;
  companyId?: string;
  sourceView: 'job_board' | 'job_map';
  onSubmitted: (message: string) => void;
}

const REPORT_REASONS: ReadonlyArray<{ id: IssueReportReason; label: string }> = [
  { id: 'broken_link', label: 'Broken link' },
  { id: 'wrong_salary', label: 'Wrong salary' },
  { id: 'duplicate', label: 'Duplicate' },
  { id: 'expired', label: 'Expired' },
  { id: 'missing_logo', label: 'Missing logo' },
];

export function SilentIssueReportControl({
  jobId,
  companyId,
  sourceView,
  onSubmitted,
}: SilentIssueReportControlProps) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<IssueReportReason>('broken_link');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    const res = await submitIssueReportInSupabase({
      jobId,
      companyId,
      reason,
      details,
      sourceView,
    });

    setSubmitting(false);

    if (!res.ok) {
      const message =
        res.error || 'Unable to submit issue report. Please try again.';
      setSubmitError(message);
      onSubmitted(message);
      return;
    }

    setDetails('');
    setOpen(false);
    onSubmitted('Reported — thanks for helping keep DevPulse accurate');
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setSubmitError(null);
          setOpen(true);
        }}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
      >
        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Report an issue</span>
      </button>
    );
  }

  return (
    <div className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-800">
          Report listing issue
        </span>
        <button
          type="button"
          onClick={() => {
            setSubmitError(null);
            setOpen(false);
          }}
          className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
        >
          Cancel
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {REPORT_REASONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setReason(opt.id)}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
              reason === opt.id
                ? 'border-[#111827] bg-[#111827] text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {submitError && (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700"
        >
          {submitError}
        </p>
      )}

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Optional note (e.g. apply link returns 404)"
          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
        />
        <button
          type="button"
          disabled={submitting}
          onClick={handleSubmit}
          className="shrink-0 rounded-lg bg-[#111827] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60 cursor-pointer"
        >
          {submitting ? 'Sending...' : 'Submit'}
        </button>
      </div>
    </div>
  );
}
