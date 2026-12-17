/**
 * Coding Studio language registry.
 *
 * The metadata is shared by the editor language switcher (Step 2) and, later,
 * the backend execution adapter. Judge0 IDs are stored here up front so the
 * UI never needs to hardcode language names or runner identifiers.
 */

export type CodingLanguageId = 'javascript' | 'typescript' | 'python' | 'java' | 'cpp';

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
    id: 'typescript',
    label: 'TypeScript',
    shortLabel: 'TS',
    fileName: 'solution.ts',
    judge0Id: 74,
  },
  {
    id: 'python',
    label: 'Python 3',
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
    id: 'cpp',
    label: 'C++',
    shortLabel: 'C++',
    fileName: 'solution.cpp',
    judge0Id: 54,
  },
];

export const DEFAULT_CODING_LANGUAGE: CodingLanguageId = 'javascript';

export function getCodingLanguage(id: CodingLanguageId): CodingLanguageMeta {
  const language = CODING_LANGUAGES.find((entry) => entry.id === id);
  if (!language) {
    return CODING_LANGUAGES[0];
  }
  return language;
}
