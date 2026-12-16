import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import {
  getSupabaseClient,
  hasSupabaseEnv,
} from '@/shared/lib/supabase';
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
const RESEND_SECONDS = 60;
const DUPLICATE_ACCOUNT_ERROR =
  'An account with this email already exists. Please sign in instead.';
const RATE_LIMIT_RESEND_ERROR =
  'Please wait 60 seconds before requesting another code.';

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

function isOtpExpiredOrInvalid(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { code?: string; message?: string };
  const message = (candidate.message ?? '').toLowerCase();
  return (
    candidate.code === 'otp_expired' ||
    candidate.code === 'otp_invalid' ||
    message.includes('expired') ||
    message.includes('invalid') ||
    message.includes('incorrect') ||
    message.includes('mismatch')
  );
}

export function SignupPage() {
  useDocumentTitle('Create Account');
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const configured = hasSupabaseEnv();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [otpResetKey, setOtpResetKey] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [hasResent, setHasResent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const emailTypeRetryRef = useRef(false);

  const normalizedEmail = email.trim().toLowerCase();

  useEffect(() => {
    setOtpSentTo(null);
    setOtpNotice(null);
    setOtpCode('');
    setResendIn(0);
    setOtpResetKey((key) => key + 1);
    setHasResent(false);
    emailTypeRetryRef.current = false;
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
    const target =
      from && from !== '/login' && from !== '/signup' ? from : '/';
    return <Navigate to={target} replace />;
  }

  const handleResend = async () => {
    if (sendingOtp || resendIn > 0) return;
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

    setSendingOtp(true);
    try {
      const { error: resendError } = await client.auth.resend({
        type: 'signup',
        email: cleanEmail,
      });
      if (resendError) {
        setError(
          isRateLimitError(resendError)
            ? RATE_LIMIT_RESEND_ERROR
            : friendlyAuthError(resendError),
        );
        return;
      }
      setOtpSentTo(cleanEmail);
      setOtpCode('');
      setOtpResetKey((key) => key + 1);
      setResendIn(RESEND_SECONDS);
      setHasResent(true);
      emailTypeRetryRef.current = false;
      setOtpNotice(
        `6-digit code sent to ${cleanEmail}. Check your inbox or spam folder.`,
      );
    } catch (resendError) {
      setError(
        isRateLimitError(resendError)
          ? RATE_LIMIT_RESEND_ERROR
          : friendlyAuthError(resendError),
      );
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (cleanName.length < 2) {
      setError('Enter your full name to create your profile.');
      return;
    }
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setError('Enter a valid email address to continue.');
      return;
    }
    if (password.length < 8) {
      setError('Choose a password with at least 8 characters.');
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      setError('Authentication is not configured yet. Please try again later.');
      return;
    }

    setSubmitting(true);
    try {
      const codeSent = otpSentTo === cleanEmail;

      if (!codeSent) {
        setOtpNotice(null);
        const { data, error: signUpError } = await client.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: { full_name: cleanName },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });

        if (signUpError) {
          setError(friendlyAuthError(signUpError));
          return;
        }

        if (
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          setError(DUPLICATE_ACCOUNT_ERROR);
          setOtpSentTo(null);
          setOtpNotice(null);
          return;
        }

        if (data.session) {
          navigate('/', { replace: true });
          return;
        }

        setOtpSentTo(cleanEmail);
        setOtpCode('');
        setOtpResetKey((key) => key + 1);
        setResendIn(RESEND_SECONDS);
        setHasResent(false);
        emailTypeRetryRef.current = false;
        setOtpNotice(
          `6-digit code sent to ${cleanEmail}. Check your inbox or spam folder.`,
        );
        return;
      }

      if (otpCode.length !== OTP_LENGTH) {
        setError('Enter the 6-digit verification code sent to your email.');
        return;
      }

      let { error: verifyError } = await client.auth.verifyOtp({
        email: cleanEmail,
        token: otpCode,
        type: 'signup',
      });

      if (
        verifyError &&
        hasResent &&
        !emailTypeRetryRef.current &&
        isOtpExpiredOrInvalid(verifyError)
      ) {
        emailTypeRetryRef.current = true;
        const retry = await client.auth.verifyOtp({
          email: cleanEmail,
          token: otpCode,
          type: 'email',
        });
        verifyError = retry.error;
      }

      if (verifyError) {
        setError(friendlyAuthError(verifyError));
        return;
      }

      navigate('/', { replace: true });
    } catch (submitError) {
      setError(friendlyAuthError(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  const codeSent = otpSentTo === normalizedEmail;

  return (
    <section className="rounded-3xl border border-border bg-light-surface p-6 shadow-xl shadow-slate-900/5 sm:p-8">
      <h1 className="mb-6 font-headline-lg text-primary-text">
        Create your account
      </h1>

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
        <label className="flex flex-col gap-1.5" htmlFor="signup-name">
          <span className="font-label-sm text-secondary-text">Full name</span>
          <input
            id="signup-name"
            name="fullName"
            type="text"
            autoComplete="name"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            placeholder="Your full name"
            disabled={submitting}
            required
            className="h-11 w-full rounded-xl border border-border bg-light-surface-subtle px-3.5 font-body-sm text-primary-text placeholder:text-secondary-text/70 focus:border-primary-text focus:outline-none focus:ring-2 focus:ring-lavender disabled:opacity-60"
          />
        </label>

        <label className="flex flex-col gap-1.5" htmlFor="signup-email">
          <span className="font-label-sm text-secondary-text">Email address</span>
          <input
            id="signup-email"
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

        <label className="flex flex-col gap-1.5" htmlFor="signup-password">
          <span className="font-label-sm text-secondary-text">Password</span>
          <PasswordInput
            id="signup-password"
            name="password"
            value={password}
            onChange={setPassword}
            placeholder="At least 8 characters"
            autoComplete="new-password"
            disabled={submitting}
            minLength={8}
          />
        </label>

        {codeSent && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                className="font-label-sm text-secondary-text"
                htmlFor="signup-otp-code"
              >
                One-time password (OTP)
              </label>
              <button
                type="button"
                onClick={() => void handleResend()}
                disabled={submitting || sendingOtp || resendIn > 0}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-light-surface px-3 font-label-sm font-semibold text-primary-text transition-colors hover:bg-light-surface-subtle disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sendingOtp && (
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
              idPrefix="signup-otp"
              resetKey={otpResetKey}
            />
            {otpNotice && (
              <p className="font-label-sm text-secondary-text" role="status">
                {otpNotice}
              </p>
            )}
          </div>
        )}

        {error && <AuthNotice tone="error">{error}</AuthNotice>}

        <button
          type="submit"
          disabled={submitting || !configured}
          className="mt-1 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-dark-card px-6 font-body-sm font-semibold text-white transition-colors hover:bg-[#202124] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" />
              {codeSent ? 'Verifying…' : 'Creating account…'}
            </>
          ) : codeSent ? (
            'Verify & create account'
          ) : (
            'Create account'
          )}
        </button>
      </form>

      <p className="mt-6 text-center font-body-sm text-secondary-text">
        Have an account?{' '}
        <Link
          to="/login"
          className="font-semibold text-primary-text underline underline-offset-2 hover:text-on-lavender"
        >
          Sign in
        </Link>
      </p>
    </section>
  );
}
