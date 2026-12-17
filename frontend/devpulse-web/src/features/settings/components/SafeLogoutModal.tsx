import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Check, LogOut, X } from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { cn } from '@/utils/cn';

export type SafeLogoutScope = 'local' | 'global';

export interface SafeLogoutModalProps {
  open: boolean;
  scope?: SafeLogoutScope;
  onClose: () => void;
}

const COUNTDOWN_SECONDS = 3;

/**
 * Logout confirmation with a required checkbox and a 3-second safety
 * countdown. The countdown only runs while the checkbox is checked and resets
 * the moment it is unchecked.
 */
export function SafeLogoutModal({
  open,
  scope = 'local',
  onClose,
}: SafeLogoutModalProps) {
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const [confirmed, setConfirmed] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(COUNTDOWN_SECONDS);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    setConfirmed(false);
    setSecondsLeft(COUNTDOWN_SECONDS);
    setSigningOut(false);
    setError(null);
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
      if (event.key !== 'Escape' || signingOut) return;
      // Capture phase: keep the settings modal from closing underneath.
      event.stopPropagation();
      onClose();
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [open, onClose, signingOut]);

  if (!open) return null;

  const handleConfirm = async () => {
    if (!confirmed || secondsLeft > 0 || signingOut) return;
    setSigningOut(true);
    setError(null);
    try {
      await signOut(scope);
      navigate('/login', { replace: true });
    } catch {
      setError('Could not log out right now. Please try again.');
      setSigningOut(false);
    }
  };

  const confirmLabel =
    confirmed && secondsLeft > 0 ? `Log out (${secondsLeft}s)` : 'Log out';

  return createPortal(
    <div
      data-safe-logout-open="true"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="safe-logout-title"
      aria-describedby="safe-logout-note"
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
      onClick={() => {
        if (!signingOut) onClose();
      }}
    >
      <div
        className="dp-settings-card dp-safe-logout w-full max-w-[430px] rounded-[22px] border border-border p-5 text-primary-text shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="safe-logout-title"
              className="text-[18px] font-bold tracking-tight text-primary-text"
            >
              Log out of DevPulse?
            </h2>
            <p
              id="safe-logout-note"
              className="mt-1 text-[12.5px] leading-relaxed text-secondary-text"
            >
              {scope === 'global'
                ? 'This signs you out on every device.'
                : 'You will need to sign in again to continue.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={signingOut}
            aria-label="Close logout dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-secondary-text transition-colors hover:bg-light-surface-subtle hover:text-primary-text disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-light-surface-subtle/60 px-3.5 py-3">
          <input
            type="checkbox"
            required
            checked={confirmed}
            disabled={signingOut}
            onChange={(event) => setConfirmed(event.target.checked)}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className={cn(
              'mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-[#7C3AED]/40',
              confirmed
                ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                : 'border-border bg-light-surface',
            )}
          >
            {confirmed && <Check className="h-3 w-3" strokeWidth={3} />}
          </span>
          <span className="text-[13px] font-semibold leading-snug text-primary-text">
            Yes, I want to log out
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
            disabled={signingOut}
            className="inline-flex h-9 items-center rounded-full border border-border bg-light-surface px-4 text-[12.5px] font-semibold text-primary-text transition-colors hover:bg-light-surface-subtle disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={!confirmed || secondsLeft > 0 || signingOut}
            className="inline-flex h-9 min-w-[110px] items-center justify-center gap-1.5 rounded-full bg-[#7C3AED] px-4 text-[12.5px] font-semibold text-white transition-all duration-150 hover:bg-[#6D28D9] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            {signingOut ? 'Logging out…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
