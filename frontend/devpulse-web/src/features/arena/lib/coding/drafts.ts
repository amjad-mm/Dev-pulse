import type { CodingProblemDefinition } from '../../types/arena';
import {
  DEFAULT_CODING_LANGUAGE,
  isCodingLanguageId,
  type CodingLanguageId,
} from './languages';

export const CODING_DRAFTS_STORAGE_KEY = 'devpulse:arena-coding-drafts';
export const DRAFT_SAVE_DEBOUNCE_MS = 300;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

/**
 * Resolves the browser storage safely. In non-browser environments (tests,
 * SSR) an explicitly stubbed `globalThis.localStorage` value is accepted while
 * Node's unavailable experimental getter is ignored without being invoked.
 */
export function getDefaultStorage(): StorageLike | null {
  if (typeof window !== 'undefined') {
    try {
      const storage = window.localStorage;
      if (storage) return storage;
    } catch {
      return null;
    }
  }

  try {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    if (descriptor && 'value' in descriptor) {
      const candidate = descriptor.value as StorageLike | null | undefined;
      if (
        candidate &&
        typeof candidate.getItem === 'function' &&
        typeof candidate.setItem === 'function'
      ) {
        return candidate;
      }
    }
  } catch {
    return null;
  }

  return null;
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  return storage === undefined ? getDefaultStorage() : storage;
}

function normalizeLanguage(language: unknown): CodingLanguageId {
  return isCodingLanguageId(language) ? language : DEFAULT_CODING_LANGUAGE;
}

export function draftStorageKey(problemId: string, language: CodingLanguageId): string {
  return `${problemId}:${normalizeLanguage(language)}`;
}

export function readDrafts(storage?: StorageLike | null): Record<string, string> {
  const target = resolveStorage(storage);
  if (!target) return {};

  try {
    const raw = target.getItem(CODING_DRAFTS_STORAGE_KEY);
    if (!raw) return {};

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    const drafts: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value !== 'string') continue;
      const separator = key.lastIndexOf(':');
      const language = separator >= 0 ? key.slice(separator + 1) : '';
      // Stale keys from removed languages (TypeScript, C++) are ignored so
      // existing browsers fall back to the default JavaScript starter.
      if (!isCodingLanguageId(language)) continue;
      drafts[key] = value;
    }
    return drafts;
  } catch {
    return {};
  }
}

export function readDraft(
  problemId: string,
  language: CodingLanguageId,
  storage?: StorageLike | null,
): string | null {
  const drafts = readDrafts(storage);
  const value = drafts[draftStorageKey(problemId, normalizeLanguage(language))];
  return typeof value === 'string' ? value : null;
}

export function writeDraft(
  problemId: string,
  language: CodingLanguageId,
  code: string,
  storage?: StorageLike | null,
): boolean {
  const target = resolveStorage(storage);
  if (!target) return false;

  try {
    const drafts = readDrafts(target);
    drafts[draftStorageKey(problemId, normalizeLanguage(language))] = code;
    target.setItem(CODING_DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(
  problemId: string,
  language: CodingLanguageId,
  storage?: StorageLike | null,
): boolean {
  const target = resolveStorage(storage);
  if (!target) return false;

  try {
    const drafts = readDrafts(target);
    const key = draftStorageKey(problemId, normalizeLanguage(language));
    if (!(key in drafts)) return true;
    delete drafts[key];
    target.setItem(CODING_DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
    return true;
  } catch {
    return false;
  }
}

export function getStarterCode(
  challenge: Pick<CodingProblemDefinition, 'starterCode' | 'starterCodeByLanguage'>,
  language: CodingLanguageId,
): string {
  const languageId = normalizeLanguage(language);
  const languageStarter = challenge.starterCodeByLanguage?.[languageId];
  if (typeof languageStarter === 'string') return languageStarter;
  const defaultStarter =
    challenge.starterCodeByLanguage?.[DEFAULT_CODING_LANGUAGE];
  return typeof defaultStarter === 'string' ? defaultStarter : challenge.starterCode;
}

export function resolveInitialLanguage(
  challenge: Pick<CodingProblemDefinition, 'language'>,
): CodingLanguageId {
  return isCodingLanguageId(challenge.language)
    ? challenge.language
    : DEFAULT_CODING_LANGUAGE;
}

export function resolveLanguageCode(
  challenge: CodingProblemDefinition,
  language: CodingLanguageId,
  storage?: StorageLike | null,
): string {
  const languageId = normalizeLanguage(language);
  const draft = readDraft(challenge.id, languageId, storage);
  return draft !== null ? draft : getStarterCode(challenge, languageId);
}
