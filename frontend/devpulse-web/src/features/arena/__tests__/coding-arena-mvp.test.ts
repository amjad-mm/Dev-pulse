import React, { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Root } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { codingChallenges } from '../data/fixtures/coding-challenges';
import type { ArenaChallengeDefinition, CodingProblemDefinition } from '../types/arena';
import { CODING_LANGUAGES, type CodingLanguageId } from '../lib/coding/languages';
import { getStarterCode } from '../lib/coding/drafts';
import {
  JS_WORKER_TIMEOUT_MESSAGE,
  JS_WORKER_TIMEOUT_MS,
  STATIC_CHECK_SUMMARY_NOTE,
  createJudge0Adapter,
  hybridCodeRunner,
  runJavaScriptInWorker,
  runStructuralCheck,
} from '../lib/coding/runner';
import { XP_RULES } from '../data/xp-rules';
import { SupabaseArenaRepository } from '../data/supabase-arena-repository';
import { CodingArena } from '../components/CodingArena';
import { CodingStudioLedger } from '../components/coding/CodingStudioLedger';
import { DashboardMode } from '../components/DashboardMode';
import { useArenaNavigation } from '../hooks/useArenaNavigation';
import { solvedCount } from '../store/arena-selectors';
import { CodingWorkspace } from '../components/coding/CodingWorkspace';
import codingWorkspaceSource from '../components/coding/CodingWorkspace.tsx?raw';
import { challengeRowFromFixture, createFakeSupabase } from './helpers/fake-supabase';
import {
  clickElement,
  installMinimalDom,
  type InstalledMinimalDom,
  type MinimalElement,
} from './helpers/minimal-dom';

const supabaseHolder = vi.hoisted(() => ({
  client: null as unknown,
}));

vi.mock('@/shared/lib/supabase', () => ({
  requireSupabaseClient: () => supabaseHolder.client,
}));

const arenaMock = vi.hoisted(() => ({
  snapshot: {
    solvedChallengeIds: [] as string[],
    submissions: [] as Array<{
      id: string;
      challengeId: string;
      category: 'coding';
      passed: boolean;
      submittedAt: string;
    }>,
    // Simulates a Supabase catalog with zero/partial rows: the curated
    // Coding Studio catalog must still be navigable.
    catalog: [] as ArenaChallengeDefinition[],
  },
  submitChallenge: vi.fn(),
}));

vi.mock('../store/arena-store', () => ({
  useArena: () => arenaMock,
}));

const devPulseMock = vi.hoisted(() => ({
  arenaSubView: 'coding' as const,
  setArenaSubView: vi.fn(),
  selectedChallengeId: '',
}));

vi.mock('@/app/providers/DevPulseContext', () => ({
  useDevPulse: () => devPulseMock,
}));

vi.mock('../components/coding/CodeMirrorEditorInner', () => ({
  default: () => null,
}));

const CODING = codingChallenges as CodingProblemDefinition[];
const noop = () => {};

function codingChallenge(id: string): CodingProblemDefinition {
  const challenge = CODING.find((item) => item.id === id);
  if (!challenge) throw new Error(`Missing coding challenge ${id}`);
  return challenge;
}

function setupRepository(): {
  repository: SupabaseArenaRepository;
  harness: ReturnType<typeof createFakeSupabase>;
} {
  const harness = createFakeSupabase({
    challenges: CODING.map(challengeRowFromFixture),
  });
  supabaseHolder.client = harness.client;
  return { repository: new SupabaseArenaRepository(), harness };
}

const JS_REFERENCES: Record<string, string> = {
  'two-sum': `function twoSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i += 1) {
    const complement = target - nums[i];
    if (seen.has(complement)) {
      return [seen.get(complement), i];
    }
    seen.set(nums[i], i);
  }
  return [];
}`,
  'balanced-brackets': `export function isBalanced(input) {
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
}`,
  'valid-anagram': `function isAnagram(s, t) {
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
}`,
  'lru-cache': `class LRUCache {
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
}`,
  'debounce-hook': `import { useEffect, useState } from 'react';

export function useDebounce<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}`,
  'longest-substring-without-repeating-characters': `function lengthOfLongestSubstring(s) {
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
}`,
  'merge-intervals': `function mergeIntervals(intervals) {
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
}`,
  'minimum-window-substring': `function minWindow(s, t) {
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
}`,
};

type NonJsLanguage = Exclude<CodingLanguageId, 'javascript'>;

const TWO_SUM_BY_LANGUAGE: Record<
  'javascript' | NonJsLanguage,
  string
> = {
  javascript: JS_REFERENCES['two-sum'],
  typescript: `function twoSum(nums: number[], target: number): number[] {
  const seen = new Map<number, number>();
  for (let i = 0; i < nums.length; i += 1) {
    const complement = target - nums[i];
    if (seen.has(complement)) {
      return [seen.get(complement) as number, i];
    }
    seen.set(nums[i], i);
  }
  return [];
}`,
  python: `class Solution:
    def twoSum(self, nums: list[int], target: int) -> list[int]:
        seen = {}
        for i, value in enumerate(nums):
            complement = target - value
            if complement in seen:
                return [seen[complement], i]
            seen[value] = i
        return []`,
  java: `class Solution {
    public int[] twoSum(int[] nums, int target) {
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < nums.length; i += 1) {
            int complement = target - nums[i];
            if (seen.containsKey(complement)) {
                return new int[] { seen.get(complement), i };
            }
            seen.put(nums[i], i);
        }
        return new int[] {};
    }
}`,
  cpp: `class Solution {
public:
    vector<int> twoSum(vector<int>& nums, int target) {
        unordered_map<int, int> seen;
        for (int i = 0; i < nums.size(); i += 1) {
            int complement = target - nums[i];
            if (seen.find(complement) != seen.end()) {
                return {seen[complement], i};
            }
            seen[nums[i]] = i;
        }
        return {};
    }
};`,
};

describe('hybrid coding runner', () => {
  it('accepts valid JavaScript solutions for all eight challenges with zero server cost', async () => {
    for (const challenge of CODING) {
      const reference = JS_REFERENCES[challenge.id];
      expect(reference, `missing reference for ${challenge.id}`).toBeDefined();

      const result = await hybridCodeRunner.run({
        challenge,
        language: 'javascript',
        code: reference,
        mode: 'run',
      });

      expect(result.status, challenge.id).toBe('accepted');
      expect(result.passedCount).toBe(result.totalCount);
      expect(result.totalCount).toBeGreaterThan(0);
      expect(result.executionMode).toBe('static-check');
      expect(result.summaryNote).toBe(STATIC_CHECK_SUMMARY_NOTE);
      expect(result.cases.every((item) => item.passed)).toBe(true);
    }
  });

  it('returns wrong_answer for untouched TODO starters and broken implementations', async () => {
    for (const challenge of CODING) {
      const starter = getStarterCode(challenge, 'javascript');
      const result = await hybridCodeRunner.run({
        challenge,
        language: 'javascript',
        code: starter,
        mode: 'run',
      });

      expect(result.status, `${challenge.id} starter`).toBe('wrong_answer');
      expect(result.passedCount).toBeLessThan(result.totalCount);
      expect(result.cases.some((item) => !item.passed)).toBe(true);
    }

    const failing = await hybridCodeRunner.run({
      challenge: codingChallenge('two-sum'),
      language: 'javascript',
      code: 'function twoSum(nums, target) {\n  return [];\n}',
      mode: 'submit',
    });
    expect(failing.status).toBe('wrong_answer');
    expect(failing.passedCount).toBeLessThan(failing.totalCount);
  });

  it('supports deterministic structural checks for TypeScript, Python, Java, and C++', async () => {
    const challenge = codingChallenge('two-sum');

    for (const language of ['typescript', 'python', 'java', 'cpp'] as const) {
      const result = await hybridCodeRunner.run({
        challenge,
        language,
        code: TWO_SUM_BY_LANGUAGE[language],
        mode: 'submit',
      });

      expect(result.status, language).toBe('accepted');
      expect(result.executionMode).toBe('static-check');
      expect(result.summaryNote).toBe(STATIC_CHECK_SUMMARY_NOTE);
      expect(result.cases.length).toBeGreaterThan(1);
      expect(result.cases.every((item) => item.passed)).toBe(true);

      const starterResult = runStructuralCheck(
        challenge,
        language,
        getStarterCode(challenge, language),
      );
      expect(starterResult.status, `${language} starter`).toBe('wrong_answer');
      expect(starterResult.cases.some((item) => !item.passed)).toBe(true);
    }
  });

  it('requires modified code, no TODO markers, signatures, and algorithmic structure per check', () => {
    const challenge = codingChallenge('two-sum');
    const withTodo = `${TWO_SUM_BY_LANGUAGE.python}\n# TODO: optimize further`;
    const result = runStructuralCheck(challenge, 'python', withTodo);

    expect(result.status).toBe('wrong_answer');
    expect(
      result.cases.find((item) => item.label === 'Starter code modified')?.passed,
    ).toBe(true);
    expect(
      result.cases.find(
        (item) => item.label === 'No TODO or placeholder comments remain',
      )?.passed,
    ).toBe(false);
    expect(
      result.cases.find((item) => item.label === 'Defines or exports twoSum')
        ?.passed,
    ).toBe(true);
    expect(result.cases.some((item) => item.label.includes('twoSum'))).toBe(true);
    expect(result.cases.length).toBeGreaterThanOrEqual(8);
  });

  it('keeps Judge0 as a documented plug-in stub that never calls the network', async () => {
    const adapter = createJudge0Adapter(
      'https://example.supabase.co/functions/v1/judge0',
    );
    const result = await adapter.run({
      challenge: codingChallenge('two-sum'),
      language: 'python',
      code: TWO_SUM_BY_LANGUAGE.python,
      mode: 'submit',
    });

    expect(result.executionMode).toBe('remote-judge0');
    expect(result.status).toBe('runtime_error');
    expect(result.summaryNote).toContain(
      'https://example.supabase.co/functions/v1/judge0',
    );
    expect(result.summaryNote).toContain('Judge0 remote adapter stub');
  });
});

describe('JavaScript Web Worker sandbox transport', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function installWorkerHarness(options: { hang?: boolean } = {}) {
    const vmSpecifier = 'node:vm';
    const vm = (await import(/* @vite-ignore */ vmSpecifier)) as {
      runInNewContext: (code: string, context?: Record<string, unknown>) => unknown;
    };
    const scripts = new Map<string, string>();
    const created: Array<{
      url: string;
      terminated: boolean;
      onmessage: ((event: { data: unknown }) => void) | null;
      onerror: ((event: { message?: string; preventDefault?: () => void }) => void) | null;
    }> = [];
    const revoked: string[] = [];
    let counter = 0;

    class MockBlob {
      readonly content: string;
      constructor(parts: string[]) {
        this.content = parts.join('');
      }
    }

    const createObjectURL = vi.fn((blob: MockBlob) => {
      counter += 1;
      const url = `blob:mock-${counter}`;
      scripts.set(url, blob.content);
      return url;
    });
    const revokeObjectURL = vi.fn((url: string) => {
      revoked.push(url);
      scripts.delete(url);
    });

    class MockWorker {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      onerror: ((event: { message?: string; preventDefault?: () => void }) => void) | null =
        null;
      terminated = false;
      readonly url: string;

      constructor(url: string) {
        this.url = url;
        created.push(this);
        if (options.hang) return;
        const script = scripts.get(url) ?? '';
        queueMicrotask(() => {
          if (this.terminated) return;
          try {
            vm.runInNewContext(script, {
              self: {
                postMessage: (data: unknown) => {
                  this.onmessage?.({ data });
                },
              },
            });
          } catch (error) {
            this.onerror?.({
              message: error instanceof Error ? error.message : String(error),
              preventDefault: () => {},
            });
          }
        });
      }

      terminate() {
        this.terminated = true;
      }
    }

    vi.stubGlobal('Blob', MockBlob);
    vi.stubGlobal('Worker', MockWorker);
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });

    return { created, revoked, revokeObjectURL, createObjectURL };
  }

  it('executes sample cases on run and sample plus hidden cases on submit', async () => {
    const harness = await installWorkerHarness();
    const challenge = codingChallenge('two-sum');

    const runResult = await runJavaScriptInWorker({
      challenge,
      language: 'javascript',
      code: JS_REFERENCES['two-sum'],
      mode: 'run',
    });

    expect(runResult.status).toBe('accepted');
    expect(runResult.executionMode).toBe('web-worker');
    expect(runResult.totalCount).toBe(3);
    expect(runResult.passedCount).toBe(3);
    expect(runResult.cases.map((item) => item.input)).toEqual([
      'twoSum([2,7,11,15], 9)',
      'twoSum([3,2,4], 6)',
      'twoSum([3,3], 6)',
    ]);
    expect(harness.created[0].terminated).toBe(true);
    expect(harness.revokeObjectURL).toHaveBeenCalledWith(harness.created[0].url);

    const submitResult = await runJavaScriptInWorker({
      challenge,
      language: 'javascript',
      code: JS_REFERENCES['two-sum'],
      mode: 'submit',
    });
    expect(submitResult.status).toBe('accepted');
    expect(submitResult.totalCount).toBe(6);
    expect(submitResult.passedCount).toBe(6);
    expect(submitResult.cases.map((item) => item.label)).toEqual([
      'Basic pair',
      'Pair in the middle',
      'Repeated values',
      'Negative numbers',
      'Two element array',
      'Large values',
    ]);

    const wrongResult = await runJavaScriptInWorker({
      challenge,
      language: 'javascript',
      code: 'function twoSum(nums, target) { return []; }',
      mode: 'run',
    });
    expect(wrongResult.status).toBe('wrong_answer');
    expect(wrongResult.passedCount).toBe(0);
    expect(wrongResult.totalCount).toBe(3);
    expect(wrongResult.cases[0].actual).toBe('[]');
    expect(wrongResult.cases.every((item) => !item.passed)).toBe(true);
  });

  it('runs every runnable JavaScript challenge in the worker sandbox and keeps the React hook on static checks', async () => {
    const harness = await installWorkerHarness();
    let workerRuns = 0;

    for (const challenge of CODING) {
      const reference = JS_REFERENCES[challenge.id];
      expect(reference, `missing reference for ${challenge.id}`).toBeDefined();

      const result = await runJavaScriptInWorker({
        challenge,
        language: 'javascript',
        code: reference,
        mode: 'submit',
      });

      if (challenge.id === 'debounce-hook') {
        expect(result.executionMode, challenge.id).toBe('static-check');
        expect(result.status, challenge.id).toBe('accepted');
        continue;
      }

      workerRuns += 1;
      expect(result.executionMode, challenge.id).toBe('web-worker');
      expect(result.status, challenge.id).toBe('accepted');
      expect(result.totalCount, challenge.id).toBe(
        (challenge.sampleTestCases?.length ?? 0) +
          (challenge.hiddenTestCases?.length ?? 0),
      );
      expect(result.passedCount, challenge.id).toBe(result.totalCount);
    }

    expect(workerRuns).toBe(CODING.length - 1);
    expect(harness.created).toHaveLength(workerRuns);
    expect(harness.created.every((worker) => worker.terminated)).toBe(true);
    expect(harness.revokeObjectURL).toHaveBeenCalledTimes(workerRuns);
  });

  it('terminates a hung worker after the hard 2000ms timeout and revokes the Blob URL', async () => {
    vi.useFakeTimers();
    const harness = await installWorkerHarness({ hang: true });

    const promise = runJavaScriptInWorker({
      challenge: codingChallenge('two-sum'),
      language: 'javascript',
      code: 'function twoSum(nums, target) { while (true) {} }',
      mode: 'run',
    });
    await vi.advanceTimersByTimeAsync(JS_WORKER_TIMEOUT_MS);
    const result = await promise;

    expect(JS_WORKER_TIMEOUT_MS).toBe(2000);
    expect(result.status).toBe('time_limit_exceeded');
    expect(result.executionMode).toBe('web-worker');
    expect(result.runtimeMs).toBe(2000);
    expect(result.passedCount).toBe(0);
    expect(result.totalCount).toBe(3);
    expect(result.summaryNote).toBe(JS_WORKER_TIMEOUT_MESSAGE);
    expect(result.summaryNote).toBe(
      'Time Limit Exceeded (2000ms) — check for infinite loops.',
    );
    expect(
      result.cases.every(
        (item) => !item.passed && item.error === JS_WORKER_TIMEOUT_MESSAGE,
      ),
    ).toBe(true);
    expect(harness.created[0].terminated).toBe(true);
    expect(harness.revokeObjectURL).toHaveBeenCalledWith(harness.created[0].url);
  });

  it('reports runtime errors from thrown student code without crashing the page', async () => {
    await installWorkerHarness();
    const result = await runJavaScriptInWorker({
      challenge: codingChallenge('two-sum'),
      language: 'javascript',
      code: "function twoSum(nums, target) { throw new Error('boom'); }",
      mode: 'run',
    });

    expect(result.status).toBe('runtime_error');
    expect(result.executionMode).toBe('web-worker');
    expect(result.passedCount).toBe(0);
    expect(result.summaryNote).toContain('boom');
    expect(result.cases[0].actual).toBe('Error: boom');
  });
});

describe('first-solve XP, ledger, and dashboard integration', () => {
  it('awards 50 XP once on first accepted submit and updates ledger + dashboard immediately', async () => {
    const challenge = codingChallenge('two-sum');
    const { repository } = setupRepository();
    const outcome = await repository.submitChallenge({
      challengeId: challenge.id,
      code: TWO_SUM_BY_LANGUAGE.python,
      language: 'python',
    });

    expect(outcome.passed).toBe(true);
    expect(outcome.xpAwarded).toBe(XP_RULES.challenge_solved);
    expect(outcome.xpAwarded).toBe(50);
    expect(outcome.alreadyClaimed).toBe(false);

    const snapshot = outcome.snapshot;
    expect(snapshot.rewardReceipts).toHaveLength(1);
    expect(snapshot.rewardReceipts[0]).toMatchObject({
      actionType: 'challenge_solved',
      referenceId: 'two-sum',
      points: 50,
    });
    expect(snapshot.solvedChallengeIds).toEqual(['two-sum']);
    expect(snapshot.totalXp).toBe(50);
    expect(solvedCount(snapshot)).toBe(1);

    const ledger = renderToStaticMarkup(
      React.createElement(CodingStudioLedger, {
        challenges: CODING,
        solvedIds: snapshot.solvedChallengeIds,
        onOpenChallenge: noop,
      }),
    );
    expect(ledger).toContain('Solved: 1 / 8 (13%)');
    expect(ledger).toContain('Easy: 1/4');
    expect(ledger).toContain('Total XP: 50 / 400');
    expect(ledger).toContain('data-solved="true"');
    expect(ledger).toContain('Review');

    const dashboard = renderToStaticMarkup(
      React.createElement(DashboardMode, {
        snapshot,
        onOpenMode: noop,
      }),
    );
    expect(dashboard).toContain('Challenges solved');
    expect(dashboard).toContain('1 of 8 solved');
    expect(dashboard).toContain('50');
  });

  it('records a resubmission in another language without awarding duplicate XP', async () => {
    const challenge = codingChallenge('two-sum');
    const { repository, harness } = setupRepository();
    const first = await repository.submitChallenge({
      challengeId: challenge.id,
      code: JS_REFERENCES['two-sum'],
      language: 'javascript',
    });
    expect(first.passed).toBe(true);
    expect(first.xpAwarded).toBe(50);

    const second = await repository.submitChallenge({
      challengeId: challenge.id,
      code: TWO_SUM_BY_LANGUAGE.java,
      language: 'java',
    });

    expect(second.passed).toBe(true);
    expect(second.xpAwarded).toBe(0);
    expect(second.alreadyClaimed).toBe(true);

    const snapshot = second.snapshot;
    expect(snapshot.rewardReceipts).toHaveLength(1);
    expect(snapshot.totalXp).toBe(50);
    expect(snapshot.submissions).toHaveLength(1);
    expect(snapshot.submissions[0]).toMatchObject({
      challengeId: 'two-sum',
      passed: true,
    });
    expect(harness.db.tables.challenge_submissions).toHaveLength(1);
    expect(harness.db.tables.challenge_submissions[0].attempts).toBe(2);
    expect(snapshot.solvedChallengeIds).toEqual(['two-sum']);
    expect(solvedCount(snapshot)).toBe(1);

    const ledger = renderToStaticMarkup(
      React.createElement(CodingStudioLedger, {
        challenges: CODING,
        solvedIds: snapshot.solvedChallengeIds,
        onOpenChallenge: noop,
      }),
    );
    expect(ledger).toContain('Solved: 1 / 8 (13%)');
    expect(ledger).toContain('Total XP: 50 / 400');
    expect((ledger.match(/data-challenge-id="two-sum"/g) ?? []).length).toBeGreaterThanOrEqual(1);
  });

  it('records failed attempts without awarding XP or marking the problem solved', async () => {
    const challenge = codingChallenge('two-sum');
    const { repository } = setupRepository();
    const outcome = await repository.submitChallenge({
      challengeId: challenge.id,
      code: getStarterCode(challenge, 'javascript'),
      language: 'javascript',
    });

    expect(outcome.passed).toBe(false);
    expect(outcome.xpAwarded).toBe(0);
    expect(outcome.alreadyClaimed).toBe(false);
    expect(outcome.snapshot.rewardReceipts).toHaveLength(0);
    expect(outcome.snapshot.submissions).toHaveLength(1);
    expect(outcome.snapshot.submissions[0].passed).toBe(false);
    expect(outcome.snapshot.solvedChallengeIds).toEqual([]);
    expect(outcome.snapshot.totalXp).toBe(0);
  });

  it('keeps first-solve rewards once per problem across all five languages', async () => {
    const challenge = codingChallenge('two-sum');
    const { repository, harness } = setupRepository();
    let snapshot = await repository.load();
    let awardedTotal = 0;

    for (const language of CODING_LANGUAGES.map((entry) => entry.id)) {
      const outcome = await repository.submitChallenge({
        challengeId: challenge.id,
        code: TWO_SUM_BY_LANGUAGE[language],
        language,
      });
      expect(outcome.passed, language).toBe(true);
      expect(outcome.alreadyClaimed, language).toBe(language !== 'javascript');
      awardedTotal += outcome.xpAwarded;
      snapshot = outcome.snapshot;
    }

    expect(awardedTotal).toBe(50);
    expect(snapshot.rewardReceipts).toHaveLength(1);
    expect(snapshot.submissions).toHaveLength(1);
    expect(harness.db.tables.challenge_submissions).toHaveLength(1);
    expect(harness.db.tables.challenge_submissions[0].attempts).toBe(5);
    expect(snapshot.solvedChallengeIds).toEqual(['two-sum']);
    expect(snapshot.totalXp).toBe(50);
  });
});

describe('interactive coding console drawer', () => {
  it('renders Testcases/Results tabs, clickable case pills, and Input/Expected Output', () => {
    const html = renderToStaticMarkup(
      React.createElement(CodingWorkspace, {
        challenge: codingChallenge('two-sum'),
        challenges: CODING,
        solved: false,
        onBack: noop,
        onOpenChallenge: noop,
      }),
    );

    expect(html).toContain('data-coding-workspace="true"');
    expect(html).toContain('>Testcases</button>');
    expect(html).toContain('>Results</button>');
    expect(html).toContain('aria-label="Sample test cases"');
    expect(html).toContain('>Case 1</button>');
    expect(html).toContain('>Case 2</button>');
    expect(html).toContain('>Case 3</button>');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('>Input</dt>');
    expect(html).toContain('>Expected Output</dt>');
    expect(html).toContain('twoSum([2,7,11,15], 9)');
    expect(html).toContain('[0,1]');
  });

  it('wires runner execution, result status bar, case pills, accepted footer, and language-aware submits', () => {
    expect(codingWorkspaceSource).toContain('hybridCodeRunner.run({');
    expect(codingWorkspaceSource).toContain('mode: \'run\'');
    expect(codingWorkspaceSource).toContain('mode: \'submit\'');
    expect(codingWorkspaceSource).toContain('submitChallenge({');
    expect(codingWorkspaceSource).toContain('challengeId: challenge.id,');
    expect(codingWorkspaceSource).toContain('language,');
    expect(codingWorkspaceSource).toContain('data-result-status={runResult.status}');
    expect(codingWorkspaceSource).toContain(
      '✓ Accepted · ${result.runtimeMs} ms · ${result.passedCount} / ${result.totalCount} passed',
    );
    expect(codingWorkspaceSource).toContain(
      '✕ Wrong Answer · ${result.passedCount} / ${result.totalCount} passed',
    );
    expect(codingWorkspaceSource).toContain(
      '⏱ Time Limit Exceeded (${JS_WORKER_TIMEOUT_MS} ms)',
    );
    expect(codingWorkspaceSource).toContain(
      'Case ${index + 1}: ${item.passed ? \'Passed ✓\' : \'Failed ✕\'}',
    );
    expect(codingWorkspaceSource).toContain('coding-result-case-pill');
    expect(codingWorkspaceSource).toContain('Actual');
    expect(codingWorkspaceSource).toContain('Status');
    expect(codingWorkspaceSource).toContain(
      'Challenge Accepted · +${xpOutcome.xpAwarded} XP earned',
    );
    expect(codingWorkspaceSource).toContain('Challenge Accepted · Already solved');
    expect(codingWorkspaceSource).toContain('Next Challenge');
    expect(codingWorkspaceSource).toContain('onOpenChallenge?.(nextChallenge.id)');
  });

  it('disables sequential result pill animation under prefers-reduced-motion', async () => {
    const fsSpecifier = 'node:fs';
    const fs = (await import(/* @vite-ignore */ fsSpecifier)) as {
      readFileSync: (path: URL, encoding: string) => string;
    };
    const css = fs.readFileSync(
      new URL('../styles/arena-ui.css', import.meta.url),
      'utf8',
    );

    expect(css).toContain('@keyframes coding-result-pill-enter');
    expect(css).toContain('.coding-result-case-pill');
    expect(css).toContain('animation: coding-result-pill-enter');

    const reducedMotionStart = css.lastIndexOf(
      '@media (prefers-reduced-motion: reduce)',
    );
    expect(reducedMotionStart).toBeGreaterThan(-1);
    const reducedMotionBlock = css.slice(reducedMotionStart);
    expect(reducedMotionBlock).toContain('.coding-result-case-pill');
    expect(reducedMotionBlock).toContain('animation: none;');
    expect(reducedMotionBlock).toContain('.coding-result-status');
    expect(reducedMotionBlock).toContain('transition: none;');
  });
});

describe('Coding Studio ledger navigation integration', () => {
  const NavigationDrivenCodingArena: React.FC = () => {
    const { mode, activeChallengeId, openChallenge, closeChallenge } =
      useArenaNavigation();
    return React.createElement(
      'div',
      { 'data-arena-mode': mode },
      React.createElement(CodingArena, {
        activeChallengeId,
        onOpenChallenge: openChallenge,
        onCloseChallenge: closeChallenge,
      }),
    );
  };

  let dom: InstalledMinimalDom;
  let createRoot: typeof import('react-dom/client').createRoot;

  beforeAll(async () => {
    dom = installMinimalDom();
    const reactDomClient = await import('react-dom/client');
    createRoot = reactDomClient.createRoot;
  });

  afterAll(() => {
    dom.restore();
  });

  afterEach(() => {
    arenaMock.snapshot.solvedChallengeIds = [];
    arenaMock.snapshot.catalog = [];
  });

  function requireElement(
    element: MinimalElement | null,
    label: string,
  ): MinimalElement {
    if (!element) throw new Error(`Expected ${label} to be rendered`);
    return element;
  }

  function findButtonByText(
    container: MinimalElement,
    text: string,
  ): MinimalElement | null {
    return (
      container
        .querySelectorAll('button')
        .find((button) => (button.textContent ?? '').trim().startsWith(text)) ?? null
    );
  }

  function findButtonByAriaLabelPrefix(
    container: MinimalElement,
    prefix: string,
  ): MinimalElement | null {
    return (
      container
        .querySelectorAll('button')
        .find((button) =>
          (button.getAttribute('aria-label') ?? '').startsWith(prefix),
        ) ?? null
    );
  }

  async function press(element: MinimalElement): Promise<void> {
    await act(async () => {
      clickElement(element);
    });
  }

  async function mountArena(): Promise<{
    container: MinimalElement;
    root: Root;
  }> {
    const container = dom.document.createElement('div');
    dom.document.body.appendChild(container);
    const root = createRoot(container as unknown as Element);
    await act(async () => {
      root.render(React.createElement(NavigationDrivenCodingArena));
    });
    return { container, root };
  }

  async function unmountArena(
    root: Root,
    container: MinimalElement,
  ): Promise<void> {
    await act(async () => {
      root.unmount();
    });
    container.parentNode?.removeChild(container);
  }

  function expectWorkspaceControls(
    workspace: MinimalElement,
    expectedTitle: string,
  ): void {
    expect(workspace.textContent).toContain(expectedTitle);
    expect(findButtonByText(workspace, 'Description')).not.toBeNull();
    expect(workspace.querySelector('[data-coding-editor-pane="true"]')).not.toBeNull();
    expect(workspace.querySelector('[data-coding-editor="true"]')).not.toBeNull();
    expect(findButtonByText(workspace, 'Run')).not.toBeNull();
    expect(findButtonByText(workspace, 'Submit')).not.toBeNull();
  }

  it('opens #01 Two Sum via Solve and #04 LRU Cache from the ledger when Supabase has no rows', async () => {
    expect(arenaMock.snapshot.catalog).toHaveLength(0);
    const { container, root } = await mountArena();
    try {
      expect(container.querySelector('[data-coding-ledger="true"]')).not.toBeNull();
      expect(container.querySelector('[data-coding-workspace="true"]')).toBeNull();

      const twoSumRow = requireElement(
        container.querySelector('tr[data-challenge-id="two-sum"]'),
        'Two Sum ledger row',
      );
      expect(twoSumRow.textContent).toContain('#01 Two Sum');
      const solveTwoSum = requireElement(
        twoSumRow.querySelector('button'),
        'Two Sum Solve button',
      );
      expect((solveTwoSum.textContent ?? '').trim()).toBe('Solve');
      await press(solveTwoSum);

      const twoSumWorkspace = requireElement(
        container.querySelector('[data-coding-workspace="true"]'),
        'Two Sum workspace',
      );
      expectWorkspaceControls(twoSumWorkspace, '#01 Two Sum');
      expect(twoSumWorkspace.textContent).toContain(
        'Return the indices of two numbers that add up to a target value.',
      );

      await press(
        requireElement(
          findButtonByText(twoSumWorkspace, 'All Problems'),
          'All Problems button',
        ),
      );
      expect(container.querySelector('[data-coding-workspace="true"]')).toBeNull();
      expect(container.querySelector('[data-coding-ledger="true"]')).not.toBeNull();

      // Clicking the ledger row itself opens the workspace as well.
      const balancedRow = requireElement(
        container.querySelector('tr[data-challenge-id="balanced-brackets"]'),
        'Balanced Bracket Checker row',
      );
      await press(balancedRow);
      const balancedWorkspace = requireElement(
        container.querySelector('[data-coding-workspace="true"]'),
        'Balanced Bracket Checker workspace',
      );
      expectWorkspaceControls(balancedWorkspace, '#02 Balanced Bracket Checker');
      await press(
        requireElement(
          findButtonByText(balancedWorkspace, 'All Problems'),
          'All Problems button',
        ),
      );

      const lruRow = requireElement(
        container.querySelector('tr[data-challenge-id="lru-cache"]'),
        'LRU Cache ledger row',
      );
      expect(lruRow.textContent).toContain('#04 LRU Cache with O(1) Operations');
      const solveLru = requireElement(
        lruRow.querySelector('button'),
        'LRU Cache Solve button',
      );
      expect((solveLru.textContent ?? '').trim()).toBe('Solve');
      await press(solveLru);

      const lruWorkspace = requireElement(
        container.querySelector('[data-coding-workspace="true"]'),
        'LRU Cache workspace',
      );
      expectWorkspaceControls(lruWorkspace, '#04 LRU Cache with O(1) Operations');
      expect(lruWorkspace.textContent).toContain(
        'Implement a Least Recently Used cache where get and put both stay O(1) on average.',
      );
    } finally {
      await unmountArena(root, container);
    }
  });

  it('navigates Prev/Next across all eight curated problems', async () => {
    const { container, root } = await mountArena();
    try {
      const twoSumButton = requireElement(
        requireElement(
          container.querySelector('tr[data-challenge-id="two-sum"]'),
          'Two Sum row',
        ).querySelector('button'),
        'Two Sum Solve button',
      );
      await press(twoSumButton);

      const expectedOrder = CODING.map(
        (challenge) =>
          `#${String(challenge.number).padStart(2, '0')} ${challenge.title}`,
      );

      for (let index = 0; index < expectedOrder.length; index += 1) {
        const workspace = requireElement(
          container.querySelector('[data-coding-workspace="true"]'),
          `workspace for ${expectedOrder[index]}`,
        );
        const heading = workspace.querySelector('h1');
        expect(heading?.textContent).toBe(expectedOrder[index]);
        if (index === expectedOrder.length - 1) break;
        const nextButton = requireElement(
          findButtonByAriaLabelPrefix(workspace, 'Next problem'),
          `Next button after ${expectedOrder[index]}`,
        );
        await press(nextButton);
      }

      const lastWorkspace = requireElement(
        container.querySelector('[data-coding-workspace="true"]'),
        'last workspace',
      );
      expect(lastWorkspace.querySelector('h1')?.textContent).toBe(expectedOrder[7]);
      await press(
        requireElement(
          findButtonByAriaLabelPrefix(lastWorkspace, 'Previous problem'),
          'Previous button on last problem',
        ),
      );
      const previousWorkspace = requireElement(
        container.querySelector('[data-coding-workspace="true"]'),
        'previous workspace',
      );
      expect(previousWorkspace.querySelector('h1')?.textContent).toBe(expectedOrder[6]);
    } finally {
      await unmountArena(root, container);
    }
  });

  it('opens workspaces from Review, mobile cards, and Quick Pick Unsolved', async () => {
    arenaMock.snapshot.solvedChallengeIds = ['two-sum'];
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0);
    const { container, root } = await mountArena();
    try {
      const twoSumRow = requireElement(
        container.querySelector('tr[data-challenge-id="two-sum"]'),
        'Two Sum row',
      );
      const reviewTwoSum = requireElement(
        twoSumRow.querySelector('button'),
        'Two Sum Review button',
      );
      expect((reviewTwoSum.textContent ?? '').trim()).toBe('Review');
      await press(reviewTwoSum);
      expectWorkspaceControls(
        requireElement(
          container.querySelector('[data-coding-workspace="true"]'),
          'Two Sum workspace',
        ),
        '#01 Two Sum',
      );
      await press(
        requireElement(
          findButtonByText(container, 'All Problems'),
          'All Problems button',
        ),
      );

      const mobileLruCard = requireElement(
        container.querySelector('button[data-challenge-id="lru-cache"]'),
        'LRU Cache mobile card',
      );
      await press(mobileLruCard);
      expectWorkspaceControls(
        requireElement(
          container.querySelector('[data-coding-workspace="true"]'),
          'LRU Cache workspace',
        ),
        '#04 LRU Cache with O(1) Operations',
      );
      await press(
        requireElement(
          findButtonByText(container, 'All Problems'),
          'All Problems button',
        ),
      );

      const quickPick = requireElement(
        findButtonByText(container, 'Quick Pick Unsolved'),
        'Quick Pick Unsolved button',
      );
      await press(quickPick);
      expectWorkspaceControls(
        requireElement(
          container.querySelector('[data-coding-workspace="true"]'),
          'Quick Pick workspace',
        ),
        '#02 Balanced Bracket Checker',
      );
    } finally {
      randomSpy.mockRestore();
      await unmountArena(root, container);
    }
  });
});
