import { PGlite } from '@electric-sql/pglite';
import { validateSql } from './sql-validate';
import { SQL_LIMITS, byteLength } from './limits';
import { resolveSqlFixture } from './fixtures';
import { parseSandboxRequest } from './protocol';
import type {
  SqlCell,
  SqlSandboxErrorCode,
  SqlSandboxRequest,
  SqlSandboxResponse,
} from './protocol';

/**
 * Runs a single SQL challenge attempt inside an isolated PGlite instance.
 *
 * This module is imported only by the dedicated SQL worker. It is never
 * imported by main-thread application code.
 *
 * Safety model:
 *  - the worker message is shape-checked before anything else;
 *  - the fixture is resolved from a trusted local challenge id;
 *  - UTF-8 byte limits are enforced before parsing and before PGlite starts;
 *  - the query is parsed and AST-checked before it reaches Postgres;
 *  - the executor runs inside a READ ONLY transaction;
 *  - a best-effort statement timeout is set for the attempt;
 *  - rows are pulled through a NO SCROLL cursor in small FETCH chunks, so the
 *    amount of data handed back to the application is bounded;
 *  - the worker is terminated by the client after a hard wall-clock deadline.
 *
 * In the PGlite WASM build neither `statement_timeout` nor `lock_timeout` is a
 * reliable hard deadline, so the client's worker termination is the
 * authoritative execution deadline. This is a local demo sandbox, not a
 * claim of complete browser security: a determined attacker can still consume
 * CPU or memory inside the worker until it is terminated.
 */

type ResolvedFixture =
  | { ok: true; schemaSql: string; seedSql: string }
  | { ok: false; error: string };

function fail(
  id: number,
  code: SqlSandboxErrorCode,
  error: string,
): SqlSandboxResponse {
  return { id, ok: false, code, error };
}

function normalizeCell(value: unknown): SqlCell | undefined {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') {
    return value.length > SQL_LIMITS.maxCellChars ? undefined : value;
  }
  if (typeof value === 'number') return Number.isFinite(value) ? value : String(value);
  if (typeof value === 'boolean') return value;
  if (typeof value === 'bigint') {
    return value >= BigInt(Number.MIN_SAFE_INTEGER) && value <= BigInt(Number.MAX_SAFE_INTEGER)
      ? Number(value)
      : value.toString();
  }
  if (value instanceof Date) {
    const text = value.toISOString();
    return text.length > SQL_LIMITS.maxCellChars ? undefined : text;
  }
  try {
    const text = JSON.stringify(value);
    return text.length > SQL_LIMITS.maxCellChars ? undefined : text;
  } catch {
    return undefined;
  }
}

function isTimeoutError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /statement timeout|canceling statement|cancelled/i.test(message);
}

/** Returns a short first line only; never a stack trace or file path. */
function safeErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const firstLine = raw.split(/\r?\n/, 1)[0]?.trim() ?? '';
  if (!firstLine) return 'The query could not be executed.';
  return firstLine.length > 160 ? `${firstLine.slice(0, 160)}…` : firstLine;
}

function resolveRequestFixture(request: SqlSandboxRequest): ResolvedFixture {
  if (request.challengeId) {
    const resolved = resolveSqlFixture(request.challengeId);
    if (!resolved.ok) return resolved;
    const { fixture } = resolved;

    if (request.schemaSql !== undefined && request.schemaSql !== fixture.schemaSql) {
      return { ok: false, error: 'The SQL fixture does not match the trusted challenge definition.' };
    }
    if (request.seedSql !== undefined && request.seedSql !== fixture.seedSql) {
      return { ok: false, error: 'The SQL fixture does not match the trusted challenge definition.' };
    }

    return { ok: true, schemaSql: fixture.schemaSql, seedSql: fixture.seedSql };
  }

  const schemaSql = request.schemaSql ?? '';
  const seedSql = request.seedSql ?? '';

  if (byteLength(schemaSql) > SQL_LIMITS.schemaBytes) {
    return { ok: false, error: 'The challenge schema exceeds the SQL sandbox size limit.' };
  }
  if (byteLength(seedSql) > SQL_LIMITS.seedBytes) {
    return { ok: false, error: 'The challenge seed exceeds the SQL sandbox size limit.' };
  }

  return { ok: true, schemaSql, seedSql };
}

async function execute(
  id: number,
  schemaSql: string,
  seedSql: string,
  userSql: string,
): Promise<SqlSandboxResponse> {
  const db = new PGlite();
  let stage: 'fixture' | 'query' = 'fixture';

  try {
    await db.waitReady;
    await db.exec(schemaSql);
    if (seedSql.trim().length > 0) {
      await db.exec(seedSql);
    }

    stage = 'query';

    await db.exec('BEGIN READ ONLY');
    await db.exec(`SET LOCAL statement_timeout = '${SQL_LIMITS.statementTimeoutMs}ms'`);
    await db.exec(`SET LOCAL work_mem = '${SQL_LIMITS.workMem}'`);
    try {
      // Best-effort only; PGlite's WASM executor does not guarantee this is a
      // hard deadline. Worker termination remains authoritative.
      await db.exec(`SET LOCAL lock_timeout = '${SQL_LIMITS.lockTimeoutMs}ms'`);
    } catch {
      // Ignore unsupported lock_timeout; the read-only transaction still applies.
    }
    await db.exec(`DECLARE arena_cursor NO SCROLL CURSOR FOR ${userSql}`);

    let columns: string[] | null = null;
    const rows: SqlCell[][] = [];
    let serializedBytes = 0;

    for (;;) {
      const remaining = SQL_LIMITS.maxRows + 1 - rows.length;
      const fetchSize = Math.min(SQL_LIMITS.fetchChunk, remaining);
      const chunk = await db.query<SqlCell[]>(
        `FETCH FORWARD ${fetchSize} FROM arena_cursor`,
        [],
        { rowMode: 'array' },
      );

      if (!columns) {
        columns = chunk.fields.map((field) => field.name);
        if (columns.length === 0) {
          return fail(id, 'validation', 'The query did not return any columns.');
        }
        if (columns.length > SQL_LIMITS.maxColumns) {
          return fail(
            id,
            'result_too_large',
            `The query returned ${columns.length} columns; the limit is ${SQL_LIMITS.maxColumns}.`,
          );
        }
        columns.forEach((column) => {
          serializedBytes += column.length;
        });
      }

      if (rows.length + chunk.rows.length > SQL_LIMITS.maxRows) {
        return fail(
          id,
          'result_too_large',
          `The query returned more than ${SQL_LIMITS.maxRows} rows. Add a WHERE clause or aggregate before submitting.`,
        );
      }

      for (const rawRow of chunk.rows) {
        const row: SqlCell[] = [];
        for (const rawCell of rawRow) {
          const cell = normalizeCell(rawCell);
          if (cell === undefined) {
            return fail(
              id,
              'result_too_large',
              `A returned value exceeds the ${SQL_LIMITS.maxCellChars.toLocaleString()} character cell limit.`,
            );
          }
          serializedBytes += typeof cell === 'string' ? cell.length : 8;
          row.push(cell);
        }
        if (serializedBytes > SQL_LIMITS.maxSerializedBytes) {
          return fail(
            id,
            'result_too_large',
            'The result set is too large to verify safely. Narrow the query and try again.',
          );
        }
        rows.push(row);
      }

      if (chunk.rows.length < SQL_LIMITS.fetchChunk) break;
    }

    await db.exec('CLOSE arena_cursor');
    await db.exec('ROLLBACK');

    return {
      id,
      ok: true,
      columns: columns ?? [],
      rows,
      rowCount: rows.length,
    };
  } catch (error) {
    if (stage === 'query') {
      try {
        await db.exec('ROLLBACK');
      } catch {
        // The transaction may already be gone; the worker is disposable.
      }
    }

    if (stage === 'fixture') {
      return fail(id, 'sandbox_error', 'The challenge fixture could not be loaded.');
    }

    return fail(
      id,
      isTimeoutError(error) ? 'timeout' : 'sandbox_error',
      isTimeoutError(error)
        ? `The query exceeded the ${SQL_LIMITS.statementTimeoutMs / 1000}s statement limit.`
        : safeErrorMessage(error),
    );
  } finally {
    try {
      await db.close();
    } catch {
      // Ignore close failures; the worker is terminated by the client.
    }
  }
}

export async function runSqlSandbox(rawRequest: unknown): Promise<SqlSandboxResponse> {
  const parsed = parseSandboxRequest(rawRequest);
  if (!parsed.ok) {
    return fail(parsed.id, 'validation', parsed.error);
  }

  const request = parsed.request;

  if (byteLength(request.userSql) > SQL_LIMITS.queryBytes) {
    return fail(
      request.id,
      'validation',
      `Query is too large. The UTF-8 limit is ${SQL_LIMITS.queryBytes.toLocaleString()} bytes.`,
    );
  }

  const fixture = resolveRequestFixture(request);
  if (!fixture.ok) {
    return fail(request.id, 'validation', fixture.error);
  }

  const totalBytes =
    byteLength(fixture.schemaSql) +
    byteLength(fixture.seedSql) +
    byteLength(request.userSql) +
    byteLength(request.challengeId ?? '');

  if (totalBytes > SQL_LIMITS.requestBytes) {
    return fail(request.id, 'validation', 'Request exceeds the SQL sandbox size limits.');
  }

  const validation = validateSql(request.userSql);
  if (!validation.ok || !validation.sql) {
    return fail(request.id, 'validation', validation.error ?? 'Query failed validation.');
  }

  return execute(request.id, fixture.schemaSql, fixture.seedSql, validation.sql);
}
