import { getSupabaseClient } from '@/shared/lib/supabase';
import {
  buildBotAvatar,
  DEFAULT_BOT_ID,
} from '@/features/settings/lib/bot-avatars';

/** Avatar persisted on Step 1 — the starter bot from the evolution vault. */
export const ONBOARDING_AVATAR_URL = buildBotAvatar(DEFAULT_BOT_ID);

export const USERNAME_MIN_LENGTH = 2;
export const USERNAME_MAX_LENGTH = 30;
export const BIO_MAX_LENGTH = 160;

/** Lowercase letters/numbers plus `_` and `.`; strips all stray characters. */
export function sanitizeUsername(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, USERNAME_MAX_LENGTH);
}

export function validateUsername(username: string): string | null {
  if (username.length < USERNAME_MIN_LENGTH) {
    return `Username must be at least ${USERNAME_MIN_LENGTH} characters.`;
  }
  if (username.length > USERNAME_MAX_LENGTH) {
    return `Username must be ${USERNAME_MAX_LENGTH} characters or fewer.`;
  }
  if (!/^[a-z0-9_.]+$/.test(username)) {
    return 'Use lowercase letters, numbers, underscores and dots only.';
  }
  return null;
}

/**
 * Live uniqueness lookup backed by the `check_username_available` RPC.
 * Resolves `true` when the handle is free.
 */
export async function checkUsernameAvailable(
  username: string,
): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Cloud services are not configured.');
  }
  const { data, error } = await client.rpc('check_username_available', {
    p_username: username,
  });
  if (error) throw new Error(error.message);
  if (typeof data !== 'boolean') {
    throw new Error('Unexpected username lookup response.');
  }
  return data;
}

export type OnboardingSaveErrorCode =
  | 'username_taken'
  | 'invalid_url'
  | 'error';

export type OnboardingSaveResult =
  | { ok: true }
  | { ok: false; code: OnboardingSaveErrorCode; message: string };

function usernameTakenResult(): OnboardingSaveResult {
  return {
    ok: false,
    code: 'username_taken',
    message: 'Username already taken',
  };
}

function isUniqueViolation(error: { code?: string; message?: string }): boolean {
  return (
    error.code === '23505' ||
    /duplicate key|unique constraint|profiles_username/i.test(
      error.message ?? '',
    )
  );
}

export interface SaveOnboardingStep1Input {
  userId: string;
  fullName: string;
  username: string;
  city: string;
  latitude?: number | null;
  longitude?: number | null;
  nearestHub?: string | null;
}

interface ProfileUpdateError {
  code?: string;
  message?: string;
}

function isMissingLocationColumnError(error: ProfileUpdateError): boolean {
  if (error.code === 'PGRST204' || error.code === '42703') return true;
  const message = error.message ?? '';
  return (
    /(latitude|longitude|nearest_hub)/i.test(message) &&
    /(column|schema cache|could not find)/i.test(message)
  );
}

/**
 * Persists required Step 1 fields and marks onboarding complete.
 *
 * The profile update includes GPS-derived `latitude`, `longitude` and
 * `nearest_hub`. Until those columns exist in a given environment the save
 * transparently falls back to the core columns so onboarding never blocks.
 */
export async function saveOnboardingStep1(
  input: SaveOnboardingStep1Input,
): Promise<OnboardingSaveResult> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      code: 'error',
      message: 'Cloud services are not configured yet. Please try again later.',
    };
  }

  const basePayload = {
    full_name: input.fullName.trim(),
    username: input.username.trim(),
    city: input.city.trim(),
    avatar_url: ONBOARDING_AVATAR_URL,
    onboarding_completed: true,
    updated_at: new Date().toISOString(),
  };
  const fullPayload = {
    ...basePayload,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    nearest_hub: input.nearestHub ?? null,
  };

  const runUpdate = (payload: Record<string, unknown>) =>
    client
      .from('profiles')
      .update(payload)
      .eq('id', input.userId)
      .select('id')
      .maybeSingle();

  try {
    let { data, error } = await runUpdate(fullPayload);

    if (error && isMissingLocationColumnError(error)) {
      const retry = await runUpdate(basePayload);
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      if (isUniqueViolation(error)) return usernameTakenResult();
      return {
        ok: false,
        code: 'error',
        message: 'We could not save your profile right now. Please try again.',
      };
    }
    if (!data) {
      return {
        ok: false,
        code: 'error',
        message: 'We could not find your profile to update. Please try again.',
      };
    }
    return { ok: true };
  } catch (error) {
    if (error && typeof error === 'object' && isUniqueViolation(error as { code?: string; message?: string })) {
      return usernameTakenResult();
    }
    return {
      ok: false,
      code: 'error',
      message: 'We could not save your profile right now. Please try again.',
    };
  }
}

/**
 * Normalizes an optional portfolio/GitHub link, accepting bare domains by
 * defaulting them to https. Throws for anything that is not http(s).
 */
export function normalizePortfolioUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    throw new Error('Unsupported link protocol.');
  }
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('Invalid URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Unsupported link protocol.');
  }
  if (!parsed.hostname.includes('.')) {
    throw new Error('Invalid URL.');
  }
  return parsed.toString();
}

export function validatePortfolioUrl(value: string): string | null {
  if (!value.trim()) return null;
  try {
    normalizePortfolioUrl(value);
    return null;
  } catch {
    return 'Enter a valid link, e.g. https://github.com/yourname.';
  }
}

export interface SaveOnboardingStep2Input {
  userId: string;
  bio: string;
  skills: string[];
  portfolioUrl: string;
}

/** Persists the optional Step 2 details (bio, skills, portfolio link). */
export async function saveOnboardingStep2(
  input: SaveOnboardingStep2Input,
): Promise<OnboardingSaveResult> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      code: 'error',
      message: 'Cloud services are not configured yet. Please try again later.',
    };
  }

  let portfolioUrl = '';
  try {
    portfolioUrl = normalizePortfolioUrl(input.portfolioUrl);
  } catch {
    return {
      ok: false,
      code: 'invalid_url',
      message: 'Enter a valid link, e.g. https://github.com/yourname.',
    };
  }

  const seen = new Set<string>();
  const skills: string[] = [];
  for (const raw of input.skills) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    skills.push(trimmed);
  }

  try {
    const { data, error } = await client
      .from('profiles')
      .update({
        bio: input.bio.trim().slice(0, BIO_MAX_LENGTH),
        skills,
        portfolio_url: portfolioUrl,
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.userId)
      .select('id')
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        code: 'error',
        message: 'We could not save those details right now. Please try again.',
      };
    }
    if (!data) {
      return {
        ok: false,
        code: 'error',
        message: 'We could not find your profile to update. Please try again.',
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      code: 'error',
      message: 'We could not save those details right now. Please try again.',
    };
  }
}
