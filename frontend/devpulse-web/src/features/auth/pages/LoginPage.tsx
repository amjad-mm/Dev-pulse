import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import {
  AuthNotice,
  OAuthButtons,
  PasswordInput,
} from '../components/AuthControls';
import { useAuth } from '../context/AuthContext';
import { friendlyAuthError } from '../lib/auth-errors';

interface RedirectState {
  from?: { pathname?: string };
}

export function LoginPage() {
  useDocumentTitle('Sign In');
  const { user, loading, signIn, callbackError, clearCallbackError } = useAuth();
  const location = useLocation();
  const configured = true;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (callbackError) {
      setError(callbackError);
      clearCallbackError();
    }
  }, [callbackError, clearCallbackError]);

  if (!loading && user) {
    const from = (location.state as RedirectState | null)?.from?.pathname;
    const target = from && from !== '/login' && from !== '/signup' ? from : '/dashboard';
    return <Navigate to={target} replace />;
  }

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

    setSubmitting(true);
    try {
      await signIn(cleanEmail, password);
    } catch (submitError) {
      setError(friendlyAuthError(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-3xl border border-border bg-light-surface p-6 shadow-xl shadow-slate-900/5 sm:p-8">
      <div className="mb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-lavender px-3 py-1 font-label-sm text-on-lavender">
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            waving_hand
          </span>
          Welcome back
        </span>
        <h1 className="mt-3 font-headline-lg text-primary-text">
          Sign in to DevPulse
        </h1>
        <p className="mt-1.5 font-body-sm text-secondary-text">
          Continue your streak, projects, and community conversations.
        </p>
      </div>

      {!configured && (
        <div className="mb-4">
          <AuthNotice tone="info">
            Authentication is not configured in this environment yet.
          </AuthNotice>
        </div>
      )}

      <OAuthButtons disabled={submitting || !configured} onError={setError} />

      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-border" />
        <span className="font-label-sm uppercase tracking-[0.12em] text-secondary-text">
          or continue with email
        </span>
        <span className="h-px flex-1 bg-border" />
      </div>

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
        New to DevPulse?{' '}
        <Link
          to="/signup"
          className="font-semibold text-primary-text underline underline-offset-2 hover:text-on-lavender"
        >
          Create an account
        </Link>
      </p>
    </section>
  );
}
