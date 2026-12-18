import { codingChallenges } from '../../data/fixtures/coding-challenges';
import type {
  ArenaChallengeDefinition,
  CodingProblemDefinition,
} from '../../types/arena';
import { XP_RULES } from '../../data/xp-rules';
import { CODING_LANGUAGES, type CodingLanguageId } from './languages';

/**
 * Curated Coding Studio catalog (#01–#08).
 *
 * This is the read-only static fallback for the Coding Studio ledger and
 * workspace. Reconcile it with the live Supabase catalog through
 * `mergeCodingCatalog()` so database rows stay primary, while curated
 * problems without a matching row remain openable as flagged local-only
 * fallback entries.
 */
export const CODING_CHALLENGE_CATALOG = codingChallenges as CodingProblemDefinition[];

export const STATIC_FALLBACK_REASON =
  'No matching Supabase challenge row is available yet; this curated problem is read-only and local-only.';

function normalizeTitle(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function parseDurationMins(duration: string, fallback = 10): number {
  const parsed = parseInt(duration, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function findCodingChallenge(
  challengeId: string | null | undefined,
): CodingProblemDefinition | null {
  if (!challengeId) return null;
  return (
    CODING_CHALLENGE_CATALOG.find(
      (challenge) =>
        challenge.id === challengeId || challenge.aliases?.includes(challengeId) === true,
    ) ?? null
  );
}

/**
 * Maps a live Supabase challenge row onto a curated Coding Studio problem
 * using the same id/alias → exact normalized title → partial title ladder as
 * the Live Battle repository.
 */
export function matchCuratedCodingChallenge(
  challenge: ArenaChallengeDefinition,
): CodingProblemDefinition | null {
  const byId = CODING_CHALLENGE_CATALOG.find(
    (entry) => entry.id === challenge.id || entry.aliases?.includes(challenge.id) === true,
  );
  if (byId) return byId;

  const normalized = normalizeTitle(challenge.title);
  if (!normalized) return null;

  const byExactTitle = CODING_CHALLENGE_CATALOG.find(
    (entry) => normalizeTitle(entry.title) === normalized,
  );
  if (byExactTitle) return byExactTitle;

  return (
    CODING_CHALLENGE_CATALOG.find((entry) => {
      const candidate = normalizeTitle(entry.title);
      return (
        candidate.length > 0 &&
        (candidate.includes(normalized) || normalized.includes(candidate))
      );
    }) ?? null
  );
}

function synthesizeCodingProblemFromDb(
  challenge: ArenaChallengeDefinition,
  number: number,
): CodingProblemDefinition {
  const starterCode =
    challenge.starterCode.trim().length > 0
      ? challenge.starterCode
      : '// Write your solution here\n';
  const starterCodeByLanguage = Object.fromEntries(
    CODING_LANGUAGES.map((language) => [language.id, starterCode]),
  ) as Record<CodingLanguageId, string>;
  const estimatedMinutes = parseDurationMins(challenge.duration);
  const metadata = challenge.metadata ?? {};
  const entryFunctionName =
    typeof metadata.entryFunctionName === 'string' &&
    metadata.entryFunctionName.trim().length > 0
      ? metadata.entryFunctionName.trim()
      : undefined;
  const topic =
    typeof metadata.topic === 'string' && metadata.topic.trim().length > 0
      ? metadata.topic.trim()
      : 'Supabase Catalog';
  const xpReward =
    challenge.actionType === 'challenge_solved'
      ? Math.min(Math.max(0, challenge.xp), XP_RULES.challenge_solved)
      : challenge.xp;

  return {
    id: challenge.id,
    ...(challenge.slug ? { slug: challenge.slug } : {}),
    number,
    title: challenge.title,
    category: 'coding',
    difficulty: challenge.difficulty,
    topic,
    xp: xpReward,
    xpReward,
    actionType: challenge.actionType,
    duration: challenge.duration,
    estimatedMinutes,
    language: 'javascript',
    executionMode: 'static',
    description: challenge.description,
    promptDetails: challenge.promptDetails,
    starterCode,
    starterCodeByLanguage,
    hint: challenge.hint,
    mentorHint: challenge.hint,
    testCases: challenge.testCases,
    sampleTestCases: challenge.testCases,
    hiddenTestCases: [],
    constraints: [],
    expectedKeywords: challenge.expectedKeywords ?? [],
    metadata,
    ...(challenge.options ? { options: challenge.options } : {}),
    dataSource: 'supabase',
    sourceId: challenge.sourceId ?? challenge.id,
    ...(entryFunctionName ? { entryFunctionName } : {}),
  };
}

/**
 * Reconciles the live Supabase challenge catalog with the curated Coding
 * Studio catalog.
 *
 * - Supabase coding rows stay primary and are matched one-to-one to curated
 *   problems (by id/alias, exact title, then partial title).
 * - Matched entries use the database `id` for submissions and persistence,
 *   while retaining the curated rich metadata (number, topic, constraints,
 *   starter code per language, test specs, mentor hint, aliases) that the
 *   existing schema has no columns for.
 * - Curated problems with no matching row remain in curated order flagged as
 *   `static-fallback` (read-only, never claiming Supabase persistence).
 * - Extra Supabase-only coding rows (e.g. SQL/Debugging challenges) are
 *   appended as first-class `supabase` entries.
 */
export function mergeCodingCatalog(
  dbCatalog: ReadonlyArray<ArenaChallengeDefinition> | null | undefined,
): CodingProblemDefinition[] {
  const dbCoding = (dbCatalog ?? []).filter(
    (challenge) => challenge.category === 'coding',
  );
  const usedDbIds = new Set<string>();
  const merged: CodingProblemDefinition[] = [];

  for (const curated of CODING_CHALLENGE_CATALOG) {
    let match: ArenaChallengeDefinition | undefined;
    for (const dbChallenge of dbCoding) {
      if (usedDbIds.has(dbChallenge.id)) continue;
      if (matchCuratedCodingChallenge(dbChallenge)?.id === curated.id) {
        match = dbChallenge;
        break;
      }
    }

    if (match) {
      usedDbIds.add(match.id);
      merged.push({
        ...curated,
        id: match.id,
        ...(match.slug ? { slug: match.slug } : {}),
        dataSource: 'supabase',
        sourceId: match.sourceId ?? match.id,
        curatedId: curated.id,
      });
    } else {
      merged.push({
        ...curated,
        dataSource: 'static-fallback',
        fallbackReason: STATIC_FALLBACK_REASON,
      });
    }
  }

  let nextNumber =
    CODING_CHALLENGE_CATALOG.reduce(
      (highest, challenge) => Math.max(highest, challenge.number),
      0,
    ) + 1;
  for (const dbChallenge of dbCoding) {
    if (usedDbIds.has(dbChallenge.id)) continue;
    // Two DB rows with the same id should not duplicate the ledger row.
    usedDbIds.add(dbChallenge.id);
    merged.push(synthesizeCodingProblemFromDb(dbChallenge, nextNumber));
    nextNumber += 1;
  }

  return merged;
}

/** Resolves a merged catalog entry by DB id, curated id, or legacy alias. */
export function findMergedCodingChallenge(
  challengeId: string | null | undefined,
  catalog: ReadonlyArray<CodingProblemDefinition>,
): CodingProblemDefinition | null {
  if (!challengeId) return null;
  return (
    catalog.find(
      (challenge) =>
        challenge.id === challengeId ||
        challenge.curatedId === challengeId ||
        challenge.sourceId === challengeId ||
        challenge.slug === challengeId ||
        challenge.aliases?.includes(challengeId) === true,
    ) ?? null
  );
}
