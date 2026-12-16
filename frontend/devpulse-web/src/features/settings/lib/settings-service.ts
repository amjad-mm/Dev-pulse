import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseBrowserClient } from '@/features/job-map/lib/supabase-client';
import { deleteUserJobApplicationsFromSupabase } from '@/features/job-map/lib/supabase-client';
import {
  DEFAULT_DEVPULSE_SETTINGS,
  DEFAULT_USER_PROFILE_FORM,
  type DevPulseSettings,
  type UserProfileForm,
} from '../types';
import {
  buildPresetAvatar,
  parsePresetAvatar,
} from './avatar-presets';

export const SETTINGS_STORAGE_KEY = 'devpulse_user_settings_v1';
export const PROFILE_STORAGE_KEY = 'devpulse_user_profile_v1';
export const LOCAL_AUTH_SESSION_KEY = 'devpulse_local_auth_session_v1';
export const SAVED_RESUME_STORAGE_KEY = 'devpulse_saved_resume_v1';
export const APPLICATIONS_STORAGE_KEY = 'devpulse_applications_v1';
export const SAVED_MAP_JOBS_STORAGE_KEY = 'devpulse_saved_map_jobs_v1';
export const JOB_MAP_BOOKMARKS_STORAGE_KEY = 'devpulse_job_map_bookmarks_v1';
export const NEAR_ME_STORAGE_KEY = 'devpulse_near_me_v1';
export const INTERESTED_PLACES_STORAGE_KEY = 'devpulse_interested_places_v1';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readJson(key: string): unknown {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Local storage can be unavailable in private mode or over quota.
  }
}

function clampRadius(value: unknown, fallback: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(100, Math.max(5, Math.round(parsed)));
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function asEnum<T extends string | number>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return (typeof value === 'string' || typeof value === 'number') &&
    (allowed as readonly (string | number)[]).includes(value)
    ? (value as T)
    : fallback;
}

function normalizeSkills(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const skills: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    skills.push(trimmed);
  }
  return skills;
}

const THEMES = ['light', 'dark', 'system'] as const;
const MAP_RENDER_MODES = ['auto', 'lite_svg'] as const;
const DENSITIES = ['comfortable', 'compact'] as const;
const WORK_MODES = ['any', 'onsite', 'hybrid', 'remote'] as const;
const MAP_REGIONS = ['all-india', 'south-india', 'kerala'] as const;
const QUICK_MAIL_TONES = ['direct', 'warm', 'formal'] as const;
const EDITOR_LANGUAGES = [
  'javascript',
  'typescript',
  'python',
  'java',
  'sql',
] as const;
const FONT_SIZES = [13, 14, 16] as const;
const TAB_SIZES = [2, 4] as const;
const XP_GOALS = [50, 100, 200] as const;
const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'] as const;
const EMAIL_DIGESTS = ['off', 'weekly'] as const;

/** Reads the device copy synchronously so first paint has no theme flash. */
export function readStoredSettings(): DevPulseSettings {
  return normalizeSettings(readJson(SETTINGS_STORAGE_KEY));
}

/** Deep-merges a stored/partial settings blob over safe defaults. */
export function normalizeSettings(raw: unknown): DevPulseSettings {
  const source = isPlainObject(raw) ? raw : {};
  const career = isPlainObject(source.career) ? source.career : {};
  const arena = isPlainObject(source.arena) ? source.arena : {};
  const appearance = isPlainObject(source.appearance) ? source.appearance : {};
  const notifications = isPlainObject(source.notifications)
    ? source.notifications
    : {};
  const privacy = isPlainObject(source.privacy) ? source.privacy : {};

  return {
    career: {
      skills: normalizeSkills(career.skills),
      defaultWorkMode: asEnum(
        career.defaultWorkMode,
        WORK_MODES,
        DEFAULT_DEVPULSE_SETTINGS.career.defaultWorkMode,
      ),
      defaultMapRegion: asEnum(
        career.defaultMapRegion,
        MAP_REGIONS,
        DEFAULT_DEVPULSE_SETTINGS.career.defaultMapRegion,
      ),
      radiusEnabledByDefault: asBoolean(
        career.radiusEnabledByDefault,
        DEFAULT_DEVPULSE_SETTINGS.career.radiusEnabledByDefault,
      ),
      defaultRadiusKm: clampRadius(
        career.defaultRadiusKm,
        DEFAULT_DEVPULSE_SETTINGS.career.defaultRadiusKm,
      ),
      quickMailTone: asEnum(
        career.quickMailTone,
        QUICK_MAIL_TONES,
        DEFAULT_DEVPULSE_SETTINGS.career.quickMailTone,
      ),
    },
    arena: {
      defaultLanguage: asEnum(
        arena.defaultLanguage,
        EDITOR_LANGUAGES,
        DEFAULT_DEVPULSE_SETTINGS.arena.defaultLanguage,
      ),
      editorFontSize: asEnum(
        arena.editorFontSize,
        FONT_SIZES,
        DEFAULT_DEVPULSE_SETTINGS.arena.editorFontSize,
      ),
      tabSize: asEnum(
        arena.tabSize,
        TAB_SIZES,
        DEFAULT_DEVPULSE_SETTINGS.arena.tabSize,
      ),
      wordWrap: asBoolean(
        arena.wordWrap,
        DEFAULT_DEVPULSE_SETTINGS.arena.wordWrap,
      ),
      autoSaveDrafts: asBoolean(
        arena.autoSaveDrafts,
        DEFAULT_DEVPULSE_SETTINGS.arena.autoSaveDrafts,
      ),
      xpGoal: asEnum(
        arena.xpGoal,
        XP_GOALS,
        DEFAULT_DEVPULSE_SETTINGS.arena.xpGoal,
      ),
      learningDifficulty: asEnum(
        arena.learningDifficulty,
        DIFFICULTIES,
        DEFAULT_DEVPULSE_SETTINGS.arena.learningDifficulty,
      ),
    },
    appearance: {
      theme: asEnum(
        appearance.theme,
        THEMES,
        DEFAULT_DEVPULSE_SETTINGS.appearance.theme,
      ),
      mapRenderMode: asEnum(
        appearance.mapRenderMode,
        MAP_RENDER_MODES,
        DEFAULT_DEVPULSE_SETTINGS.appearance.mapRenderMode,
      ),
      cursorGlow: asBoolean(
        appearance.cursorGlow,
        DEFAULT_DEVPULSE_SETTINGS.appearance.cursorGlow,
      ),
      reduceMotion: asBoolean(
        appearance.reduceMotion,
        DEFAULT_DEVPULSE_SETTINGS.appearance.reduceMotion,
      ),
      density: asEnum(
        appearance.density,
        DENSITIES,
        DEFAULT_DEVPULSE_SETTINGS.appearance.density,
      ),
    },
    notifications: {
      closingSoonAlerts: asBoolean(
        notifications.closingSoonAlerts,
        DEFAULT_DEVPULSE_SETTINGS.notifications.closingSoonAlerts,
      ),
      matchingOpenings: asBoolean(
        notifications.matchingOpenings,
        DEFAULT_DEVPULSE_SETTINGS.notifications.matchingOpenings,
      ),
      dailyStreakReminder: asBoolean(
        notifications.dailyStreakReminder,
        DEFAULT_DEVPULSE_SETTINGS.notifications.dailyStreakReminder,
      ),
      weeklyCohortRank: asBoolean(
        notifications.weeklyCohortRank,
        DEFAULT_DEVPULSE_SETTINGS.notifications.weeklyCohortRank,
      ),
      repliesAndMentions: asBoolean(
        notifications.repliesAndMentions,
        DEFAULT_DEVPULSE_SETTINGS.notifications.repliesAndMentions,
      ),
      emailDigest: asEnum(
        notifications.emailDigest,
        EMAIL_DIGESTS,
        DEFAULT_DEVPULSE_SETTINGS.notifications.emailDigest,
      ),
    },
    privacy: {
      leaderboardVisible: asBoolean(
        privacy.leaderboardVisible,
        DEFAULT_DEVPULSE_SETTINGS.privacy.leaderboardVisible,
      ),
      publicProfileLinks: asBoolean(
        privacy.publicProfileLinks,
        DEFAULT_DEVPULSE_SETTINGS.privacy.publicProfileLinks,
      ),
    },
  };
}

interface LocalAuthProfileRow {
  email?: unknown;
  full_name?: unknown;
  avatar_url?: unknown;
  bio?: unknown;
  city?: unknown;
  github_url?: unknown;
  linkedin_url?: unknown;
  skills?: unknown;
  role?: unknown;
}

function readLocalAuthProfileRow(): LocalAuthProfileRow | null {
  const raw = readJson(LOCAL_AUTH_SESSION_KEY);
  if (!isPlainObject(raw)) return null;
  return raw as LocalAuthProfileRow;
}

function usernameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? '';
  return local.replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase();
}

function toFormString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function readStoredProfileForm(): UserProfileForm | null {
  const raw = readJson(PROFILE_STORAGE_KEY);
  if (!isPlainObject(raw)) return null;
  return {
    ...DEFAULT_USER_PROFILE_FORM,
    fullName: toFormString(raw.fullName),
    username: toFormString(raw.username),
    role: toFormString(raw.role) || DEFAULT_USER_PROFILE_FORM.role,
    city: toFormString(raw.city),
    bio: toFormString(raw.bio).slice(0, 160),
    avatarUrl: toFormString(raw.avatarUrl),
    githubUrl: toFormString(raw.githubUrl),
    linkedinUrl: toFormString(raw.linkedinUrl),
    portfolioUrl: toFormString(raw.portfolioUrl),
    skills: normalizeSkills(raw.skills),
  };
}

function profileFromAuthRow(row: LocalAuthProfileRow | null): UserProfileForm {
  if (!row) return { ...DEFAULT_USER_PROFILE_FORM };
  const email = toFormString(row.email);
  return {
    ...DEFAULT_USER_PROFILE_FORM,
    fullName: toFormString(row.full_name),
    username: usernameFromEmail(email),
    role: toFormString(row.role) || DEFAULT_USER_PROFILE_FORM.role,
    city: toFormString(row.city),
    bio: toFormString(row.bio).slice(0, 160),
    avatarUrl: toFormString(row.avatar_url),
    githubUrl: toFormString(row.github_url),
    linkedinUrl: toFormString(row.linkedin_url),
    skills: normalizeSkills(row.skills),
  };
}

interface SupabaseProfileRow {
  full_name?: unknown;
  username?: unknown;
  role?: unknown;
  bio?: unknown;
  city?: unknown;
  avatar_url?: unknown;
  github_url?: unknown;
  linkedin_url?: unknown;
  portfolio_url?: unknown;
  skills?: unknown;
}

function profileFromSupabaseRow(
  row: SupabaseProfileRow,
  fallback: UserProfileForm,
): UserProfileForm {
  return {
    ...fallback,
    fullName: toFormString(row.full_name) || fallback.fullName,
    username: toFormString(row.username) || fallback.username,
    role: toFormString(row.role) || fallback.role,
    bio: toFormString(row.bio).slice(0, 160),
    city: toFormString(row.city) || fallback.city,
    avatarUrl: toFormString(row.avatar_url),
    githubUrl: toFormString(row.github_url),
    linkedinUrl: toFormString(row.linkedin_url),
    portfolioUrl: toFormString(row.portfolio_url),
    skills: normalizeSkills(row.skills),
  };
}

async function getSignedInClient(): Promise<{
  client: SupabaseClient;
  userId: string;
} | null> {
  const client = getSupabaseBrowserClient();
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) return null;
    return { client, userId: data.user.id };
  } catch {
    return null;
  }
}

/**
 * Loads settings and profile from Supabase when a cloud session exists,
 * overlaying local device values so a signed-in user always sees their latest
 * saved preferences.
 */
export async function loadUserSettingsAndProfile(): Promise<{
  settings: DevPulseSettings;
  profile: UserProfileForm;
}> {
  const localSettings = normalizeSettings(readJson(SETTINGS_STORAGE_KEY));
  const storedProfile = readStoredProfileForm();
  const authProfile = profileFromAuthRow(readLocalAuthProfileRow());
  let profile: UserProfileForm = storedProfile ?? authProfile;
  if (!profile.username && profile.fullName) {
    profile = {
      ...profile,
      username: profile.fullName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '')
        .slice(0, 24),
    };
  }

  const signedIn = await getSignedInClient();
  if (!signedIn) {
    return { settings: localSettings, profile };
  }

  let settings = localSettings;
  const { client, userId } = signedIn;

  try {
    const { data, error } = await client
      .from('user_settings')
      .select('preferences')
      .eq('user_id', userId)
      .maybeSingle();
    if (!error && data && isPlainObject(data.preferences)) {
      const deviceSettings = readJson(SETTINGS_STORAGE_KEY);
      settings = normalizeSettings(
        isPlainObject(deviceSettings)
          ? { ...data.preferences, ...deviceSettings }
          : data.preferences,
      );
    }
  } catch {
    // Keep local settings when the cloud read fails.
  }

  try {
    const { data, error } = await client
      .from('profiles')
      .select(
        'full_name, username, role, bio, city, avatar_url, github_url, linkedin_url, portfolio_url, skills',
      )
      .eq('id', userId)
      .maybeSingle();
    if (!error && data) {
      profile = profileFromSupabaseRow(data as SupabaseProfileRow, profile);
      if (!profile.username) {
        const email = readLocalAuthProfileRow()?.email;
        profile = {
          ...profile,
          username: typeof email === 'string' ? usernameFromEmail(email) : '',
        };
      }
    }
  } catch {
    // Keep the local profile when the cloud read fails.
  }

  return { settings, profile };
}

export interface SaveSettingsResult {
  synced: boolean;
  error?: string;
}

/** Persists settings locally immediately and mirrors them to Supabase. */
export async function saveUserSettings(
  settings: DevPulseSettings,
): Promise<SaveSettingsResult> {
  const normalized = normalizeSettings(settings);
  writeJson(SETTINGS_STORAGE_KEY, normalized);

  const signedIn = await getSignedInClient();
  if (!signedIn) return { synced: false };
  try {
    const { client, userId } = signedIn;
    const { error } = await client.from('user_settings').upsert(
      {
        user_id: userId,
        preferences: normalized,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    );
    if (error) return { synced: false, error: error.message };
    return { synced: true };
  } catch (err) {
    return {
      synced: false,
      error: err instanceof Error ? err.message : 'Unable to sync settings.',
    };
  }
}

export class SettingsValidationError extends Error {
  field: string;

  constructor(field: string, message: string) {
    super(message);
    this.name = 'SettingsValidationError';
    this.field = field;
  }
}

function normalizeHttpUrl(
  value: string,
  label: string,
  field: string,
  allowDataImage = false,
): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (allowDataImage && /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(trimmed)) {
    return trimmed;
  }
  if (/^javascript:/i.test(trimmed) || /^data:/i.test(trimmed)) {
    throw new SettingsValidationError(field, `${label} must be a normal http(s) link.`);
  }

  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new SettingsValidationError(field, `${label} is not a valid URL.`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SettingsValidationError(field, `${label} must use http or https.`);
  }
  return parsed.toString();
}

/**
 * Avatars accept three shapes: a hand-crafted preset (`preset:<id>:<backdrop>`),
 * an uploaded image data URL, or a normal http(s) image link. Presets are
 * normalised so a typo can never store an unresolvable illustration id.
 */
function normalizeAvatarUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const preset = parsePresetAvatar(trimmed);
  if (preset) {
    return buildPresetAvatar(preset.presetId, preset.backdropId);
  }
  return normalizeHttpUrl(trimmed, 'Avatar URL', 'avatarUrl', true);
}

function patchLocalAuthProfile(profile: UserProfileForm): void {
  const raw = readJson(LOCAL_AUTH_SESSION_KEY);
  if (!isPlainObject(raw)) return;
  writeJson(LOCAL_AUTH_SESSION_KEY, {
    ...raw,
    full_name: profile.fullName,
    avatar_url: profile.avatarUrl || null,
    bio: profile.bio,
    city: profile.city || null,
    skills: profile.skills,
    github_url: profile.githubUrl,
    linkedin_url: profile.linkedinUrl,
  });
}

export interface SaveProfileResult {
  synced: boolean;
  profile: UserProfileForm;
  error?: string;
}

/**
 * Validates then saves the profile form. Only `http(s)` links and image data
 * URLs are accepted so a stored link can never become a `javascript:` payload.
 */
export async function saveUserProfile(
  form: UserProfileForm,
): Promise<SaveProfileResult> {
  const profile: UserProfileForm = {
    ...form,
    fullName: form.fullName.trim(),
    username: form.username.trim().replace(/^@/, '').slice(0, 30),
    role: form.role.trim() || 'student',
    city: form.city.trim(),
    bio: form.bio.trim().slice(0, 160),
    avatarUrl: normalizeAvatarUrl(form.avatarUrl),
    githubUrl: normalizeHttpUrl(form.githubUrl, 'GitHub link', 'githubUrl'),
    linkedinUrl: normalizeHttpUrl(form.linkedinUrl, 'LinkedIn link', 'linkedinUrl'),
    portfolioUrl: normalizeHttpUrl(form.portfolioUrl, 'Portfolio link', 'portfolioUrl'),
    skills: normalizeSkills(form.skills),
  };

  writeJson(PROFILE_STORAGE_KEY, profile);
  patchLocalAuthProfile(profile);

  const signedIn = await getSignedInClient();
  if (!signedIn) return { synced: false, profile };
  try {
    const { client, userId } = signedIn;
    const { error } = await client
      .from('profiles')
      .update({
        full_name: profile.fullName,
        username: profile.username,
        role: profile.role,
        bio: profile.bio,
        city: profile.city,
        avatar_url: profile.avatarUrl || null,
        github_url: profile.githubUrl,
        linkedin_url: profile.linkedinUrl,
        portfolio_url: profile.portfolioUrl,
        skills: profile.skills,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);
    if (error) return { synced: false, profile, error: error.message };
    return { synced: true, profile };
  } catch (err) {
    return {
      synced: false,
      profile,
      error: err instanceof Error ? err.message : 'Unable to sync profile.',
    };
  }
}

/**
 * Keeps `profiles.skills` in step with the Career settings skill pills without
 * touching any other profile field.
 */
export async function saveUserProfileSkills(
  skills: string[],
): Promise<SaveSettingsResult> {
  const normalized = normalizeSkills(skills);
  const stored = readStoredProfileForm();
  const authProfile = profileFromAuthRow(readLocalAuthProfileRow());
  writeJson(PROFILE_STORAGE_KEY, {
    ...(stored ?? authProfile),
    skills: normalized,
  });
  patchLocalAuthProfile({ ...(stored ?? authProfile), skills: normalized });

  const signedIn = await getSignedInClient();
  if (!signedIn) return { synced: false };
  try {
    const { client, userId } = signedIn;
    const { error } = await client
      .from('profiles')
      .update({ skills: normalized, updated_at: new Date().toISOString() })
      .eq('id', userId);
    if (error) return { synced: false, error: error.message };
    return { synced: true };
  } catch (err) {
    return {
      synced: false,
      error: err instanceof Error ? err.message : 'Unable to sync skills.',
    };
  }
}

/** Deletes the saved resume from private `user_resumes` and this device. */
export async function deleteSavedResumeEverywhere(): Promise<{
  ok: boolean;
  error?: string;
}> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(SAVED_RESUME_STORAGE_KEY);
    } catch {
      // Ignore storage failures.
    }
  }

  const signedIn = await getSignedInClient();
  if (!signedIn) return { ok: true };
  try {
    const { client, userId } = signedIn;
    const { error } = await client
      .from('user_resumes')
      .delete()
      .eq('user_id', userId);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to delete resume.',
    };
  }
}

function downloadJsonFile(fileName: string, payload: unknown): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Downloads every DevPulse key this device holds as a single JSON file.
 * Auth tokens and session identifiers are deliberately excluded.
 */
export function exportAllUserDataJson(): string {
  const today = new Date();
  const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const fileName = `devpulse-my-data-${stamp}.json`;

  const payload = {
    exportedAt: today.toISOString(),
    app: 'DevPulse',
    settings: readJson(SETTINGS_STORAGE_KEY),
    profile: readJson(PROFILE_STORAGE_KEY),
    savedResume: readJson(SAVED_RESUME_STORAGE_KEY),
    applications: readJson(APPLICATIONS_STORAGE_KEY),
    savedMapJobs: readJson(SAVED_MAP_JOBS_STORAGE_KEY),
    jobMapBookmarks: readJson(JOB_MAP_BOOKMARKS_STORAGE_KEY),
    nearMeLocation: readJson(NEAR_ME_STORAGE_KEY),
    interestedPlaces: readJson(INTERESTED_PLACES_STORAGE_KEY),
    note: `Exported on a ${WEEKDAYS[today.getDay()]}.`,
  };

  downloadJsonFile(fileName, payload);
  return fileName;
}

const DEVICE_CACHE_KEYS = [
  SETTINGS_STORAGE_KEY,
  PROFILE_STORAGE_KEY,
  SAVED_RESUME_STORAGE_KEY,
  SAVED_MAP_JOBS_STORAGE_KEY,
  JOB_MAP_BOOKMARKS_STORAGE_KEY,
  APPLICATIONS_STORAGE_KEY,
  NEAR_ME_STORAGE_KEY,
  INTERESTED_PLACES_STORAGE_KEY,
] as const;

/** Clears only DevPulse feature caches; auth sessions are untouched. */
export function clearDeviceLocalCache(): number {
  if (typeof window === 'undefined') return 0;
  let removed = 0;
  for (const key of DEVICE_CACHE_KEYS) {
    try {
      if (window.localStorage.getItem(key) !== null) {
        window.localStorage.removeItem(key);
        removed += 1;
      }
    } catch {
      // Ignore storage failures.
    }
  }
  return removed;
}

/** Clears locally tracked applications and the signed-in user's cloud records. */
export async function clearTrackedApplicationsEverywhere(): Promise<{
  ok: boolean;
  error?: string;
}> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(APPLICATIONS_STORAGE_KEY);
    } catch {
      // Ignore storage failures.
    }
  }
  const result = await deleteUserJobApplicationsFromSupabase();
  if (!result.ok && !result.skipped) {
    return { ok: false, error: result.error ?? 'Unable to clear applications.' };
  }
  return { ok: true };
}

/** Creates a cloud deletion request the admin team can action safely. */
export async function submitAccountDeletionRequest(
  reason: string,
): Promise<void> {
  const signedIn = await getSignedInClient();
  if (!signedIn) {
    throw new Error(
      'Deletion requests need a signed-in cloud session. Sign in again and retry.',
    );
  }
  try {
    const { client, userId } = signedIn;
    const { error } = await client.from('account_deletion_requests').insert({
      user_id: userId,
      reason: reason.trim().slice(0, 500) || 'Requested from Settings → Security',
    });
    if (error) throw new Error(error.message);
  } catch (err) {
    if (err instanceof Error && err.message) throw err;
    throw new Error('Unable to submit the deletion request right now.');
  }
}
