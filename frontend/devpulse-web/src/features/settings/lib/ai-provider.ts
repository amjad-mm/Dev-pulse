export type AiProviderId = 'gemini' | 'groq' | 'openrouter';

export type AiProviderMode = 'builtin' | 'personal';

export interface AiProviderOption {
  id: AiProviderId;
  label: string;
  shortLabel: string;
}

export const AI_PROVIDER_OPTIONS: ReadonlyArray<AiProviderOption> = [
  { id: 'gemini', label: 'Google Gemini', shortLabel: 'Gemini' },
  { id: 'groq', label: 'Groq', shortLabel: 'Groq' },
  { id: 'openrouter', label: 'OpenRouter', shortLabel: 'OpenRouter' },
];

const MODE_STORAGE_KEY = 'devpulse_ai_mode_v1';
const KEY_STORAGE_PREFIX = 'devpulse_ai_key_v1:';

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

export function readAiMode(): AiProviderMode {
  return readStorage(MODE_STORAGE_KEY) === 'personal' ? 'personal' : 'builtin';
}

export function writeAiMode(mode: AiProviderMode): void {
  writeStorage(MODE_STORAGE_KEY, mode);
}

export function readAiKey(provider: AiProviderId): string {
  return readStorage(`${KEY_STORAGE_PREFIX}${provider}`) ?? '';
}

export function writeAiKey(provider: AiProviderId, key: string): void {
  writeStorage(`${KEY_STORAGE_PREFIX}${provider}`, key.trim() || null);
}

export function getProviderLabel(provider: AiProviderId): string {
  return (
    AI_PROVIDER_OPTIONS.find((option) => option.id === provider)?.label ??
    'Provider'
  );
}

interface VerifyResult {
  ok: boolean;
  error?: string;
}

const VERIFY_TIMEOUT_MS = 12_000;

async function fetchWithTimeout(
  input: string,
  init: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), VERIFY_TIMEOUT_MS);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function rejectionMessage(provider: AiProviderId): string {
  return `Key rejected by ${getProviderLabel(provider)}. Check it and try again.`;
}

/**
 * Lightweight, read-only key validation. No prompts are sent and no user data
 * leaves the browser. Each provider exposes a small authenticated metadata
 * endpoint that returns 200 only for a valid key.
 */
export async function verifyApiKey(
  provider: AiProviderId,
  rawKey: string,
): Promise<VerifyResult> {
  const key = rawKey.trim();
  if (!key) return { ok: false, error: 'Enter an API key first.' };

  try {
    if (provider === 'gemini') {
      const response = await fetchWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`,
        { method: 'GET', headers: { Accept: 'application/json' } },
      );
      if (response.ok) return { ok: true };
      if (response.status === 400 || response.status === 401 || response.status === 403) {
        return { ok: false, error: rejectionMessage(provider) };
      }
      return {
        ok: false,
        error: `Could not verify the key — Gemini returned ${response.status}.`,
      };
    }

    const endpoint =
      provider === 'groq'
        ? 'https://api.groq.com/openai/v1/models'
        : 'https://openrouter.ai/api/v1/auth/key';

    const response = await fetchWithTimeout(endpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${key}`,
      },
    });

    if (response.ok) return { ok: true };
    if (response.status === 401 || response.status === 403) {
      return { ok: false, error: rejectionMessage(provider) };
    }
    return {
      ok: false,
      error: `Could not verify the key — ${getProviderLabel(provider)} returned ${response.status}.`,
    };
  } catch (error) {
    const aborted = error instanceof DOMException && error.name === 'AbortError';
    return {
      ok: false,
      error: aborted
        ? `${getProviderLabel(provider)} took too long to respond. Try again.`
        : `Could not reach ${getProviderLabel(provider)}. Check your connection and try again.`,
    };
  }
}
