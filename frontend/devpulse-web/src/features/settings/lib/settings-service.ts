import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseBrowserClient } from '@/features/job-map/lib/supabase-client';
import { deleteUserJobApplicationsFromSupabase } from '@/features/job-map/lib/supabase-client';
import {
  DEFAULT_DEVPULSE_SETTINGS,
  DEFAULT_USER_PROFILE_FORM,
  type DevPulseSettings,
  type PrivacySettings,
  type SettingsSectionId,
  type UserProfileForm,
} from '../types';
import {
  buildBotAvatar,
  DEFAULT_BOT_ID,
  getBotIdFromAvatarUrl,
} from './bot-avatars';

export const SETTINGS_STORAGE_KEY = 'devpulse_user_settings_v1';
export const PROFILE_STORAGE_KEY = 'devpulse_user_profile_v1';
export const SAVED_RESUME_STORAGE_KEY = 'devpulse_saved_resume_v1';
export const APPLICATIONS_STORAGE_KEY = 'devpulse_applications_v1';
export const SAVED_MAP_JOBS_STORAGE_KEY = 'devpulse_saved_map_jobs_v1';
export const JOB_MAP_BOOKMARKS_STORAGE_KEY = 'devpulse_job_map_bookmarks_v1';
export const NEAR_ME_STORAGE_KEY = 'devpulse_near_me_v1';
export const INTERESTED_PLACES_STORAGE_KEY = 'devpulse_interested_places_v1';

// AI engine preferences stay device-local. The API key itself is stored under
// `devpulse_ai_key_v1:<provider>` and is never copied into settings or Supabase.
export const AI_MODE_STORAGE_KEY = 'devpulse_ai_mode_v1';
export const AI_PROVIDER_STORAGE_KEY = 'devpulse_ai_provider_v1';
export const AI_MODEL_STORAGE_PREFIX = 'devpulse_ai_model_v1:';
export const AI_KEY_STORAGE_PREFIX = 'devpulse_ai_key_v1:';
export const AI_SETTINGS_CHANGED_EVENT = 'devpulse:ai-settings-changed';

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

function readStorage(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (value === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Private mode / quota failures simply fall back to built-in AI.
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

export type LearningHubTrack =
  | 'all'
  | 'frontend'
  | 'fullstack'
  | 'backend'
  | 'dsa';

export type LearningHubSort = 'recent' | 'popular' | 'unanswered';

export interface LearningHubSettings {
  defaultTrack: LearningHubTrack;
  defaultSort: LearningHubSort;
  showGuidedHints: boolean;
  compactFeed: boolean;
}

export type AiEngineProvider = 'gemini' | 'groq' | 'nvidia';

export type AiEngineMode = 'builtin' | 'byok';

export interface AiProviderOption {
  id: AiEngineProvider;
  label: string;
  shortLabel: string;
  defaultModel: string;
  models: readonly string[];
}

export const AI_PROVIDER_OPTIONS: ReadonlyArray<AiProviderOption> = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    shortLabel: 'Gemini',
    defaultModel: 'gemini-3.5-flash-lite',
    models: [
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-4-hydrogen',
    ],
  },
  {
    id: 'groq',
    label: 'Groq',
    shortLabel: 'Groq',
    defaultModel: 'openai/gpt-oss-120b',
    models: [
      'openai/gpt-oss-120b',
      'openai/gpt-oss-20b',
      'qwen/qwen3.8-27b',
      'llama-3.3-70b-versatile',
    ],
  },
  {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    shortLabel: 'NVIDIA',
    defaultModel: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    models: [
      'nvidia/nemotron-3.5-lightning-30b-a3b',
      'deepseek-ai/deepseek-v4.1-flash',
      'nvidia/nemotron-3.5-super-vl-120b-a12b',
      'minimaxai/minimax-m3.1-flash',
    ],
  },
];

/** Saved EOL model IDs that auto-migrate to the provider default on load. */
const RETIRED_AI_MODELS: ReadonlySet<string> = new Set([
  'meta/llama-3.3-70b-instruct',
  'gemini-2.5-flash',
]);

const AI_MODEL_ID_RE = /^[A-Za-z0-9/_.:-]{1,120}$/;

export function isValidAiModelId(value: string): boolean {
  return AI_MODEL_ID_RE.test(value.trim());
}

export function isRetiredAiModel(value: string): boolean {
  return RETIRED_AI_MODELS.has(value.trim());
}

export interface AiEngineSettings {
  mode: AiEngineMode;
  provider: AiEngineProvider;
}

export const DEFAULT_AI_ENGINE_SETTINGS: AiEngineSettings = {
  mode: 'builtin',
  provider: 'gemini',
};

export interface ExtendedDevPulseSettings extends DevPulseSettings {
  learningHub: LearningHubSettings;
  ai: AiEngineSettings;
}

/** Settings sections including the Learning Hub tab without widening base types. */
export type LearningHubSettingsSectionId = SettingsSectionId | 'learning-hub';

export const DEFAULT_LEARNING_HUB_SETTINGS: LearningHubSettings = {
  defaultTrack: 'all',
  defaultSort: 'recent',
  showGuidedHints: true,
  compactFeed: false,
};

/**
 * Normalizes provider strings, including legacy saved values. Unknown or
 * retired provider IDs fall back to Google Gemini so existing records always
 * resolve to a supported engine.
 */
export function normalizeAiProvider(
  value: unknown,
  fallback: AiEngineProvider = DEFAULT_AI_ENGINE_SETTINGS.provider,
): AiEngineProvider {
  if (typeof value !== 'string') return fallback;
  const raw = value.trim().toLowerCase();
  switch (raw) {
    case 'gemini':
    case 'google':
    case 'google-gemini':
    case 'google_gemini':
    case 'google gemini':
      return 'gemini';
    case 'groq':
      return 'groq';
    case 'nvidia':
    case 'nim':
    case 'nvidia-nim':
    case 'nvidia_nim':
    case 'nvidia nim':
      return 'nvidia';
    default:
      return fallback;
  }
}

/**
 * Normalizes stored AI engine modes. The legacy "personal" value (and the
 * newer "byok" label) both map to the personal-key BYOK mode.
 */
export function normalizeAiMode(value: unknown): AiEngineMode {
  if (typeof value !== 'string') return DEFAULT_AI_ENGINE_SETTINGS.mode;
  const raw = value.trim().toLowerCase();
  if (
    raw === 'byok' ||
    raw === 'personal' ||
    raw === 'personal_key' ||
    raw === 'personal-key'
  ) {
    return 'byok';
  }
  return 'builtin';
}

export function getAiProviderOption(
  provider: AiEngineProvider,
): AiProviderOption {
  return (
    AI_PROVIDER_OPTIONS.find((option) => option.id === provider) ??
    AI_PROVIDER_OPTIONS[0]
  );
}

export function getAiProviderLabel(provider: AiEngineProvider): string {
  return getAiProviderOption(provider).label;
}

export function getAiProviderShortLabel(provider: AiEngineProvider): string {
  return getAiProviderOption(provider).shortLabel;
}

export function getAiProviderDefaultModel(
  provider: AiEngineProvider,
): string {
  return getAiProviderOption(provider).defaultModel;
}

export function getAiProviderModels(
  provider: AiEngineProvider,
): readonly string[] {
  return getAiProviderOption(provider).models;
}

export function readAiKey(provider: AiEngineProvider | string): string {
  const normalized = normalizeAiProvider(provider);
  return (readStorage(`${AI_KEY_STORAGE_PREFIX}${normalized}`) ?? '').trim();
}

function notifyAiSettingsChanged(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new Event(AI_SETTINGS_CHANGED_EVENT));
  } catch {
    // Custom event dispatch can fail in stripped-down test DOMs.
  }
}

export function writeAiKey(
  provider: AiEngineProvider | string,
  key: string,
): void {
  const normalized = normalizeAiProvider(provider);
  writeStorage(
    `${AI_KEY_STORAGE_PREFIX}${normalized}`,
    key.trim() || null,
  );
  notifyAiSettingsChanged();
}

/**
 * Reads the saved model for a provider. Any saved EOL model (for example
 * `meta/llama-3.3-70b-instruct` or `gemini-2.5-flash`) or malformed stored ID
 * is auto-migrated to the provider's current default immediately.
 */
export function readAiModel(provider: AiEngineProvider | string): string {
  const normalized = normalizeAiProvider(provider);
  const storageKey = `${AI_MODEL_STORAGE_PREFIX}${normalized}`;
  const defaultModel = getAiProviderDefaultModel(normalized);
  const stored = (readStorage(storageKey) ?? '').trim();
  if (!stored) return defaultModel;
  if (RETIRED_AI_MODELS.has(stored) || !isValidAiModelId(stored)) {
    writeStorage(storageKey, defaultModel);
    return defaultModel;
  }
  return stored;
}

/**
 * Persists a provider model choice. Empty values, retired/EOL models, and
 * malformed IDs fall back to the provider default.
 */
export function writeAiModel(
  provider: AiEngineProvider | string,
  model: string,
): string {
  const normalized = normalizeAiProvider(provider);
  const defaultModel = getAiProviderDefaultModel(normalized);
  const candidate = model.trim();
  const next =
    !candidate || RETIRED_AI_MODELS.has(candidate) || !isValidAiModelId(candidate)
      ? defaultModel
      : candidate;
  writeStorage(
    `${AI_MODEL_STORAGE_PREFIX}${normalized}`,
    next === defaultModel ? null : next,
  );
  notifyAiSettingsChanged();
  return next;
}

/** Removes the saved key and any custom model for a provider from this browser. */
export function deleteAiKey(provider: AiEngineProvider | string): void {
  const normalized = normalizeAiProvider(provider);
  writeStorage(`${AI_KEY_STORAGE_PREFIX}${normalized}`, null);
  writeStorage(`${AI_MODEL_STORAGE_PREFIX}${normalized}`, null);
  notifyAiSettingsChanged();
}

/**
 * Reads the device-local AI engine preference (mode + provider only).
 * API keys live under their own legacy key prefix and are fetched separately.
 */
export function readAiSettings(): AiEngineSettings {
  const mode = normalizeAiMode(readStorage(AI_MODE_STORAGE_KEY));
  const storedProvider = readStorage(AI_PROVIDER_STORAGE_KEY);
  let provider: AiEngineProvider;
  if (storedProvider === null || !storedProvider.trim()) {
    // Older builds did not persist the selected provider; prefer whichever
    // supported provider already has a saved key on this device.
    const providerWithKey = AI_PROVIDER_OPTIONS.find(
      (option) => readAiKey(option.id).length > 0,
    );
    provider = providerWithKey?.id ?? DEFAULT_AI_ENGINE_SETTINGS.provider;
  } else {
    provider = normalizeAiProvider(
      storedProvider,
      DEFAULT_AI_ENGINE_SETTINGS.provider,
    );
  }
  // Auto-migrate any saved EOL model IDs to current defaults on load.
  for (const option of AI_PROVIDER_OPTIONS) {
    readAiModel(option.id);
  }
  return { mode, provider };
}

/**
 * Persists the AI engine preference in localStorage. The legacy mode key keeps
 * writing "personal" / "builtin" so older builds and saved data stay readable.
 */
export function writeAiSettings(
  patch: Partial<AiEngineSettings>,
): AiEngineSettings {
  const current = readAiSettings();
  const next: AiEngineSettings = {
    mode: patch.mode !== undefined ? normalizeAiMode(patch.mode) : current.mode,
    provider:
      patch.provider !== undefined
        ? normalizeAiProvider(patch.provider, current.provider)
        : current.provider,
  };
  writeStorage(
    AI_MODE_STORAGE_KEY,
    next.mode === 'byok' ? 'personal' : 'builtin',
  );
  writeStorage(AI_PROVIDER_STORAGE_KEY, next.provider);
  notifyAiSettingsChanged();
  return next;
}

const THEMES = ['light', 'dark', 'system'] as const;
const MAP_RENDER_MODES = ['auto', 'lite_svg'] as const;
const DENSITIES = ['comfortable', 'compact'] as const;
const TEXT_SIZES = ['default', 'medium', 'large'] as const;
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
const LEARNING_HUB_TRACKS = [
  'all',
  'frontend',
  'fullstack',
  'backend',
  'dsa',
] as const;
const LEARNING_HUB_SORTS = ['recent', 'popular', 'unanswered'] as const;

/** Reads the device copy synchronously so first paint has no theme flash. */
export function readStoredSettings(): ExtendedDevPulseSettings {
  return {
    ...normalizeSettings(readJson(SETTINGS_STORAGE_KEY)),
    ai: readAiSettings(),
  };
}

/** Deep-merges a stored/partial settings blob over safe defaults. */
export function normalizeSettings(raw: unknown): ExtendedDevPulseSettings {
  const source = isPlainObject(raw) ? raw : {};
  const career = isPlainObject(source.career) ? source.career : {};
  const arena = isPlainObject(source.arena) ? source.arena : {};
  const appearance = isPlainObject(source.appearance) ? source.appearance : {};
  const notifications = isPlainObject(source.notifications)
    ? source.notifications
    : {};
  const privacy = isPlainObject(source.privacy) ? source.privacy : {};
  const learningHub = isPlainObject(source.learningHub)
    ? source.learningHub
    : {};
  const ai = isPlainObject(source.ai) ? source.ai : {};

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
      textSize: asEnum(
        appearance.textSize,
        TEXT_SIZES,
        DEFAULT_DEVPULSE_SETTINGS.appearance.textSize,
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
    learningHub: {
      defaultTrack: asEnum(
        learningHub.defaultTrack,
        LEARNING_HUB_TRACKS,
        DEFAULT_LEARNING_HUB_SETTINGS.defaultTrack,
      ),
      defaultSort: asEnum(
        learningHub.defaultSort,
        LEARNING_HUB_SORTS,
        DEFAULT_LEARNING_HUB_SETTINGS.defaultSort,
      ),
      showGuidedHints: asBoolean(
        learningHub.showGuidedHints,
        DEFAULT_LEARNING_HUB_SETTINGS.showGuidedHints,
      ),
      compactFeed: asBoolean(
        learningHub.compactFeed,
        DEFAULT_LEARNING_HUB_SETTINGS.compactFeed,
      ),
    },
    ai: {
      mode: normalizeAiMode(ai.mode),
      provider: normalizeAiProvider(
        ai.provider,
        DEFAULT_AI_ENGINE_SETTINGS.provider,
      ),
    },
  };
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
  email: string;
  fullName: string;
} | null> {
  const client = getSupabaseBrowserClient();
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) return null;
    const user = data.user;
    const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
    const rawName =
      typeof metadata.full_name === 'string'
        ? metadata.full_name
        : typeof metadata.name === 'string'
          ? metadata.name
          : '';
    return {
      client,
      userId: user.id,
      email: typeof user.email === 'string' ? user.email.trim() : '',
      fullName: rawName.replace(/\s+/g, ' ').trim(),
    };
  } catch {
    return null;
  }
}

function profileFromAuthUser(
  email: string,
  fullName: string,
): UserProfileForm {
  const name = fullName || (email ? email.split('@')[0] : '');
  return {
    ...DEFAULT_USER_PROFILE_FORM,
    fullName: name,
    username: usernameFromEmail(email),
  };
}

/**
 * Loads settings and profile from Supabase when a signed-in cloud session
 * exists. Signed-in identity always comes from the live Supabase session and
 * the user's `public.profiles` row (falling back to auth metadata only when
 * the profile read fails), never from a device-local placeholder.
 */
export async function loadUserSettingsAndProfile(): Promise<{
  settings: ExtendedDevPulseSettings;
  profile: UserProfileForm;
}> {
  const localSettings = readStoredSettings();
  const storedProfile = readStoredProfileForm() ?? {
    ...DEFAULT_USER_PROFILE_FORM,
  };
  let profile: UserProfileForm = storedProfile;

  const signedIn = await getSignedInClient();
  if (!signedIn) {
    if (!profile.username && profile.fullName) {
      profile = {
        ...profile,
        username: profile.fullName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '')
          .slice(0, 24),
      };
    }
    return { settings: localSettings, profile };
  }

  const { client, userId, email, fullName } = signedIn;
  let settings = localSettings;
  profile = profileFromAuthUser(email, fullName);

  try {
    const { data, error } = await client
      .from('user_settings')
      .select('preferences')
      .eq('user_id', userId)
      .maybeSingle();
    if (!error && data && isPlainObject(data.preferences)) {
      // AI engine mode/provider + API keys are device-local preferences, so
      // keep the local copy even when cloud preferences are loaded.
      settings = {
        ...normalizeSettings(data.preferences),
        ai: readAiSettings(),
      };
    }
  } catch {
    // Keep local settings when the cloud read fails.
  }

  // Privacy flags live on `profiles` so leaderboard/profile readers can enforce
  // them. Read separately so an unmigrated column never blocks settings loads.
  try {
    const { data, error } = await client
      .from('profiles')
      .select('show_on_leaderboard, show_public_links')
      .eq('id', userId)
      .maybeSingle();
    if (!error && data) {
      const row = data as {
        show_on_leaderboard?: unknown;
        show_public_links?: unknown;
      };
      settings = {
        ...settings,
        privacy: {
          leaderboardVisible: asBoolean(
            row.show_on_leaderboard,
            settings.privacy.leaderboardVisible,
          ),
          publicProfileLinks: asBoolean(
            row.show_public_links,
            settings.privacy.publicProfileLinks,
          ),
        },
      };
    }
  } catch {
    // Keep local privacy preferences when the profile privacy read fails.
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
      profile = profileFromSupabaseRow(
        data as SupabaseProfileRow,
        profile,
      );
      if (!profile.username && email) {
        profile = {
          ...profile,
          username: usernameFromEmail(email),
        };
      }
    }
  } catch {
    // Keep the live auth-metadata fallback when the cloud read fails.
  }

  return { settings, profile };
}

export interface SaveSettingsResult {
  synced: boolean;
  error?: string;
}

/** Persists settings locally immediately and mirrors them to Supabase. */
export async function saveUserSettings(
  settings: DevPulseSettings | ExtendedDevPulseSettings,
): Promise<SaveSettingsResult> {
  const normalized = normalizeSettings(settings);
  writeJson(SETTINGS_STORAGE_KEY, normalized);

  // AI engine mode/provider (and personal API keys) are device-local only.
  // Never mirror AI credentials or selection into `public.user_settings`.
  const cloudPreferences: Record<string, unknown> = { ...normalized };
  delete cloudPreferences.ai;

  const signedIn = await getSignedInClient();
  if (!signedIn) return { synced: false };
  try {
    const { client, userId } = signedIn;
    const { error } = await client.from('user_settings').upsert(
      {
        user_id: userId,
        preferences: cloudPreferences,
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
 * MVP avatars are exclusively Tech Bots from the 10-bot evolution vault,
 * persisted as `bot:<id>`. Legacy voxel/preset/photo values resolve to the
 * default companion (`bot-m1-lv1` — Minimal Base Pod, 0 XP).
 */
function normalizeAvatarUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return buildBotAvatar(DEFAULT_BOT_ID);
  const botId = getBotIdFromAvatarUrl(trimmed);
  if (botId) return buildBotAvatar(botId);
  return buildBotAvatar(DEFAULT_BOT_ID);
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
  const stored = readStoredProfileForm() ?? {
    ...DEFAULT_USER_PROFILE_FORM,
  };
  writeJson(PROFILE_STORAGE_KEY, {
    ...stored,
    skills: normalized,
  });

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

/**
 * Mirrors Privacy toggles onto the `profiles` row so leaderboard and public
 * profile readers can enforce them. Tolerates unmigrated columns.
 */
export async function saveUserPrivacyColumns(
  privacy: PrivacySettings,
): Promise<SaveSettingsResult> {
  const signedIn = await getSignedInClient();
  if (!signedIn) return { synced: false };
  try {
    const { client, userId } = signedIn;
    const { error } = await client
      .from('profiles')
      .update({
        show_on_leaderboard: privacy.leaderboardVisible,
        show_public_links: privacy.publicProfileLinks,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);
    if (error) return { synced: false, error: error.message };
    return { synced: true };
  } catch (err) {
    return {
      synced: false,
      error: err instanceof Error ? err.message : 'Unable to sync privacy.',
    };
  }
}

/**
 * Returns the subset of user ids who opted out of the leaderboard. Fails open
 * (empty set) when the privacy column is unavailable, matching legacy rows.
 */
export async function fetchLeaderboardHiddenUserIds(
  userIds?: string[],
): Promise<Set<string>> {
  const hidden = new Set<string>();
  const client = getSupabaseBrowserClient();
  if (!client) return hidden;
  try {
    let query = client
      .from('profiles')
      .select('id, show_on_leaderboard')
      .eq('show_on_leaderboard', false);
    if (userIds && userIds.length > 0) {
      query = query.in('id', userIds);
    }
    const { data, error } = await query.limit(500);
    if (error || !Array.isArray(data)) return hidden;
    for (const row of data as Array<{
      id?: unknown;
      show_on_leaderboard?: unknown;
    }>) {
      if (typeof row.id === 'string' && row.show_on_leaderboard === false) {
        hidden.add(row.id);
      }
    }
  } catch {
    // Column may not exist yet; fail open.
  }
  return hidden;
}

/**
 * Reads a public profile's `show_public_links` flag. Returns `null` when the
 * row/column is unavailable so callers can fall back to showing links.
 */
export async function fetchProfileShowsPublicLinks(
  profileId: string,
): Promise<boolean | null> {
  const client = getSupabaseBrowserClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from('profiles')
      .select('show_public_links')
      .eq('id', profileId)
      .maybeSingle();
    if (error || !data) return null;
    const value = (data as { show_public_links?: unknown }).show_public_links;
    return typeof value === 'boolean' ? value : null;
  } catch {
    return null;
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

async function readEdgeFunctionErrorMessage(error: unknown): Promise<string> {
  const fallback = 'Invalid or expired verification code.';
  const candidate = error as
    | { message?: unknown; context?: { json?: () => Promise<unknown> } }
    | null
    | undefined;
  try {
    const context = candidate?.context;
    if (context && typeof context.json === 'function') {
      const payload = await context.json();
      if (isPlainObject(payload)) {
        const raw = payload.error ?? payload.message;
        if (typeof raw === 'string' && raw.trim()) return raw.trim();
      }
    }
  } catch {
    // Response body was not JSON or was already consumed.
  }
  if (typeof candidate?.message === 'string' && candidate.message.trim()) {
    return candidate.message.trim();
  }
  return fallback;
}

/**
 * Permanently deletes the signed-in user's account through the `delete-account`
 * Edge Function. The single-use 6-digit OTP is verified inside the function
 * (never in the browser first) and `auth.users` is hard-deleted, cascading all
 * profile and feature tables cleanly. No row is written to
 * `account_deletion_requests`.
 */
export async function executePermanentAccountDeletion(
  otp: string,
): Promise<{ ok: boolean; error?: string }> {
  const trimmed = otp.trim();
  if (!/^\d{6}$/.test(trimmed)) {
    return { ok: false, error: 'Enter the 6-digit verification code.' };
  }

  const client = getSupabaseBrowserClient();
  if (!client) {
    return {
      ok: false,
      error: 'Account deletion is unavailable right now. Please try again later.',
    };
  }

  try {
    const { data, error } = await client.functions.invoke('delete-account', {
      body: { otp: trimmed },
    });

    if (error) {
      return { ok: false, error: await readEdgeFunctionErrorMessage(error) };
    }

    if (isPlainObject(data)) {
      if (data.ok === false) {
        const raw = data.error;
        return {
          ok: false,
          error:
            typeof raw === 'string' && raw.trim()
              ? raw.trim()
              : 'Invalid or expired verification code.',
        };
      }
      if (typeof data.error === 'string' && data.error.trim()) {
        return { ok: false, error: data.error.trim() };
      }
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message
          ? err.message
          : 'Unable to delete your account right now. Please try again.',
    };
  }
}
