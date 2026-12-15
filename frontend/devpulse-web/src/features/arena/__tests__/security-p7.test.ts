import { afterEach, describe, expect, it, vi } from 'vitest';
import { findChallenge } from '../data/fixtures/challenges';
import {
  createFreshState,
  submitChallengeInState,
  submitReasoningInState,
  totalXp,
} from '../data/local/state';
import {
  TRUSTED_BASELINE_XP,
  XP_RULES,
  challengeReceiptKey,
} from '../data/xp-rules';
import {
  evaluateCodingChallenge,
  evaluateDebuggingChallenge,
} from '../lib/challenge-checks';
import { SQL_LIMITS } from '../lib/sql/limits';
import {
  SANDBOX_GENERIC_ERROR,
  SANDBOX_UNREADABLE_ERROR,
  runSandboxAttempt,
} from '../lib/sql/sandbox-protocol';
import type { SandboxWorkerLike } from '../lib/sql/sandbox-protocol';

const PROBE_GLOBAL = '__arenaP7Probe';
const PROBE_STORAGE_KEY = 'arena-p7-probe';
const CODING_CHALLENGE_IDS = [
  'lru-cache',
  'debounce-hook',
  'balanced-brackets',
  'merge-intervals',
] as const;
const DEBUGGING_CHALLENGE_IDS = [
  'debug-stale-closure',
  'debug-effect-deps',
  'debug-async-foreach',
  'debug-state-mutation',
] as const;

const GOOD_LRU = `class LRUCache {
  constructor(capacity) {
    this.capacity = capacity;
    this.map = new Map();
  }

  get(key) {
    if (!this.map.has(key)) return -1;
    const value = this.map.get(key);
    this.map.delete(key);
    this.map.set(key, value);
    return value;
  }

  put(key, value) {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.capacity) {
      const oldest = this.map.keys().next().value;
      this.map.delete(oldest);
    }
  }
}`;

function installExecutionProbe(): { probe: ReturnType<typeof vi.fn>; setItem: ReturnType<typeof vi.fn> } {
  const probe = vi.fn();
  const setItem = vi.fn();
  vi.stubGlobal(PROBE_GLOBAL, probe);
  vi.stubGlobal('localStorage', { setItem });
  return { probe, setItem };
}

/**
 * This payload would produce an observable side effect if the evaluator ever
 * handed submitted code to the JavaScript engine. It is only data otherwise.
 */
function sideEffectStatement(): string {
  return `globalThis.${PROBE_GLOBAL}('executed'); globalThis.localStorage.setItem('${PROBE_STORAGE_KEY}', 'executed'); throw new Error('P7 payload must never execute');`;
}

function createWorker(): {
  worker: SandboxWorkerLike;
  posted: unknown[];
  terminatedCount: () => number;
} {
  let terminated = 0;
  const posted: unknown[] = [];
  const worker: SandboxWorkerLike = {
    postMessage: (message) => {
      posted.push(message);
    },
    terminate: () => {
      terminated += 1;
    },
    onmessage: null,
    onerror: null,
    onmessageerror: null,
  };
  return { worker, posted, terminatedCount: () => terminated };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('P7-A static coding evaluation cannot execute submitted code', () => {
  it('never executes side effects embedded in code for any coding challenge', () => {
    const { probe, setItem } = installExecutionProbe();
    const payload = sideEffectStatement();

    for (const id of CODING_CHALLENGE_IDS) {
      const first = evaluateCodingChallenge(id, payload);
      const second = evaluateCodingChallenge(id, payload);
      expect(first.checks.length).toBeGreaterThan(0);
      expect(first).toEqual(second);
      expect(first.passed).toBe(false);
    }

    expect(probe).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });

  it('does not execute appended code even when static checks pass and XP is awarded', () => {
    const { probe, setItem } = installExecutionProbe();
    const code = `${GOOD_LRU}\n${sideEffectStatement()}`;

    const evaluation = evaluateCodingChallenge('lru-cache', code);
    expect(evaluation.passed).toBe(true);

    const submission = submitChallengeInState(createFreshState(), {
      challengeId: 'lru-cache',
      code,
    });
    expect(submission.passed).toBe(true);
    expect(submission.xpAwarded).toBe(XP_RULES.challenge_solved);
    expect(submission.state.rewardReceipts).toHaveLength(1);
    expect(submission.state.rewardReceipts[0].key).toBe(
      challengeReceiptKey('lru-cache', 'coding'),
    );
    expect(probe).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });

  it('keeps legacy ch-lru and ch-logic routes on static checks without execution', () => {
    const { probe, setItem } = installExecutionProbe();
    expect(findChallenge('ch-lru')?.id).toBe('lru-cache');
    expect(findChallenge('ch-logic')?.id).toBe('logic-scheduling');

    const acceptedAlias = submitChallengeInState(createFreshState(), {
      challengeId: 'ch-lru',
      code: `${GOOD_LRU}\n${sideEffectStatement()}`,
    });
    expect(acceptedAlias.passed).toBe(true);
    expect(acceptedAlias.xpAwarded).toBe(XP_RULES.challenge_solved);
    expect(acceptedAlias.state.rewardReceipts[0].referenceId).toBe('lru-cache');

    const rejectedAlias = submitChallengeInState(createFreshState(), {
      challengeId: 'ch-lru',
      code: sideEffectStatement(),
    });
    expect(rejectedAlias.passed).toBe(false);
    expect(rejectedAlias.xpAwarded).toBe(0);
    expect(rejectedAlias.state.rewardReceipts).toEqual([]);
    expect(totalXp(rejectedAlias.state)).toBe(TRUSTED_BASELINE_XP);

    const reasoning = submitReasoningInState(createFreshState(), {
      challengeId: 'ch-logic',
      optionId: 'b',
      explanation: 'D must come ahead of A and C must go at the end after B',
    });
    expect(reasoning.passed).toBe(true);
    expect(reasoning.xpAwarded).toBe(XP_RULES.reasoning_solved);
    expect(reasoning.state.rewardReceipts[0].referenceId).toBe('logic-scheduling');

    const maliciousReasoning = submitReasoningInState(createFreshState(), {
      challengeId: 'ch-logic',
      optionId: 'b',
      explanation: sideEffectStatement(),
    });
    expect(maliciousReasoning.passed).toBe(false);
    expect(maliciousReasoning.xpAwarded).toBe(0);
    expect(maliciousReasoning.state.rewardReceipts).toEqual([]);
    expect(probe).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });

  it('does not construct functions or invoke eval while evaluating challenges', () => {
    const { probe, setItem } = installExecutionProbe();
    const functionTrap = vi.fn(() => {
      throw new Error('P7: Function constructor must not be used');
    });
    const evalTrap = vi.fn(() => {
      throw new Error('P7: eval must not be used');
    });
    vi.stubGlobal('Function', functionTrap);
    vi.stubGlobal('eval', evalTrap);

    let resultCount = 0;
    try {
      const payload = sideEffectStatement();
      for (const id of CODING_CHALLENGE_IDS) {
        expect(evaluateCodingChallenge(id, payload).checks.length).toBeGreaterThan(0);
        resultCount += 1;
      }
      for (const id of DEBUGGING_CHALLENGE_IDS) {
        expect(evaluateDebuggingChallenge(id, 'b', payload).checks.length).toBeGreaterThan(0);
        resultCount += 1;
      }
    } finally {
      vi.unstubAllGlobals();
    }

    expect(resultCount).toBe(CODING_CHALLENGE_IDS.length + DEBUGGING_CHALLENGE_IDS.length);
    expect(functionTrap).not.toHaveBeenCalled();
    expect(evalTrap).not.toHaveBeenCalled();
    expect(probe).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });
});

describe('P7-B SQL worker boundary security is deterministic and fail-closed', () => {
  const request = {
    id: 101,
    challengeId: 'sql-top-earners',
    userSql: 'SELECT 1',
  };

  it('rejects malformed and oversized requests before posting and tears down the worker', async () => {
    vi.useFakeTimers();
    const oversized = `SELECT '${'é'.repeat(SQL_LIMITS.queryBytes)}'`;
    const malformedRequests: unknown[] = [
      null,
      { id: 1, challengeId: 'sql-top-earners', userSql: 42 },
      { id: 1, challengeId: 'sql-top-earners', userSql: 'SELECT 1', extra: true },
      { id: 1, challengeId: '', userSql: 'SELECT 1' },
      { id: 1, challengeId: 'sql-top-earners', userSql: oversized },
    ];

    for (const malformed of malformedRequests) {
      const fake = createWorker();
      const result = await runSandboxAttempt(malformed, fake.worker, { timeoutMs: 1_000 });

      expect(result.ok).toBe(false);
      expect(result.code).toBe('validation');
      expect(fake.posted).toHaveLength(0);
      expect(fake.terminatedCount()).toBe(1);
      expect(fake.worker.onmessage).toBeNull();
      expect(fake.worker.onerror).toBeNull();
      expect(fake.worker.onmessageerror).toBeNull();
      expect(vi.getTimerCount()).toBe(0);
    }
  });

  it('enforces the deadline with a deterministic timer and ignores late worker responses', async () => {
    vi.useFakeTimers();
    const fake = createWorker();
    const attempt = runSandboxAttempt(request, fake.worker, { timeoutMs: 2_000 });

    expect(fake.posted).toEqual([request]);
    expect(fake.worker.onmessage).not.toBeNull();
    const lateHandler = fake.worker.onmessage;

    let resolved: unknown = null;
    void attempt.then((value) => {
      resolved = value;
    });

    vi.advanceTimersByTime(1_999);
    await Promise.resolve();
    expect(resolved).toBeNull();

    vi.advanceTimersByTime(1);
    const result = await attempt;
    expect(resolved).toEqual(result);
    expect(result).toMatchObject({ ok: false, code: 'timeout' });
    expect(result.error).toContain('2s');
    expect(fake.terminatedCount()).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
    expect(fake.worker.onmessage).toBeNull();
    expect(fake.worker.onerror).toBeNull();
    expect(fake.worker.onmessageerror).toBeNull();

    expect(() =>
      lateHandler?.({
        data: { id: request.id, ok: true, columns: ['a'], rows: [[1]], rowCount: 1 },
      } as MessageEvent),
    ).not.toThrow();
    expect(fake.terminatedCount()).toBe(1);
  });

  it('aborts an in-flight worker, clears listeners/timer, and ignores stale responses', async () => {
    vi.useFakeTimers();
    const fake = createWorker();
    const abortListeners: Array<() => void> = [];
    const addEventListener = vi.fn(
      (_type: string, listener: EventListenerOrEventListenerObject) => {
        abortListeners.push(
          typeof listener === 'function'
            ? (listener as () => void)
            : () => listener.handleEvent(new Event('abort')),
        );
      },
    );
    const removeEventListener = vi.fn();
    const signal = {
      aborted: false,
      addEventListener,
      removeEventListener,
    } as unknown as AbortSignal;

    const attempt = runSandboxAttempt(request, fake.worker, {
      timeoutMs: 5_000,
      signal,
    });
    expect(fake.posted).toHaveLength(1);
    expect(addEventListener).toHaveBeenCalledWith('abort', expect.any(Function), {
      once: true,
    });
    expect(vi.getTimerCount()).toBe(1);
    const lateHandler = fake.worker.onmessage;
    expect(abortListeners).toHaveLength(1);

    abortListeners[0]();
    const result = await attempt;
    expect(result).toMatchObject({ ok: false, code: 'sandbox_error' });
    expect(result.error).toContain('cancelled');
    expect(removeEventListener).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(fake.terminatedCount()).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
    expect(fake.worker.onmessage).toBeNull();
    expect(fake.worker.onerror).toBeNull();
    expect(fake.worker.onmessageerror).toBeNull();

    expect(() =>
      lateHandler?.({
        data: { id: request.id, ok: true, columns: ['a'], rows: [[1]], rowCount: 1 },
      } as MessageEvent),
    ).not.toThrow();
    expect(fake.terminatedCount()).toBe(1);
  });

  it('fails closed for a pre-aborted signal without posting to the worker', async () => {
    vi.useFakeTimers();
    const fake = createWorker();
    const addEventListener = vi.fn();
    const signal = {
      aborted: true,
      addEventListener,
      removeEventListener: vi.fn(),
    } as unknown as AbortSignal;

    const result = await runSandboxAttempt(request, fake.worker, {
      timeoutMs: 5_000,
      signal,
    });

    expect(result).toMatchObject({ ok: false, code: 'sandbox_error' });
    expect(result.error).toContain('cancelled');
    expect(addEventListener).not.toHaveBeenCalled();
    expect(fake.posted).toHaveLength(0);
    expect(fake.terminatedCount()).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
    expect(fake.worker.onmessage).toBeNull();
    expect(fake.worker.onerror).toBeNull();
    expect(fake.worker.onmessageerror).toBeNull();
  });

  it('terminates and cleans up on worker errors and malformed responses', async () => {
    vi.useFakeTimers();

    const errorFake = createWorker();
    const errorAttempt = runSandboxAttempt(request, errorFake.worker, { timeoutMs: 1_000 });
    errorFake.worker.onerror?.({} as ErrorEvent);
    await expect(errorAttempt).resolves.toMatchObject({
      ok: false,
      code: 'sandbox_error',
      error: SANDBOX_GENERIC_ERROR,
    });
    expect(errorFake.terminatedCount()).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
    expect(errorFake.worker.onmessage).toBeNull();
    expect(errorFake.worker.onerror).toBeNull();
    expect(errorFake.worker.onmessageerror).toBeNull();

    const messageFake = createWorker();
    const messageAttempt = runSandboxAttempt(request, messageFake.worker, {
      timeoutMs: 1_000,
    });
    messageFake.worker.onmessageerror?.({} as MessageEvent);
    await expect(messageAttempt).resolves.toMatchObject({
      ok: false,
      code: 'sandbox_error',
      error: SANDBOX_UNREADABLE_ERROR,
    });
    expect(messageFake.terminatedCount()).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
    expect(messageFake.worker.onmessage).toBeNull();

    const malformedFake = createWorker();
    const malformedAttempt = runSandboxAttempt(request, malformedFake.worker, {
      timeoutMs: 1_000,
    });
    malformedFake.worker.onmessage?.({
      data: { id: 999, ok: true, columns: ['a'], rows: [['x']], rowCount: 1 },
    } as MessageEvent);
    await expect(malformedAttempt).resolves.toMatchObject({
      ok: false,
      code: 'sandbox_error',
      error: SANDBOX_UNREADABLE_ERROR,
    });
    expect(malformedFake.terminatedCount()).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
    expect(malformedFake.worker.onmessage).toBeNull();
  });
});
