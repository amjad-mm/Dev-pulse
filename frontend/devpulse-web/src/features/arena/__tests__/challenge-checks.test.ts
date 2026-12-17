import { describe, expect, it } from 'vitest';
import {
  evaluateChallenge,
  evaluateCodingChallenge,
} from '../lib/challenge-checks';
import type { ArenaChallengeDefinition } from '../types/arena';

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

const LRU_CHALLENGE: ArenaChallengeDefinition = {
  id: 'lru-cache',
  title: 'LRU Cache',
  category: 'coding',
  difficulty: 'Medium',
  xp: 50,
  actionType: 'challenge_solved',
  duration: '30 mins',
  language: 'javascript',
  description: 'Implement an LRU cache.',
  promptDetails: 'Implement get and put with O(1) operations.',
  starterCode: 'class LRUCache {\n  // TODO\n}',
  hint: 'Use a Map and track recency.',
  testCases: [],
  expectedKeywords: ['class LRUCache', 'get(', 'put(', 'capacity', 'Map'],
};

const DEBOUNCE_CHALLENGE: ArenaChallengeDefinition = {
  ...LRU_CHALLENGE,
  id: 'debounce-hook',
  title: 'Debounce Hook',
  starterCode: 'export function useDebounce() {\n  // TODO\n}',
  expectedKeywords: ['useDebounce', 'useState', 'useEffect', 'setTimeout'],
};

const LOGIC_CHALLENGE: ArenaChallengeDefinition = {
  ...LRU_CHALLENGE,
  id: 'logic-scheduling',
  title: 'Scheduling Logic',
  category: 'logic',
  actionType: 'reasoning_solved',
  starterCode: '',
  expectedKeywords: [],
  options: [
    { id: 'a', label: 'Option A' },
    { id: 'b', label: 'Option B' },
  ],
};

describe('evaluateCodingChallenge', () => {
  it('passes a correct LRU cache implementation', () => {
    const evaluation = evaluateCodingChallenge(LRU_CHALLENGE, GOOD_LRU);
    expect(evaluation.passed).toBe(true);
    expect(evaluation.checks.every((check) => check.passed)).toBe(true);
  });

  it('fails the incomplete LRU starter code', () => {
    const evaluation = evaluateCodingChallenge(
      LRU_CHALLENGE,
      LRU_CHALLENGE.starterCode,
    );
    expect(evaluation.passed).toBe(false);
    expect(
      evaluation.checks.find((check) =>
        check.label.includes('edited from the starter'),
      )?.passed,
    ).toBe(false);
    expect(
      evaluation.checks.find((check) => check.label.includes('capacity'))?.passed,
    ).toBe(false);
  });

  it('fails when a configured expected keyword is missing', () => {
    const evaluation = evaluateCodingChallenge(
      { ...LRU_CHALLENGE, expectedKeywords: ['recency'] },
      GOOD_LRU,
    );
    expect(evaluation.passed).toBe(false);
    expect(
      evaluation.checks.find((check) => check.label.includes('recency'))?.passed,
    ).toBe(false);
  });

  it('fails code that does not define the expected class', () => {
    const evaluation = evaluateCodingChallenge(
      LRU_CHALLENGE,
      'const cache = new Map();',
    );
    expect(evaluation.passed).toBe(false);
    expect(evaluation.checks.find((check) => check.label.includes('LRUCache'))?.passed).toBe(false);
  });

  it('passes a correct debounce hook implementation', () => {
    const evaluation = evaluateCodingChallenge(DEBOUNCE_CHALLENGE, GOOD_DEBOUNCE);
    expect(evaluation.passed).toBe(true);
    expect(evaluation.checks.every((check) => check.passed)).toBe(true);
  });

  it('fails the incomplete debounce starter code', () => {
    const evaluation = evaluateCodingChallenge(
      DEBOUNCE_CHALLENGE,
      DEBOUNCE_CHALLENGE.starterCode,
    );
    expect(evaluation.passed).toBe(false);
  });

  it('fails solutions that leave TODO placeholders behind', () => {
    const evaluation = evaluateCodingChallenge(
      LRU_CHALLENGE,
      `${GOOD_LRU}\nconst pending = TODO;`,
    );
    expect(evaluation.passed).toBe(false);
    expect(
      evaluation.checks.find((check) => check.label.includes('TODO'))?.passed,
    ).toBe(false);
  });

  it('evaluates non-empty edited solutions with no configured keywords', () => {
    const evaluation = evaluateCodingChallenge(
      { ...LRU_CHALLENGE, expectedKeywords: [] },
      'const cache = new Map();',
    );
    expect(evaluation.passed).toBe(true);
    expect(evaluation.checks[0].label).toBe('Solution is not empty');
  });
});

describe('evaluateChallenge', () => {
  it('dispatches coding challenges to the coding evaluator', () => {
    expect(evaluateChallenge(LRU_CHALLENGE, { code: GOOD_LRU }).passed).toBe(true);
  });

  it('rejects non-coding categories from the static evaluator', () => {
    const evaluation = evaluateChallenge(LOGIC_CHALLENGE, {
      optionId: 'b',
      explanation: 'a reason here',
    });
    expect(evaluation.passed).toBe(false);
    expect(evaluation.checks[0].label).toContain('dedicated reasoning');
  });
});
