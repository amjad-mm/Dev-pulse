import type { DiscoveryTab } from '../utils/discovery';
import { FOCUS_RING } from '../utils/focus';

interface EmptyFeedStateProps {
  totalQuestions: number;
  savedCount: number;
  tab: DiscoveryTab;
  onClearFilters: () => void;
  onBrowseAll: () => void;
  onAskQuestion: () => void;
}

export function EmptyFeedState({
  totalQuestions,
  savedCount,
  tab,
  onClearFilters,
  onBrowseAll,
  onAskQuestion,
}: EmptyFeedStateProps) {
  const primaryClass = `inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#111216] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#24262c] ${FOCUS_RING}`;
  const secondaryClass = `inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#e6e7f1] bg-white px-5 text-[13px] font-semibold text-[#18191d] transition-colors hover:bg-[#fafafe] ${FOCUS_RING}`;

  if (totalQuestions === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-[18px] border border-[#e6e7f1] bg-white px-6 py-12 text-center shadow-[0_2px_10px_-4px_rgba(17,18,22,0.05)] sm:py-16">
        <span
          className="flex h-11 w-11 items-center justify-center rounded-full bg-light-surface-subtle text-secondary-text"
          aria-hidden="true"
        >
          <span className="material-symbols-outlined text-[22px]">forum</span>
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-[18px] font-semibold tracking-[-0.01em] text-primary-text">
            No questions yet
          </h2>
          <p className="mx-auto max-w-md text-[13px] leading-relaxed text-secondary-text">
            Start the knowledge base by asking the first technical question. It
            will be saved in this browser.
          </p>
        </div>
        <button
          type="button"
          onClick={onAskQuestion}
          className={`mt-1 ${primaryClass}`}
        >
          <span
            className="material-symbols-outlined text-[17px]"
            aria-hidden="true"
          >
            add
          </span>
          Ask a Question
        </button>
      </div>
    );
  }

  const isSavedTab = tab === 'saved';
  const isEmptySaved = isSavedTab && savedCount === 0;

  return (
    <div className="flex flex-col items-center gap-3 rounded-[18px] border border-[#e6e7f1] bg-white px-6 py-12 text-center shadow-[0_2px_10px_-4px_rgba(17,18,22,0.05)] sm:py-16">
      <span
        className="flex h-11 w-11 items-center justify-center rounded-full bg-light-surface-subtle text-secondary-text"
        aria-hidden="true"
      >
        <span className="material-symbols-outlined text-[22px]">
          {isEmptySaved ? 'bookmark' : 'search_off'}
        </span>
      </span>
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-[18px] font-semibold tracking-[-0.01em] text-primary-text">
          {isEmptySaved
            ? 'Nothing saved yet'
            : isSavedTab
              ? 'No saved questions match'
              : 'No questions match your filters'}
        </h2>
        <p className="mx-auto max-w-md text-[13px] leading-relaxed text-secondary-text">
          {isEmptySaved
            ? 'Use Save on any question to keep it here for later on this device.'
            : isSavedTab
              ? 'Try clearing your search or filters to see the questions you saved.'
              : 'Try a different search, stack, topic, difficulty, or status, or clear everything to see all threads.'}
        </p>
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
        {isEmptySaved ? (
          <button type="button" onClick={onBrowseAll} className={primaryClass}>
            Browse all questions
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={onClearFilters}
              className={primaryClass}
            >
              Clear all filters
            </button>
            {isSavedTab ? (
              <button
                type="button"
                onClick={onBrowseAll}
                className={secondaryClass}
              >
                Browse all questions
              </button>
            ) : (
              <button
                type="button"
                onClick={onAskQuestion}
                className={secondaryClass}
              >
                Ask a Question
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
