import { describe, expect, it } from 'vitest';
import { findChallenge } from '../data/fixtures/challenges';
import {
  evaluateChallenge,
  evaluateCodingChallenge,
  evaluateDebuggingChallenge,
} from '../lib/challenge-checks';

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

const GOOD_DEBOUNCE = `import { useEffect, useState } from 'react';

export function useDebounce<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}`;

describe('evaluateCodingChallenge', () => {
  it('passes a correct LRU cache implementation', () => {
    const evaluation = evaluateCodingChallenge('lru-cache', GOOD_LRU);
    expect(evaluation.passed).toBe(true);
    expect(evaluation.checks.every((check) => check.passed)).toBe(true);
  });

  it('fails the incomplete LRU starter code', () => {
    const starter = findChallenge('lru-cache')?.starterCode ?? '';
    const evaluation = evaluateCodingChallenge('lru-cache', starter);
    expect(evaluation.passed).toBe(false);
    expect(
      evaluation.checks.find((check) => check.label.includes('recency'))?.passed,
    ).toBe(false);
    expect(
      evaluation.checks.find((check) => check.label.includes('capacity'))?.passed,
    ).toBe(false);
  });

  it('fails code that does not define the expected class', () => {
    const evaluation = evaluateCodingChallenge('lru-cache', 'const cache = new Map();');
    expect(evaluation.passed).toBe(false);
    expect(evaluation.checks.find((check) => check.label.includes('LRUCache'))?.passed).toBe(false);
  });

  it('passes a correct debounce hook implementation', () => {
    const evaluation = evaluateCodingChallenge('debounce-hook', GOOD_DEBOUNCE);
    expect(evaluation.passed).toBe(true);
    expect(evaluation.checks.every((check) => check.passed)).toBe(true);
  });

  it('fails the incomplete debounce starter code', () => {
    const starter = findChallenge('debounce-hook')?.starterCode ?? '';
    const evaluation = evaluateCodingChallenge('debounce-hook', starter);
    expect(evaluation.passed).toBe(false);
  });

  it('fails clearly for an unknown coding challenge', () => {
    const evaluation = evaluateCodingChallenge('unknown-coding', GOOD_LRU);
    expect(evaluation.passed).toBe(false);
    expect(evaluation.checks).toEqual([
      { label: 'Known coding challenge', passed: false, detail: 'No static checks registered.' },
    ]);
  });
});

describe('evaluateDebuggingChallenge', () => {
  it('passes the correct option with a mechanism explanation', () => {
    const evaluation = evaluateDebuggingChallenge(
      'debug-stale-closure',
      'b',
      'The empty dependency array keeps the ref closure on the latest callback',
    );
    expect(evaluation.passed).toBe(true);
    expect(evaluation.checks.every((check) => check.passed)).toBe(true);
  });

  it('fails the wrong root cause option', () => {
    const evaluation = evaluateDebuggingChallenge(
      'debug-stale-closure',
      'a',
      'The ref closure keeps the latest callback',
    );
    expect(evaluation.passed).toBe(false);
    expect(evaluation.checks.find((check) => check.label.includes('Root cause'))?.passed).toBe(false);
  });

  it('fails a too-short explanation', () => {
    const evaluation = evaluateDebuggingChallenge('debug-stale-closure', 'b', 'ref');
    expect(evaluation.passed).toBe(false);
    expect(evaluation.checks.find((check) => check.label.includes('at least'))?.passed).toBe(false);
  });

  it('fails an explanation that does not name the mechanism', () => {
    const evaluation = evaluateDebuggingChallenge(
      'debug-stale-closure',
      'b',
      'The option b is correct because it is the right answer here',
    );
    expect(evaluation.passed).toBe(false);
    expect(
      evaluation.checks.find((check) => check.label.includes('mechanism'))?.passed,
    ).toBe(false);
  });

  it('passes the effect dependency challenge with the right explanation', () => {
    const evaluation = evaluateDebuggingChallenge(
      'debug-effect-deps',
      'b',
      'The effect writes state that it also depends on, creating a dependency loop',
    );
    expect(evaluation.passed).toBe(true);
  });

  it('fails clearly for an unknown debugging challenge', () => {
    const evaluation = evaluateDebuggingChallenge('unknown-debug', 'b', 'some explanation');
    expect(evaluation.passed).toBe(false);
    expect(evaluation.checks).toEqual([{ label: 'Known debugging challenge', passed: false }]);
  });
});

describe('evaluateChallenge', () => {
  it('dispatches coding challenges to the coding evaluator', () => {
    const challenge = findChallenge('lru-cache');
    expect(challenge).toBeDefined();
    if (!challenge) return;
    expect(evaluateChallenge(challenge, { code: GOOD_LRU }).passed).toBe(true);
  });

  it('dispatches debugging challenges to the debugging evaluator', () => {
    const challenge = findChallenge('debug-stale-closure');
    expect(challenge).toBeDefined();
    if (!challenge) return;
    const evaluation = evaluateChallenge(challenge, {
      optionId: 'b',
      explanation: 'The empty dependency array keeps the ref closure on the latest callback',
    });
    expect(evaluation.passed).toBe(true);
  });

  it('rejects non-coding categories from the static evaluator', () => {
    const challenge = findChallenge('logic-scheduling');
    expect(challenge).toBeDefined();
    if (!challenge) return;
    const evaluation = evaluateChallenge(challenge, { optionId: 'b', explanation: 'a reason here' });
    expect(evaluation.passed).toBe(false);
    expect(evaluation.checks[0].label).toContain('dedicated reasoning');
  });
});
