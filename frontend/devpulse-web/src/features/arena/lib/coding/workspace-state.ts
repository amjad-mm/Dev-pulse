import type { CodingProblemDefinition } from '../../types/arena';
import {
  clearDraft,
  getStarterCode,
  resolveLanguageCode,
  writeDraft,
  type StorageLike,
} from './drafts';
import type { CodingLanguageId } from './languages';

export interface CodingDraftSelection {
  language: CodingLanguageId;
  code: string;
}

/**
 * Persists the current language's code, then resolves the next language's
 * saved draft (or starter code) without touching any other language drafts.
 */
export function switchWorkspaceLanguage(
  current: CodingDraftSelection,
  nextLanguage: CodingLanguageId,
  challenge: CodingProblemDefinition,
  storage?: StorageLike | null,
): CodingDraftSelection {
  if (nextLanguage === current.language) return current;
  writeDraft(challenge.id, current.language, current.code, storage);
  return {
    language: nextLanguage,
    code: resolveLanguageCode(challenge, nextLanguage, storage),
  };
}

/**
 * Clears only the active language's draft for the current problem and returns
 * that language's starter code.
 */
export function resetWorkspaceStarter(
  challenge: CodingProblemDefinition,
  language: CodingLanguageId,
  storage?: StorageLike | null,
): CodingDraftSelection {
  clearDraft(challenge.id, language, storage);
  return {
    language,
    code: getStarterCode(challenge, language),
  };
}

export function nextFocusState(focusMode: boolean): boolean {
  return !focusMode;
}

export function requestFocusToggle(
  focusMode: boolean,
  onFocusChange?: (nextFocusMode: boolean) => void,
): boolean {
  const next = nextFocusState(focusMode);
  onFocusChange?.(next);
  return next;
}
