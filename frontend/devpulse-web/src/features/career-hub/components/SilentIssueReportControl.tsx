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
      className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary-text hover:text-primary-text transition-colors cursor-pointer"
    >
      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Report an issue</span>
    </button>
  );
}
