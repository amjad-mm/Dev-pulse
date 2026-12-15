import { useState, type FormEvent } from 'react';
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

export function SignupPage() {
  useDocumentTitle('Create Account');
  const { user, loading, signUp } = useAuth();
  const location = useLocation();
  const configured = true;

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);

  if (!loading && user && !awaitingConfirmation) {
    const from = (location.state as RedirectState | null)?.from?.pathname;
    const target = from && from !== '/login' && from !== '/signup' ? from : '/dashboard';
    return <Navigate to={target} replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    const cleanName = fullName.trim();
    const cleanEmail = email.trim();
    if (cleanName.length < 2) {
      setError('Enter your full name to create your profile.');
      return;
    }
    if (!cleanEmail) {
      setError('Enter your email address to continue.');
      return;
    }
    if (password.length < 8) {
      setError('Choose a password with at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await signUp({
        email: cleanEmail,
        password,
        fullName: cleanName,
      });
      if (result.needsEmailConfirmation) {
        setAwaitingConfirmation(true);
      }
    } catch (submitError) {
      setError(friendlyAuthError(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  if (awaitingConfirmation) {
    return (
      <section className="rounded-3xl border border-border bg-light-surface p-6 shadow-xl shadow-slate-900/5 sm:p-8">
        <div className="flex flex-col items-center text-center gap-3">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-mint text-on-mint">
            <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
              mark_email_read
            </span>
          </span>
          <h1 className="font-headline-lg text-primary-text">Check your inbox</h1>
          <p className="max-w-sm font-body-sm text-secondary-text">
            We sent a confirmation link to{' '}
            <span className="font-semibold text-primary-text">{email.trim()}</span>.
            Open it to activate your DevPulse account, then sign in.
          </p>
          <Link
            to="/login"
            className="mt-2 inline-flex h-11 items-center justify-center rounded-full bg-dark-card px-6 font-body-sm font-semibold text-white hover:bg-[#202124]"
          >
            Back to sign in
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-border bg-light-surface p-6 shadow-xl shadow-slate-900/5 sm:p-8">
      <div className="mb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-mint px-3 py-1 font-label-sm text-on-mint">
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            rocket_launch
          </span>
          Join DevPulse
        </span>
        <h1 className="mt-3 font-headline-lg text-primary-text">
          Create your developer account
        </h1>
        <p className="mt-1.5 font-body-sm text-secondary-text">
          Start tracking your XP, projects, and community contributions.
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
          or sign up with email
        </span>
        <span className="h-px flex-1 bg-border" />
      </div>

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
          <span className="flex items-center justify-between gap-2">
            <span className="font-label-sm text-secondary-text">Password</span>
            <span className="font-label-sm text-secondary-text">At least 8 characters</span>
          </span>
          <PasswordInput
            id="signup-password"
            name="password"
            value={password}
            onChange={setPassword}
            placeholder="Create a strong password"
            autoComplete="new-password"
            disabled={submitting}
            minLength={8}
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
              Creating account…
            </>
          ) : (
            'Create account'
          )}
        </button>
      </form>

      <p className="mt-6 text-center font-body-sm text-secondary-text">
        Already have an account?{' '}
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
