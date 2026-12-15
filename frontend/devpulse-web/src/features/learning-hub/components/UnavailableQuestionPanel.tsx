import { FOCUS_RING } from '../utils/focus';

export function UnavailableQuestionPanel({ onBack }: { onBack: () => void }) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-3 rounded-[14px] border border-border bg-light-surface px-6 py-14 text-center">
      <span
        className="flex h-11 w-11 items-center justify-center rounded-full bg-light-surface-subtle text-secondary-text"
        aria-hidden="true"
      >
        <span className="material-symbols-outlined text-[22px]">link_off</span>
      </span>
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-[20px] font-semibold tracking-[-0.015em] text-primary-text">
          Question not available
        </h1>
        <p className="mx-auto max-w-md text-[13px] leading-relaxed text-secondary-text">
          This link may point to a question that was removed, or to a question
          saved in a different browser. Your other local questions are still
          here.
        </p>
      </div>
      <button
        type="button"
        onClick={onBack}
        className={`mt-1 inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-dark-card px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#24262c] ${FOCUS_RING}`}
      >
        <span
          className="material-symbols-outlined text-[17px]"
          aria-hidden="true"
        >
          arrow_back
        </span>
        Back to questions
      </button>
    </div>
  );
}
