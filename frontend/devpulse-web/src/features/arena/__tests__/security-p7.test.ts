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
} from '../lib/challenge-checks';

const PROBE_GLOBAL = '__arenaP7Probe';
const PROBE_STORAGE_KEY = 'arena-p7-probe';
const CODING_CHALLENGE_IDS = [
  'lru-cache',
  'debounce-hook',
  'balanced-brackets',
  'merge-intervals',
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
    } finally {
      vi.unstubAllGlobals();
    }

    expect(resultCount).toBe(CODING_CHALLENGE_IDS.length);
    expect(functionTrap).not.toHaveBeenCalled();
    expect(evalTrap).not.toHaveBeenCalled();
    expect(probe).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });
});
