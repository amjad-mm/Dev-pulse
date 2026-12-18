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
  const primaryClass = `dp-btn-primary inline-flex h-10 items-center justify-center gap-1.5 px-5 text-[13px] font-semibold ${FOCUS_RING}`;
  const secondaryClass = `dp-inset inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-5 text-[13px] font-semibold text-[var(--dp-text)] transition-colors hover:border-[var(--dp-accent-border)] ${FOCUS_RING}`;

  if (totalQuestions === 0) {
    return (
      <div className="dp-card flex flex-col items-center gap-3 px-6 py-12 text-center sm:py-16">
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
            will be shared with the DevPulse community.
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
    <div className="dp-card flex flex-col items-center gap-3 px-6 py-12 text-center sm:py-16">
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
            ? 'Use Save on any question to keep it here for later.'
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
