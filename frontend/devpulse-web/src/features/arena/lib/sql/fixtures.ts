import { SQL_CHALLENGES } from '../../data/fixtures/challenges';
import { SQL_LIMITS, byteLength } from './limits';
import { isRecord } from './protocol';

export interface SqlSandboxFixture {
  challengeId: string;
  schemaSql: string;
  seedSql: string;
  schemaBytes: number;
  seedBytes: number;
}

export type FixtureResolution =
  | { ok: true; fixture: SqlSandboxFixture }
  | { ok: false; error: string };

const CHALLENGE_ID_PATTERN = /^[a-z0-9-]{1,64}$/;

/**
 * Validates a challenge definition as a sandbox fixture.
 *
 * Only static local definitions are accepted: the schema and seed must be
 * strings, the category must be `sql`, and every payload is measured in UTF-8
 * bytes before a worker or PGlite instance is created.
 */
export function buildSqlFixture(value: unknown): FixtureResolution {
  if (!isRecord(value)) {
    return { ok: false, error: 'Invalid SQL challenge fixture definition.' };
  }

  const id = value.id;
  if (typeof id !== 'string' || !CHALLENGE_ID_PATTERN.test(id)) {
    return { ok: false, error: 'Unknown SQL challenge fixture.' };
  }

  if (value.category !== 'sql') {
    return { ok: false, error: 'Unknown SQL challenge fixture.' };
  }

  if (typeof value.schemaSql !== 'string' || typeof value.seedSql !== 'string') {
    return { ok: false, error: 'Invalid SQL challenge fixture payload.' };
  }

  const schemaBytes = byteLength(value.schemaSql);
  const seedBytes = byteLength(value.seedSql);

  if (schemaBytes > SQL_LIMITS.schemaBytes) {
    return { ok: false, error: 'The challenge schema exceeds the SQL sandbox size limit.' };
  }
  if (seedBytes > SQL_LIMITS.seedBytes) {
    return { ok: false, error: 'The challenge seed exceeds the SQL sandbox size limit.' };
  }
  if (schemaBytes + seedBytes > SQL_LIMITS.requestBytes) {
    return { ok: false, error: 'The challenge fixture exceeds the SQL sandbox size limit.' };
  }

  return {
    ok: true,
    fixture: {
      challengeId: id,
      schemaSql: value.schemaSql,
      seedSql: value.seedSql,
      schemaBytes,
      seedBytes,
    },
  };
}

/**
 * Resolves a fixture by its trusted local challenge id. Aliases and arbitrary
 * client-provided SQL are deliberately not accepted here.
 */
export function resolveSqlFixture(challengeId: unknown): FixtureResolution {
  if (typeof challengeId !== 'string' || challengeId.length === 0) {
    return { ok: false, error: 'Unknown SQL challenge fixture.' };
  }

  const challenge = SQL_CHALLENGES.find((entry) => entry.id === challengeId);
  if (!challenge) {
    return { ok: false, error: 'Unknown SQL challenge fixture.' };
  }

  return buildSqlFixture(challenge);
}
