import { SQL_LIMITS, byteLength } from './limits';
import { parseSandboxRequest, parseSandboxResponse } from './protocol';
import type { SqlSandboxResult } from './protocol';

/**
 * The subset of the Worker API used by the sandbox client. Keeping this
 * structural lets the protocol be tested in Node with a fake worker.
 */
export interface SandboxWorkerLike {
  postMessage(message: unknown): void;
  terminate(): void;
  onmessage: ((event: MessageEvent) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  onmessageerror: ((event: MessageEvent) => void) | null;
}

export interface SandboxAttemptOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
}

export const SANDBOX_GENERIC_ERROR = 'The SQL sandbox stopped unexpectedly.';
export const SANDBOX_UNREADABLE_ERROR = 'The SQL sandbox returned an unreadable response.';

function failure(
  code: 'validation' | 'result_too_large' | 'timeout' | 'sandbox_error',
  error: string,
): SqlSandboxResult {
  return { ok: false, columns: [], rows: [], rowCount: 0, code, error };
}

function safeTerminate(worker: SandboxWorkerLike): void {
  try {
    worker.terminate();
  } catch {
    // Termination is best-effort; the result promise still settles.
  }
}

function timeoutLabel(timeoutMs: number): string {
  if (timeoutMs >= 1000) return `${Math.round(timeoutMs / 1000)}s`;
  return `${timeoutMs}ms`;
}

/**
 * Runs one request/response exchange with a worker-like object.
 *
 * The promise always settles exactly once. On success, timeout, cancellation,
 * malformed response, postMessage failure or worker error, the worker is
 * terminated and every listener/timer is released, so the UI cannot be left
 * with a stale loading state or an orphaned worker.
 */
export function runSandboxAttempt(
  rawRequest: unknown,
  worker: SandboxWorkerLike,
  options: SandboxAttemptOptions = {},
): Promise<SqlSandboxResult> {
  const parsed = parseSandboxRequest(rawRequest);
  if (!parsed.ok) {
    safeTerminate(worker);
    return Promise.resolve(failure('validation', parsed.error));
  }

  const request = parsed.request;

  if (byteLength(request.userSql) > SQL_LIMITS.queryBytes) {
    safeTerminate(worker);
    return Promise.resolve(
      failure(
        'validation',
        `Query is too large. The UTF-8 limit is ${SQL_LIMITS.queryBytes.toLocaleString()} bytes.`,
      ),
    );
  }

  const timeoutMs =
    typeof options.timeoutMs === 'number' &&
    Number.isFinite(options.timeoutMs) &&
    options.timeoutMs > 0
      ? options.timeoutMs
      : SQL_LIMITS.timeoutMs;

  return new Promise<SqlSandboxResult>((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let onAbort: (() => void) | null = null;

    const cleanup = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      if (onAbort && options.signal) {
        options.signal.removeEventListener('abort', onAbort);
      }
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
      safeTerminate(worker);
    };

    const finish = (result: SqlSandboxResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    onAbort = () => finish(failure('sandbox_error', 'The SQL sandbox was cancelled.'));
    if (options.signal) {
      if (options.signal.aborted) {
        finish(failure('sandbox_error', 'The SQL sandbox was cancelled.'));
        return;
      }
      options.signal.addEventListener('abort', onAbort, { once: true });
    }

    timer = setTimeout(() => {
      finish(
        failure(
          'timeout',
          `The SQL sandbox did not finish within ${timeoutLabel(timeoutMs)} and was stopped.`,
        ),
      );
    }, timeoutMs);

    worker.onmessage = (event) => {
      const parsedResponse = parseSandboxResponse(event.data, request.id);
      if (!parsedResponse.ok) {
        finish(failure('sandbox_error', SANDBOX_UNREADABLE_ERROR));
        return;
      }

      const response = parsedResponse.response;
      if (response.ok) {
        finish({
          ok: true,
          columns: response.columns,
          rows: response.rows,
          rowCount: response.rowCount,
        });
      } else {
        finish(failure(response.code, response.error));
      }
    };

    worker.onerror = () => finish(failure('sandbox_error', SANDBOX_GENERIC_ERROR));
    worker.onmessageerror = () => finish(failure('sandbox_error', SANDBOX_UNREADABLE_ERROR));

    try {
      worker.postMessage(request);
    } catch {
      finish(failure('sandbox_error', 'The SQL sandbox could not receive the request.'));
    }
  });
}
