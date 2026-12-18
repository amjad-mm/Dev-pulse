import { AlertCircle, AlertTriangle, CloudOff, RotateCcw } from 'lucide-react';
import { InlinePulseDots } from '@/shared/ui/LoadingState';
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
        {isRecovery ? (
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
        ) : (
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        )}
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
      className="flex flex-wrap items-start justify-between gap-3 rounded-[12px] border border-danger-border bg-light-surface px-4 py-3"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-danger-surface text-danger-text"
          aria-hidden="true"
        >
          <AlertCircle className="h-[17px] w-[17px]" aria-hidden="true" />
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
        {refreshing && <InlinePulseDots className="h-4 w-4" />}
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
        className="flex h-11 w-11 items-center justify-center rounded-full bg-danger-surface text-danger-text"
        aria-hidden="true"
      >
        <CloudOff className="h-[22px] w-[22px]" aria-hidden="true" />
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
        className={`dp-btn-dark mt-1 inline-flex h-10 items-center justify-center gap-2 px-4 text-[13px] font-medium disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
      >
        {refreshing && <InlinePulseDots className="h-4 w-4" />}
        {refreshing ? 'Trying again...' : 'Try again'}
      </button>
    </div>
  );
}
