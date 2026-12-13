import { ArrowLeft } from 'lucide-react';
import { Drawer } from 'vaul';
import type { ITDomainId } from '../../constants/it-domains';
import type { CompanyPin, EnrichedJob } from '../../types/job';
import { HubDirectoryPanel } from './HubDirectoryPanel';
import { JobDetailContent } from './JobDetailContent';

interface MobileJobSheetProps {
  open: boolean;
  pin: CompanyPin | null;
  hubTitle: string;
  searchPlaceholder: string;
  directoryJobs: EnrichedJob[];
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  isHubSelected: boolean;
  searchQuery: string;
  selectedDomain: ITDomainId;
  selectedJobIndex: number;
  activeStacks: string[];
  isBookmarked: (jobId: string) => boolean;
  isTracked?: (jobId: string) => boolean;
  onSearchChange: (value: string) => void;
  onChangeDomain: (domain: ITDomainId) => void;
  onClearHubSelection: () => void;
  onSelectJobFromDirectory: (job: EnrichedJob) => void;
  onBackToDirectory: () => void;
  onSelectJobIndex: (idx: number) => void;
  onToggleBookmark: (job: EnrichedJob) => void;
  onAnalyzeResume?: (job: EnrichedJob) => void;
  onTrackApplication?: (job: EnrichedJob) => void;
  onSilentReportToast: (message: string) => void;
  onApplyClick?: (job: EnrichedJob) => void;
  onClose: () => void;
}

export function MobileJobSheet({
  open,
  pin,
  hubTitle,
  searchPlaceholder,
  directoryJobs,
  isLoading,
  error,
  onRetry,
  isHubSelected,
  searchQuery,
  selectedDomain,
  selectedJobIndex,
  activeStacks,
  isBookmarked,
  isTracked,
  onSearchChange,
  onChangeDomain,
  onClearHubSelection,
  onSelectJobFromDirectory,
  onBackToDirectory,
  onSelectJobIndex,
  onToggleBookmark,
  onAnalyzeResume,
  onTrackApplication,
  onSilentReportToast,
  onApplyClick,
  onClose,
}: MobileJobSheetProps) {
  return (
    <Drawer.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-slate-900/25 backdrop-blur-[1px] lg:hidden" />
        <Drawer.Content
          aria-label={pin ? 'Job details' : 'Hub directory'}
          className="fixed inset-x-0 bottom-0 z-50 flex h-[80dvh] max-h-[86dvh] flex-col rounded-t-3xl border-t border-slate-200 bg-white shadow-2xl lg:hidden focus:outline-none"
        >
          <div className="flex shrink-0 justify-center pt-3 pb-1">
            <Drawer.Handle className="h-1.5 w-11 rounded-full bg-slate-300" />
          </div>
          <Drawer.Title className="sr-only">
            {pin ? `${pin.company.name} open roles` : `${hubTitle} directory`}
          </Drawer.Title>

          {pin && (
            <div className="flex items-center gap-2 border-b border-slate-200 px-5 pb-2.5">
              <button
                type="button"
                onClick={onBackToDirectory}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to {hubTitle}</span>
              </button>
            </div>
          )}

          <div className="flex flex-1 flex-col min-h-0 overflow-hidden">
            {pin ? (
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
            ) : (
              <HubDirectoryPanel
                compact
                hubTitle={hubTitle}
                searchPlaceholder={searchPlaceholder}
                jobs={directoryJobs}
                isLoading={isLoading}
                error={error}
                onRetry={onRetry}
                isHubSelected={isHubSelected}
                searchQuery={searchQuery}
                selectedDomain={selectedDomain}
                onSearchChange={onSearchChange}
                onChangeDomain={onChangeDomain}
                onClearHubSelection={onClearHubSelection}
                onSelectJob={onSelectJobFromDirectory}
              />
            )}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
