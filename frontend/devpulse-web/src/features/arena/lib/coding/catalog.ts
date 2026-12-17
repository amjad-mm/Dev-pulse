import { codingChallenges } from '../../data/fixtures/coding-challenges';
import type { CodingProblemDefinition } from '../../types/arena';

/**
 * Curated Coding Studio catalog (#01–#08).
 *
 * This is the source of truth for the Coding Studio ledger and workspace.
 * Navigation resolves coding IDs (including legacy aliases such as `ch-lru`)
 * against this catalog in addition to the live Supabase challenge catalog so
 * all eight problems remain openable even when Supabase contains only a
 * subset of rows or none at all.
 */
export const CODING_CHALLENGE_CATALOG = codingChallenges as CodingProblemDefinition[];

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
