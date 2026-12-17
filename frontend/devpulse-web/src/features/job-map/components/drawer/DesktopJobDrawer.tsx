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
  onApplyClick,
  onClose,
}: DesktopJobDrawerProps) {
  if (!pin) return null;

  return (
    <aside
      aria-label="Job details"
      className="absolute right-3 top-3 bottom-3 z-30 hidden w-[390px] flex-col overflow-hidden rounded-2xl border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] text-[var(--dp-text)] shadow-2xl lg:flex"
    >
      <div className="flex items-center justify-between border-b border-[var(--dp-inset-border)] px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-2">
          {hubCluster && (
            <button
              type="button"
              onClick={onBackToHub}
              aria-label={`Back to ${hubCluster.label} hub directory`}
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--dp-inset-border)] text-[var(--dp-text-secondary)] hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          )}
          <h2 className="truncate text-sm font-semibold text-[var(--dp-text)]">
            Job Details
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close drawer"
          className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--dp-text-secondary)] hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)]"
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
          onApplyClick={onApplyClick}
        />
      </div>
    </aside>
  );
}
