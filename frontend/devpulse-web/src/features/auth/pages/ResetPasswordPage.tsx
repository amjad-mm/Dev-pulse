import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import {
  PasswordChecklist,
  isPasswordValid,
} from '@/shared/components/PasswordChecklist';
import {
  completeOAuthCallback,
  getSupabaseClient,
} from '@/shared/lib/supabase';
import { AuthNotice, PasswordInput } from '../components/AuthControls';
import { AuthCompanionHero } from '../components/AuthCompanionHero';
import { OtpInput } from '../components/OtpInput';
import { friendlyAuthError } from '../lib/auth-errors';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_LENGTH = 6;
const RESEND_SECONDS = 60;

function isRateLimitError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as {
    status?: number;
    code?: string;
    message?: string;
  };
  return (
    candidate.status === 429 ||
    /rate.?limit/i.test(candidate.code ?? '') ||
    /rate.?limit|too many|429|security purposes/i.test(
      candidate.message ?? '',
    )
  );
}

function hasRecoveryLinkPayload(): boolean {
  if (typeof window === 'undefined') return false;
  const url = new URL(window.location.href);
  if (
    url.searchParams.get('code') ||
    url.searchParams.get('error') ||
    url.searchParams.get('error_description') ||
    url.searchParams.get('token_hash')
  ) {
    return true;
  }
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  return Boolean(
    hash.get('access_token') ||
      hash.get('error') ||
      hash.get('error_description') ||
      hash.get('type') === 'recovery',
  );
}

export function ResetPasswordPage() {
  useDocumentTitle('Reset Password');

  const [hasLinkPayload] = useState(() => hasRecoveryLinkPayload());
  const [linkRecovery, setLinkRecovery] = useState(false);
  const [checkingLink, setCheckingLink] = useState(hasLinkPayload);
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [otpResetKey, setOtpResetKey] = useState(0);
  const [resendIn, setResendIn] = useState(0);
  const [sending, setSending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const normalizedEmail = email.trim().toLowerCase();

  useEffect(() => {
    setCodeSentTo(null);
    setOtpNotice(null);
    setOtpCode('');
    setResendIn(0);
    setOtpResetKey((key) => key + 1);
  }, [normalizedEmail]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const handle = window.setInterval(() => {
      setResendIn((value) => (value <= 1 ? 0 : value - 1));
    }, 1000);
    return () => window.clearInterval(handle);
  }, [resendIn]);

  useEffect(() => {
    if (!hasLinkPayload) return;
    let active = true;
    const client = getSupabaseClient();
    if (!client) {
      setError('Authentication is not configured yet. Please try again later.');
      setCheckingLink(false);
      return;
    }
    void completeOAuthCallback(client)
      .then((ok) => {
        if (!active) return;
        if (!ok) {
          setError(
            'This password reset link is invalid or has expired. Request a new code below.',
          );
          return;
        }
        setLinkRecovery(true);
      })
      .catch(() => {
        if (!active) return;
        setError(
          'This password reset link is invalid or has expired. Request a new code below.',
        );
      })
      .finally(() => {
        if (active) setCheckingLink(false);
      });
    return () => {
      active = false;
    };
  }, [hasLinkPayload]);

  const sendRecoveryCode = async (): Promise<void> => {
    if (sending || resendIn > 0) return;
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setError('Enter a valid email address first.');
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      setError('Authentication is not configured yet. Please try again later.');
      return;
    }

    setSending(true);
    try {
      const { error: resetError } = await client.auth.resetPasswordForEmail(
        cleanEmail,
        { redirectTo: `${window.location.origin}/reset-password` },
      );
      if (resetError) {
        setError(
          isRateLimitError(resetError)
            ? 'Please wait 60 seconds before requesting another code.'
            : friendlyAuthError(resetError),
        );
        return;
      }
      setCodeSentTo(cleanEmail);
      setOtpCode('');
      setOtpResetKey((key) => key + 1);
      setResendIn(RESEND_SECONDS);
      setOtpNotice(
        `6-digit code sent to ${cleanEmail}. Check your inbox or spam folder.`,
      );
    } catch (resetError) {
      setError(
        isRateLimitError(resetError)
          ? 'Please wait 60 seconds before requesting another code.'
          : friendlyAuthError(resetError),
      );
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || sending || checkingLink) return;
    setError(null);

    if (linkRecovery) {
      if (!isPasswordValid(password)) {
        setError(
          'Choose a new password with at least 8 characters, 1 uppercase letter, and 1 number.',
        );
        return;
      }
      if (password !== confirmPassword) {
        setError('The two new passwords do not match.');
        return;
      }
      const client = getSupabaseClient();
      if (!client) {
        setError('Authentication is not configured yet. Please try again later.');
        return;
      }
      setSubmitting(true);
      try {
        const { error: updateError } = await client.auth.updateUser({
          password,
        });
        if (updateError) {
          setError(friendlyAuthError(updateError));
          return;
        }
        try {
          await client.auth.signOut({ scope: 'local' });
        } catch {
          // Ignore sign-out failures after a successful password update.
        }
        setSuccess(true);
      } catch (resetError) {
        setError(friendlyAuthError(resetError));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setError('Enter a valid email address to continue.');
      return;
    }

    const codeSent = codeSentTo === cleanEmail;

    if (!codeSent) {
      await sendRecoveryCode();
      return;
    }

    if (otpCode.length !== OTP_LENGTH) {
      setError('Enter the 6-digit recovery code sent to your email.');
      return;
    }
    if (!isPasswordValid(password)) {
      setError(
        'Choose a new password with at least 8 characters, 1 uppercase letter, and 1 number.',
      );
      return;
    }
    if (password !== confirmPassword) {
      setError('The two new passwords do not match.');
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      setError('Authentication is not configured yet. Please try again later.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: verifyError } = await client.auth.verifyOtp({
        email: cleanEmail,
        token: otpCode,
        type: 'recovery',
      });
      if (verifyError) {
        setError(friendlyAuthError(verifyError));
        return;
      }

      const { error: updateError } = await client.auth.updateUser({
        password,
      });
      if (updateError) {
        setError(friendlyAuthError(updateError));
        return;
      }

      // The verified recovery OTP establishes a session; clear it so the user
      // can sign in afresh with the new password.
      try {
        await client.auth.signOut({ scope: 'local' });
      } catch {
        // Ignore sign-out failures after a successful password update.
      }
      setSuccess(true);
    } catch (resetError) {
      setError(friendlyAuthError(resetError));
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <section className="auth-login-card dp-card rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-mint text-on-mint">
            <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
              lock_reset
            </span>
          </span>
          <h1 className="font-headline-lg text-primary-text">Password updated</h1>
          <p className="max-w-sm font-body-sm text-secondary-text">
            Your password has been changed. You can now sign in with your new
            password.
          </p>
          <Link
            to="/login"
            className="dp-btn-primary mt-2 inline-flex h-11 items-center justify-center px-6 font-body-sm font-semibold"
          >
            Back to sign in
          </Link>
        </div>
      </section>
    );
  }

  if (checkingLink) {
    return (
      <section className="auth-login-card dp-card rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <span
            className="h-8 w-8 animate-spin rounded-full border-[3px] border-primary-text/15 border-t-primary-text"
            aria-hidden="true"
          />
          <h1 className="font-headline-lg text-primary-text">Verifying reset link</h1>
          <p className="font-body-sm text-secondary-text" role="status">
            Checking your password reset link.
          </p>
        </div>
      </section>
    );
  }

  const codeSent = codeSentTo === normalizedEmail;

  return (
    <section className="auth-login-card dp-card rounded-3xl p-6 sm:p-8">
      <div className="mb-4 flex justify-center lg:hidden">
        <AuthCompanionHero variant="compact" size={108} />
      </div>
      <h1 className="mb-2 font-headline-lg text-primary-text">
        Reset password
      </h1>
      <p className="mb-6 font-body-sm text-secondary-text">
        {linkRecovery
          ? 'Choose a new password for your account.'
          : 'Enter your account email to receive a 6-digit recovery code, then choose a new password.'}
      </p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        {!linkRecovery && (
          <label className="flex flex-col gap-1.5" htmlFor="reset-email">
            <span className="font-label-sm text-secondary-text">Email address</span>
            <input
              id="reset-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              disabled={submitting || sending}
              required
              className="dp-input h-11 w-full px-3.5 font-body-sm placeholder:text-[var(--dp-text-muted)] disabled:opacity-60"
            />
          </label>
        )}

        {codeSent && !linkRecovery && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                className="font-label-sm text-secondary-text"
                htmlFor="reset-otp-code"
              >
                Recovery code
              </label>
              <button
                type="button"
                onClick={() => void sendRecoveryCode()}
                disabled={submitting || sending || resendIn > 0}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[color:var(--dp-accent-border)] bg-[var(--dp-accent-soft)] px-3 font-label-sm font-semibold text-[var(--dp-accent)] transition-colors hover:border-[color:var(--dp-accent)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending && (
                  <span
                    className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary-text/25 border-t-primary-text"
                    aria-hidden="true"
                  />
                )}
                {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'}
              </button>
            </div>
            <OtpInput
              value={otpCode}
              onChange={setOtpCode}
              disabled={submitting}
              idPrefix="reset-otp"
              resetKey={otpResetKey}
            />
            {otpNotice && (
              <p className="font-label-sm text-secondary-text" role="status">
                {otpNotice}
              </p>
            )}
          </div>
        )}

        {(linkRecovery || codeSent) && (
          <>
            <div className="flex flex-col gap-2">
              <label className="flex flex-col gap-1.5" htmlFor="reset-password">
                <span className="font-label-sm text-secondary-text">New password</span>
                <PasswordInput
                  id="reset-password"
                  name="newPassword"
                  value={password}
                  onChange={setPassword}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  disabled={submitting}
                  minLength={8}
                />
              </label>
              <PasswordChecklist password={password} id="reset-password-rules" />
            </div>

            <label className="flex flex-col gap-1.5" htmlFor="reset-confirm-password">
              <span className="font-label-sm text-secondary-text">
                Confirm new password
              </span>
              <PasswordInput
                id="reset-confirm-password"
                name="confirmPassword"
                value={confirmPassword}
                onChange={setConfirmPassword}
                placeholder="Re-enter your new password"
                autoComplete="new-password"
                disabled={submitting}
                minLength={8}
              />
            </label>
          </>
        )}

        {error && <AuthNotice tone="error">{error}</AuthNotice>}

        <button
          type="submit"
          disabled={submitting || sending || checkingLink}
          className="dp-btn-primary mt-1 inline-flex h-11 items-center justify-center gap-2 px-6 font-body-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
        >
          {sending ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" />
              Sending code…
            </>
          ) : submitting ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" />
              Updating password…
            </>
          ) : linkRecovery || codeSent ? (
            'Update password'
          ) : (
            'Send recovery code'
          )}
        </button>
      </form>

      <p className="mt-6 text-center font-body-sm text-secondary-text">
        Remembered your password?{' '}
        <Link
          to="/login"
          className="font-semibold text-[var(--dp-text)] underline underline-offset-2 hover:text-[var(--dp-accent)]"
        >
          Sign in
        </Link>
      </p>
    </section>
  );
}
