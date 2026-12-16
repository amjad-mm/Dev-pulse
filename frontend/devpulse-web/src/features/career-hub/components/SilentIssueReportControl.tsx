import { Flag } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { buildReportIssueUrl } from '@/features/help-support/lib/report-link';

interface SilentIssueReportControlProps {
  jobId: string;
  jobTitle: string;
  companyName: string;
}

export function SilentIssueReportControl({
  jobId,
  jobTitle,
  companyName,
}: SilentIssueReportControlProps) {
  const navigate = useNavigate();
  const location = useLocation();

  const handleReport = () => {
    navigate(
      buildReportIssueUrl({
        category: 'job_listing',
        module: 'career_hub',
        entityType: 'job',
        entityId: jobId,
        entityLabel: `${jobTitle} — ${companyName}`,
        subject: `Issue with ${jobTitle} at ${companyName}`,
        sourceRoute: location.pathname,
      }),
    );
  };

  return (
    <button
      type="button"
      onClick={handleReport}
      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-border bg-light-surface px-3 py-1.5 text-xs font-medium text-secondary-text transition-colors hover:bg-light-surface-subtle hover:text-primary-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-border/40 cursor-pointer"
    >
      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Report an issue</span>
    </button>
  );
}
