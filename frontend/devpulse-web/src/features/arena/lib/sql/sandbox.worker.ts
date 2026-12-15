/// <reference lib="webworker" />

import { runSqlSandbox } from './sandbox-runner';
import type { SqlSandboxResponse } from './protocol';

/**
 * Dedicated SQL worker entry point.
 *
 * The worker handles exactly one attempt and is terminated by the client. There
 * is no main-thread fallback: if the worker cannot start or crashes, the
 * attempt fails closed.
 *
 * Every inbound message is treated as untrusted and validated by the runner.
 * Responses are validated again on the main thread before they reach the UI.
 */
self.onmessage = async (event: MessageEvent<unknown>) => {
  let response: SqlSandboxResponse;

  try {
    response = await runSqlSandbox(event.data);
  } catch {
    response = {
      id: 0,
      ok: false,
      code: 'sandbox_error',
      error: 'The SQL sandbox failed to process the request.',
    };
  }

  try {
    self.postMessage(response);
  } catch {
    // A structured-clone failure should never leave the client waiting. Try a
    // minimal, always-cloneable failure response instead.
    try {
      self.postMessage({
        id: response.id,
        ok: false,
        code: 'sandbox_error',
        error: 'The SQL sandbox could not return a result.',
      } satisfies SqlSandboxResponse);
    } catch {
      // The client deadline still terminates the worker.
    }
  }
};
