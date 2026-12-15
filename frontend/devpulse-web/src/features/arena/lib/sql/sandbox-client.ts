import SqlSandboxWorker from './sandbox.worker?worker';
import { SQL_LIMITS, byteLength } from './limits';
import { resolveSqlFixture } from './fixtures';
import type { SqlSandboxRequest, SqlSandboxResult } from './protocol';
import { runSandboxAttempt } from './sandbox-protocol';
import type { SandboxWorkerLike } from './sandbox-protocol';

let attemptCounter = 0;

function nextAttemptId(): number {
  attemptCounter = (attemptCounter + 1) % 1000;
  return Date.now() * 1000 + attemptCounter;
}

function rejection(error: string): SqlSandboxResult {
  return {
    ok: false,
    columns: [],
    rows: [],
    rowCount: 0,
    code: 'validation',
    error,
  };
}

/**
 * Validates size limits before a worker (and therefore PGlite) is created.
 * The worker repeats these checks because its message boundary is untrusted.
 */
function preflight(request: Omit<SqlSandboxRequest, 'id'>): string | null {
  if (byteLength(request.userSql) > SQL_LIMITS.queryBytes) {
    return `Query is too large. The UTF-8 limit is ${SQL_LIMITS.queryBytes.toLocaleString()} bytes.`;
  }

  if (request.challengeId) {
    const fixture = resolveSqlFixture(request.challengeId);
    if (!fixture.ok) return fixture.error;
    return null;
  }

  if (byteLength(request.schemaSql ?? '') > SQL_LIMITS.schemaBytes) {
    return 'The challenge schema exceeds the SQL sandbox size limit.';
  }
  if (byteLength(request.seedSql ?? '') > SQL_LIMITS.seedBytes) {
    return 'The challenge seed exceeds the SQL sandbox size limit.';
  }
  return null;
}

/**
 * Main-thread client for the SQL sandbox.
 *
 * A fresh worker is created for every attempt and terminated as soon as the
 * attempt settles. This is what makes the wall-clock deadline enforceable: the
 * worker holds the whole Postgres instance, so terminating it releases the
 * executor even if a query is stuck.
 *
 * Local-demo limitation: worker termination stops this attempt, but it is not
 * a guarantee that the browser can never experience memory or CPU pressure
 * while a hostile query is running.
 */
export function executeSqlSandbox(
  request: Omit<SqlSandboxRequest, 'id'>,
  options: { signal?: AbortSignal } = {},
): Promise<SqlSandboxResult> {
  const preflightError = preflight(request);
  if (preflightError) {
    return Promise.resolve(rejection(preflightError));
  }

  let worker: Worker;
  try {
    worker = new SqlSandboxWorker();
  } catch {
    return Promise.resolve({
      ok: false,
      columns: [],
      rows: [],
      rowCount: 0,
      code: 'sandbox_error',
      error: 'The SQL sandbox could not start on this device.',
    });
  }

  return runSandboxAttempt(
    { ...request, id: nextAttemptId() },
    worker as unknown as SandboxWorkerLike,
    options,
  );
}
