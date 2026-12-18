import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import {
  getSupabaseClient,
  hasSupabaseEnv,
} from '@/shared/lib/supabase';
import {
  PasswordChecklist,
  isPasswordValid,
} from '@/shared/components/PasswordChecklist';
import {
  AuthNotice,
  OAuthButtons,
  PasswordInput,
} from '../components/AuthControls';
import { AuthCompanionHero } from '../components/AuthCompanionHero';
import { EmailOtpScreen } from '../components/EmailOtpScreen';
import { useAuth } from '../context/AuthContext';
import { armChristmasIntroForLogin } from '@/features/christmas-intro';
import { friendlyAuthError } from '../lib/auth-errors';
import { markAuthMethod } from '../lib/auth-method';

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
    if (!isPasswordValid(password)) {
      setError(
        'Choose a password with at least 8 characters, 1 uppercase letter, and 1 number.',
      );
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      setError('Authentication is not configured yet. Please try again later.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error: signUpError } = await client.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { full_name: cleanName, signup_method: 'password' },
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
        return;
      }

      markAuthMethod(cleanEmail, 'password');

      if (data.session) {
        armChristmasIntroForLogin();
        navigate('/', { replace: true });
        return;
      }

      setOtpSentTo(cleanEmail);
      setOtpCode('');
      setOtpResetKey((key) => key + 1);
      setResendIn(RESEND_SECONDS);
      setHasResent(false);
      emailTypeRetryRef.current = false;
    } catch (submitError) {
      setError(friendlyAuthError(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (submitting) return;
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (otpSentTo !== cleanEmail) {
      setError('Send a 6-digit verification code to your email first.');
      return;
    }
    if (otpCode.replace(/\D/g, '').length !== OTP_LENGTH) {
      setError('Enter the 6-digit verification code sent to your email.');
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      setError('Authentication is not configured yet. Please try again later.');
      return;
    }

    setSubmitting(true);
    try {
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

      markAuthMethod(cleanEmail, 'password');
      armChristmasIntroForLogin();
      navigate('/', { replace: true });
    } catch (verifyError) {
      setError(friendlyAuthError(verifyError));
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangeEmail = () => {
    setOtpSentTo(null);
    setOtpCode('');
    setError(null);
    setResendIn(0);
    setOtpResetKey((key) => key + 1);
    setHasResent(false);
    emailTypeRetryRef.current = false;
  };

  const codeSent = otpSentTo === normalizedEmail;

  if (codeSent) {
    return (
      <EmailOtpScreen
        email={normalizedEmail}
        code={otpCode}
        onCodeChange={(code) => {
          setOtpCode(code);
          setError(null);
        }}
        onVerify={() => void handleVerifyOtp()}
        onResend={() => void handleResend()}
        onBack={handleChangeEmail}
        resendIn={resendIn}
        resending={sendingOtp}
        verifying={submitting}
        error={error}
        resetKey={otpResetKey}
        idPrefix="signup-otp"
        title="Confirm your email"
        backLabel="Change email"
      />
    );
  }

  return (
    <section className="auth-login-card dp-card rounded-3xl p-6 sm:p-8">
      <div className="mb-4 flex justify-center lg:hidden">
        <AuthCompanionHero variant="compact" size={108} />
      </div>
      <h1 className="mb-6 font-headline-lg text-[var(--dp-text)]">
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

      <div className="my-5 h-px bg-[var(--dp-inset-border)]" />

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <label className="flex flex-col gap-1.5" htmlFor="signup-name">
          <span className="font-label-sm text-[var(--dp-text-secondary)]">Full name</span>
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
            className="dp-input h-11 w-full px-3.5 font-body-sm placeholder:text-[var(--dp-text-muted)] disabled:opacity-60"
          />
        </label>

        <label className="flex flex-col gap-1.5" htmlFor="signup-email">
          <span className="font-label-sm text-[var(--dp-text-secondary)]">Email address</span>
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
            className="dp-input h-11 w-full px-3.5 font-body-sm placeholder:text-[var(--dp-text-muted)] disabled:opacity-60"
          />
        </label>

        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1.5" htmlFor="signup-password">
            <span className="font-label-sm text-[var(--dp-text-secondary)]">Password</span>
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
          <PasswordChecklist password={password} id="signup-password-rules" />
        </div>

        {error && <AuthNotice tone="error">{error}</AuthNotice>}

        <button
          type="submit"
          disabled={submitting || !configured}
          className="dp-btn-primary mt-1 inline-flex h-11 items-center justify-center gap-2 px-6 font-body-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <span
                className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
                aria-hidden="true"
              />
              Creating account…
            </>
          ) : (
            'Create account'
          )}
        </button>
      </form>

      <p className="mt-6 text-center font-body-sm text-[var(--dp-text-secondary)]">
        Have an account?{' '}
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
