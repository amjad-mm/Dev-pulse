import type { CodingProblemDefinition } from '../../types/arena';

/**
 * Curated Coding Studio ledger (#01–#08).
 *
 * The four legacy challenges keep their original ids, titles, descriptions,
 * static-check starter code, and XP integration so existing receipts and deep
 * links remain valid. Every challenge carries the metadata needed by the
 * list view plus five-language starters for the Step 2 workspace.
 *
 * For the class-based `lru-cache` problem, a JS test spec's `args` is
 * `[capacity, operations]` where each operation is `['put', key, value]` or
 * `['get', key]`, and `expected` lists the outputs of every `get` call.
 */
export const codingChallenges: CodingProblemDefinition[] = [
  {
    id: 'two-sum',
    number: 1,
    title: 'Two Sum',
    category: 'coding',
    difficulty: 'Easy',
    topic: 'Arrays & Hashing',
    xp: 50,
    xpReward: 50,
    actionType: 'challenge_solved',
    duration: '15 mins',
    estimatedMinutes: 15,
    language: 'javascript',
    executionMode: 'run',
    description: 'Return the indices of two numbers that add up to a target value.',
    promptDetails:
      'Given an array of integers nums and an integer target, return the indices of the two numbers that add up to target. Each input has exactly one solution, and you may not use the same element twice. Return the pair as [i, j] with i < j. Examples: twoSum([2,7,11,15], 9) returns [0,1]; twoSum([3,2,4], 6) returns [1,2]. Constraints: 2 <= nums.length <= 10^4; -10^9 <= nums[i], target <= 10^9; exactly one valid answer exists and the same index cannot be reused. Aim for O(n) time with a hash map.',
    starterCode: `function twoSum(nums, target) {
  // TODO: scan once while storing each value's index in a Map.
  return [];
}`,
    starterCodeByLanguage: {
      javascript: `function twoSum(nums, target) {
  // TODO: scan once while storing each value's index in a Map.
  return [];
}`,
      typescript: `function twoSum(nums: number[], target: number): number[] {
  // TODO: scan once while storing each value's index in a Map.
  return [];
}`,
      python: `class Solution:
    def twoSum(self, nums: list[int], target: int) -> list[int]:
        # TODO: scan once while storing each value's index in a dict.
        return []`,
      java: `class Solution {
    public int[] twoSum(int[] nums, int target) {
        // TODO: scan once while storing each value's index in a HashMap.
        return new int[] {};
    }
}`,
      cpp: `class Solution {
public:
    vector<int> twoSum(vector<int>& nums, int target) {
        // TODO: scan once while storing each value's index in an unordered_map.
        return {};
    }
};`,
    },
    constraints: [
      '2 <= nums.length <= 10^4',
      '-10^9 <= nums[i], target <= 10^9',
      'Exactly one valid solution exists; the same index cannot be used twice.',
      'Aim for O(n) time with a single-pass hash map.',
    ],
    hint: 'Store each number and its index as you scan. For each value, check whether target - value is already in the Map before inserting the current value.',
    mentorHint:
      'Store each number and its index as you scan. For each value, check whether target - value is already in the Map before inserting the current value.',
    testCases: [
      {
        label: 'Basic pair',
        input: 'twoSum([2,7,11,15], 9)',
        expected: '[0,1]',
        explanation: '2 + 7 = 9, and indices 0 and 1 form the first matching pair.',
      },
      {
        label: 'Pair in the middle',
        input: 'twoSum([3,2,4], 6)',
        expected: '[1,2]',
      },
      {
        label: 'Repeated values',
        input: 'twoSum([3,3], 6)',
        expected: '[0,1]',
      },
    ],
    sampleTestCases: [
      {
        label: 'Basic pair',
        input: 'twoSum([2,7,11,15], 9)',
        expected: '[0,1]',
        explanation: '2 + 7 = 9, and indices 0 and 1 form the first matching pair.',
      },
      {
        label: 'Pair in the middle',
        input: 'twoSum([3,2,4], 6)',
        expected: '[1,2]',
      },
      {
        label: 'Repeated values',
        input: 'twoSum([3,3], 6)',
        expected: '[0,1]',
      },
    ],
    hiddenTestCases: [
      {
        label: 'Negative numbers',
        input: 'twoSum([-3,4,3,90], 0)',
        expected: '[0,2]',
      },
      {
        label: 'Two element array',
        input: 'twoSum([1,2], 3)',
        expected: '[0,1]',
      },
      {
        label: 'Large values',
        input: 'twoSum([1000000000,-1000000000], 0)',
        expected: '[0,1]',
      },
    ],
    entryFunctionName: 'twoSum',
    jsTestSpecs: [
      {
        label: 'Basic pair',
        args: [[2, 7, 11, 15], 9],
        expected: [0, 1],
      },
      {
        label: 'Pair in the middle',
        args: [[3, 2, 4], 6],
        expected: [1, 2],
      },
      {
        label: 'Repeated values',
        args: [[3, 3], 6],
        expected: [0, 1],
      },
    ],
    hiddenJsTestSpecs: [
      {
        label: 'Negative numbers',
        args: [[-3, 4, 3, 90], 0],
        expected: [0, 2],
      },
      {
        label: 'Two element array',
        args: [[1, 2], 3],
        expected: [0, 1],
      },
      {
        label: 'Large values',
        args: [[1000000000, -1000000000], 0],
        expected: [0, 1],
      },
    ],
  },
  {
    id: 'balanced-brackets',
    number: 2,
    title: 'Balanced Bracket Checker',
    category: 'coding',
    difficulty: 'Easy',
    topic: 'Stacks',
    xp: 50,
    xpReward: 50,
    actionType: 'challenge_solved',
    duration: '15 mins',
    estimatedMinutes: 15,
    language: 'typescript',
    executionMode: 'run',
    description: 'Check whether every bracket in a string closes in the correct order.',
    promptDetails:
      "Implement isBalanced(input: string): boolean. Consider only the bracket characters (), [], and {}. Return true when every opener has a matching closer in the right order, and false when a closer is unmatched or brackets are crossed. Ignore all other characters. Examples: isBalanced('([{}])') is true, isBalanced('([)]') is false, and isBalanced('a(b[c]{d})e') is true. Empty strings and text without brackets return true. Constraints: input length is up to 100,000 characters; aim for O(n) time using a stack. Edge cases: empty input, unmatched opener, unmatched closer, and mismatched bracket types.",
    starterCode: `export function isBalanced(input: string): boolean {
  // TODO: use a stack to match each closing bracket with its opener.
  return false;
}`,
    starterCodeByLanguage: {
      javascript: `export function isBalanced(input) {
  // TODO: use a stack to match each closing bracket with its opener.
  return false;
}`,
      typescript: `export function isBalanced(input: string): boolean {
  // TODO: use a stack to match each closing bracket with its opener.
  return false;
}`,
      python: `class Solution:
    def isBalanced(self, input: str) -> bool:
        # TODO: use a stack to match each closing bracket with its opener.
        return False`,
      java: `class Solution {
    public boolean isBalanced(String input) {
        // TODO: use a stack to match each closing bracket with its opener.
        return false;
    }
}`,
      cpp: `class Solution {
public:
    bool isBalanced(string input) {
        // TODO: use a stack to match each closing bracket with its opener.
        return false;
    }
};`,
    },
    constraints: [
      '0 <= input.length <= 100,000',
      'Only (), [], and {} are treated as bracket characters.',
      'Every closer must match the most recent unmatched opener.',
      'Aim for O(n) time with a stack.',
    ],
    hint: 'Push opening brackets onto an array stack. When you see a closing bracket, pop the top and confirm it is the matching opener. At the end the stack must be empty.',
    mentorHint:
      'Push opening brackets onto an array stack. When you see a closing bracket, pop the top and confirm it is the matching opener. At the end the stack must be empty.',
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
    sampleTestCases: [
      {
        label: 'Nested balanced brackets',
        input: "isBalanced('([{}])')",
        expected: 'true',
        explanation: 'Each opener is closed by the matching bracket in reverse order.',
      },
      {
        label: 'Crossed brackets',
        input: "isBalanced('([)]')",
        expected: 'false',
        explanation: 'The ] arrives while ( is still the most recent opener.',
      },
      {
        label: 'Balanced brackets inside text',
        input: "isBalanced('a(b[c]{d})e')",
        expected: 'true',
      },
    ],
    hiddenTestCases: [
      {
        label: 'Empty input',
        input: "isBalanced('')",
        expected: 'true',
      },
      {
        label: 'Unmatched opener',
        input: "isBalanced('(')",
        expected: 'false',
      },
      {
        label: 'Unmatched closer',
        input: "isBalanced(']')",
        expected: 'false',
      },
    ],
    entryFunctionName: 'isBalanced',
    jsTestSpecs: [
      {
        label: 'Nested balanced brackets',
        args: ['([{}])'],
        expected: true,
      },
      {
        label: 'Crossed brackets',
        args: ['([)]'],
        expected: false,
      },
      {
        label: 'Balanced brackets inside text',
        args: ['a(b[c]{d})e'],
        expected: true,
      },
    ],
    hiddenJsTestSpecs: [
      {
        label: 'Empty input',
        args: [''],
        expected: true,
      },
      {
        label: 'Unmatched opener',
        args: ['('],
        expected: false,
      },
      {
        label: 'Unmatched closer',
        args: [']'],
        expected: false,
      },
    ],
  },
  {
    id: 'valid-anagram',
    number: 3,
    title: 'Valid Anagram',
    category: 'coding',
    difficulty: 'Easy',
    topic: 'Strings & Arrays',
    xp: 50,
    xpReward: 50,
    actionType: 'challenge_solved',
    duration: '15 mins',
    estimatedMinutes: 15,
    language: 'javascript',
    executionMode: 'run',
    description:
      'Check whether two strings contain exactly the same characters in a different order.',
    promptDetails:
      'Given two strings s and t, return true when t is an anagram of s, meaning it uses every character the same number of times. Otherwise return false. Examples: isAnagram("anagram", "nagaram") returns true; isAnagram("rat", "car") returns false. Constraints: 1 <= s.length, t.length <= 5 * 10^4; inputs contain lowercase English letters; different lengths can immediately return false. Aim for O(n) time using a frequency map.',
    starterCode: `function isAnagram(s, t) {
  // TODO: compare character counts for both strings.
  return false;
}`,
    starterCodeByLanguage: {
      javascript: `function isAnagram(s, t) {
  // TODO: compare character counts for both strings.
  return false;
}`,
      typescript: `function isAnagram(s: string, t: string): boolean {
  // TODO: compare character counts for both strings.
  return false;
}`,
      python: `class Solution:
    def isAnagram(self, s: str, t: str) -> bool:
        # TODO: compare character counts for both strings.
        return False`,
      java: `class Solution {
    public boolean isAnagram(String s, String t) {
        // TODO: compare character counts for both strings.
        return false;
    }
}`,
      cpp: `class Solution {
public:
    bool isAnagram(string s, string t) {
        // TODO: compare character counts for both strings.
        return false;
    }
};`,
    },
    constraints: [
      '1 <= s.length, t.length <= 5 * 10^4',
      's and t consist of lowercase English letters.',
      'Characters can appear in any order; duplicates count individually.',
      'Aim for O(n) time with a frequency map or counter array.',
    ],
    hint: 'Return false immediately when the lengths differ. Tally character counts for one string and decrement them while reading the second; every count must end at zero.',
    mentorHint:
      'Return false immediately when the lengths differ. Tally character counts for one string and decrement them while reading the second; every count must end at zero.',
    testCases: [
      {
        label: 'Anagram pair',
        input: 'isAnagram("anagram", "nagaram")',
        expected: 'true',
        explanation:
          'Both strings use a three times, n once, g once, r once, and m once.',
      },
      {
        label: 'Different letters',
        input: 'isAnagram("rat", "car")',
        expected: 'false',
      },
      {
        label: 'Different lengths',
        input: 'isAnagram("a", "ab")',
        expected: 'false',
      },
    ],
    sampleTestCases: [
      {
        label: 'Anagram pair',
        input: 'isAnagram("anagram", "nagaram")',
        expected: 'true',
        explanation:
          'Both strings use a three times, n once, g once, r once, and m once.',
      },
      {
        label: 'Different letters',
        input: 'isAnagram("rat", "car")',
        expected: 'false',
      },
      {
        label: 'Different lengths',
        input: 'isAnagram("a", "ab")',
        expected: 'false',
      },
    ],
    hiddenTestCases: [
      {
        label: 'Repeated letters',
        input: 'isAnagram("aacc", "ccac")',
        expected: 'false',
      },
      {
        label: 'Single character match',
        input: 'isAnagram("a", "a")',
        expected: 'true',
      },
      {
        label: 'Same letters reversed',
        input: 'isAnagram("listen", "silent")',
        expected: 'true',
      },
    ],
    entryFunctionName: 'isAnagram',
    jsTestSpecs: [
      {
        label: 'Anagram pair',
        args: ['anagram', 'nagaram'],
        expected: true,
      },
      {
        label: 'Different letters',
        args: ['rat', 'car'],
        expected: false,
      },
      {
        label: 'Different lengths',
        args: ['a', 'ab'],
        expected: false,
      },
    ],
    hiddenJsTestSpecs: [
      {
        label: 'Repeated letters',
        args: ['aacc', 'ccac'],
        expected: false,
      },
      {
        label: 'Single character match',
        args: ['a', 'a'],
        expected: true,
      },
      {
        label: 'Same letters reversed',
        args: ['listen', 'silent'],
        expected: true,
      },
    ],
  },
  {
    id: 'lru-cache',
    number: 4,
    title: 'LRU Cache with O(1) Operations',
    category: 'coding',
    difficulty: 'Medium',
    topic: 'Hash Map & Design',
    xp: 50,
    xpReward: 50,
    actionType: 'challenge_solved',
    duration: '25 mins',
    estimatedMinutes: 25,
    language: 'javascript',
    executionMode: 'run',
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
    starterCodeByLanguage: {
      javascript: `class LRUCache {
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
      typescript: `class LRUCache {
  private capacity: number;
  private map: Map<number, number>;

  constructor(capacity: number) {
    this.capacity = capacity;
    this.map = new Map();
  }

  get(key: number): number {
    // TODO
    return -1;
  }

  put(key: number, value: number): void {
    // TODO
  }
}`,
      python: `class LRUCache:
    def __init__(self, capacity: int):
        # TODO: use an OrderedDict or a dict plus doubly linked list.
        self.capacity = capacity

    def get(self, key: int) -> int:
        return -1

    def put(self, key: int, value: int) -> None:
        pass`,
      java: `class LRUCache {
    public LRUCache(int capacity) {
        // TODO
    }

    public int get(int key) {
        return -1;
    }

    public void put(int key, int value) {
    }
}`,
      cpp: `class LRUCache {
public:
    LRUCache(int capacity) {
        // TODO
    }

    int get(int key) {
        return -1;
    }

    void put(int key, int value) {
    }
};`,
    },
    constraints: [
      '1 <= capacity <= 3000',
      '0 <= key, value <= 10^4',
      'At most 2 * 10^5 calls to get and put',
      'get and put must each run in O(1) average time.',
    ],
    hint: 'JavaScript Map preserves insertion order. Delete and re-insert on access to mark a key as recently used.',
    mentorHint:
      'JavaScript Map preserves insertion order. Delete and re-insert on access to mark a key as recently used.',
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
    sampleTestCases: [
      {
        label: 'Capacity eviction',
        input: 'capacity=2, put(1,1), put(2,2), get(1), put(3,3)',
        expected: 'get(2) === -1',
        explanation:
          'Inserting key 3 evicts key 2 because key 1 was used most recently.',
      },
      {
        label: 'Update existing key',
        input: 'put(1,10), put(1,20), get(1)',
        expected: '20',
      },
    ],
    hiddenTestCases: [
      {
        label: 'Get missing key',
        input: 'capacity=1, get(99)',
        expected: '-1',
      },
      {
        label: 'Evict least recently used after read',
        input: 'capacity=2, put(1,1), put(2,2), get(1), put(3,3), get(2)',
        expected: '-1',
      },
      {
        label: 'Overwrite refreshes recency',
        input: 'capacity=2, put(1,1), put(2,2), put(1,10), put(3,3), get(2)',
        expected: '-1',
      },
    ],
    entryFunctionName: 'LRUCache',
    jsTestSpecs: [
      {
        label: 'Capacity eviction',
        args: [
          2,
          [
            ['put', 1, 1],
            ['put', 2, 2],
            ['get', 1],
            ['put', 3, 3],
            ['get', 2],
          ],
        ],
        expected: [1, -1],
      },
      {
        label: 'Update existing key',
        args: [
          2,
          [
            ['put', 1, 10],
            ['put', 1, 20],
            ['get', 1],
          ],
        ],
        expected: [20],
      },
    ],
    hiddenJsTestSpecs: [
      {
        label: 'Get missing key',
        args: [1, [['get', 99]]],
        expected: [-1],
      },
      {
        label: 'Evict least recently used after read',
        args: [
          2,
          [
            ['put', 1, 1],
            ['put', 2, 2],
            ['get', 1],
            ['put', 3, 3],
            ['get', 2],
          ],
        ],
        expected: [1, -1],
      },
      {
        label: 'Overwrite refreshes recency',
        args: [
          2,
          [
            ['put', 1, 1],
            ['put', 2, 2],
            ['put', 1, 10],
            ['put', 3, 3],
            ['get', 2],
          ],
        ],
        expected: [-1],
      },
    ],
    aliases: ['ch-lru'],
  },
  {
    id: 'debounce-hook',
    number: 5,
    title: 'Debounce Hook',
    category: 'coding',
    difficulty: 'Easy',
    topic: 'React Hooks',
    xp: 50,
    xpReward: 50,
    actionType: 'challenge_solved',
    duration: '20 mins',
    estimatedMinutes: 20,
    language: 'typescript',
    executionMode: 'static',
    description:
      'Build a reusable React hook that delays a rapidly changing value until typing settles.',
    promptDetails:
      'Implement useDebounce<T>(value, delay) so the returned value only updates after `delay` milliseconds without a change. Cancel the pending timer when the value changes and when the component unmounts.',
    starterCode: `import { useEffect, useState } from 'react';

export function useDebounce<T>(value: T, delay = 300): T {
  // TODO: hold a debounced copy of value.
  return value;
}`,
    starterCodeByLanguage: {
      javascript: `import { useEffect, useState } from 'react';

export function useDebounce(value, delay = 300) {
  // TODO: hold a debounced copy of value.
  return value;
}`,
      typescript: `import { useEffect, useState } from 'react';

export function useDebounce<T>(value: T, delay = 300): T {
  // TODO: hold a debounced copy of value.
  return value;
}`,
      python: `# React Hooks is a frontend challenge; this Python starter mirrors the debounce idea.
def use_debounce(value, delay=300):
    # TODO: store the latest value and reset a timer on each change.
    return value`,
      java: `// React Hooks is a frontend challenge; this Java starter mirrors the debounce idea.
class Solution {
    public static <T> T useDebounce(T value, int delayMs) {
        // TODO: store the latest value and reset a timer on each change.
        return value;
    }
}`,
      cpp: `// React Hooks is a frontend challenge; this C++ starter mirrors the debounce idea.
template <typename T>
T useDebounce(T value, int delayMs = 300) {
  // TODO: store the latest value and reset a timer on each change.
  return value;
}`,
    },
    constraints: [
      'delay defaults to 300ms and may change between renders.',
      'Clear the pending timer when value or delay changes and on unmount.',
      'Return the latest debounced value with the same type as value.',
      'Avoid stale timers and unnecessary state updates.',
    ],
    hint: 'Keep the latest value in state, start a timer inside useEffect, and clear it in the cleanup function.',
    mentorHint:
      'Keep the latest value in state, start a timer inside useEffect, and clear it in the cleanup function.',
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
    sampleTestCases: [
      {
        label: 'Delayed update',
        input: 'useDebounce(value, 300) with rapid changes',
        expected: 'Only the final value is returned after 300ms',
        explanation: 'Each change resets the timer so intermediate values are skipped.',
      },
      {
        label: 'Cleanup',
        input: 'Component unmounts before the delay elapses',
        expected: 'Pending timer is cleared',
      },
    ],
    hiddenTestCases: [
      {
        label: 'Default delay',
        input: 'useDebounce(value) with no delay argument',
        expected: 'Falls back to 300ms',
      },
      {
        label: 'Delay changes',
        input: 'useDebounce(value, 100) then useDebounce(value, 500)',
        expected: 'Old timer is cleared and a new one starts',
      },
    ],
  },
  {
    id: 'longest-substring-without-repeating-characters',
    number: 6,
    title: 'Longest Substring Without Repeating Characters',
    category: 'coding',
    difficulty: 'Medium',
    topic: 'Sliding Window',
    xp: 50,
    xpReward: 50,
    actionType: 'challenge_solved',
    duration: '25 mins',
    estimatedMinutes: 25,
    language: 'javascript',
    executionMode: 'run',
    description:
      'Find the length of the longest substring that contains no repeated characters.',
    promptDetails:
      'Given a string s, return the length of the longest substring without repeating characters. A substring is a contiguous slice of s. Examples: lengthOfLongestSubstring("abcabcbb") returns 3 ("abc"); lengthOfLongestSubstring("bbbbb") returns 1 ("b"); lengthOfLongestSubstring("pwwkew") returns 3 ("wke"). Constraints: 0 <= s.length <= 5 * 10^4; s may contain English letters, digits, symbols, and spaces. Aim for O(n) time with a sliding window and a map of last-seen indices.',
    starterCode: `function lengthOfLongestSubstring(s) {
  // TODO: expand the right edge and move the left edge past duplicates.
  return 0;
}`,
    starterCodeByLanguage: {
      javascript: `function lengthOfLongestSubstring(s) {
  // TODO: expand the right edge and move the left edge past duplicates.
  return 0;
}`,
      typescript: `function lengthOfLongestSubstring(s: string): number {
  // TODO: expand the right edge and move the left edge past duplicates.
  return 0;
}`,
      python: `class Solution:
    def lengthOfLongestSubstring(self, s: str) -> int:
        # TODO: expand the right edge and move the left edge past duplicates.
        return 0`,
      java: `class Solution {
    public int lengthOfLongestSubstring(String s) {
        // TODO: expand the right edge and move the left edge past duplicates.
        return 0;
    }
}`,
      cpp: `class Solution {
public:
    int lengthOfLongestSubstring(string s) {
        // TODO: expand the right edge and move the left edge past duplicates.
        return 0;
    }
};`,
    },
    constraints: [
      '0 <= s.length <= 5 * 10^4',
      's may contain letters, digits, symbols, and spaces.',
      'The substring must be contiguous.',
      'Aim for O(n) time with a sliding window.',
    ],
    hint: 'Keep a left pointer and a Map from character to its most recent index. When you see a repeated character inside the current window, jump left to one past its previous index.',
    mentorHint:
      'Keep a left pointer and a Map from character to its most recent index. When you see a repeated character inside the current window, jump left to one past its previous index.',
    testCases: [
      {
        label: 'Repeating pattern',
        input: 'lengthOfLongestSubstring("abcabcbb")',
        expected: '3',
        explanation: 'The longest valid windows are "abc", "bca", and "cab".',
      },
      {
        label: 'All same character',
        input: 'lengthOfLongestSubstring("bbbbb")',
        expected: '1',
      },
      {
        label: 'Window in the middle',
        input: 'lengthOfLongestSubstring("pwwkew")',
        expected: '3',
      },
    ],
    sampleTestCases: [
      {
        label: 'Repeating pattern',
        input: 'lengthOfLongestSubstring("abcabcbb")',
        expected: '3',
        explanation: 'The longest valid windows are "abc", "bca", and "cab".',
      },
      {
        label: 'All same character',
        input: 'lengthOfLongestSubstring("bbbbb")',
        expected: '1',
      },
      {
        label: 'Window in the middle',
        input: 'lengthOfLongestSubstring("pwwkew")',
        expected: '3',
      },
    ],
    hiddenTestCases: [
      {
        label: 'Empty string',
        input: 'lengthOfLongestSubstring("")',
        expected: '0',
      },
      {
        label: 'All unique',
        input: 'lengthOfLongestSubstring("abcdef")',
        expected: '6',
      },
      {
        label: 'Spaces and symbols',
        input: 'lengthOfLongestSubstring("a b!a")',
        expected: '4',
      },
    ],
    entryFunctionName: 'lengthOfLongestSubstring',
    jsTestSpecs: [
      {
        label: 'Repeating pattern',
        args: ['abcabcbb'],
        expected: 3,
      },
      {
        label: 'All same character',
        args: ['bbbbb'],
        expected: 1,
      },
      {
        label: 'Window in the middle',
        args: ['pwwkew'],
        expected: 3,
      },
    ],
    hiddenJsTestSpecs: [
      {
        label: 'Empty string',
        args: [''],
        expected: 0,
      },
      {
        label: 'All unique',
        args: ['abcdef'],
        expected: 6,
      },
      {
        label: 'Spaces and symbols',
        args: ['a b!a'],
        expected: 4,
      },
    ],
  },
  {
    id: 'merge-intervals',
    number: 7,
    title: 'Merge Overlapping Intervals',
    category: 'coding',
    difficulty: 'Medium',
    topic: 'Sorting & Intervals',
    xp: 50,
    xpReward: 50,
    actionType: 'challenge_solved',
    duration: '20 mins',
    estimatedMinutes: 20,
    language: 'javascript',
    executionMode: 'run',
    description: 'Merge overlapping or touching intervals into one sorted list.',
    promptDetails:
      'Implement mergeIntervals(intervals) where each interval is [start, end] with start <= end. Merge any intervals that overlap or touch: [1, 3] and [3, 5] become [1, 5]. Return the merged intervals sorted by start ascending without modifying the input array. Examples: mergeIntervals([[1,3],[2,6],[8,10],[15,18]]) returns [[1,6],[8,10],[15,18]]; mergeIntervals([[1,4],[4,5]]) returns [[1,5]]; mergeIntervals([]) returns []. Constraints: 0 to 10,000 intervals; handle unsorted input, nested intervals, duplicate intervals, and intervals that only touch. Do not mutate the original intervals array or its inner interval arrays.',
    starterCode: `function mergeIntervals(intervals) {
  // TODO: sort a copy of the intervals by start, then merge overlapping ranges.
  return intervals;
}`,
    starterCodeByLanguage: {
      javascript: `function mergeIntervals(intervals) {
  // TODO: sort a copy of the intervals by start, then merge overlapping ranges.
  return intervals;
}`,
      typescript: `function mergeIntervals(intervals: number[][]): number[][] {
  // TODO: sort a copy of the intervals by start, then merge overlapping ranges.
  return intervals;
}`,
      python: `class Solution:
    def mergeIntervals(self, intervals: list[list[int]]) -> list[list[int]]:
        # TODO: sort a copy of the intervals by start, then merge overlapping ranges.
        return intervals`,
      java: `class Solution {
    public int[][] mergeIntervals(int[][] intervals) {
        // TODO: sort a copy of the intervals by start, then merge overlapping ranges.
        return intervals;
    }
}`,
      cpp: `class Solution {
public:
    vector<vector<int>> mergeIntervals(vector<vector<int>>& intervals) {
        // TODO: sort a copy of the intervals by start, then merge overlapping ranges.
        return intervals;
    }
};`,
    },
    constraints: [
      '0 <= intervals.length <= 10^4',
      'Each interval is [start, end] with start <= end.',
      'Intervals that only touch must be merged.',
      'Do not mutate the input array.',
    ],
    hint: 'Sort a copy of the intervals by start. Walk through it while tracking the last merged interval; extend its end when the next start is less than or equal to that end.',
    mentorHint:
      'Sort a copy of the intervals by start. Walk through it while tracking the last merged interval; extend its end when the next start is less than or equal to that end.',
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
    sampleTestCases: [
      {
        label: 'Classic overlapping intervals',
        input: 'mergeIntervals([[1,3],[2,6],[8,10],[15,18]])',
        expected: '[[1,6],[8,10],[15,18]]',
        explanation: '[1,3] and [2,6] overlap, so they become [1,6].',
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
    ],
    hiddenTestCases: [
      {
        label: 'Empty input',
        input: 'mergeIntervals([])',
        expected: '[]',
      },
      {
        label: 'Single interval',
        input: 'mergeIntervals([[4,7]])',
        expected: '[[4,7]]',
      },
      {
        label: 'Chained overlaps',
        input: 'mergeIntervals([[1,2],[2,3],[3,4],[5,6]])',
        expected: '[[1,4],[5,6]]',
      },
    ],
    entryFunctionName: 'mergeIntervals',
    jsTestSpecs: [
      {
        label: 'Classic overlapping intervals',
        args: [[[1, 3], [2, 6], [8, 10], [15, 18]]],
        expected: [[1, 6], [8, 10], [15, 18]],
      },
      {
        label: 'Touching intervals',
        args: [[[1, 4], [4, 5]]],
        expected: [[1, 5]],
      },
      {
        label: 'Unsorted with contained interval',
        args: [[[5, 8], [1, 10], [2, 3]]],
        expected: [[1, 10]],
      },
    ],
    hiddenJsTestSpecs: [
      {
        label: 'Empty input',
        args: [[]],
        expected: [],
      },
      {
        label: 'Single interval',
        args: [[[4, 7]]],
        expected: [[4, 7]],
      },
      {
        label: 'Chained overlaps',
        args: [[[1, 2], [2, 3], [3, 4], [5, 6]]],
        expected: [[1, 4], [5, 6]],
      },
    ],
  },
  {
    id: 'minimum-window-substring',
    number: 8,
    title: 'Minimum Window Substring',
    category: 'coding',
    difficulty: 'Hard',
    topic: 'Sliding Window / Map',
    xp: 50,
    xpReward: 50,
    actionType: 'challenge_solved',
    duration: '35 mins',
    estimatedMinutes: 35,
    language: 'javascript',
    executionMode: 'run',
    description: 'Find the shortest substring of s that contains every character of t.',
    promptDetails:
      'Given strings s and t, return the shortest substring of s that contains every character of t, including duplicates. If no such substring exists, return an empty string "". Examples: minWindow("ADOBECODEBANC", "ABC") returns "BANC"; minWindow("a", "a") returns "a"; minWindow("a", "aa") returns "". Constraints: 1 <= s.length, t.length <= 10^5; s and t consist of uppercase and lowercase English letters. Aim for O(n + m) time with a sliding window and a character-count map.',
    starterCode: `function minWindow(s, t) {
  // TODO: grow the window until it covers t, then shrink from the left.
  return '';
}`,
    starterCodeByLanguage: {
      javascript: `function minWindow(s, t) {
  // TODO: grow the window until it covers t, then shrink from the left.
  return '';
}`,
      typescript: `function minWindow(s: string, t: string): string {
  // TODO: grow the window until it covers t, then shrink from the left.
  return '';
}`,
      python: `class Solution:
    def minWindow(self, s: str, t: str) -> str:
        # TODO: grow the window until it covers t, then shrink from the left.
        return ""`,
      java: `class Solution {
    public String minWindow(String s, String t) {
        // TODO: grow the window until it covers t, then shrink from the left.
        return "";
    }
}`,
      cpp: `class Solution {
public:
    string minWindow(string s, string t) {
        // TODO: grow the window until it covers t, then shrink from the left.
        return "";
    }
};`,
    },
    constraints: [
      '1 <= s.length, t.length <= 10^5',
      's and t consist of uppercase and lowercase English letters.',
      'Every character in t must appear in the window with at least its frequency in t.',
      'Return "" when no valid window exists.',
    ],
    hint: 'Count the characters of t first, then expand right until every required character is covered. Once valid, shrink from the left while recording the shortest window.',
    mentorHint:
      'Count the characters of t first, then expand right until every required character is covered. Once valid, shrink from the left while recording the shortest window.',
    testCases: [
      {
        label: 'Classic sliding window',
        input: 'minWindow("ADOBECODEBANC", "ABC")',
        expected: '"BANC"',
        explanation: '"BANC" is the shortest window containing A, B, and C.',
      },
      {
        label: 'Single character match',
        input: 'minWindow("a", "a")',
        expected: '"a"',
      },
      {
        label: 'Target needs a duplicate',
        input: 'minWindow("a", "aa")',
        expected: '""',
      },
    ],
    sampleTestCases: [
      {
        label: 'Classic sliding window',
        input: 'minWindow("ADOBECODEBANC", "ABC")',
        expected: '"BANC"',
        explanation: '"BANC" is the shortest window containing A, B, and C.',
      },
      {
        label: 'Single character match',
        input: 'minWindow("a", "a")',
        expected: '"a"',
      },
      {
        label: 'Target needs a duplicate',
        input: 'minWindow("a", "aa")',
        expected: '""',
      },
    ],
    hiddenTestCases: [
      {
        label: 'No valid window',
        input: 'minWindow("abc", "d")',
        expected: '""',
      },
      {
        label: 'Multiple candidate windows',
        input: 'minWindow("bba", "ab")',
        expected: '"ba"',
      },
      {
        label: 'Whole string required',
        input: 'minWindow("xyz", "zyx")',
        expected: '"xyz"',
      },
    ],
    entryFunctionName: 'minWindow',
    jsTestSpecs: [
      {
        label: 'Classic sliding window',
        args: ['ADOBECODEBANC', 'ABC'],
        expected: 'BANC',
      },
      {
        label: 'Single character match',
        args: ['a', 'a'],
        expected: 'a',
      },
      {
        label: 'Target needs a duplicate',
        args: ['a', 'aa'],
        expected: '',
      },
    ],
    hiddenJsTestSpecs: [
      {
        label: 'No valid window',
        args: ['abc', 'd'],
        expected: '',
      },
      {
        label: 'Multiple candidate windows',
        args: ['bba', 'ab'],
        expected: 'ba',
      },
      {
        label: 'Whole string required',
        args: ['xyz', 'zyx'],
        expected: 'xyz',
      },
    ],
  },
];
