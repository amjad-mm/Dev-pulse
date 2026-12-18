import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { useAuth } from '@/features/auth/context/AuthContext';
import { friendlyAuthError } from '@/features/auth/lib/auth-errors';
import { getSupabaseClient } from '@/shared/lib/supabase';
import {
  clearDeviceLocalCache,
  executePermanentAccountDeletion,
} from '../lib/settings-service';

export interface DeleteAccountOtpModalProps {
  open: boolean;
  onClose: () => void;
  email: string;
}

type DeleteMode = 'password' | 'otp';

const OTP_LENGTH = 6;
const RESEND_SECONDS = 60;

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, 2);
  return `${visible}${'•'.repeat(Math.max(2, local.length - 2))}@${domain}`;
}

async function readDeleteErrorMessage(
  error: unknown,
  fallback: string,
): Promise<string> {
  const candidate = error as
    | {
        message?: unknown;
        context?: { json?: () => Promise<unknown>; status?: number };
      }
    | null
    | undefined;
  try {
    const context = candidate?.context;
    if (context && typeof context.json === 'function') {
      const payload = await context.json();
      if (payload && typeof payload === 'object') {
        const raw =
          (payload as { error?: unknown }).error ??
          (payload as { message?: unknown }).message;
        if (typeof raw === 'string' && raw.trim()) return raw.trim();
      }
    }
  } catch {
    // Response body was not JSON or was already consumed.
  }
  if (candidate?.context?.status === 401) return 'Incorrect password.';
  if (typeof candidate?.message === 'string' && candidate.message.trim()) {
    return candidate.message.trim();
  }
  return fallback;
}

export function DeleteAccountOtpModal({
  open,
  onClose,
  email,
}: DeleteAccountOtpModalProps) {
  const navigate = useNavigate();
  const { pushToast } = useDevPulse();
  const { signOut, signInProvider, signupMethod } = useAuth();
  const isOAuthOnlyUser =
    (signInProvider === 'google' || signInProvider === 'github') &&
    signupMethod !== 'password';
  const defaultMode: DeleteMode = isOAuthOnlyUser ? 'otp' : 'password';
  const [mode, setMode] = useState<DeleteMode>(defaultMode);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [digits, setDigits] = useState<string[]>(() =>
    Array.from({ length: OTP_LENGTH }, () => ''),
  );
  const [sending, setSending] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const passwordRef = useRef<HTMLInputElement>(null);

  const busy = submitting || verifying;

  useEffect(() => {
    if (!open) return;
    setMode(defaultMode);
    setPassword('');
    setShowPassword(false);
    setDigits(Array.from({ length: OTP_LENGTH }, () => ''));
    setError(null);
    setNotice(null);
    setResendIn(0);
    setSending(false);
    setOtpSent(false);
    setSubmitting(false);
    setVerifying(false);
    const timer = window.setTimeout(() => passwordRef.current?.focus(), 40);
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
    if (!open) return;
    if (mode === 'password') {
      const timer = window.setTimeout(() => passwordRef.current?.focus(), 40);
      return () => window.clearTimeout(timer);
    }
    if (otpSent) {
      const timer = window.setTimeout(() => inputsRef.current[0]?.focus(), 40);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [open, mode, otpSent]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, busy]);

  // Keep defaultMode dependency explicit for modal reopen reset.
  void defaultMode;

  const completeDeletion = async () => {
    clearDeviceLocalCache();
    try {
      await signOut();
    } catch {
      // The account is already deleted server-side; ignore any 401 from the
      // removed session. AuthContext still clears local auth state.
    }
    pushToast('Account permanently deleted.');
    onClose();
    navigate('/login', { replace: true });
  };

  const requestCode = async () => {
    if (sending || submitting || verifying || resendIn > 0) return;
    setError(null);
    setNotice(null);
    if (!email) {
      setError('Your account email is unavailable. Sign in again and retry.');
      return;
    }
    const client = getSupabaseClient();
    if (!client) {
      setError(
        'Email verification is unavailable right now. Please try again later.',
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
      setMode('otp');
      setOtpSent(true);
      setDigits(Array.from({ length: OTP_LENGTH }, () => ''));
      setResendIn(RESEND_SECONDS);
      setNotice(`We sent a 6-digit code to ${maskEmail(email)}.`);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setSending(false);
    }
  };

  const handlePasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    if (!password) {
      setError('Enter your password to continue.');
      return;
    }
    const client = getSupabaseClient();
    if (!client) {
      setError(
        'Account deletion is unavailable right now. Please try again later.',
      );
      return;
    }
    setSubmitting(true);
    try {
      const { data, error: invokeError } = await client.functions.invoke(
        'delete-account',
        {
          body: { action: 'delete_with_password', password },
        },
      );
      if (invokeError) {
        setError(
          await readDeleteErrorMessage(
            invokeError,
            'Unable to delete your account right now. Please try again.',
          ),
        );
        return;
      }
      if (data && typeof data === 'object') {
        const payload = data as { ok?: unknown; error?: unknown };
        if (payload.ok === false) {
          setError(
            typeof payload.error === 'string' && payload.error.trim()
              ? payload.error.trim()
              : 'Incorrect password.',
          );
          return;
        }
        if (typeof payload.error === 'string' && payload.error.trim()) {
          setError(payload.error.trim());
          return;
        }
      }
      await completeDeletion();
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to delete your account right now. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const verifyAndDelete = async () => {
    if (verifying) return;
    const otp = digits.join('');
    if (otp.length !== OTP_LENGTH) {
      setError('Enter all 6 digits from the email.');
      return;
    }
    setVerifying(true);
    setError(null);
    try {
      // The 6-digit OTP is single-use. Send it straight to the delete-account
      // Edge Function while the caller's session JWT is still active — never
      // verify it in the browser first or the function will reject it.
      const result = await executePermanentAccountDeletion(otp);
      if (!result.ok) {
        setError(result.error || 'Invalid or expired verification code.');
        return;
      }
      await completeDeletion();
    } finally {
      setVerifying(false);
    }
  };

  const handleOtpSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void verifyAndDelete();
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

  const switchMode = (nextMode: DeleteMode) => {
    if (busy || nextMode === mode) return;
    setMode(nextMode);
    setError(null);
  };

  if (!open) return null;

  const errorNotice = error && (
    <p
      role="alert"
      className="rounded-xl border border-[color:var(--dp-danger)] bg-danger-surface px-3 py-2 text-xs leading-relaxed text-danger-text"
    >
      {error}
    </p>
  );

  return createPortal(
    <div
      data-dp-submodal="true"
      className="fixed inset-0 z-[95] flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-account-title"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="dp-card bento-enter flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl text-primary-text sm:rounded-3xl"
        style={{ borderColor: 'var(--dp-border-strong)' }}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-3 border-b border-[color:var(--dp-inset-border)] px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-danger-surface text-danger-strong">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2
              id="delete-account-title"
              className="text-base font-bold tracking-tight text-primary-text"
            >
              Delete account
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close delete account dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-secondary-text transition-colors hover:bg-light-surface-subtle hover:text-primary-text active:scale-95 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div
            className="dp-inset mb-4 flex gap-1.5 rounded-full p-1"
            role="tablist"
            aria-label="Delete account verification method"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'password'}
              disabled={busy}
              onClick={() => switchMode('password')}
              className={`flex-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                mode === 'password'
                  ? 'bg-[var(--dp-accent)] text-white shadow-sm'
                  : 'text-[var(--dp-text-secondary)] hover:text-[var(--dp-text)]'
              }`}
            >
              Password
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'otp'}
              disabled={busy}
              onClick={() => switchMode('otp')}
              className={`flex-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                mode === 'otp'
                  ? 'bg-[var(--dp-accent)] text-white shadow-sm'
                  : 'text-[var(--dp-text-secondary)] hover:text-[var(--dp-text)]'
              }`}
            >
              Email OTP
            </button>
          </div>

          {mode === 'password' ? (
            <form
              onSubmit={(event) => void handlePasswordSubmit(event)}
              className="space-y-3"
              noValidate
            >
              <p className="text-sm leading-relaxed text-secondary-text">
                This permanently deletes your account and cannot be undone.
              </p>
              <div>
                <label
                  htmlFor="delete-account-password"
                  className="mb-1.5 block text-[12.5px] font-semibold text-[var(--dp-text)]"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    ref={passwordRef}
                    id="delete-account-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setError(null);
                    }}
                    placeholder="Enter your password"
                    disabled={submitting}
                    className="dp-input h-11 w-full px-3.5 pr-11 text-sm placeholder:text-[var(--dp-text-muted)] disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    disabled={submitting}
                    className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[var(--dp-text-secondary)] transition-colors hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)] disabled:opacity-50"
                  >
                    {showPassword ? (
                      <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                    ) : (
                      <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {errorNotice}

              <button
                type="submit"
                disabled={submitting || !password}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--dp-danger)] px-4 text-sm font-semibold text-white transition-all duration-150 hover:opacity-90 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                )}
                {submitting ? 'Deleting account…' : 'Confirm with Password'}
              </button>
            </form>
          ) : !otpSent ? (
            <div className="space-y-3">
              <p className="text-sm leading-relaxed text-secondary-text">
                {email
                  ? `We will send a 6-digit verification code to ${maskEmail(email)} to permanently delete your account.`
                  : 'We will send a 6-digit verification code to your account email to permanently delete your account.'}
              </p>

              {errorNotice}

              <button
                type="button"
                onClick={() => void requestCode()}
                disabled={sending || !email}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--dp-danger)] px-4 text-sm font-semibold text-white transition-all duration-150 hover:opacity-90 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Mail className="h-4 w-4" aria-hidden="true" />
                )}
                {sending ? 'Sending code…' : 'Send 6-Digit Code'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleOtpSubmit} className="space-y-3" noValidate>
              <p className="text-sm leading-relaxed text-secondary-text">
                Enter the 6-digit code we emailed you to verify and delete your
                account.
              </p>

              {notice && (
                <p
                  role="status"
                  className="flex items-center gap-2 rounded-xl border border-[color:var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-3 py-2 text-xs text-secondary-text"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{notice}</span>
                </p>
              )}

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
                    disabled={verifying}
                    aria-label={`Digit ${index + 1}`}
                    className="dp-input h-12 w-full min-w-0 text-center text-lg font-bold tabular-nums text-primary-text caret-[var(--dp-accent)] disabled:opacity-60"
                  />
                ))}
              </div>

              {errorNotice}

              <button
                type="submit"
                disabled={verifying || digits.join('').length !== OTP_LENGTH}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--dp-danger)] px-4 text-sm font-semibold text-white transition-all duration-150 hover:opacity-90 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {verifying ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                )}
                {verifying ? 'Deleting account…' : 'Permanently Delete Account'}
              </button>

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => void requestCode()}
                  disabled={resendIn > 0 || sending || verifying}
                  className="text-xs font-semibold text-secondary-text underline-offset-2 hover:text-primary-text hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {resendIn > 0
                    ? `Resend code in ${resendIn}s`
                    : sending
                      ? 'Sending…'
                      : 'Resend code'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
