import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import {
  AuthNotice,
  OAuthButtons,
  PasswordInput,
} from '../components/AuthControls';
import { OtpInput } from '../components/OtpInput';
import { useAuth } from '../context/AuthContext';
import { friendlyAuthError } from '../lib/auth-errors';

interface RedirectState {
  from?: { pathname?: string };
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_LENGTH = 6;

export function LoginPage() {
  useDocumentTitle('Sign In');
  const {
    user,
    loading,
    signIn,
    requestOtp,
    callbackError,
    clearCallbackError,
  } = useAuth();
  const location = useLocation();
  const configured = true;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [otpResetKey, setOtpResetKey] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const normalizedEmail = email.trim().toLowerCase();

  useEffect(() => {
    if (callbackError) {
      setError(callbackError);
      clearCallbackError();
    }
  }, [callbackError, clearCallbackError]);

  // Changing the email invalidates any code requested for the previous inbox.
  useEffect(() => {
    setOtpSentTo(null);
    setOtpNotice(null);
    setOtp('');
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

  if (!loading && user) {
    const from = (location.state as RedirectState | null)?.from?.pathname;
    const target = from && from !== '/login' && from !== '/signup' ? from : '/dashboard';
    return <Navigate to={target} replace />;
  }

  const handleSendOtp = async () => {
    if (sendingOtp || resendIn > 0) return;
    setError(null);
    setOtpNotice(null);

    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setError('Enter a valid email address first.');
      return;
    }

    setSendingOtp(true);
    try {
      const result = await requestOtp(normalizedEmail, 'login');
      setOtpSentTo(normalizedEmail);
      setOtp('');
      setOtpResetKey((key) => key + 1);
      setResendIn(result.resendInSeconds || 60);
      setOtpNotice(
        `Code sent to ${normalizedEmail}. In local dev, check the terminal.`,
      );
    } catch (sendError) {
      setError(friendlyAuthError(sendError));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Enter your email address to continue.');
      return;
    }
    if (!password) {
      setError('Enter your password to continue.');
      return;
    }
    if (otpSentTo !== normalizedEmail) {
      setError('Request a 6-digit verification code for your email first.');
      return;
    }
    if (otp.length !== OTP_LENGTH) {
      setError('Enter the 6-digit verification code sent to your email.');
      return;
    }

    setSubmitting(true);
    try {
      await signIn(cleanEmail, password, otp);
    } catch (submitError) {
      setError(friendlyAuthError(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  const codeSent = otpSentTo === normalizedEmail;

  return (
    <section className="rounded-3xl border border-border bg-light-surface p-6 shadow-xl shadow-slate-900/5 sm:p-8">
      <h1 className="mb-6 font-headline-lg text-primary-text">Sign in</h1>

      {!configured && (
        <div className="mb-4">
          <AuthNotice tone="info">
            Authentication is not configured in this environment yet.
          </AuthNotice>
        </div>
      )}

      <OAuthButtons disabled={submitting || !configured} onError={setError} />

      <div className="my-5 h-px bg-border" />

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <label className="flex flex-col gap-1.5" htmlFor="login-email">
          <span className="font-label-sm text-secondary-text">Email address</span>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            disabled={submitting}
            required
            className="h-11 w-full rounded-xl border border-border bg-light-surface-subtle px-3.5 font-body-sm text-primary-text placeholder:text-secondary-text/70 focus:border-primary-text focus:outline-none focus:ring-2 focus:ring-lavender disabled:opacity-60"
          />
        </label>

        <label className="flex flex-col gap-1.5" htmlFor="login-password">
          <span className="flex items-center justify-between gap-2">
            <span className="font-label-sm text-secondary-text">Password</span>
          </span>
          <PasswordInput
            id="login-password"
            name="password"
            value={password}
            onChange={setPassword}
            placeholder="Enter your password"
            autoComplete="current-password"
            disabled={submitting}
          />
        </label>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              className="font-label-sm text-secondary-text"
              htmlFor="login-otp-code"
            >
              One-time password (OTP)
            </label>
            <button
              type="button"
              onClick={() => void handleSendOtp()}
              disabled={submitting || sendingOtp || resendIn > 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-light-surface px-3 font-label-sm font-semibold text-primary-text transition-colors hover:bg-light-surface-subtle disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sendingOtp && (
                <span
                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary-text/25 border-t-primary-text"
                  aria-hidden="true"
                />
              )}
              {resendIn > 0
                ? `Resend in ${resendIn}s`
                : codeSent
                  ? 'Resend code'
                  : 'Send code'}
            </button>
          </div>
          <OtpInput
            value={otp}
            onChange={setOtp}
            disabled={submitting}
            idPrefix="login-otp"
            resetKey={otpResetKey}
          />
          {otpNotice && (
            <p className="font-label-sm text-secondary-text" role="status">
              {otpNotice}
            </p>
          )}
        </div>

        {error && <AuthNotice tone="error">{error}</AuthNotice>}

        <button
          type="submit"
          disabled={submitting || !configured}
          className="mt-1 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-dark-card px-6 font-body-sm font-semibold text-white transition-colors hover:bg-[#202124] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" />
              Signing in…
            </>
          ) : (
            'Sign in'
          )}
        </button>
      </form>

      <p className="mt-6 text-center font-body-sm text-secondary-text">
        New here?{' '}
        <Link
          to="/signup"
          className="font-semibold text-primary-text underline underline-offset-2 hover:text-on-lavender"
        >
          Create account
        </Link>
      </p>
    </section>
  );
}
