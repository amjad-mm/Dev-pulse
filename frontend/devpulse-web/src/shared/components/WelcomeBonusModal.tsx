import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Award, Check, Gift } from 'lucide-react';
import './WelcomeBonusModal.css';

export interface WelcomeBonusModalProps {
  open: boolean;
  claiming?: boolean;
  claimed?: boolean;
  error?: string | null;
  onClaim: () => void;
  onClose: () => void;
}

export const WelcomeBonusModal: React.FC<WelcomeBonusModalProps> = ({
  open,
  claiming = false,
  claimed = false,
  error = null,
  onClaim,
  onClose,
}) => {
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      primaryBtnRef.current?.focus();
    }, 150);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !claiming && claimed) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, claiming, claimed, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="dp-glass-overlay dp-bonus-overlay fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dp-welcome-bonus-title"
    >
      <div className="dp-card dp-bonus-dialog w-full max-w-[400px] rounded-[28px] p-6 sm:p-7">
        <div className="dp-bonus-aura" aria-hidden="true" />

        <div className="relative z-10 flex flex-col items-center text-center">
          <span
            className="dp-inset inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold tracking-wide uppercase"
            style={{ color: 'var(--dp-accent)' }}
          >
            <Gift aria-hidden="true" className="h-3.5 w-3.5" />
            Welcome Bonus · +200 XP
          </span>

          <div className="relative mt-5">
            <div
              className="dp-inset flex h-32 w-32 items-center justify-center rounded-full p-2.5"
              style={{ border: '1px solid var(--dp-border-strong, var(--dp-border))' }}
            >
              <img
                src="/avatars/bot-2.webp"
                alt="Lv.2 CRT Cat companion"
                className="dp-bonus-avatar-float h-full w-full rounded-full object-cover"
              />
            </div>
            <span
              className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-0.5 text-[11px] font-bold tracking-wide shadow-sm"
              style={{
                background: claimed ? 'var(--dp-success, #15803d)' : 'var(--dp-accent)',
                color: '#fffdf9',
              }}
            >
              {claimed ? 'LV.2 UNLOCKED' : 'LV.2 CRT CAT'}
            </span>
          </div>

          <h2
            id="dp-welcome-bonus-title"
            className="mt-5 text-2xl font-bold tracking-tight"
            style={{ color: 'var(--dp-text)' }}
          >
            {claimed ? '+200 XP Collected!' : 'Claim Your Welcome Bonus'}
          </h2>

          <p
            className="mt-1.5 max-w-[310px] text-sm leading-relaxed"
            style={{ color: 'var(--dp-text-secondary)' }}
          >
            {claimed
              ? 'Your +200 XP bonus is active and your Lv.2 CRT Cat companion is ready in Settings.'
              : 'Collect your free +200 XP starter gift to unlock your Lv.2 CRT Cat companion.'}
          </p>

          <div className="dp-inset mt-5 w-full rounded-2xl p-3.5 text-left">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--dp-text)' }}>
                <Award aria-hidden="true" className="h-4 w-4" style={{ color: 'var(--dp-accent)' }} />
                New Account Reward
              </span>
              <span className="font-bold" style={{ color: 'var(--dp-accent)' }}>
                +200 XP
              </span>
            </div>
            <div
              className="mt-2.5 h-2 w-full overflow-hidden rounded-full"
              style={{ background: 'var(--dp-border)' }}
            >
              <div
                className="dp-bonus-xp-fill h-full w-full rounded-full"
                style={{
                  background: 'linear-gradient(90deg, var(--dp-accent) 0%, #f97316 100%)',
                }}
              />
            </div>
            <div
              className="mt-1.5 flex items-center justify-between text-[11px]"
              style={{ color: 'var(--dp-text-muted)' }}
            >
              <span>Lv.1 Sprout Cube</span>
              <span>Lv.2 CRT Cat (200 XP)</span>
            </div>
          </div>

          {error && (
            <p
              className="mt-3 w-full rounded-xl px-3 py-2 text-xs font-medium"
              style={{
                background: 'rgba(220, 38, 38, 0.08)',
                color: 'var(--dp-danger, #dc2626)',
              }}
            >
              {error}
            </p>
          )}

          {!claimed ? (
            <button
              ref={primaryBtnRef}
              type="button"
              disabled={claiming}
              onClick={onClaim}
              className="dp-btn-primary mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              <Gift aria-hidden="true" className="h-4 w-4" />
              {claiming ? 'Collecting +200 XP...' : 'Claim +200 XP'}
            </button>
          ) : (
            <button
              ref={primaryBtnRef}
              type="button"
              onClick={onClose}
              className="dp-btn-primary mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold transition-transform active:scale-[0.98]"
            >
              <Check aria-hidden="true" className="h-4 w-4" />
              Done
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
