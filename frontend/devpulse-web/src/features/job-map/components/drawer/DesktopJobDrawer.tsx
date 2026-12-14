import { ArrowLeft, X } from 'lucide-react';
import type { CompanyPin, EnrichedJob, HubCluster } from '../../types/job';
import { JobDetailContent } from './JobDetailContent';

interface DesktopJobDrawerProps {
  pin: CompanyPin | null;
  hubCluster: HubCluster | null;
  selectedJobIndex: number;
  activeStacks: string[];
  isBookmarked: (jobId: string) => boolean;
  isTracked?: (jobId: string) => boolean;
  onBackToHub: () => void;
  onSelectJobIndex: (idx: number) => void;
  onToggleBookmark: (job: EnrichedJob) => void;
  onAnalyzeResume?: (job: EnrichedJob) => void;
  onTrackApplication?: (job: EnrichedJob) => void;
  onSilentReportToast: (message: string) => void;
  onApplyClick?: (job: EnrichedJob) => void;
  onClose: () => void;
}

export function DesktopJobDrawer({
  pin,
  hubCluster,
  selectedJobIndex,
  activeStacks,
  isBookmarked,
  isTracked,
  onBackToHub,
  onSelectJobIndex,
  onToggleBookmark,
  onAnalyzeResume,
  onTrackApplication,
  onSilentReportToast,
  onApplyClick,
  onClose,
}: DesktopJobDrawerProps) {
  if (!pin) return null;

  return (
    <aside
      aria-label="Job details"
      className="absolute top-3 right-3 bottom-3 z-30 hidden w-[390px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl lg:flex"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
        <div className="flex items-center gap-2 min-w-0">
          {hubCluster && (
            <button
              type="button"
              onClick={onBackToHub}
              aria-label={`Back to ${hubCluster.label} hub directory`}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          )}
          <h2 className="truncate text-sm font-semibold text-slate-900">
            Job Details
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close drawer"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0">
        <JobDetailContent
          pin={pin}
          selectedJobIndex={selectedJobIndex}
          activeStacks={activeStacks}
          isBookmarked={isBookmarked}
          isTracked={isTracked}
          onSelectJobIndex={onSelectJobIndex}
          onToggleBookmark={onToggleBookmark}
          onAnalyzeResume={onAnalyzeResume}
          onTrackApplication={onTrackApplication}
          onSilentReportToast={onSilentReportToast}
          onApplyClick={onApplyClick}
        />
      </div>
    </aside>
  );
}
