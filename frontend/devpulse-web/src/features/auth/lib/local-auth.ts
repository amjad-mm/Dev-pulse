import type {
  ProfileRole,
  SignUpCredentials,
  UserProfile,
} from '../types';

/**
 * Temporary local authentication client backed by the project-level db.json
 * through the Vite local-auth middleware. Replace this module with the
 * Supabase Auth implementation once Supabase auth is enabled again.
 */

export const LOCAL_AUTH_ENABLED = true;

const SESSION_STORAGE_KEY = 'devpulse_local_auth_session_v1';
const VALID_ROLES: ProfileRole[] = ['student', 'mentor', 'super_admin'];

export interface LocalAuthUser {
  id: string;
  email: string;
}

export interface LocalAuthResult {
  user: LocalAuthUser;
  profile: UserProfile;
}

export type LocalOAuthProvider = 'google' | 'github';

export type OtpPurpose = 'signup' | 'login';

export interface OtpRequestResult {
  expiresInSeconds: number;
  resendInSeconds: number;
}

interface LocalAuthError extends Error {
  code: string;
}

const KNOWN_ERROR_CODES = new Set([
  'invalid_credentials',
  'user_already_exists',
  'user_banned',
  'weak_password',
  'invalid_input',
  'not_found',
  'otp_required',
  'otp_invalid',
  'otp_expired',
  'otp_too_many_attempts',
  'otp_rate_limited',
]);

function createAuthError(code: string, message: string): LocalAuthError {
  const error = new Error(message) as LocalAuthError;
  error.name = 'LocalAuthError';
  error.code = code;
  return error;
}

function errorCodeOf(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object' || !('error' in payload)) return null;
  const code = String((payload as { error?: unknown }).error ?? '');
  return code || null;
}

function toAuthError(payload: unknown, status: number): LocalAuthError {
  const code = errorCodeOf(payload);
  if (code && KNOWN_ERROR_CODES.has(code)) return createAuthError(code, code);
  if (status === 404) return createAuthError('not_found', 'User was not found.');
  return createAuthError(
    'local_auth_unavailable',
    'Local authentication service is unavailable.',
  );
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizeProfile(raw: unknown): UserProfile {
  if (!raw || typeof raw !== 'object') {
    throw createAuthError(
      'local_auth_unavailable',
      'Local authentication returned an unexpected response.',
    );
  }
  const row = raw as Record<string, unknown>;
  const rawRole = asString(row.role, 'student');
  const role: ProfileRole = VALID_ROLES.includes(rawRole as ProfileRole)
    ? (rawRole as ProfileRole)
    : 'student';
  const now = new Date().toISOString();

  return {
    id: asString(row.id),
    email: asString(row.email),
    full_name: asString(row.full_name, 'DevPulse Member'),
    avatar_url: asNullableString(row.avatar_url),
    batch_code: asNullableString(row.batch_code),
    domain: asNullableString(row.domain),
    bio: asString(row.bio),
    skills: Array.isArray(row.skills)
      ? row.skills.filter((item): item is string => typeof item === 'string')
      : [],
    city: asNullableString(row.city),
    github_url: asString(row.github_url),
    linkedin_url: asString(row.linkedin_url),
    leetcode_url: asString(row.leetcode_url),
    role,
    is_banned: row.is_banned === true,
    total_xp: asNumber(row.total_xp),
    current_streak: asNumber(row.current_streak),
    last_active_date: asNullableString(row.last_active_date),
    created_at: asString(row.created_at, now),
    updated_at: asString(row.updated_at, now),
  };
}

function toUser(profile: UserProfile): LocalAuthUser {
  return { id: profile.id, email: profile.email };
}

function writeSession(profile: UserProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Session still lives in memory if storage is unavailable.
  }
}

function clearStoredSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function restoreLocalSession(): LocalAuthResult | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    const profile = normalizeProfile(parsed);
    if (!profile.id || !profile.email) return null;
    return { user: toUser(profile), profile };
  } catch {
    clearStoredSession();
    return null;
  }
}

async function requestProfile(
  path: string,
  options?: RequestInit,
): Promise<UserProfile> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers ?? {}),
      },
    });
  } catch {
    throw createAuthError(
      'network_error',
      'Failed to fetch local authentication service.',
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw toAuthError(payload, response.status);
  }

  const rawUser =
    payload && typeof payload === 'object' && 'user' in payload
      ? (payload as { user?: unknown }).user
      : null;
  return normalizeProfile(rawUser);
}

export async function requestLocalOtp(
  email: string,
  purpose: OtpPurpose,
): Promise<OtpRequestResult> {
  let response: Response;
  try {
    response = await fetch('/api/auth/otp/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim().toLowerCase(), purpose }),
    });
  } catch {
    throw createAuthError(
      'network_error',
      'Failed to fetch local authentication service.',
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw toAuthError(payload, response.status);
  }

  const record =
    payload && typeof payload === 'object'
      ? (payload as Record<string, unknown>)
      : {};
  return {
    expiresInSeconds: asNumber(record.expiresInSeconds, 300),
    resendInSeconds: asNumber(record.resendInSeconds, 60),
  };
}

export async function localSignIn(
  email: string,
  password: string,
  otp: string,
): Promise<LocalAuthResult> {
  const profile = await requestProfile('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: email.trim(),
      password,
      otp: otp.replace(/\D/g, ''),
    }),
  });
  writeSession(profile);
  return { user: toUser(profile), profile };
}

export async function localSignUp(
  credentials: SignUpCredentials,
  otp: string,
): Promise<LocalAuthResult> {
  const profile = await requestProfile('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({
      email: credentials.email.trim(),
      password: credentials.password,
      fullName: credentials.fullName.trim(),
      otp: otp.replace(/\D/g, ''),
    }),
  });
  writeSession(profile);
  return { user: toUser(profile), profile };
}

export async function localRefreshProfile(
  userId: string,
): Promise<UserProfile | null> {
  try {
    const profile = await requestProfile(
      `/api/auth/user?id=${encodeURIComponent(userId)}`,
    );
    if (profile.id !== userId) return null;
    writeSession(profile);
    return profile;
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : '';
    if (code === 'not_found') {
      clearStoredSession();
      return null;
    }
    // Keep using the stored local session if the dev server is temporarily
    // unreachable; the in-memory profile remains valid.
    const cached = restoreLocalSession();
    return cached && cached.user.id === userId ? cached.profile : null;
  }
}

export function localSignOut(): void {
  clearStoredSession();
}

export async function localSignInWithOAuth(
  _provider: LocalOAuthProvider,
): Promise<void> {
  throw createAuthError(
    'oauth_local_disabled',
    'Social sign-in is not available in local mode.',
  );
}
