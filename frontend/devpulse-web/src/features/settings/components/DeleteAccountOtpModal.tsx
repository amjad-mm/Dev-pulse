import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Loader2, Mail, ShieldCheck, X } from 'lucide-react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { useAuth } from '@/features/auth/context/AuthContext';
import { getSupabaseClient } from '@/shared/lib/supabase';
import {
  clearDeviceLocalCache,
  submitAccountDeletionRequest,
} from '../lib/settings-service';

export interface DeleteAccountOtpModalProps {
  open: boolean;
  onClose: () => void;
  email: string;
}

const OTP_LENGTH = 6;
const RESEND_SECONDS = 60;

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, 2);
  return `${visible}${'•'.repeat(Math.max(2, local.length - 2))}@${domain}`;
}

export function DeleteAccountOtpModal({
  open,
  onClose,
  email,
}: DeleteAccountOtpModalProps) {
  const navigate = useNavigate();
  const { pushToast } = useDevPulse();
  const { signOut } = useAuth();
  const [step, setStep] = useState<'request' | 'verify'>('request');
  const [digits, setDigits] = useState<string[]>(() =>
    Array.from({ length: OTP_LENGTH }, () => ''),
  );
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    setStep('request');
    setDigits(Array.from({ length: OTP_LENGTH }, () => ''));
    setError(null);
    setNotice(null);
    setResendIn(0);
    setSending(false);
    setVerifying(false);
    const timer = window.setTimeout(() => closeRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const handle = window.setInterval(() => {
      setResendIn((value) => (value <= 1 ? 0 : value - 1));
    }, 1000);
    return () => window.clearInterval(handle);
  }, [resendIn]);

  useEffect(() => {
    if (step !== 'verify') return;
    const timer = window.setTimeout(() => inputsRef.current[0]?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [step]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !verifying) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, verifying]);

  const requestCode = async () => {
    if (sending || resendIn > 0) return;
    setError(null);
    setNotice(null);
    if (!email) {
      setError('Your account email is unavailable. Sign in again and retry.');
      return;
    }
    const client = getSupabaseClient();
    if (!client) {
      setError(
        'Email OTP verification needs a signed-in cloud workspace. This browser is running a local-only session, so nothing was changed and your account stays safe.',
      );
      return;
    }
    setSending(true);
    try {
      const { error: sendError } = await client.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false },
      });
      if (sendError) throw sendError;
      setStep('verify');
      setResendIn(RESEND_SECONDS);
      setNotice(`We sent a 6-digit code to ${maskEmail(email)}.`);
    } catch (err) {
      setError(
        'Email OTP verification needs a signed-in cloud workspace. This browser is running a local-only session, so nothing was changed and your account stays safe.',
      );
      if (err instanceof Error && err.message) {
        // Keep the actionable local-session guidance first; append the
        // provider detail only when it adds context.
        setNotice(`Provider detail: ${err.message}`);
      }
    } finally {
      setSending(false);
    }
  };

  const verifyAndDelete = async () => {
    const token = digits.join('');
    if (token.length !== OTP_LENGTH) {
      setError('Enter all 6 digits from the email.');
      return;
    }
    const client = getSupabaseClient();
    if (!client) {
      setError(
        'Email OTP verification needs a signed-in cloud workspace. Nothing was changed and your account stays safe.',
      );
      return;
    }
    setVerifying(true);
    setError(null);
    try {
      const { error: verifyError } = await client.auth.verifyOtp({
        email,
        token,
        type: 'email',
      });
      if (verifyError) throw verifyError;
      await submitAccountDeletionRequest(
        'Requested via two-step email verification in Settings → Security',
      );
      clearDeviceLocalCache();
      await signOut();
      pushToast('Account deletion requested — you are signed out');
      onClose();
      navigate('/login', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'That code could not be verified. Request a new code and try again.',
      );
    } finally {
      setVerifying(false);
    }
  };

  const setDigit = (index: number, raw: string) => {
    const value = raw.replace(/\D/g, '');
    if (!value) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }
    setDigits((prev) => {
      const next = [...prev];
      next[index] = value.slice(-1);
      return next;
    });
    if (index < OTP_LENGTH - 1) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;
    event.preventDefault();
    const next = Array.from({ length: OTP_LENGTH }, (_, index) => pasted[index] ?? '');
    setDigits(next);
    const lastIndex = Math.min(pasted.length, OTP_LENGTH) - 1;
    if (lastIndex >= 0) inputsRef.current[lastIndex]?.focus();
  };

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[95] flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-account-title"
      onClick={() => {
        if (!verifying) onClose();
      }}
    >
      <div
        className="settings-glass bento-enter flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-danger-border text-primary-text shadow-2xl sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-danger-surface text-danger-strong">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="delete-account-title"
                className="text-base font-bold tracking-tight text-primary-text"
              >
                Delete account
              </h2>
              <p className="mt-0.5 text-xs text-secondary-text">
                Step {step === 'request' ? '1' : '2'} of 2 · Permanent request
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            disabled={verifying}
            aria-label="Close delete account dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-secondary-text transition-colors hover:bg-light-surface-subtle hover:text-primary-text active:scale-95 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {step === 'request' ? (
            <div className="space-y-3">
              <p className="text-sm leading-relaxed text-secondary-text">
                Deleting your account removes your saved resume, preferences,
                tracked applications, and profile from DevPulse. This action
                cannot be undone once the request is processed.
              </p>
              <div className="rounded-xl border border-border bg-light-surface-subtle px-3.5 py-3">
                <p className="flex items-center gap-2 text-[13px] font-semibold text-primary-text">
                  <Mail className="h-4 w-4 text-secondary-text" aria-hidden="true" />
                  {email || 'No account email found'}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-secondary-text">
                  We will email a 6-digit one-time code to prove you own this
                  inbox before anything is deleted.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void requestCode()}
                disabled={sending || resendIn > 0 || !email}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-danger-strong px-4 text-sm font-semibold text-white transition-all duration-150 hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Mail className="h-4 w-4" aria-hidden="true" />
                )}
                {resendIn > 0
                  ? `Resend in ${resendIn}s`
                  : `Send 6-Digit OTP to ${email ? maskEmail(email) : 'your email'}`}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm leading-relaxed text-secondary-text">
                Enter the 6-digit code sent to{' '}
                <span className="font-semibold text-primary-text">
                  {maskEmail(email)}
                </span>
                . Verifying deletes your account request permanently.
              </p>
              <div
                className="flex items-center justify-between gap-1.5"
                role="group"
                aria-label="Six digit verification code"
              >
                {digits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(element) => {
                      inputsRef.current[index] = element;
                    }}
                    value={digit}
                    onChange={(event) => setDigit(index, event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Backspace') {
                        if (digits[index]) {
                          setDigit(index, '');
                        } else if (index > 0) {
                          event.preventDefault();
                          setDigits((prev) => {
                            const next = [...prev];
                            next[index - 1] = '';
                            return next;
                          });
                          inputsRef.current[index - 1]?.focus();
                        }
                      }
                      if (event.key === 'ArrowLeft' && index > 0) {
                        inputsRef.current[index - 1]?.focus();
                      }
                      if (event.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
                        inputsRef.current[index + 1]?.focus();
                      }
                    }}
                    onPaste={handlePaste}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={1}
                    aria-label={`Digit ${index + 1}`}
                    className="h-12 w-full min-w-0 rounded-xl border border-border bg-light-surface text-center text-lg font-bold tabular-nums text-primary-text outline-none transition-colors focus:border-accent-border focus:ring-2 focus:ring-accent-soft"
                  />
                ))}
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void requestCode()}
                  disabled={resendIn > 0 || sending}
                  className="text-xs font-semibold text-secondary-text underline-offset-2 hover:text-primary-text hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep('request');
                    setDigits(Array.from({ length: OTP_LENGTH }, () => ''));
                  }}
                  className="text-xs font-medium text-secondary-text hover:text-primary-text"
                >
                  Use a different email?
                </button>
              </div>
              <button
                type="button"
                onClick={() => void verifyAndDelete()}
                disabled={verifying || digits.join('').length !== OTP_LENGTH}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-danger-strong px-4 text-sm font-semibold text-white transition-all duration-150 hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {verifying ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                )}
                {verifying ? 'Verifying…' : 'Verify & Delete Account'}
              </button>
            </div>
          )}

          {notice && !error && (
            <p
              role="status"
              className="mt-3 rounded-xl border border-success-border bg-success-surface px-3 py-2 text-xs text-success-text"
            >
              {notice}
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-danger-border bg-danger-surface px-3 py-2 text-xs leading-relaxed text-danger-text"
            >
              {error}
            </p>
          )}
        </div>

        <footer className="border-t border-border bg-light-surface/70 px-5 py-3">
          <p className="text-[11px] leading-relaxed text-secondary-text">
            Prefer to keep your account? Close this dialog — nothing changes until
            a valid code is verified.
          </p>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
