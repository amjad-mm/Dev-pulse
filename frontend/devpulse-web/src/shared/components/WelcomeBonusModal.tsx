import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Check, Gift, X } from 'lucide-react';
import './WelcomeBonusModal.css';

export interface WelcomeBonusModalProps {
  open: boolean;
  claiming?: boolean;
  claimed?: boolean;
  error?: string | null;
  onClaim: () => void;
  onClose: () => void;
  onOpenAvatarVault?: () => void;
}

export const WelcomeBonusModal: React.FC<WelcomeBonusModalProps> = ({
  open,
  claiming = false,
  claimed = false,
  error = null,
  onClaim,
  onClose,
  onOpenAvatarVault,
}) => {
  const primaryActionRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => {
      primaryActionRef.current?.focus();
    }, 40);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !claiming) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [claiming, onClose, open]);

  if (!open) return null;

  return createPortal(
    <div className="dp-glass-overlay dp-bonus-overlay fixed inset-0 z-[80] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close welcome bonus"
        onClick={() => {
          if (!claiming) onClose();
        }}
        tabIndex={-1}
        className="absolute inset-0 cursor-default"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dp-welcome-bonus-title"
        aria-describedby="dp-welcome-bonus-description"
        className="dp-card dp-bonus-dialog relative w-full max-w-md rounded-3xl p-6 text-center"
      >
        <div className="dp-bonus-aura" aria-hidden="true" />
        <button
          type="button"
          onClick={onClose}
          disabled={claiming}
          aria-label="Close welcome bonus"
          className="dp-inset absolute right-3.5 top-3.5 z-10 flex h-8 w-8 items-center justify-center rounded-xl text-[var(--dp-text-secondary)] transition-colors hover:text-[var(--dp-text)] disabled:opacity-40"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="dp-pill-xp relative z-10 mx-auto mb-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
          <Gift className="h-3.5 w-3.5" aria-hidden="true" />
          Welcome Bonus · +200 XP
        </div>

        <div className="dp-inset dp-bonus-avatar-float relative z-10 mx-auto mb-4 flex h-28 w-28 items-center justify-center rounded-full p-2">
          <img
            src="/avatars/bot-2.webp"
            alt="Lv.2 CRT Cat companion"
            className="h-full w-full rounded-full object-cover"
          />
        </div>

        <div className="dp-inset relative z-10 mx-auto mb-4 h-1.5 w-36 overflow-hidden rounded-full">
          <div className="dp-bonus-xp-fill h-full w-full rounded-full bg-[var(--dp-accent)]" />
        </div>

        <h2
          id="dp-welcome-bonus-title"
          className="relative z-10 text-xl font-bold tracking-tight"
          style={{ color: 'var(--dp-text)' }}
        >
          {claimed ? 'Lv.2 Companion Unlocked' : 'Welcome to DevPulse'}
        </h2>

        <p
          id="dp-welcome-bonus-description"
          className="relative z-10 mt-2 text-sm leading-relaxed"
          style={{ color: 'var(--dp-text-secondary)' }}
        >
          {claimed
            ? 'Your +200 XP bonus is active. Switch freely between Lv.1 Sprout Cube and Lv.2 CRT Cat anytime in Settings.'
            : 'Start strong with a free +200 XP Welcome Bonus — instantly unlocking your Lv.2 Companion avatar.'}
        </p>

        {error && (
          <p
            role="alert"
            className="relative z-10 mt-3 text-xs font-medium"
            style={{ color: 'var(--dp-danger)' }}
          >
            {error}
          </p>
        )}

        <div className="relative z-10 mt-6 flex flex-col gap-2.5">
          {!claimed ? (
            <button
              ref={primaryActionRef}
              type="button"
              disabled={claiming}
              onClick={onClaim}
              className="dp-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-60"
            >
              {claiming ? (
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin"
                />
              ) : (
                <Check className="h-4 w-4" aria-hidden="true" />
              )}
              {claiming ? 'Claiming +200 XP...' : 'Claim +200 XP Bonus'}
            </button>
          ) : (
            <>
              {onOpenAvatarVault && (
                <button
                  ref={primaryActionRef}
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAvatarVault();
                  }}
                  className="dp-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
                >
                  Choose Companion Avatar
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              <button
                ref={onOpenAvatarVault ? undefined : primaryActionRef}
                type="button"
                onClick={onClose}
                className="dp-btn-dark w-full rounded-xl px-4 py-2.5 text-sm font-medium"
              >
                Continue to Workspace
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
