import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  CODING_LANGUAGES,
  DEFAULT_CODING_LANGUAGE,
  getCodingLanguage,
  type CodingLanguageId,
} from '../lib/coding/languages';
import { codingChallenges } from '../data/fixtures/coding-challenges';
import type { CodingProblemDefinition } from '../types/arena';
import { evaluateCodingChallenge } from '../lib/challenge-checks';
import { XP_RULES } from '../data/xp-rules';
import { SupabaseArenaRepository } from '../data/supabase-arena-repository';
import { challengeRowFromFixture, createFakeSupabase } from './helpers/fake-supabase';
import {
  ALL_TOPICS,
  CodingStudioLedger,
  DEFAULT_LEDGER_FILTERS,
  computeLedgerStats,
  filterCodingChallenges,
  formatProblemNumber,
  pickUnsolvedChallenge,
  type CodingLedgerFilters,
} from '../components/coding/CodingStudioLedger';
import codingArenaSource from '../components/CodingArena.tsx?raw';
import codingStudioLedgerSource from '../components/coding/CodingStudioLedger.tsx?raw';

const supabaseHolder = vi.hoisted(() => ({
  client: null as unknown,
}));

vi.mock('@/shared/lib/supabase', () => ({
  requireSupabaseClient: () => supabaseHolder.client,
}));

const CODING = codingChallenges as CodingProblemDefinition[];
const noop = () => {};

function findChallenge(id: string): CodingProblemDefinition | undefined {
  return CODING.find((challenge) => challenge.id === id);
}

function createRepository(): SupabaseArenaRepository {
  const harness = createFakeSupabase({
    challenges: CODING.map(challengeRowFromFixture),
  });
  supabaseHolder.client = harness.client;
  return new SupabaseArenaRepository();
}

const EXPECTED_CATALOG = [
  {
    id: 'two-sum',
    number: 1,
    title: 'Two Sum',
    difficulty: 'Easy',
    topic: 'Arrays & Hashing',
    estimatedMinutes: 15,
  },
  {
    id: 'balanced-brackets',
    number: 2,
    title: 'Balanced Bracket Checker',
    difficulty: 'Easy',
    topic: 'Stacks',
    estimatedMinutes: 15,
  },
  {
    id: 'valid-anagram',
    number: 3,
    title: 'Valid Anagram',
    difficulty: 'Easy',
    topic: 'Strings & Arrays',
    estimatedMinutes: 15,
  },
  {
    id: 'lru-cache',
    number: 4,
    title: 'LRU Cache with O(1) Operations',
    difficulty: 'Medium',
    topic: 'Hash Map & Design',
    estimatedMinutes: 25,
  },
  {
    id: 'debounce-hook',
    number: 5,
    title: 'Debounce Hook',
    difficulty: 'Easy',
    topic: 'React Hooks',
    estimatedMinutes: 20,
  },
  {
    id: 'longest-substring-without-repeating-characters',
    number: 6,
    title: 'Longest Substring Without Repeating Characters',
    difficulty: 'Medium',
    topic: 'Sliding Window',
    estimatedMinutes: 25,
  },
  {
    id: 'merge-intervals',
    number: 7,
    title: 'Merge Overlapping Intervals',
    difficulty: 'Medium',
    topic: 'Sorting & Intervals',
    estimatedMinutes: 20,
  },
  {
    id: 'minimum-window-substring',
    number: 8,
    title: 'Minimum Window Substring',
    difficulty: 'Hard',
    topic: 'Sliding Window / Map',
    estimatedMinutes: 35,
  },
] as const;

const ENTRY_FUNCTION_NAMES: Record<string, string> = {
  'two-sum': 'twoSum',
  'balanced-brackets': 'isBalanced',
  'valid-anagram': 'isAnagram',
  'lru-cache': 'LRUCache',
  'longest-substring-without-repeating-characters': 'lengthOfLongestSubstring',
  'merge-intervals': 'mergeIntervals',
  'minimum-window-substring': 'minWindow',
};

const REFERENCES: Record<string, string> = {
  'two-sum': `var twoSum = function(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i += 1) {
    const complement = target - nums[i];
    if (seen.has(complement)) {
      return [seen.get(complement), i];
    }
    seen.set(nums[i], i);
  }
  return [];
};`,
  'balanced-brackets': `var isBalanced = function(input) {
  const stack = [];
  const open = '([{';
  const matching = { ')': '(', ']': '[', '}': '{' };
  for (const char of input) {
    if (open.includes(char)) {
      stack.push(char);
    } else if (char === ')' || char === ']' || char === '}') {
      if (stack.pop() !== matching[char]) {
        return false;
      }
    }
  }
  return stack.length === 0;
};`,
  'valid-anagram': `var isAnagram = function(s, t) {
  if (s.length !== t.length) return false;
  const counts = new Map();
  for (const char of s) {
    counts.set(char, (counts.get(char) ?? 0) + 1);
  }
  for (const char of t) {
    const current = counts.get(char);
    if (!current) return false;
    counts.set(char, current - 1);
  }
  return true;
};`,
  'lru-cache': `var LRUCache = function(capacity) {
  this.capacity = capacity;
  this.map = new Map();
};

LRUCache.prototype.get = function(key) {
  if (!this.map.has(key)) return -1;
  const value = this.map.get(key);
  this.map.delete(key);
  this.map.set(key, value);
  return value;
};

LRUCache.prototype.put = function(key, value) {
  if (this.map.has(key)) this.map.delete(key);
  this.map.set(key, value);
  if (this.map.size > this.capacity) {
    const oldest = this.map.keys().next().value;
    this.map.delete(oldest);
  }
};`,
  'debounce-hook': `import { useEffect, useState } from 'react';

var useDebounce = function(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
};`,
  'longest-substring-without-repeating-characters': `var lengthOfLongestSubstring = function(s) {
  const lastSeen = new Map();
  let left = 0;
  let best = 0;
  for (let right = 0; right < s.length; right += 1) {
    const char = s[right];
    if (lastSeen.has(char) && lastSeen.get(char) >= left) {
      left = lastSeen.get(char) + 1;
    }
    lastSeen.set(char, right);
    best = Math.max(best, right - left + 1);
  }
  return best;
};`,
  'merge-intervals': `var mergeIntervals = function(intervals) {
  const sorted = intervals.map((interval) => [...interval]).sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const interval of sorted) {
    const last = merged[merged.length - 1];
    if (last && interval[0] <= last[1]) {
      last[1] = Math.max(last[1], interval[1]);
    } else {
      merged.push([...interval]);
    }
  }
  return merged;
};`,
  'minimum-window-substring': `var minWindow = function(s, t) {
  if (!s || !t || s.length < t.length) return '';
  const need = new Map();
  for (const char of t) {
    need.set(char, (need.get(char) ?? 0) + 1);
  }
  let missing = t.length;
  let left = 0;
  let bestStart = 0;
  let bestLength = Infinity;
  for (let right = 0; right < s.length; right += 1) {
    const char = s[right];
    const remaining = need.get(char) ?? 0;
    if (remaining > 0) missing -= 1;
    need.set(char, remaining - 1);
    while (missing === 0) {
      const length = right - left + 1;
      if (length < bestLength) {
        bestLength = length;
        bestStart = left;
      }
      const leftChar = s[left];
      const leftRemaining = need.get(leftChar) ?? 0;
      need.set(leftChar, leftRemaining + 1);
      if (leftRemaining + 1 > 0) missing += 1;
      left += 1;
    }
  }
  return bestLength === Infinity ? '' : s.slice(bestStart, bestStart + bestLength);
};`,
};

const filtersWith = (overrides: Partial<CodingLedgerFilters>): CodingLedgerFilters => ({
  ...DEFAULT_LEDGER_FILTERS,
  ...overrides,
});

const filteredIds = (
  overrides: Partial<CodingLedgerFilters>,
  solvedIds: string[] = [],
): string[] =>
  filterCodingChallenges(CODING, solvedIds, filtersWith(overrides)).map(
    (challenge) => challenge.id,
  );

describe('coding language registry', () => {
  it('registers the five curated languages with stable metadata', () => {
    expect(CODING_LANGUAGES.map((language) => language.id)).toEqual([
      'javascript',
      'python',
      'java',
      'go',
      'csharp',
    ]);
    expect(CODING_LANGUAGES.map((language) => language.label)).toEqual([
      'JavaScript',
      'Python',
      'Java',
      'Go',
      'C#',
    ]);
    expect(CODING_LANGUAGES.map((language) => language.shortLabel)).toEqual([
      'JS',
      'PY',
      'JAVA',
      'GO',
      'C#',
    ]);
    expect(CODING_LANGUAGES.map((language) => language.fileName)).toEqual([
      'solution.js',
      'solution.py',
      'Solution.java',
      'solution.go',
      'Solution.cs',
    ]);
    expect(CODING_LANGUAGES.map((language) => language.judge0Id)).toEqual([
      63, 71, 62, 60, 51,
    ]);
    expect(new Set(CODING_LANGUAGES.map((language) => language.judge0Id)).size).toBe(5);
    expect(getCodingLanguage('python').label).toBe('Python');
    expect(getCodingLanguage('typescript').id).toBe('javascript');
    expect(getCodingLanguage('cpp').id).toBe('javascript');
    expect(getCodingLanguage(DEFAULT_CODING_LANGUAGE).id).toBe('javascript');
  });
});

describe('curated coding catalog', () => {
  it('exposes eight numbered coding challenges in ledger order with complete metadata', () => {
    expect(CODING).toHaveLength(8);
    expect(CODING.map((challenge) => challenge.id)).toEqual(
      EXPECTED_CATALOG.map((expected) => expected.id),
    );

    EXPECTED_CATALOG.forEach((expected, index) => {
      const challenge = findChallenge(expected.id) as CodingProblemDefinition | undefined;
      expect(challenge).toBeDefined();
      if (!challenge) return;

      expect(challenge.category).toBe('coding');
      expect(challenge.number).toBe(expected.number);
      expect(challenge.number).toBe(index + 1);
      expect(challenge.title).toBe(expected.title);
      expect(challenge.difficulty).toBe(expected.difficulty);
      expect(challenge.topic).toBe(expected.topic);
      expect(challenge.estimatedMinutes).toBe(expected.estimatedMinutes);
      expect(challenge.duration).toBe(`${expected.estimatedMinutes} mins`);
      expect(challenge.xp).toBe(10);
      expect(challenge.xpReward).toBe(10);
      expect(challenge.actionType).toBe('challenge_solved');
      expect(challenge.xp).toBe(XP_RULES.challenge_solved);
      expect(challenge.xpReward).toBe(XP_RULES.challenge_solved);

      expect(challenge.constraints.length).toBeGreaterThanOrEqual(3);
      expect(challenge.constraints.length).toBeLessThanOrEqual(4);
      for (const constraint of challenge.constraints) {
        expect(constraint.trim().length).toBeGreaterThan(0);
      }

      expect(challenge.sampleTestCases.length).toBeGreaterThanOrEqual(2);
      expect(challenge.sampleTestCases.length).toBeLessThanOrEqual(3);
      expect(challenge.hiddenTestCases.length).toBeGreaterThanOrEqual(2);
      expect(challenge.hiddenTestCases.length).toBeLessThanOrEqual(3);
      for (const testCase of [
        ...challenge.sampleTestCases,
        ...challenge.hiddenTestCases,
      ]) {
        expect(testCase.label.trim().length).toBeGreaterThan(0);
        expect(testCase.input.trim().length).toBeGreaterThan(0);
        expect(testCase.expected.trim().length).toBeGreaterThan(0);
      }

      expect(challenge.mentorHint.trim().length).toBeGreaterThan(0);
      expect(challenge.hint.trim().length).toBeGreaterThan(0);
      expect(challenge.starterCode.trim().length).toBeGreaterThan(0);

      const starterLanguages = Object.keys(challenge.starterCodeByLanguage).sort();
      expect(starterLanguages).toEqual(
        CODING_LANGUAGES.map((language) => language.id).sort(),
      );
      for (const language of CODING_LANGUAGES) {
        expect(
          challenge.starterCodeByLanguage[language.id].trim().length,
          `${expected.id} ${language.id} starter should not be empty`,
        ).toBeGreaterThan(0);
      }
      expect(
        challenge.starterCodeByLanguage[challenge.language as CodingLanguageId],
      ).toBe(challenge.starterCode);

      if (expected.id === 'debounce-hook') {
        expect(challenge.executionMode).toBe('static');
        expect(challenge.entryFunctionName).toBeUndefined();
        expect(challenge.jsTestSpecs).toBeUndefined();
      } else {
        expect(challenge.executionMode).toBe('run');
        expect(challenge.entryFunctionName).toBe(ENTRY_FUNCTION_NAMES[expected.id]);
        expect(challenge.jsTestSpecs).toBeDefined();
        expect(challenge.hiddenJsTestSpecs).toBeDefined();
        expect(challenge.jsTestSpecs?.length).toBe(challenge.sampleTestCases.length);
        expect(challenge.hiddenJsTestSpecs?.length).toBe(challenge.hiddenTestCases.length);
        for (const spec of [
          ...(challenge.jsTestSpecs ?? []),
          ...(challenge.hiddenJsTestSpecs ?? []),
        ]) {
          expect(spec.label.trim().length).toBeGreaterThan(0);
          expect(Array.isArray(spec.args)).toBe(true);
          expect(spec.expected).toBeDefined();
        }
      }
    });
  });

  it('spreads the eight challenges across difficulty tiers and topics', () => {
    const byDifficulty = (difficulty: 'Easy' | 'Medium' | 'Hard') =>
      CODING.filter((challenge) => challenge.difficulty === difficulty).map(
        (challenge) => challenge.id,
      );

    expect(byDifficulty('Easy')).toEqual([
      'two-sum',
      'balanced-brackets',
      'valid-anagram',
      'debounce-hook',
    ]);
    expect(byDifficulty('Medium')).toEqual([
      'lru-cache',
      'longest-substring-without-repeating-characters',
      'merge-intervals',
    ]);
    expect(byDifficulty('Hard')).toEqual(['minimum-window-substring']);
    expect(new Set(CODING.map((challenge) => challenge.topic)).size).toBe(8);
  });

  it('accepts reference solutions, rejects starters, and awards 10 XP once for all eight challenges', async () => {
    for (const expected of EXPECTED_CATALOG) {
      const challenge = findChallenge(expected.id);
      expect(challenge, `missing reference challenge ${expected.id}`).toBeDefined();
      if (!challenge) continue;

      const reference = REFERENCES[expected.id];
      expect(reference, `missing reference for ${expected.id}`).toBeDefined();

      const evaluation = evaluateCodingChallenge(challenge, reference);
      expect(evaluation.checks.length).toBeGreaterThan(0);
      expect(
        evaluation.checks.filter((check) => !check.passed),
        `${expected.id} reference failed checks`,
      ).toEqual([]);
      expect(evaluation.passed).toBe(true);

      const starterEvaluation = evaluateCodingChallenge(challenge, challenge.starterCode);
      expect(starterEvaluation.passed).toBe(false);
      expect(starterEvaluation.checks.some((check) => !check.passed)).toBe(true);

      const repository = createRepository();
      const outcome = await repository.submitChallenge({
        challengeId: expected.id,
        code: reference,
      });
      expect(outcome.passed).toBe(true);
      expect(outcome.xpAwarded).toBe(XP_RULES.challenge_solved);
      expect(outcome.alreadyClaimed).toBe(false);
      expect(outcome.snapshot.rewardReceipts).toHaveLength(1);
      expect(outcome.snapshot.rewardReceipts[0]).toMatchObject({
        actionType: 'challenge_solved',
        referenceId: expected.id,
        points: XP_RULES.challenge_solved,
      });
      expect(outcome.snapshot.totalXp).toBe(XP_RULES.challenge_solved);
    }
  });
});

describe('coding ledger filter and selection helpers', () => {
  it('formats problem numbers with a trailing period', () => {
    expect(formatProblemNumber(1)).toBe('1.');
    expect(formatProblemNumber(8)).toBe('8.');
    expect(formatProblemNumber(12)).toBe('12.');
  });

  it('computes header stats from the catalog and solved ids', () => {
    expect(computeLedgerStats(CODING, [])).toEqual({
      total: 8,
      solved: 0,
      percent: 0,
      easy: { solved: 0, total: 4 },
      medium: { solved: 0, total: 3 },
      hard: { solved: 0, total: 1 },
      earnedXp: 0,
      totalXp: 80,
    });

    const partial = computeLedgerStats(CODING, [
      'two-sum',
      'lru-cache',
      'minimum-window-substring',
      'not-a-real-challenge',
    ]);
    expect(partial.solved).toBe(3);
    expect(partial.percent).toBe(38);
    expect(partial.easy).toEqual({ solved: 1, total: 4 });
    expect(partial.medium).toEqual({ solved: 1, total: 3 });
    expect(partial.hard).toEqual({ solved: 1, total: 1 });
    expect(partial.earnedXp).toBe(30);
    expect(partial.totalXp).toBe(80);
  });

  it('filters by problem number, title, tag, difficulty, status, and topic', () => {
    expect(filteredIds({ search: '#03' })).toEqual(['valid-anagram']);
    expect(filteredIds({ search: '03' })).toEqual(['valid-anagram']);
    expect(filteredIds({ search: '  LRU  ' })).toEqual(['lru-cache']);
    expect(filteredIds({ search: 'two sum' })).toEqual(['two-sum']);
    expect(filteredIds({ search: 'React Hooks' })).toEqual(['debounce-hook']);
    expect(filteredIds({ search: 'sliding window' })).toEqual([
      'longest-substring-without-repeating-characters',
      'minimum-window-substring',
    ]);

    expect(filteredIds({ difficulty: 'Easy' })).toEqual([
      'two-sum',
      'balanced-brackets',
      'valid-anagram',
      'debounce-hook',
    ]);
    expect(filteredIds({ difficulty: 'Medium' })).toEqual([
      'lru-cache',
      'longest-substring-without-repeating-characters',
      'merge-intervals',
    ]);
    expect(filteredIds({ difficulty: 'Hard' })).toEqual(['minimum-window-substring']);

    expect(filteredIds({ status: 'Solved' }, ['two-sum', 'merge-intervals'])).toEqual([
      'two-sum',
      'merge-intervals',
    ]);
    expect(filteredIds({ status: 'Unsolved' }, ['two-sum', 'merge-intervals'])).toHaveLength(6);
    expect(filteredIds({ status: 'Unsolved' }, ['two-sum'])).not.toContain('two-sum');

    expect(filteredIds({ topic: 'Sliding Window' })).toEqual([
      'longest-substring-without-repeating-characters',
    ]);
    expect(filteredIds({ topic: 'Sliding Window / Map' })).toEqual([
      'minimum-window-substring',
    ]);
    expect(filteredIds({ topic: ALL_TOPICS })).toHaveLength(8);

    expect(
      filteredIds({ search: 'window', difficulty: 'Medium', status: 'Unsolved' }),
    ).toEqual(['longest-substring-without-repeating-characters']);
    expect(filteredIds({ search: 'no-such-problem' })).toEqual([]);
  });

  it('quick-picks a random unsolved challenge and returns null when all are solved', () => {
    expect(pickUnsolvedChallenge(CODING, [], () => 0)?.id).toBe('two-sum');
    expect(pickUnsolvedChallenge(CODING, ['two-sum'], () => 0)?.id).toBe(
      'balanced-brackets',
    );
    expect(pickUnsolvedChallenge(CODING, [], () => 0.9999)?.id).toBe(
      'minimum-window-substring',
    );
    expect(pickUnsolvedChallenge(CODING, CODING.map((challenge) => challenge.id), () => 0)).toBeNull();
  });
});

describe('CodingStudioLedger presentation', () => {
  it('renders the compact header, stats strip, filter bar, and six-column table', () => {
    const markup = renderToStaticMarkup(
      React.createElement(CodingStudioLedger, {
        challenges: CODING,
        solvedIds: [],
        onOpenChallenge: noop,
      }),
    );

    expect(markup).toContain('data-coding-ledger="true"');
    expect(markup).toContain('Coding Challenges');
    expect(markup).not.toContain('Coding Challenge · Problemset');
    expect(markup).not.toContain('Curated algorithmic');
    expect(markup).toContain('Solved: 0 / 8 (0%)');
    expect(markup).toContain('Easy: 0/4');
    expect(markup).toContain('Medium: 0/3');
    expect(markup).toContain('Hard: 0/1');
    expect(markup).toContain('Total XP: 0 / 80');
    expect(markup).toContain('tabular-nums');

    expect(markup).toContain('Focus Mode');
    expect(markup).toContain('Alt+F');
    expect(markup).toContain('aria-keyshortcuts="Alt+F"');
    expect(markup).not.toContain('<kbd');
    expect(markup).toContain('Quick Pick Unsolved');
    expect(markup).not.toContain('disabled=""');

    expect(markup).toContain(
      'placeholder="Search by problem #, title, or tag..."',
    );
    expect(markup).toContain('aria-label="Filter by difficulty"');
    expect(markup).toContain('aria-label="Filter by status"');
    expect(markup).toContain('aria-label="Filter by topic"');
    expect(markup).toContain('>All</button>');
    expect(markup).toContain('>Easy</button>');
    expect(markup).toContain('>Medium</button>');
    expect(markup).toContain('>Hard</button>');
    expect(markup).toContain('>Solved</button>');
    expect(markup).toContain('>Unsolved</button>');
    expect(markup).toMatch(
      /<option value="All Topics"[^>]*>All Topics<\/option>/,
    );

    expect(markup).toContain('hidden md:block');
    expect(markup).toContain('md:hidden');
    expect(markup).toContain('hover:bg-slate-50/80');
    expect(markup).not.toContain('<thead');
    expect(markup).not.toContain('>Status</th>');
    expect(markup).not.toContain('># &amp; Title</th>');
    expect(markup).not.toContain('>Topic</th>');

    for (const expected of EXPECTED_CATALOG) {
      expect(markup).toContain(
        `${formatProblemNumber(expected.number)} ${expected.title}`,
      );
      expect(markup).toContain(`data-challenge-id="${expected.id}"`);
    }
    expect(markup).toContain('1. Two Sum');
    expect(markup).toContain('8. Minimum Window Substring');
    expect((markup.match(/\+10 XP/g) ?? []).length).toBeGreaterThanOrEqual(8);
    expect(markup).not.toContain('+50 XP');
    expect(markup).toContain('Solve');
    expect(markup).not.toContain('Review');
    expect(markup).toContain('aria-label="Unsolved"');
    expect(markup).not.toContain('aria-label="Solved"');

    expect(markup).toContain('bg-emerald-50 text-emerald-700');
    expect(markup).toContain('bg-amber-50 text-amber-700');
    expect(markup).toContain('bg-rose-50 text-rose-700');
    expect(markup).toContain('dp-pill-xp');
    expect(markup).toContain('dp-card');
    expect(markup).toContain('bg-[#111317]');
    expect(markup).not.toContain('Local preview data.');
    expect(markup).not.toContain('Reset filters');
  });

  it('renders solved progress, review actions, and disables Quick Pick when all are solved', () => {
    const partial = renderToStaticMarkup(
      React.createElement(CodingStudioLedger, {
        challenges: CODING,
        solvedIds: ['two-sum'],
        onOpenChallenge: noop,
      }),
    );
    expect(partial).toContain('Solved: 1 / 8 (13%)');
    expect(partial).toContain('Easy: 1/4');
    expect(partial).toContain('Total XP: 10 / 80');
    expect(partial).toContain('Review');
    expect(partial).toContain('aria-label="Solved"');
    expect(partial).toContain('data-solved="true"');

    const allSolved = renderToStaticMarkup(
      React.createElement(CodingStudioLedger, {
        challenges: CODING,
        solvedIds: CODING.map((challenge) => challenge.id),
        onOpenChallenge: noop,
      }),
    );
    expect(allSolved).toContain('Solved: 8 / 8 (100%)');
    expect(allSolved).toContain('Easy: 4/4');
    expect(allSolved).toContain('Medium: 3/3');
    expect(allSolved).toContain('Hard: 1/1');
    expect(allSolved).toContain('Total XP: 80 / 80');
    expect(allSolved).toContain('Review');
    expect((allSolved.match(/disabled=""/g) ?? []).length).toBe(1);
    expect(allSolved).toMatch(
      /<button[^>]*disabled=""[^>]*>(?:(?!<\/button>)[\s\S])*?Quick Pick Unsolved/,
    );
  });

  it('renders filtered results and the empty state with Reset filters', () => {
    const hardOnly = renderToStaticMarkup(
      React.createElement(CodingStudioLedger, {
        challenges: CODING,
        solvedIds: [],
        onOpenChallenge: noop,
        initialFilters: { difficulty: 'Hard' },
      }),
    );
    expect(hardOnly).toContain('data-challenge-id="minimum-window-substring"');
    expect(hardOnly).not.toContain('data-challenge-id="two-sum"');
    expect(hardOnly).not.toContain('Reset filters');

    const empty = renderToStaticMarkup(
      React.createElement(CodingStudioLedger, {
        challenges: CODING,
        solvedIds: [],
        onOpenChallenge: noop,
        initialFilters: { search: 'no-such-problem' },
      }),
    );
    expect(empty).toContain('No challenges match these filters');
    expect(empty).toContain('Reset filters');
    expect(empty).not.toContain('data-challenge-id=');
    expect(empty).toContain('Coding Challenges');
  });
});

describe('Coding Studio wiring and motion safeguards', () => {
  it('renders the ledger from CodingArena without the blue preview banner', () => {
    expect(codingArenaSource).toContain('<CodingStudioLedger');
    expect(codingArenaSource).toContain('challenges={CODING_CHALLENGES}');
    expect(codingArenaSource).toContain('onOpenChallenge={onOpenChallenge}');
    expect(codingArenaSource).not.toContain('LocalPreviewNotice');
    expect(codingArenaSource).not.toContain('ChallengeCatalogCard');
    expect(codingArenaSource).not.toContain('Local preview data.');
  });

  it('wires row clicks, action clicks, Quick Pick, and Alt+F focus mode', () => {
    expect(codingStudioLedgerSource).toContain('onClick={() => onOpenChallenge(challenge.id)}');
    expect(codingStudioLedgerSource).toContain('pickUnsolvedChallenge(challenges, solvedIds)');
    expect(codingStudioLedgerSource).toContain('if (pick) onOpenChallenge(pick.id)');
    expect(codingStudioLedgerSource).toContain('event.altKey');
    expect(codingStudioLedgerSource).toContain("event.key.toLowerCase() === 'f'");
    expect(codingStudioLedgerSource).toContain('disabled={allSolved}');
    expect(codingStudioLedgerSource).not.toContain('gradient');
    expect(codingStudioLedgerSource).not.toContain('purple-');
    expect(codingStudioLedgerSource).not.toContain('indigo-');

    const rowClicks = codingStudioLedgerSource.match(
      /onClick=\{\(\) => onOpenChallenge\(challenge\.id\)\}/g,
    );
    expect((rowClicks ?? []).length).toBeGreaterThanOrEqual(2);
    expect(codingStudioLedgerSource).toContain('onOpenChallenge(challenge.id);');
  });

  it('keeps the arrow micro-shift disabled for reduced-motion users', async () => {
    const fsSpecifier = 'node:fs';
    const fs = (await import(/* @vite-ignore */ fsSpecifier)) as {
      readFileSync: (path: URL, encoding: string) => string;
    };
    const arenaUiCss = fs.readFileSync(
      new URL('../styles/arena-ui.css', import.meta.url),
      'utf8',
    );
    const arrowCssStart = arenaUiCss.indexOf('.coding-ledger-arrow');
    expect(arrowCssStart).toBeGreaterThan(-1);
    const arrowCss = arenaUiCss.slice(arrowCssStart);
    expect(arrowCss).toContain('.coding-ledger-row:hover .coding-ledger-arrow');
    expect(arrowCss).toContain('.coding-ledger-card:hover .coding-ledger-arrow');
    expect(arrowCss).toContain('@media (prefers-reduced-motion: reduce)');
    expect(arrowCss).toContain('transform: none;');
  });
});
