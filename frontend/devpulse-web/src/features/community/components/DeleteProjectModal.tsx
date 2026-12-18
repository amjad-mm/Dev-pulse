import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Trash2, X } from 'lucide-react';
import { cn } from '@/utils/cn';

interface DeleteProjectModalProps {
  open: boolean;
  projectTitle: string;
  pending?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

const COUNTDOWN_SECONDS = 3;

/**
 * Destructive project deletion confirmation with a required checkbox and a
 * 3-second safety countdown, mirroring the logout safety modal. The countdown
 * only runs while the checkbox is checked and resets when it is unchecked.
 */
export function DeleteProjectModal({
  open,
  projectTitle,
  pending = false,
  error = null,
  onConfirm,
  onClose,
}: DeleteProjectModalProps) {
  const [confirmed, setConfirmed] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(COUNTDOWN_SECONDS);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    setConfirmed(false);
    setSecondsLeft(COUNTDOWN_SECONDS);
    const timer = window.setTimeout(() => cancelRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    if (!confirmed) {
      setSecondsLeft(COUNTDOWN_SECONDS);
      return undefined;
    }
    if (secondsLeft <= 0) return undefined;
    const timer = window.setTimeout(() => {
      setSecondsLeft((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [open, confirmed, secondsLeft]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || pending) return;
      event.stopPropagation();
      onClose();
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [open, onClose, pending]);

  if (!open) return null;

  const handleConfirm = () => {
    if (!confirmed || secondsLeft > 0 || pending) return;
    onConfirm();
  };

  const confirmLabel =
    confirmed && secondsLeft > 0
      ? `Delete project (${secondsLeft}s)`
      : 'Delete project';

  return createPortal(
    <div
      data-delete-project-open="true"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="delete-project-title"
      aria-describedby="delete-project-note"
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
      onClick={() => {
        if (!pending) onClose();
      }}
    >
      <div
        className="dp-card w-full max-w-[430px] p-5 text-primary-text"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="delete-project-title"
              className="text-[18px] font-bold tracking-tight text-primary-text"
            >
              Delete project?
            </h2>
            <p
              id="delete-project-note"
              className="mt-1 text-[12.5px] leading-relaxed text-secondary-text"
            >
              This will permanently delete{' '}
              <span className="font-semibold text-primary-text">
                {projectTitle}
              </span>{' '}
              along with all join requests and team access. This action cannot
              be undone.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            aria-label="Close delete project dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-secondary-text transition-colors hover:bg-[var(--dp-inset-bg)] hover:text-primary-text disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-[color:var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-3.5 py-3">
          <input
            type="checkbox"
            required
            checked={confirmed}
            disabled={pending}
            onChange={(event) => setConfirmed(event.target.checked)}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className={cn(
              'mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--dp-accent)]',
              confirmed
                ? 'border-[color:var(--dp-accent)] bg-[var(--dp-accent)] text-white'
                : 'border-[color:var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)]',
            )}
          >
            {confirmed && <Check className="h-3 w-3" strokeWidth={3} />}
          </span>
          <span className="text-[13px] font-semibold leading-snug text-primary-text">
            Yes, I want to delete this project
          </span>
        </label>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-danger-border bg-danger-surface px-3 py-2 text-[12px] text-danger-text"
          >
            {error}
          </p>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            onClick={onClose}
            disabled={pending}
            className="inline-flex h-9 items-center rounded-full border border-[color:var(--dp-card-stroke)] bg-[var(--dp-card-bg-solid)] px-4 text-[12.5px] font-semibold text-primary-text transition-colors hover:bg-[var(--dp-inset-bg)] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!confirmed || secondsLeft > 0 || pending}
            className="inline-flex h-9 min-w-[140px] items-center justify-center gap-1.5 rounded-full bg-danger-strong px-4 text-[12.5px] font-semibold text-white transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            {pending ? 'Deleting…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
