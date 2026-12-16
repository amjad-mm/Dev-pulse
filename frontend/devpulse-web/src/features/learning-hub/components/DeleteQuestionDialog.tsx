import { useEffect, useRef } from 'react';
import { Trash2 } from 'lucide-react';
import { FOCUS_RING } from '../utils/focus';
import { ERROR_BANNER, SECONDARY_BUTTON } from '../utils/styles';

interface DeleteQuestionDialogProps {
  error?: string | null;
  pending: boolean;
  returnFocusTo?: HTMLElement | null;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Author-only delete confirmation. Mirrors the existing Ask Question modal
 * surface, focus handling, and motion while staying scoped to Learning Hub.
 */
export function DeleteQuestionDialog({
  error = null,
  pending,
  returnFocusTo = null,
  onCancel,
  onConfirm,
}: DeleteQuestionDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousFocus =
      returnFocusTo ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null);
    const scrollContainer = document.querySelector('main');
    const previousOverflow =
      scrollContainer instanceof HTMLElement
        ? scrollContainer.style.overflow
        : '';
    if (scrollContainer instanceof HTMLElement) {
      scrollContainer.style.overflow = 'hidden';
    }
    cancelRef.current?.focus();

    return () => {
      if (scrollContainer instanceof HTMLElement) {
        scrollContainer.style.overflow = previousOverflow;
      }
      if (previousFocus && document.contains(previousFocus)) {
        previousFocus.focus();
      }
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!pending) {
          event.preventDefault();
          onCancel();
        }
        return;
      }
      if (event.key !== 'Tab') return;
      const panel = dialogRef.current;
      if (!panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter(
        (element) =>
          element.getAttribute('aria-hidden') !== 'true' &&
          element.offsetParent !== null,
      );
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !panel.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !panel.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onCancel, pending]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[#111216]/50 p-0 backdrop-blur-[3px] sm:items-center sm:p-4"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !pending) {
          onCancel();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-question-heading"
        aria-describedby="delete-question-description"
        aria-busy={pending}
        className="lh-modal-panel flex w-full max-w-md flex-col overflow-hidden rounded-t-[22px] border border-[#e6e7f1] bg-white shadow-[0_28px_72px_-24px_rgba(17,18,22,0.45)] sm:rounded-[22px]"
      >
        <div className="flex items-start gap-3 border-b border-[#eeeff6] bg-[#faf9fe] px-5 py-4 sm:px-6">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fef3f2] text-[#b42318]"
          >
            <Trash2 className="h-4.5 w-4.5" strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <h2
              id="delete-question-heading"
              className="font-display text-[19px] font-bold tracking-[-0.015em] text-[#18191d]"
            >
              Delete this question?
            </h2>
            <p
              id="delete-question-description"
              className="mt-1 text-[13px] leading-relaxed text-secondary-text"
            >
              Are you sure you want to delete this question? This action
              cannot be undone.
            </p>
          </div>
        </div>

        {error && (
          <div className="px-5 pt-4 sm:px-6">
            <p role="alert" className={ERROR_BANNER}>
              {error}
            </p>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 bg-[#fafafd] px-5 py-3.5 sm:px-6">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={pending}
            className={`${SECONDARY_BUTTON} rounded-full px-4`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            aria-busy={pending}
            className={`inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#b42318] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#912018] disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
          >
            {pending && (
              <span
                className="lh-spinner h-3.5 w-3.5 rounded-full border-2 border-white/30 border-t-white"
                aria-hidden="true"
              />
            )}
            {pending ? 'Deleting...' : 'Delete Question'}
          </button>
        </div>
      </div>
    </div>
  );
}
