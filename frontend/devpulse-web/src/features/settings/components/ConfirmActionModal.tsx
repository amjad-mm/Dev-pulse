import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmActionModalProps {
  open: boolean;
  title: string;
  description: string;
  /** Word the user must type exactly to unlock the action. */
  confirmWord: string;
  confirmLabel: string;
  pending?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmActionModal({
  open,
  title,
  description,
  confirmWord,
  confirmLabel,
  pending = false,
  onConfirm,
  onClose,
}: ConfirmActionModalProps) {
  const [typed, setTyped] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTyped('');
    const handle = window.setTimeout(() => inputRef.current?.focus(), 30);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(handle);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose, pending]);

  if (!open) return null;

  const matches = typed.trim() === confirmWord;

  return (
    <div
      data-dp-submodal="true"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-action-title"
      aria-describedby="confirm-action-description"
      onClick={() => {
        if (!pending) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-border bg-light-surface p-5 text-primary-text shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-danger-surface text-danger-strong">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2
              id="confirm-action-title"
              className="text-base font-semibold text-primary-text"
            >
              {title}
            </h2>
            <p
              id="confirm-action-description"
              className="mt-1 text-sm leading-relaxed text-secondary-text"
            >
              {description}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            aria-label="Close confirmation"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-secondary-text transition-colors hover:bg-workspace hover:text-primary-text disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <label
          htmlFor="confirm-action-input"
          className="mt-4 block text-xs font-medium text-secondary-text"
        >
          Type <span className="font-mono font-bold text-primary-text">{confirmWord}</span>{' '}
          to continue
        </label>
        <input
          ref={inputRef}
          id="confirm-action-input"
          name="confirmActionWord"
          autoComplete="off"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          disabled={pending}
          className="mt-1.5 h-10 w-full rounded-xl border border-border bg-workspace px-3.5 text-sm text-primary-text placeholder:text-secondary-text outline-none focus:border-accent-border focus:bg-light-surface disabled:opacity-60"
          placeholder={confirmWord}
        />

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="inline-flex h-9 items-center rounded-full border border-border bg-light-surface px-4 text-sm font-medium text-primary-text transition-colors hover:bg-workspace disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={!matches || pending}
            className="inline-flex h-9 items-center rounded-full bg-danger-strong px-4 text-[13px] font-semibold text-workspace transition-opacity duration-150 hover:opacity-90 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {pending ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
