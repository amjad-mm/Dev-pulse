import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getSupabaseBrowserClient,
  getSupabaseEnv as readSupabaseEnv,
  hasSupabaseEnv as hasConfiguredSupabaseEnv,
} from '@/features/job-map/lib/supabase-client';

/**
 * Shared Supabase access for the application.
 *
 * The browser client is created once (in the existing shared client factory)
 * from VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY and every feature reuses the
 * same singleton through this module so auth sessions and token refreshes stay
 * in sync across the app.
 */
export function getSupabaseEnv(): { url: string; anonKey: string } | null {
  return readSupabaseEnv();
}

export function hasSupabaseEnv(): boolean {
  return hasConfiguredSupabaseEnv();
}

export function getSupabaseClient(): SupabaseClient | null {
  return getSupabaseBrowserClient();
}

export function requireSupabaseClient(): SupabaseClient {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(
      'Cloud services are not configured yet. Please try again later.',
    );
  }
  return client;
}

/**
 * Completes an OAuth / email-confirmation callback manually, supporting both
 * PKCE (`?code=`) and implicit (`#access_token=&refresh_token=`) redirects.
 *
 * The shared client runs with `detectSessionInUrl: true`, so the PKCE code is
 * normally exchanged during client initialization. This helper waits for that
 * initialization (via `getSession`), falls back to an explicit
 * `exchangeCodeForSession` if no session exists yet, and handles hash sessions
 * directly with `setSession`.
 */
export async function completeOAuthCallback(
  client: SupabaseClient,
): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  const url = new URL(window.location.href);
  const code = url.searchParams.get('code');
  const queryError =
    url.searchParams.get('error_description') ??
    url.searchParams.get('error');

  const rawHash = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash;
  const hashParams = new URLSearchParams(rawHash);
  const hashError =
    hashParams.get('error_description') ?? hashParams.get('error');
  const accessToken = hashParams.get('access_token');
  const refreshToken = hashParams.get('refresh_token');

  if (!code && !queryError && !accessToken && !hashError) {
    const { data } = await client.auth.getSession();
    return Boolean(data.session);
  }

  // Clean the auth payload out of the address bar before processing.
  url.searchParams.delete('code');
  url.searchParams.delete('state');
  url.searchParams.delete('error');
  url.searchParams.delete('error_description');
  url.searchParams.delete('error_code');
  url.searchParams.delete('flow_id');
  const hasAuthHash =
    Boolean(accessToken) ||
    Boolean(hashError) ||
    hashParams.has('error_code') ||
    hashParams.has('token_type') ||
    hashParams.has('type') ||
    hashParams.has('expires_in');
  const cleanHash = hasAuthHash ? '' : url.hash;
  const cleanUrl = `${url.pathname}${url.search}${cleanHash}`;
  window.history.replaceState({}, document.title, cleanUrl);

  if (queryError || hashError) {
    throw new Error('We could not complete sign-in. Please try again.');
  }

  if (accessToken && refreshToken) {
    const { error } = await client.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (error) {
      throw new Error('We could not complete sign-in. Please try again.');
    }
    return true;
  }

  const { data, error } = await client.auth.getSession();
  if (error) {
    throw new Error('We could not complete sign-in. Please try again.');
  }
  if (data.session) return true;

  if (code) {
    const { data: exchanged, error: exchangeError } =
      await client.auth.exchangeCodeForSession(code);
    if (exchangeError || !exchanged.session) {
      throw new Error('We could not complete sign-in. Please try again.');
    }
    return true;
  }

  return true;
}
