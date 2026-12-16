import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { getSupabaseClient } from '@/shared/lib/supabase';
import { useAuth } from '../context/AuthContext';
import { friendlyAuthError } from '../lib/auth-errors';

const CALLBACK_ERROR = 'We could not complete sign-in. Please try again.';
const HASH_AUTH_KEYS = [
  'access_token',
  'refresh_token',
  'expires_in',
  'expires_at',
  'token_type',
  'type',
  'provider_token',
  'provider_refresh_token',
  'error',
  'error_description',
  'error_code',
  'code',
] as const;
const QUERY_AUTH_KEYS = [
  'code',
  'state',
  'error',
  'error_description',
  'error_code',
  'flow_id',
  'type',
] as const;

interface CallbackParams {
  code: string | null;
  queryError: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  hashError: string | null;
}

function readCallbackParams(): CallbackParams {
  if (typeof window === 'undefined') {
    return {
      code: null,
      queryError: null,
      accessToken: null,
      refreshToken: null,
      hashError: null,
    };
  }
  const url = new URL(window.location.href);
  const query = url.searchParams;
  const rawHash = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash;
  const hash = new URLSearchParams(rawHash);
  return {
    code: query.get('code'),
    queryError: query.get('error_description') ?? query.get('error'),
    accessToken: hash.get('access_token'),
    refreshToken: hash.get('refresh_token'),
    hashError: hash.get('error_description') ?? hash.get('error'),
  };
}

function stripAuthParamsFromUrl(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  for (const key of QUERY_AUTH_KEYS) {
    url.searchParams.delete(key);
  }
  const rawHash = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash;
  if (rawHash) {
    const hash = new URLSearchParams(rawHash);
    for (const key of HASH_AUTH_KEYS) {
      hash.delete(key);
    }
    const remainingHash = hash.toString();
    url.hash = remainingHash ? `#${remainingHash}` : '';
  }
  window.history.replaceState(
    {},
    document.title,
    `${url.pathname}${url.search}${url.hash}`,
  );
}

/**
 * Public OAuth / email-confirmation callback route.
 *
 * Supabase is configured with `detectSessionInUrl: true` and `flowType: 'pkce'`,
 * so a PKCE `?code=` redirect is normally exchanged during client
 * initialization; this page awaits that initialization, falls back to an
 * explicit `exchangeCodeForSession` when needed, and also accepts hash-based
 * sessions (`#access_token=&refresh_token=`) before redirecting home or back
 * to `/login` with an error banner.
 */
export function AuthCallbackPage() {
  useDocumentTitle('Signing In');
  const navigate = useNavigate();
  const { reportCallbackError, user, loading } = useAuth();
  const handledRef = useRef(false);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    const params = readCallbackParams();

    const fail = (message: string) => {
      stripAuthParamsFromUrl();
      reportCallbackError(message);
      navigate('/login', { replace: true });
    };

    if (params.queryError || params.hashError) {
      fail(CALLBACK_ERROR);
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      fail('Authentication is not configured yet. Please try again later.');
      return;
    }

    const complete = async () => {
      try {
        if (params.accessToken && params.refreshToken) {
          const { data, error } = await client.auth.setSession({
            access_token: params.accessToken,
            refresh_token: params.refreshToken,
          });
          if (error || !data.session) throw error ?? new Error('no_session');
        } else {
          const { data: sessionData, error: sessionError } =
            await client.auth.getSession();
          if (sessionError) throw sessionError;

          let session = sessionData.session;
          if (!session && params.code) {
            const { data: exchanged, error: exchangeError } =
              await client.auth.exchangeCodeForSession(params.code);
            if (exchangeError) throw exchangeError;
            session = exchanged.session;
          }
          if (!session) throw new Error('no_session');
        }

        stripAuthParamsFromUrl();
        setCompleted(true);
      } catch (error) {
        const message =
          error instanceof Error && error.message === 'no_session'
            ? CALLBACK_ERROR
            : friendlyAuthError(error);
        fail(message);
      }
    };

    void complete();
  }, [navigate, reportCallbackError]);

  // Wait for the AuthProvider to observe the new session before navigating to
  // a protected route, otherwise RequireAuth could briefly bounce to /login.
  useEffect(() => {
    if (!completed || loading || !user) return;
    navigate('/', { replace: true });
  }, [completed, loading, user, navigate]);

  return (
    <section className="rounded-3xl border border-border bg-light-surface p-6 shadow-xl shadow-slate-900/5 sm:p-8">
      <div className="flex flex-col items-center gap-3 text-center">
        <span
          className="h-8 w-8 animate-spin rounded-full border-[3px] border-primary-text/15 border-t-primary-text"
          aria-hidden="true"
        />
        <h1 className="font-headline-lg text-primary-text">Completing sign-in</h1>
        <p className="font-body-sm text-secondary-text" role="status">
          Verifying your secure session, you will be redirected shortly.
        </p>
      </div>
    </section>
  );
}
