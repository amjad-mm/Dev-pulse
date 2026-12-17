import type { ArenaChallengeDefinition } from '../types/arena';

export interface CheckLine {
  label: string;
  passed: boolean;
  detail?: string;
}

export interface Evaluation {
  passed: boolean;
  checks: CheckLine[];
}

function normalize(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/.*$/gm, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

function todoFree(normalized: string): boolean {
  return !/\bTODO\b/i.test(normalized);
}

/**
 * Deterministic, non-executing static checks for a coding challenge.
 *
 * Every active challenge is evaluated from its database definition:
 * the solution must be non-empty, edited from the starter code, include each
 * configured expected keyword, and leave no TODO placeholders behind.
 */
export function evaluateCodingChallenge(
  challenge: Pick<ArenaChallengeDefinition, 'expectedKeywords' | 'starterCode'>,
  code: string,
): Evaluation {
  const source = normalize(code);
  const normalizedStarter = normalize(challenge.starterCode ?? '');
  const keywords = (challenge.expectedKeywords ?? []).filter(
    (keyword) => typeof keyword === 'string' && keyword.trim().length > 0,
  );
  const lowerSource = source.toLowerCase();

  const checks: CheckLine[] = [
    {
      label: 'Solution is not empty',
      passed: source.length > 0,
    },
    {
      label: 'Solution was edited from the starter code',
      passed: source.length > 0 && source !== normalizedStarter,
    },
  ];

  for (const keyword of keywords) {
    const needle = keyword.trim().toLowerCase();
    checks.push({
      label: `Includes "${keyword.trim()}"`,
      passed: lowerSource.includes(needle),
      detail: lowerSource.includes(needle)
        ? undefined
        : `Expected keyword "${keyword.trim()}" was not found.`,
    });
  }

  checks.push({
    label: 'No TODO placeholders remain',
    passed: todoFree(source),
  });

  return {
    passed: checks.every((check) => check.passed),
    checks,
  };
}

export function evaluateChallenge(
  challenge: ArenaChallengeDefinition,
  input: { code?: string; optionId?: string; explanation?: string },
): Evaluation {
  if (challenge.category === 'coding') {
    return evaluateCodingChallenge(challenge, input.code ?? '');
  }
  return {
    passed: false,
    checks: [{ label: 'Use the dedicated reasoning submission flow', passed: false }],
  };
}
