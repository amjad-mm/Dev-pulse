import type { LearningHubStorageNotice } from '../types';
import { FOCUS_RING } from '../utils/focus';

export function StorageNoticeBanner({
  notice,
}: {
  notice: LearningHubStorageNotice;
}) {
  const isRecovery = notice.kind === 'recovery';
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-[12px] border border-border bg-light-surface px-4 py-3"
    >
      <span
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
          isRecovery ? 'bg-mint text-on-mint' : 'bg-yellow text-on-yellow'
        }`}
        aria-hidden="true"
      >
        <span className="material-symbols-outlined text-[16px]">
          {isRecovery ? 'restore' : 'warning'}
        </span>
      </span>
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-primary-text">
          {isRecovery
            ? 'Learning Hub data was recovered'
            : 'Learning Hub storage warning'}
        </p>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text">
          {notice.message}
        </p>
      </div>
    </div>
  );
}

export function RefreshErrorNotice({
  message,
  onRetry,
  refreshing = false,
}: {
  message: string;
  onRetry: () => void;
  refreshing?: boolean;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-start justify-between gap-3 rounded-[12px] border border-error/25 bg-light-surface px-4 py-3"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-error/10 text-[#b42318]"
          aria-hidden="true"
        >
          <span className="material-symbols-outlined text-[17px]">error</span>
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-primary-text">
            Learning Hub could not refresh
          </p>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text">
            {message}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onRetry}
        disabled={refreshing}
        className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-light-surface px-3 text-[12.5px] font-medium text-primary-text transition-colors hover:bg-light-surface-subtle disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
      >
        {refreshing && (
          <span
            className="lh-spinner h-3.5 w-3.5 rounded-full border-2 border-border border-t-primary-text"
            aria-hidden="true"
          />
        )}
        {refreshing ? 'Refreshing...' : 'Try again'}
      </button>
    </div>
  );
}

export function InitialErrorPanel({
  message,
  onRetry,
  refreshing = false,
}: {
  message: string;
  onRetry: () => void;
  refreshing?: boolean;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-[14px] border border-border bg-light-surface px-6 py-12 text-center sm:py-16"
    >
      <span
        className="flex h-11 w-11 items-center justify-center rounded-full bg-error/10 text-[#b42318]"
        aria-hidden="true"
      >
        <span className="material-symbols-outlined text-[22px]">cloud_off</span>
      </span>
      <div className="flex flex-col gap-1">
        <p className="font-display text-[18px] font-semibold tracking-[-0.01em] text-primary-text">
          Learning Hub could not load
        </p>
        <p className="max-w-md text-[13px] leading-relaxed text-secondary-text">
          {message}
        </p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        disabled={refreshing}
        className={`mt-1 inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-dark-card px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#24262c] disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
      >
        {refreshing && (
          <span
            className="lh-spinner h-3.5 w-3.5 rounded-full border-2 border-white/30 border-t-white"
            aria-hidden="true"
          />
        )}
        {refreshing ? 'Trying again...' : 'Try again'}
      </button>
    </div>
  );
}
