import { useEffect, useState, type FormEvent } from 'react';
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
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
import { AuthCompanionHero } from '../components/AuthCompanionHero';
import { EmailOtpScreen } from '../components/EmailOtpScreen';
import { useAuth } from '../context/AuthContext';
import { friendlyAuthError } from '../lib/auth-errors';
import { markAuthMethod, rememberOtpSignin } from '../lib/auth-method';
import '../auth-otp.css';

interface RedirectState {
  from?: { pathname?: string };
}

type LoginMode = 'password' | 'otp';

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

export function LoginPage() {
  useDocumentTitle('Sign In');
  const {
    user,
    loading,
    callbackError,
    clearCallbackError,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const configured = hasSupabaseEnv();
  const otpFromQuery = (searchParams.get('otp') ?? '')
    .replace(/\D/g, '')
    .slice(0, OTP_LENGTH);

  const [mode, setMode] = useState<LoginMode>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [otpResetKey, setOtpResetKey] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const normalizedEmail = email.trim().toLowerCase();
  const codeSent = otpSentTo === normalizedEmail;

  useEffect(() => {
    if (!otpFromQuery) return;
    setMode('otp');
  }, [otpFromQuery]);

  useEffect(() => {
    if (!otpFromQuery || !codeSent) return;
    setOtpCode(otpFromQuery);
  }, [otpFromQuery, codeSent, otpResetKey]);

  useEffect(() => {
    if (callbackError) {
      setError(callbackError);
      clearCallbackError();
    }
  }, [callbackError, clearCallbackError]);

  // Changing the email invalidates any code requested for the previous inbox.
  useEffect(() => {
    setOtpSentTo(null);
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

  if (!loading && user) {
    const from = (location.state as RedirectState | null)?.from?.pathname;
    const target =
      from && from !== '/login' && from !== '/signup' ? from : '/dashboard';
    return <Navigate to={target} replace />;
  }

  const resolveRedirectTarget = (): string => {
    const from = (location.state as RedirectState | null)?.from?.pathname;
    return from && from !== '/login' && from !== '/signup'
      ? from
      : '/dashboard';
  };

  const handleSendOtp = async () => {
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
      const { error: sendError } = await client.auth.signInWithOtp({
        email: cleanEmail,
        options: { shouldCreateUser: false },
      });
      if (sendError) {
        setError(
          isRateLimitError(sendError)
            ? 'Please wait 60 seconds before requesting another code.'
            : friendlyAuthError(sendError),
        );
        return;
      }
      setOtpSentTo(cleanEmail);
      setOtpCode('');
      setOtpResetKey((key) => key + 1);
      setResendIn(RESEND_SECONDS);
    } catch (sendError) {
      setError(
        isRateLimitError(sendError)
          ? 'Please wait 60 seconds before requesting another code.'
          : friendlyAuthError(sendError),
      );
    } finally {
      setSendingOtp(false);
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
      const { error: verifyError } = await client.auth.verifyOtp({
        email: cleanEmail,
        token: otpCode,
        type: 'email',
      });
      if (verifyError) {
        setError(friendlyAuthError(verifyError));
        return;
      }
      rememberOtpSignin(cleanEmail);
      navigate(resolveRedirectTarget(), { replace: true });
    } catch (verifyError) {
      setError(friendlyAuthError(verifyError));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    if (mode === 'otp') {
      await handleSendOtp();
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setError('Enter a valid email address to continue.');
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      setError('Authentication is not configured yet. Please try again later.');
      return;
    }

    if (!password) {
      setError('Enter your password to continue.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: signInError } = await client.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (signInError) {
        setError(friendlyAuthError(signInError));
        return;
      }
      markAuthMethod(cleanEmail, 'password');
      navigate(resolveRedirectTarget(), { replace: true });
    } catch (signInError) {
      setError(friendlyAuthError(signInError));
    } finally {
      setSubmitting(false);
    }
  };

  const handleBackToLogin = () => {
    setOtpSentTo(null);
    setOtpCode('');
    setError(null);
    setResendIn(0);
    setOtpResetKey((key) => key + 1);
  };

  if (mode === 'otp' && codeSent) {
    return (
      <EmailOtpScreen
        email={normalizedEmail}
        code={otpCode}
        onCodeChange={(code) => {
          setOtpCode(code);
          setError(null);
        }}
        onVerify={() => void handleVerifyOtp()}
        onResend={() => void handleSendOtp()}
        onBack={handleBackToLogin}
        resendIn={resendIn}
        resending={sendingOtp}
        verifying={submitting}
        error={error}
        resetKey={otpResetKey}
        idPrefix="login-otp"
        backLabel="Back to sign in"
      />
    );
  }

  return (
    <section className="auth-login-card dp-card rounded-3xl p-6 sm:p-8">
      <div className="mb-4 flex justify-center lg:hidden">
        <AuthCompanionHero variant="compact" size={120} />
      </div>
      <h1 className="mb-6 font-headline-lg text-[var(--dp-text)]">Sign in</h1>

      {!configured && (
        <div className="mb-4">
          <AuthNotice tone="info">
            Authentication is not configured in this environment yet.
          </AuthNotice>
        </div>
      )}

      <OAuthButtons disabled={submitting || !configured} onError={setError} />

      <div className="my-5 h-px bg-[var(--dp-inset-border)]" />

      <div
        className="dp-inset auth-segmented mb-4 flex gap-1.5 rounded-full p-1"
        role="tablist"
        aria-label="Sign-in method"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'password'}
          onClick={() => {
            setMode('password');
            setError(null);
          }}
          className={`auth-segment-tab flex-1 rounded-full px-3 py-1.5 font-label-sm font-semibold transition-colors ${
            mode === 'password' ? 'is-active' : ''
          }`}
        >
          Password
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'otp'}
          onClick={() => {
            setMode('otp');
            setError(null);
          }}
          className={`auth-segment-tab flex-1 rounded-full px-3 py-1.5 font-label-sm font-semibold transition-colors ${
            mode === 'otp' ? 'is-active' : ''
          }`}
        >
          Email code
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <label className="flex flex-col gap-1.5" htmlFor="login-email">
          <span className="font-label-sm text-[var(--dp-text-secondary)]">Email address</span>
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
            className="dp-input h-11 w-full px-3.5 font-body-sm placeholder:text-[var(--dp-text-muted)] disabled:opacity-60"
          />
        </label>

        {mode === 'password' ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                className="font-label-sm text-[var(--dp-text-secondary)]"
                htmlFor="login-password"
              >
                Password
              </label>
              <Link
                to="/reset-password"
                className="font-label-sm font-semibold text-[var(--dp-text)] underline underline-offset-2 hover:text-[var(--dp-accent)]"
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="login-password"
              name="password"
              value={password}
              onChange={setPassword}
              placeholder="Enter your password"
              autoComplete="current-password"
              disabled={submitting}
            />
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label-sm text-[var(--dp-text-secondary)]">
                One-time password (OTP)
              </span>
              <button
                type="button"
                onClick={() => void handleSendOtp()}
                disabled={submitting || sendingOtp || resendIn > 0}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[color:var(--dp-accent-border)] bg-[var(--dp-accent-soft)] px-3 font-label-sm font-semibold text-[var(--dp-accent)] transition-colors hover:border-[color:var(--dp-accent)] disabled:cursor-not-allowed disabled:opacity-50"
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
            <p className="font-label-sm text-[var(--dp-text-secondary)]">
              We&apos;ll email you a single-use 6-digit verification code.
            </p>
          </div>
        )}

        {error && <AuthNotice tone="error">{error}</AuthNotice>}

        <button
          type="submit"
          disabled={
            submitting ||
            (mode === 'otp' && sendingOtp) ||
            !configured
          }
          className="dp-btn-primary mt-1 inline-flex h-11 items-center justify-center gap-2 px-6 font-body-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <span
                className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
                aria-hidden="true"
              />
              Signing in…
            </>
          ) : mode === 'password' ? (
            'Sign in'
          ) : sendingOtp ? (
            <>
              <span
                className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
                aria-hidden="true"
              />
              Sending code…
            </>
          ) : (
            'Send code'
          )}
        </button>
      </form>

      <p className="mt-6 text-center font-body-sm text-[var(--dp-text-secondary)]">
        New here?{' '}
        <Link
          to="/signup"
          className="font-semibold text-[var(--dp-text)] underline underline-offset-2 hover:text-[var(--dp-accent)]"
        >
          Create account
        </Link>
      </p>
    </section>
  );
}
