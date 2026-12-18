/**
 * Coding Studio language registry.
 *
 * The metadata is shared by the editor language switcher (Step 2) and, later,
 * the backend execution adapter. Judge0 IDs are stored here up front so the
 * UI never needs to hardcode language names or runner identifiers.
 */

export type CodingLanguageId = 'javascript' | 'python' | 'java' | 'go' | 'csharp';

export interface CodingLanguageMeta {
  id: CodingLanguageId;
  label: string;
  shortLabel: string;
  fileName: string;
  judge0Id: number;
}

export const CODING_LANGUAGES: readonly CodingLanguageMeta[] = [
  {
    id: 'javascript',
    label: 'JavaScript',
    shortLabel: 'JS',
    fileName: 'solution.js',
    judge0Id: 63,
  },
  {
    id: 'python',
    label: 'Python',
    shortLabel: 'PY',
    fileName: 'solution.py',
    judge0Id: 71,
  },
  {
    id: 'java',
    label: 'Java',
    shortLabel: 'JAVA',
    fileName: 'Solution.java',
    judge0Id: 62,
  },
  {
    id: 'go',
    label: 'Go',
    shortLabel: 'GO',
    fileName: 'solution.go',
    judge0Id: 60,
  },
  {
    id: 'csharp',
    label: 'C#',
    shortLabel: 'C#',
    fileName: 'Solution.cs',
    judge0Id: 51,
  },
];

export const DEFAULT_CODING_LANGUAGE: CodingLanguageId = 'javascript';

export function isCodingLanguageId(value: unknown): value is CodingLanguageId {
  return (
    typeof value === 'string' &&
    CODING_LANGUAGES.some((language) => language.id === value)
  );
}

export function getCodingLanguage(
  id: string | null | undefined,
): CodingLanguageMeta {
  const language = CODING_LANGUAGES.find((entry) => entry.id === id);
  if (!language) {
    return CODING_LANGUAGES[0];
  }
  return language;
}
