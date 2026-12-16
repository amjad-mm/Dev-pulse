import type {
  ArenaChallengeCatalogEntry,
  CodingChallengeDefinition,
} from '../../types/arena';

const codingChallenges: CodingChallengeDefinition[] = [
  {
    id: 'lru-cache',
    title: 'LRU Cache with O(1) Operations',
    category: 'coding',
    difficulty: 'Medium',
    xp: 50,
    actionType: 'challenge_solved',
    duration: '25 mins',
    language: 'javascript',
    description:
      'Implement a Least Recently Used cache where get and put both stay O(1) on average.',
    promptDetails:
      'Complete the LRUCache class. get(key) returns -1 when the key is missing. put(key, value) evicts the least recently used entry when capacity is exceeded. Move a key to the most-recently-used position whenever it is read or written.',
    starterCode: `class LRUCache {
  constructor(capacity) {
    this.capacity = capacity;
    this.map = new Map();
  }

  get(key) {
    // TODO
  }

  put(key, value) {
    // TODO
  }
}`,
    hint: 'JavaScript Map preserves insertion order. Delete and re-insert on access to mark a key as recently used.',
    testCases: [
      {
        label: 'Capacity eviction',
        input: 'capacity=2, put(1,1), put(2,2), get(1), put(3,3)',
        expected: 'get(2) === -1',
      },
      {
        label: 'Update existing key',
        input: 'put(1,10), put(1,20), get(1)',
        expected: '20',
      },
    ],
    aliases: ['ch-lru'],
  },
  {
    id: 'debounce-hook',
    title: 'Debounce Hook',
    category: 'coding',
    difficulty: 'Easy',
    xp: 50,
    actionType: 'challenge_solved',
    duration: '15 mins',
    language: 'typescript',
    description:
      'Build a reusable React hook that delays a rapidly changing value until typing settles.',
    promptDetails:
      'Implement useDebounce<T>(value, delay) so the returned value only updates after `delay` milliseconds without a change. Cancel the pending timer when the value changes and when the component unmounts.',
    starterCode: `import { useEffect, useState } from 'react';

export function useDebounce<T>(value: T, delay = 300): T {
  // TODO: hold a debounced copy of value.
  return value;
}`,
    hint: 'Keep the latest value in state, start a timer inside useEffect, and clear it in the cleanup function.',
    testCases: [
      {
        label: 'Delayed update',
        input: 'useDebounce(value, 300) with rapid changes',
        expected: 'Only the final value is returned after 300ms',
      },
      {
        label: 'Cleanup',
        input: 'Component unmounts before the delay elapses',
        expected: 'Pending timer is cleared',
      },
    ],
  },
  {
    id: 'balanced-brackets',
    title: 'Balanced Bracket Checker',
    category: 'coding',
    difficulty: 'Easy',
    xp: 50,
    actionType: 'challenge_solved',
    duration: '15 mins',
    language: 'typescript',
    description:
      'Check whether every bracket in a string closes in the correct order.',
    promptDetails:
      "Implement isBalanced(input: string): boolean. Consider only the bracket characters (), [], and {}. Return true when every opener has a matching closer in the right order, and false when a closer is unmatched or brackets are crossed. Ignore all other characters. Examples: isBalanced('([{}])') is true, isBalanced('([)]') is false, and isBalanced('a(b[c]{d})e') is true. Empty strings and text without brackets return true. Constraints: input length is up to 100,000 characters; aim for O(n) time using a stack. Edge cases: empty input, unmatched opener, unmatched closer, and mismatched bracket types.",
    starterCode: `export function isBalanced(input: string): boolean {
  // TODO: use a stack to match each closing bracket with its opener.
  return false;
}`,
    hint: 'Push opening brackets onto an array stack. When you see a closing bracket, pop the top and confirm it is the matching opener. At the end the stack must be empty.',
    testCases: [
      {
        label: 'Nested balanced brackets',
        input: "isBalanced('([{}])')",
        expected: 'true',
      },
      {
        label: 'Crossed brackets',
        input: "isBalanced('([)]')",
        expected: 'false',
      },
      {
        label: 'Balanced brackets inside text',
        input: "isBalanced('a(b[c]{d})e')",
        expected: 'true',
      },
      {
        label: 'Empty and unmatched input',
        input: "isBalanced('') and isBalanced('(')",
        expected: 'true and false',
      },
    ],
  },
  {
    id: 'merge-intervals',
    title: 'Merge Overlapping Intervals',
    category: 'coding',
    difficulty: 'Medium',
    xp: 50,
    actionType: 'challenge_solved',
    duration: '20 mins',
    language: 'javascript',
    description:
      'Merge overlapping or touching intervals into one sorted list.',
    promptDetails:
      'Implement mergeIntervals(intervals) where each interval is [start, end] with start <= end. Merge any intervals that overlap or touch: [1, 3] and [3, 5] become [1, 5]. Return the merged intervals sorted by start ascending without modifying the input array. Examples: mergeIntervals([[1,3],[2,6],[8,10],[15,18]]) returns [[1,6],[8,10],[15,18]]; mergeIntervals([[1,4],[4,5]]) returns [[1,5]]; mergeIntervals([]) returns []. Constraints: 0 to 10,000 intervals; handle unsorted input, nested intervals, duplicate intervals, and intervals that only touch. Do not mutate the original intervals array or its inner interval arrays.',
    starterCode: `function mergeIntervals(intervals) {
  // TODO: sort a copy of the intervals by start, then merge overlapping ranges.
  return intervals;
}`,
    hint: 'Sort a copy of the intervals by start. Walk through it while tracking the last merged interval; extend its end when the next start is less than or equal to that end.',
    testCases: [
      {
        label: 'Classic overlapping intervals',
        input: 'mergeIntervals([[1,3],[2,6],[8,10],[15,18]])',
        expected: '[[1,6],[8,10],[15,18]]',
      },
      {
        label: 'Touching intervals',
        input: 'mergeIntervals([[1,4],[4,5]])',
        expected: '[[1,5]]',
      },
      {
        label: 'Unsorted with contained interval',
        input: 'mergeIntervals([[5,8],[1,10],[2,3]])',
        expected: '[[1,10]]',
      },
      {
        label: 'Empty input',
        input: 'mergeIntervals([])',
        expected: '[]',
      },
      {
        label: 'Input is not mutated',
        input: 'const input = [[2,3],[1,2]]; mergeIntervals(input); input',
        expected: '[[2,3],[1,2]]',
      },
    ],
  },
];

const reasoningChallenges: CodingChallengeDefinition[] = [
  {
    id: 'logic-scheduling',
    title: 'Release Window Ordering',
    category: 'logic',
    difficulty: 'Easy',
    xp: 35,
    actionType: 'reasoning_solved',
    duration: '5 mins',
    language: 'reasoning',
    description: 'Pick the deployment order that satisfies every dependency.',
    promptDetails:
      'Four services must ship. A must ship before B. C must ship after B. D must ship before A. Which order is valid?',
    starterCode: 'Choose one option and explain the constraint that rules out the others.',
    hint: 'Write the chain D → A → B → C.',
    testCases: [],
    options: [
      { id: 'a', label: 'A, B, C, D' },
      { id: 'b', label: 'D, A, B, C' },
      { id: 'c', label: 'B, A, D, C' },
      { id: 'd', label: 'D, B, A, C' },
    ],
    aliases: ['ch-logic'],
  },
  {
    id: 'logic-race-condition',
    title: 'Late Response Wins',
    category: 'logic',
    difficulty: 'Medium',
    xp: 35,
    actionType: 'reasoning_solved',
    duration: '5 mins',
    language: 'reasoning',
    description: 'Identify the most likely cause of an out-of-order search result.',
    promptDetails:
      'A search box fires a request on every keystroke. Sometimes the result for "java" appears after the result for "javascript". What is the root cause?',
    starterCode: 'Choose one option and justify it.',
    hint: 'Earlier requests can resolve later than newer ones.',
    testCases: [],
    options: [
      { id: 'a', label: 'The browser cache always returns results out of order.' },
      { id: 'b', label: 'Concurrent requests can resolve in a different order than they were sent.' },
      { id: 'c', label: 'The database returns rows in random order.' },
      { id: 'd', label: 'JSON parsing is asynchronous and unpredictable.' },
    ],
  },
  {
    id: 'logic-complexity',
    title: 'Hidden Binary Search',
    category: 'logic',
    difficulty: 'Easy',
    xp: 35,
    actionType: 'reasoning_solved',
    duration: '5 mins',
    language: 'reasoning',
    description: 'Reason about the complexity of a loop that halves its input.',
    promptDetails:
      'A function halves n on every iteration and stops when n reaches 1. What is its time complexity?',
    starterCode: 'Choose one option and explain the number of iterations.',
    hint: 'Halving repeatedly is logarithmic.',
    testCases: [],
    options: [
      { id: 'a', label: 'O(n)' },
      { id: 'b', label: 'O(n log n)' },
      { id: 'c', label: 'O(log n)' },
      { id: 'd', label: 'O(1)' },
    ],
  },
  {
    id: 'logic-sql-null',
    title: 'Missing Comparison',
    category: 'logic',
    difficulty: 'Medium',
    xp: 35,
    actionType: 'reasoning_solved',
    duration: '5 mins',
    language: 'reasoning',
    description: 'Explain why a WHERE filter silently drops rows.',
    promptDetails:
      'A table has rows where score is NULL. The query `WHERE score <> 10` returns fewer rows than expected. Why?',
    starterCode: 'Choose one option and explain NULL comparison semantics.',
    hint: 'SQL comparisons with NULL evaluate to unknown, not true.',
    testCases: [],
    options: [
      { id: 'a', label: 'NULL is treated as 10.' },
      { id: 'b', label: 'NULL <> 10 evaluates to unknown, so those rows are filtered out.' },
      { id: 'c', label: 'The database skips NULL columns during query planning.' },
      { id: 'd', label: 'score <> 10 only works on indexed columns.' },
    ],
  },
  {
    id: 'logic-idempotency',
    title: 'Safe Retry',
    category: 'logic',
    difficulty: 'Medium',
    xp: 35,
    actionType: 'reasoning_solved',
    duration: '5 mins',
    language: 'reasoning',
    description: 'Choose the endpoint that is safe to retry blindly.',
    promptDetails:
      'A client times out and retries automatically. Which HTTP method is idempotent by design for updating a resource?',
    starterCode: 'Choose one option and explain why the retry is safe.',
    hint: 'PUT replaces a resource at a known URL.',
    testCases: [],
    options: [
      { id: 'a', label: 'POST' },
      { id: 'b', label: 'PATCH with a relative delta' },
      { id: 'c', label: 'PUT with the full resource body' },
      { id: 'd', label: 'CONNECT' },
    ],
  },
  {
    id: 'logic-number-sequence',
    title: 'Growing Gaps Sequence',
    category: 'logic',
    difficulty: 'Easy',
    xp: 35,
    actionType: 'reasoning_solved',
    duration: '5 mins',
    language: 'reasoning',
    description: 'Find the next number in a sequence whose gaps grow predictably.',
    promptDetails:
      'Study the sequence 2, 6, 12, 20, 30, ?. The pattern continues consistently. Which number comes next?',
    starterCode: 'Choose one option and explain how the gaps between terms change.',
    hint: 'Look at the differences between consecutive terms: 4, 6, 8, 10, ...',
    testCases: [],
    options: [
      { id: 'a', label: '36' },
      { id: 'b', label: '40' },
      { id: 'c', label: '42' },
      { id: 'd', label: '44' },
    ],
  },
  {
    id: 'logic-race-order',
    title: 'Four-Place Finish Order',
    category: 'logic',
    difficulty: 'Medium',
    xp: 35,
    actionType: 'reasoning_solved',
    duration: '5 mins',
    language: 'reasoning',
    description: 'Deduce the only ranking that satisfies every clue.',
    promptDetails:
      'Four teammates—Maya, Noah, Priya, and Sam—each finished in a different place from first to fourth. Noah finished ahead of Priya. Maya finished exactly one place behind Sam. Sam did not finish first. Priya finished last. Which finishing order from first to fourth is correct?',
    starterCode: 'Choose one option and explain how the clues fix each position.',
    hint: 'Start with Priya in fourth, then test the only remaining placement for Sam and Maya.',
    testCases: [],
    options: [
      { id: 'a', label: 'Sam, Noah, Maya, Priya' },
      { id: 'b', label: 'Noah, Sam, Maya, Priya' },
      { id: 'c', label: 'Noah, Maya, Sam, Priya' },
      { id: 'd', label: 'Noah, Sam, Priya, Maya' },
    ],
  },
  {
    id: 'logic-survey-overlap',
    title: 'Two-Sport Survey Overlap',
    category: 'logic',
    difficulty: 'Medium',
    xp: 35,
    actionType: 'reasoning_solved',
    duration: '5 mins',
    language: 'reasoning',
    description: 'Use set overlap reasoning to find how many students play both sports.',
    promptDetails:
      'In a class of 40 students, 25 play football, 18 play basketball, and 7 play neither sport. Every student not in the neither group plays at least one of the two sports. How many students play both football and basketball?',
    starterCode: 'Choose one option and explain the set calculation.',
    hint: 'Students who play at least one sport total 40 - 7 = 33. Compare that with 25 + 18.',
    testCases: [],
    options: [
      { id: 'a', label: '7' },
      { id: 'b', label: '8' },
      { id: 'c', label: '10' },
      { id: 'd', label: '15' },
    ],
  },
];

export const CHALLENGE_CATALOG: ArenaChallengeCatalogEntry[] = [
  ...codingChallenges,
  ...reasoningChallenges,
];

export function findChallenge(id: string): ArenaChallengeCatalogEntry | undefined {
  return CHALLENGE_CATALOG.find(
    (challenge) => challenge.id === id || challenge.aliases?.includes(id),
  );
}

export function resolveChallengeId(id: string): string {
  return findChallenge(id)?.id ?? id;
}

export function challengesByCategory(category: ArenaChallengeCatalogEntry['category']) {
  return CHALLENGE_CATALOG.filter((challenge) => challenge.category === category);
}

export const LEGACY_CHALLENGE_ALIASES: Record<string, string> = {
  'ch-lru': 'lru-cache',
  'ch-logic': 'logic-scheduling',
};

