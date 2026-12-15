import { describe, expect, it } from 'vitest';
import {
  CHALLENGE_CATALOG,
  SQL_CHALLENGES,
  challengesByCategory,
  findChallenge,
  isSqlChallenge,
  resolveChallengeId,
} from '../data/fixtures/challenges';
import {
  REASONING_ANSWER_KEYS,
  isReasoningAnswerCorrect,
} from '../data/fixtures/reasoning-key.local';
import { TYPING_PASSAGES } from '../data/fixtures/typing-texts';
import {
  CATEGORY_ACTION,
  TRUSTED_BASELINE_XP,
  XP_RULES,
  categoryXpPoints,
  challengeReceiptKey,
} from '../data/xp-rules';
import {
  createFreshState,
  submitChallengeInState,
  submitReasoningInState,
  submitSqlInState,
  totalXp,
} from '../data/local/state';
import {
  evaluateCodingChallenge,
  evaluateDebuggingChallenge,
} from '../lib/challenge-checks';
import {
  getReasoningContextTerms,
  validateExplanation,
} from '../lib/explanation-validation';
import { resolveSqlFixture } from '../lib/sql/fixtures';
import { SQL_LIMITS, byteLength } from '../lib/sql/limits';
import { compareSqlResult } from '../lib/sql/result-compare';
import { runSqlSandbox } from '../lib/sql/sandbox-runner';
import { validateSql } from '../lib/sql/sql-validate';
import { buildTypingText, requiredWordCount } from '../lib/typing';
import { TYPING_MODES, countWords } from '../lib/typing-modes';
import type { TypingSetup } from '../types/arena';

const P5_CHALLENGES = [
  {
    id: 'balanced-brackets',
    title: 'Balanced Bracket Checker',
    category: 'coding',
    difficulty: 'Easy',
    xp: 50,
    actionType: 'challenge_solved',
    duration: '15 mins',
    language: 'typescript',
    description: 'Check whether every bracket in a string closes in the correct order.',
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
    description: 'Merge overlapping or touching intervals into one sorted list.',
  },
  {
    id: 'debug-async-foreach',
    title: 'Async Work Finishes Early',
    category: 'debugging',
    difficulty: 'Easy',
    xp: 50,
    actionType: 'debugging_solved',
    duration: '8 mins',
    language: 'javascript',
    description: 'A batch helper logs completion before its async saves have finished.',
  },
  {
    id: 'debug-state-mutation',
    title: 'Checklist Will Not Refresh',
    category: 'debugging',
    difficulty: 'Medium',
    xp: 50,
    actionType: 'debugging_solved',
    duration: '10 mins',
    language: 'typescript',
    description:
      'Adding a task changes the array in memory but the screen never shows the new item.',
  },
  {
    id: 'sql-missing-module',
    title: 'Students Missing a Required Module',
    category: 'sql',
    difficulty: 'Easy',
    xp: 40,
    actionType: 'sql_blitz_solved',
    duration: '12 mins',
    language: 'sql',
    description: 'Find students who have not completed one required module.',
  },
  {
    id: 'sql-above-track-average',
    title: 'Above-Average Learners per Track',
    category: 'sql',
    difficulty: 'Medium',
    xp: 40,
    actionType: 'sql_blitz_solved',
    duration: '15 mins',
    language: 'sql',
    description:
      'List learners whose score is strictly above the average for their own track.',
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
  },
] as const;

const EXISTING_CHALLENGE_SNAPSHOTS = [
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
  },
  {
    id: 'debug-stale-closure',
    title: 'Stale Callback Timer',
    category: 'debugging',
    difficulty: 'Hard',
    xp: 50,
    actionType: 'debugging_solved',
    duration: '10 mins',
    language: 'typescript',
    description: 'A polling hook keeps calling an old callback after the prop changes.',
  },
  {
    id: 'debug-effect-deps',
    title: 'Runaway Fetch Effect',
    category: 'debugging',
    difficulty: 'Medium',
    xp: 50,
    actionType: 'debugging_solved',
    duration: '10 mins',
    language: 'typescript',
    description: 'A component re-fetches in an endless loop after every render.',
  },
  {
    id: 'sql-top-earners',
    title: 'Top 3 Performers per Cohort',
    category: 'sql',
    difficulty: 'Easy',
    xp: 40,
    actionType: 'sql_blitz_solved',
    duration: '15 mins',
    language: 'sql',
    description:
      'Return the top three ranked students in every batch using a window function.',
    aliases: ['ch-sql'],
  },
  {
    id: 'sql-cohort-revenue',
    title: 'Cohort Revenue Rollup',
    category: 'sql',
    difficulty: 'Medium',
    xp: 40,
    actionType: 'sql_blitz_solved',
    duration: '15 mins',
    language: 'sql',
    description: 'Join two tables and total the payments collected for each cohort.',
  },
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
  },
] as const;

const ORIGINAL_TYPING_PASSAGES = [
  `The morning light moved slowly across the classroom walls while the students finished their notes. A quiet hum came from the old projector, and someone near the window traced a line of clouds with a pencil. By the time the bell rang, the room had filled with the small sounds of chairs sliding back and pages turning. Outside, the street was already busy with bicycles, delivery vans, and people walking quickly toward their first appointments of the day.`,
  `Learning to type well is less about speed than about rhythm. When your hands settle into a steady pattern, the words arrive without much effort and your attention can stay on the meaning instead of the keys. Short daily sessions help more than long occasional ones, because the fingers remember repeated motion far better than sudden effort. Take a breath, keep your wrists relaxed, and let accuracy lead. Speed follows naturally once mistakes become rare.`,
  `The library opened early on Saturdays, and the first visitors were usually people who wanted a quiet table before the city woke up. A few brought coffee, others carried notebooks filled with half-finished plans, and one man always arrived with the same worn green folder. Nobody knew what he worked on, but he never missed a week. By noon the reading room was full, and the only sound was the soft turning of pages under the tall windows.`,
  `Good software rarely comes from a single brilliant idea. It grows from many small decisions made carefully over time. A clear name for a function, a test that catches an edge case, a comment that explains why something is unusual: these details look minor on their own, yet together they decide whether the next person can understand the work. Teams that respect small improvements tend to build systems that last longer and change more safely.`,
  `Rain began just after the evening market opened, soft at first and then steady enough to send people under the awnings. The vegetable seller laughed and moved her crates closer to the wall, while a group of children splashed through the shallow water near the steps. Within minutes the street smelled of wet stone and fresh herbs, and the lamps reflected in long yellow lines across the pavement. Nobody seemed in a hurry to leave.`,
];

const P5_TYPING_PASSAGES = [
  `The small bakery on the corner opened before sunrise, and the smell of warm bread drifted down the quiet street. A delivery rider parked his bicycle near the door and carried two trays inside while the baker wiped flour from the counter. By seven o'clock a short line had formed, and neighbours greeted each other with easy smiles as they waited for their usual loaves.`,
  `Every Sunday afternoon a group of volunteers meets at the community garden to tidy the beds and share seeds. They pull weeds, water the young plants, and repair the wooden fence that separates the garden from the lane. Newcomers are always welcome, and someone usually brings a flask of tea for everyone to enjoy when the work is done.`,
  `The train slipped quietly out of the station while the last passengers found their seats. A student opened a notebook, an older man unfolded a newspaper, and a child watched the fields pass by through the window. For a while nobody spoke, and the gentle rhythm of the wheels made the long journey feel calm and unhurried.`,
];

const GOOD_BALANCED_BRACKETS = `export function isBalanced(input: string): boolean {
  const stack: string[] = [];
  const open = '([{';
  const matching: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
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
}`;

const GOOD_MERGE_INTERVALS = `function mergeIntervals(intervals) {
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
}`;

const P5_DEBUGGING_CASES = [
  {
    id: 'debug-async-foreach',
    optionId: 'a',
    explanations: [
      'forEach ignores the promises returned by the async callback, so saveAll logs completion before the saves finish; await Promise.all over a map instead.',
      "The async callback's promises are dropped by forEach, so the code moves on before the saves complete; wait on Promise.all with map instead.",
    ],
    keywordOnly: 'promise forEach await promise forEach await promise forEach await',
  },
  {
    id: 'debug-state-mutation',
    optionId: 'c',
    explanations: [
      'React compares the old and new state with Object.is, but push mutates the same array reference, so setTasks is ignored until you copy it with spread.',
      'Because push changes the same array in place, React receives an identical reference and does not detect a new state value, so you should return a copied array with spread.',
    ],
    keywordOnly:
      'mutation reference render mutation reference render mutation reference render',
  },
] as const;

const P5_REASONING_CASES = [
  {
    id: 'logic-number-sequence',
    optionId: 'c',
    explanations: [
      'The gaps between consecutive terms grow by two each time, so add twelve to thirty and choose forty-two.',
      'Each jump increases by two more than the last, so the next term is thirty plus twelve, which equals forty-two.',
    ],
    keywordOnly: 'gap gap gap gap gap gap gap gap',
  },
  {
    id: 'logic-race-order',
    optionId: 'b',
    explanations: [
      'Priya is fourth, so Sam cannot be third because Maya must finish exactly one place behind Sam, leaving Noah first and Sam second.',
      'Since Priya must be last, the only valid ranks place Noah first followed by Sam, then Maya exactly one position behind him.',
    ],
    keywordOnly: 'order order order order order order order order',
  },
  {
    id: 'logic-survey-overlap',
    optionId: 'c',
    explanations: [
      'Subtract the seven students who play neither sport from forty to get thirty-three, then subtract that from the sum of twenty-five and eighteen to get ten.',
      'There are thirty-three students in at least one sport after removing the seven who play neither; subtracting that union size from twenty-five plus eighteen gives ten in the overlap.',
    ],
    keywordOnly: 'overlap overlap overlap overlap overlap overlap overlap overlap',
  },
] as const;

const IRRELEVANT_EXPLANATION =
  'This response contains plenty of ordinary words yet discusses nothing about the actual puzzle.';

const P5_SQL_REFERENCE_QUERIES: Record<string, string> = {
  'sql-missing-module': `SELECT s.full_name
FROM students s
LEFT JOIN module_completions mc
  ON mc.student_id = s.id AND mc.module_code = 'SQL Basics'
WHERE s.track = 'Full-Stack React & .NET' AND mc.id IS NULL
ORDER BY s.full_name;`,
  'sql-above-track-average': `WITH scored AS (
  SELECT track, student_name, score,
         AVG(score) OVER (PARTITION BY track) AS track_avg
  FROM learner_scores
)
SELECT track, student_name, score
FROM scored
WHERE score > track_avg
ORDER BY track, score DESC, student_name;`,
};

describe('P5 catalog additions', () => {
  it('registers exactly the intended additions and preserves catalog uniqueness', () => {
    expect(P5_CHALLENGES).toHaveLength(9);
    expect(CHALLENGE_CATALOG).toHaveLength(20);
    expect(challengesByCategory('coding').map((challenge) => challenge.id)).toEqual([
      'lru-cache',
      'debounce-hook',
      'balanced-brackets',
      'merge-intervals',
    ]);
    expect(challengesByCategory('debugging').map((challenge) => challenge.id)).toEqual([
      'debug-stale-closure',
      'debug-effect-deps',
      'debug-async-foreach',
      'debug-state-mutation',
    ]);
    expect(challengesByCategory('sql').map((challenge) => challenge.id)).toEqual([
      'sql-top-earners',
      'sql-cohort-revenue',
      'sql-missing-module',
      'sql-above-track-average',
    ]);
    expect(challengesByCategory('logic').map((challenge) => challenge.id)).toEqual([
      'logic-scheduling',
      'logic-race-condition',
      'logic-complexity',
      'logic-sql-null',
      'logic-idempotency',
      'logic-number-sequence',
      'logic-race-order',
      'logic-survey-overlap',
    ]);

    const ids = CHALLENGE_CATALOG.map((challenge) => challenge.id);
    expect(new Set(ids).size).toBe(ids.length);
    const idSet = new Set(ids);
    const aliases = CHALLENGE_CATALOG.flatMap((challenge) => challenge.aliases ?? []);
    expect(new Set(aliases).size).toBe(aliases.length);
    for (const alias of aliases) expect(idSet.has(alias)).toBe(false);
  });

  it('fills P5 presentation metadata and matches trusted XP/action rules', () => {
    for (const expected of P5_CHALLENGES) {
      const challenge = findChallenge(expected.id);
      expect(challenge).toBeDefined();
      if (!challenge) continue;

      expect(challenge).toMatchObject({
        id: expected.id,
        title: expected.title,
        category: expected.category,
        difficulty: expected.difficulty,
        xp: expected.xp,
        actionType: expected.actionType,
        duration: expected.duration,
        language: expected.language,
        description: expected.description,
      });
      expect(challenge.actionType).toBe(CATEGORY_ACTION[challenge.category]);
      expect(challenge.xp).toBe(XP_RULES[challenge.actionType]);
      expect(challenge.xp).toBe(categoryXpPoints(challenge.category));
      expect(challenge.promptDetails.trim().length).toBeGreaterThan(0);
      expect(challenge.starterCode.trim().length).toBeGreaterThan(0);
      expect(challenge.hint.trim().length).toBeGreaterThan(0);
      if (challenge.category === 'logic') {
        expect(challenge.testCases).toEqual([]);
      } else {
        expect(challenge.testCases.length).toBeGreaterThan(0);
        expect(
          challenge.testCases.every(
            (testCase) => testCase.label && testCase.input && testCase.expected,
          ),
        ).toBe(true);
      }
      expect(findChallenge(expected.id)?.id).toBe(expected.id);
      expect(resolveChallengeId(expected.id)).toBe(expected.id);
      expect(isSqlChallenge(challenge)).toBe(expected.category === 'sql');
    }
  });

  it('keeps all existing challenges and their metadata unchanged', () => {
    for (const expected of EXISTING_CHALLENGE_SNAPSHOTS) {
      const challenge = findChallenge(expected.id);
      expect(challenge).toBeDefined();
      if (!challenge) continue;
      expect(challenge).toMatchObject({
        id: expected.id,
        title: expected.title,
        category: expected.category,
        difficulty: expected.difficulty,
        xp: expected.xp,
        actionType: expected.actionType,
        duration: expected.duration,
        language: expected.language,
        description: expected.description,
      });
      if ('aliases' in expected) {
        expect(challenge.aliases).toEqual([...expected.aliases]);
      }
    }
    expect(findChallenge('ch-lru')?.id).toBe('lru-cache');
    expect(findChallenge('ch-sql')?.id).toBe('sql-top-earners');
    expect(findChallenge('ch-logic')?.id).toBe('logic-scheduling');
    expect(findChallenge('unknown-challenge')).toBeUndefined();
  });

  it('provides four unique options for every new debugging and reasoning challenge', () => {
    for (const expected of P5_CHALLENGES.filter(
      (challenge) => challenge.category === 'debugging' || challenge.category === 'logic',
    )) {
      const challenge = findChallenge(expected.id);
      expect(challenge?.options).toHaveLength(4);
      const options = challenge?.options ?? [];
      expect(new Set(options.map((option) => option.id)).size).toBe(4);
      for (const option of options) {
        expect(option.id.length).toBeGreaterThan(0);
        expect(option.label.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('P5 coding challenges', () => {
  const cases = [
    { id: 'balanced-brackets', reference: GOOD_BALANCED_BRACKETS },
    { id: 'merge-intervals', reference: GOOD_MERGE_INTERVALS },
  ];

  for (const item of cases) {
    it(`accepts a reference solution and rejects starter code for ${item.id}`, () => {
      const evaluation = evaluateCodingChallenge(item.id, item.reference);
      expect(evaluation.checks.every((check) => check.passed)).toBe(true);
      expect(evaluation.passed).toBe(true);

      const starter = findChallenge(item.id)?.starterCode ?? '';
      const starterEvaluation = evaluateCodingChallenge(item.id, starter);
      expect(starterEvaluation.passed).toBe(false);
      expect(starterEvaluation.checks.some((check) => !check.passed)).toBe(true);
    });

    it(`awards ${item.id} XP once through the existing submission flow`, () => {
      const first = submitChallengeInState(createFreshState(), {
        challengeId: item.id,
        code: item.reference,
      });
      expect(first.passed).toBe(true);
      expect(first.xpAwarded).toBe(XP_RULES.challenge_solved);
      expect(first.alreadyClaimed).toBe(false);
      expect(first.state.rewardReceipts).toHaveLength(1);
      expect(first.state.rewardReceipts[0]).toMatchObject({
        key: challengeReceiptKey(item.id, 'coding'),
        actionType: 'challenge_solved',
        referenceId: item.id,
        points: XP_RULES.challenge_solved,
      });

      const second = submitChallengeInState(first.state, {
        challengeId: item.id,
        code: item.reference,
      });
      expect(second.passed).toBe(true);
      expect(second.xpAwarded).toBe(0);
      expect(second.alreadyClaimed).toBe(true);
      expect(second.state.rewardReceipts).toHaveLength(1);
      expect(totalXp(second.state)).toBe(TRUSTED_BASELINE_XP + XP_RULES.challenge_solved);
    });
  }

  it('rejects incomplete code even when comments mention every required term', () => {
    const commentOnly = `// Sort a copy of intervals with .sort and .push [0] [1] Math.max return result;
function mergeIntervals(intervals) { return intervals; }`;
    const evaluation = evaluateCodingChallenge('merge-intervals', commentOnly);
    expect(evaluation.passed).toBe(false);
    expect(
      evaluation.checks.find((check) => check.label.includes('Sorts intervals'))?.passed,
    ).toBe(false);
  });
});

describe('P5 debugging challenges', () => {
  for (const item of P5_DEBUGGING_CASES) {
    it(`accepts valid paraphrases and rejects invalid explanations for ${item.id}`, () => {
      const challenge = findChallenge(item.id);
      expect(challenge?.category).toBe('debugging');
      const correctOption = challenge?.options?.find((option) => option.id === item.optionId);
      expect(correctOption).toBeDefined();

      for (const explanation of item.explanations) {
        const evaluation = evaluateDebuggingChallenge(item.id, item.optionId, explanation);
        expect(evaluation.checks.every((check) => check.passed)).toBe(true);
        expect(evaluation.passed).toBe(true);
      }

      const wrongOption = challenge?.options?.find((option) => option.id !== item.optionId)?.id;
      expect(wrongOption).toBeDefined();
      const wrongOptionEvaluation = evaluateDebuggingChallenge(
        item.id,
        wrongOption,
        item.explanations[0],
      );
      expect(wrongOptionEvaluation.passed).toBe(false);
      expect(
        wrongOptionEvaluation.checks.find((check) => check.label.includes('Root cause'))?.passed,
      ).toBe(false);

      const emptyEvaluation = evaluateDebuggingChallenge(item.id, item.optionId, '');
      expect(emptyEvaluation.passed).toBe(false);
      expect(
        emptyEvaluation.checks.find((check) => check.label.includes('at least'))?.passed,
      ).toBe(false);

      const shortEvaluation = evaluateDebuggingChallenge(item.id, item.optionId, 'too short');
      expect(shortEvaluation.passed).toBe(false);

      const keywordEvaluation = evaluateDebuggingChallenge(
        item.id,
        item.optionId,
        item.keywordOnly,
      );
      expect(keywordEvaluation.passed).toBe(false);
      expect(
        keywordEvaluation.checks.find((check) => check.label.includes('at least'))?.passed,
      ).toBe(true);
      expect(
        keywordEvaluation.checks.find((check) => check.label.includes('mechanism'))?.passed,
      ).toBe(false);

      const irrelevantEvaluation = evaluateDebuggingChallenge(
        item.id,
        item.optionId,
        IRRELEVANT_EXPLANATION,
      );
      expect(irrelevantEvaluation.passed).toBe(false);
      expect(
        irrelevantEvaluation.checks.find((check) => check.label.includes('mechanism'))?.passed,
      ).toBe(false);
    });

    it(`awards ${item.id} XP once through the existing submission flow`, () => {
      const first = submitChallengeInState(createFreshState(), {
        challengeId: item.id,
        optionId: item.optionId,
        explanation: item.explanations[0],
      });
      expect(first.passed).toBe(true);
      expect(first.xpAwarded).toBe(XP_RULES.debugging_solved);
      expect(first.alreadyClaimed).toBe(false);
      expect(first.state.rewardReceipts).toHaveLength(1);
      expect(first.state.rewardReceipts[0]).toMatchObject({
        key: challengeReceiptKey(item.id, 'debugging'),
        actionType: 'debugging_solved',
        referenceId: item.id,
        points: XP_RULES.debugging_solved,
      });

      const second = submitChallengeInState(first.state, {
        challengeId: item.id,
        optionId: item.optionId,
        explanation: item.explanations[0],
      });
      expect(second.passed).toBe(true);
      expect(second.xpAwarded).toBe(0);
      expect(second.alreadyClaimed).toBe(true);
      expect(second.state.rewardReceipts).toHaveLength(1);
      expect(totalXp(second.state)).toBe(TRUSTED_BASELINE_XP + XP_RULES.debugging_solved);
    });
  }
});

describe('P5 reasoning challenges', () => {
  for (const item of P5_REASONING_CASES) {
    it(`uses the correct local answer key and context terms for ${item.id}`, () => {
      expect(REASONING_ANSWER_KEYS[item.id]).toBe(item.optionId);
      expect(getReasoningContextTerms(item.id).length).toBeGreaterThan(0);
      expect(isReasoningAnswerCorrect(item.id, item.optionId)).toBe(true);

      const challenge = findChallenge(item.id);
      expect(challenge?.category).toBe('logic');
      for (const option of challenge?.options ?? []) {
        if (option.id === item.optionId) continue;
        expect(isReasoningAnswerCorrect(item.id, option.id)).toBe(false);
      }
    });

    it(`accepts legitimate reasoning paraphrases for ${item.id}`, () => {
      const challenge = findChallenge(item.id);
      if (!challenge) return;
      for (const explanation of item.explanations) {
        const validation = validateExplanation({
          explanation,
          contextTerms: getReasoningContextTerms(item.id),
        });
        expect(validation.words).toBeGreaterThanOrEqual(8);
        expect(validation.relevant).toBe(true);
        expect(validation.keywordOnly).toBe(false);

        const result = submitReasoningInState(createFreshState(), {
          challengeId: item.id,
          optionId: item.optionId,
          explanation,
        });
        expect(result.checks.every((check) => check.passed)).toBe(true);
        expect(result.passed).toBe(true);
      }
    });

    it(`rejects empty, short, keyword-only and irrelevant explanations for ${item.id}`, () => {
      const challenge = findChallenge(item.id);
      if (!challenge) return;
      const wrongOption = challenge.options?.find((option) => option.id !== item.optionId)?.id;
      expect(wrongOption).toBeDefined();

      const wrongAnswer = submitReasoningInState(createFreshState(), {
        challengeId: item.id,
        optionId: wrongOption ?? '',
        explanation: item.explanations[0],
      });
      expect(wrongAnswer.passed).toBe(false);
      expect(wrongAnswer.xpAwarded).toBe(0);
      expect(
        wrongAnswer.checks.find((check) => check.label.includes('Correct answer'))?.passed,
      ).toBe(false);
      expect(wrongAnswer.state.rewardReceipts).toHaveLength(0);

      const empty = submitReasoningInState(createFreshState(), {
        challengeId: item.id,
        optionId: item.optionId,
        explanation: '',
      });
      expect(empty.passed).toBe(false);
      expect(empty.checks.find((check) => check.label.includes('at least'))?.passed).toBe(false);
      expect(empty.checks.find((check) => check.label.includes('addresses'))?.passed).toBe(false);
      expect(empty.checks.find((check) => check.label.includes('keyword'))?.passed).toBe(false);

      const short = submitReasoningInState(createFreshState(), {
        challengeId: item.id,
        optionId: item.optionId,
        explanation: 'too short',
      });
      expect(short.passed).toBe(false);

      const keywordOnly = submitReasoningInState(createFreshState(), {
        challengeId: item.id,
        optionId: item.optionId,
        explanation: item.keywordOnly,
      });
      expect(keywordOnly.passed).toBe(false);
      expect(keywordOnly.xpAwarded).toBe(0);
      expect(
        keywordOnly.checks.find((check) => check.label.includes('Correct answer'))?.passed,
      ).toBe(true);
      expect(keywordOnly.checks.find((check) => check.label.includes('at least'))?.passed).toBe(
        true,
      );
      expect(keywordOnly.checks.find((check) => check.label.includes('addresses'))?.passed).toBe(
        true,
      );
      expect(keywordOnly.checks.find((check) => check.label.includes('keyword'))?.passed).toBe(
        false,
      );

      const irrelevant = submitReasoningInState(createFreshState(), {
        challengeId: item.id,
        optionId: item.optionId,
        explanation: IRRELEVANT_EXPLANATION,
      });
      expect(irrelevant.passed).toBe(false);
      expect(
        irrelevant.checks.find((check) => check.label.includes('addresses'))?.passed,
      ).toBe(false);
    });

    it(`awards ${item.id} XP once through the existing submission flow`, () => {
      const first = submitReasoningInState(createFreshState(), {
        challengeId: item.id,
        optionId: item.optionId,
        explanation: item.explanations[0],
      });
      expect(first.passed).toBe(true);
      expect(first.xpAwarded).toBe(XP_RULES.reasoning_solved);
      expect(first.alreadyClaimed).toBe(false);
      expect(first.state.rewardReceipts).toHaveLength(1);
      expect(first.state.rewardReceipts[0]).toMatchObject({
        key: challengeReceiptKey(item.id, 'logic'),
        actionType: 'reasoning_solved',
        referenceId: item.id,
        points: XP_RULES.reasoning_solved,
      });

      const second = submitReasoningInState(first.state, {
        challengeId: item.id,
        optionId: item.optionId,
        explanation: item.explanations[0],
      });
      expect(second.passed).toBe(true);
      expect(second.xpAwarded).toBe(0);
      expect(second.alreadyClaimed).toBe(true);
      expect(second.state.rewardReceipts).toHaveLength(1);
      expect(totalXp(second.state)).toBe(TRUSTED_BASELINE_XP + XP_RULES.reasoning_solved);
    });
  }
});

describe('P5 SQL challenges', () => {
  it('uses canonical ids, trusted local fixtures, AST validation and size limits', () => {
    expect(SQL_CHALLENGES.map((challenge) => challenge.id)).toEqual([
      'sql-top-earners',
      'sql-cohort-revenue',
      'sql-missing-module',
      'sql-above-track-average',
    ]);

    for (const expected of P5_CHALLENGES.filter((challenge) => challenge.category === 'sql')) {
      const challenge = findChallenge(expected.id);
      expect(challenge).toBeDefined();
      if (!challenge || !isSqlChallenge(challenge)) continue;

      const resolved = resolveSqlFixture(expected.id);
      expect(resolved.ok).toBe(true);
      if (resolved.ok) {
        expect(resolved.fixture.challengeId).toBe(expected.id);
        expect(resolved.fixture.schemaSql).toBe(challenge.schemaSql);
        expect(resolved.fixture.seedSql).toBe(challenge.seedSql);
        expect(resolved.fixture.schemaBytes).toBeLessThanOrEqual(SQL_LIMITS.schemaBytes);
        expect(resolved.fixture.seedBytes).toBeLessThanOrEqual(SQL_LIMITS.seedBytes);
        expect(resolved.fixture.schemaBytes + resolved.fixture.seedBytes).toBeLessThanOrEqual(
          SQL_LIMITS.requestBytes,
        );
      }

      const schemaBytes = byteLength(challenge.schemaSql);
      const seedBytes = byteLength(challenge.seedSql);
      expect(schemaBytes).toBeGreaterThan(0);
      expect(seedBytes).toBeGreaterThan(0);
      expect(schemaBytes).toBeLessThanOrEqual(SQL_LIMITS.schemaBytes);
      expect(seedBytes).toBeLessThanOrEqual(SQL_LIMITS.seedBytes);
      expect(schemaBytes + seedBytes).toBeLessThanOrEqual(SQL_LIMITS.requestBytes);

      const query = P5_SQL_REFERENCE_QUERIES[expected.id];
      expect(query).toBeDefined();
      if (!query) continue;
      expect(byteLength(query)).toBeLessThanOrEqual(SQL_LIMITS.queryBytes);
      expect(query.length).toBeLessThanOrEqual(SQL_LIMITS.queryChars);
      expect(challenge.starterCode.length).toBeLessThanOrEqual(SQL_LIMITS.queryChars);
      expect(byteLength(challenge.starterCode)).toBeLessThanOrEqual(SQL_LIMITS.queryBytes);
      expect(validateSql(query).ok).toBe(true);
      expect(challenge.expected.columns.length).toBeGreaterThan(0);
      expect(challenge.expected.rows.length).toBeGreaterThan(0);
      for (const row of challenge.expected.rows) {
        expect(row).toHaveLength(challenge.expected.columns.length);
      }
    }

    expect(resolveSqlFixture('ch-sql').ok).toBe(false);
    expect(resolveSqlFixture('sql-missing-module ').ok).toBe(false);
    expect(resolveSqlFixture('sql-above-track-average-alias').ok).toBe(false);
    expect(resolveSqlFixture('SQL-MISSING-MODULE').ok).toBe(false);
  });

  it('executes P5 reference queries through trusted fixtures and matches expected tables', async () => {
    for (const expected of P5_CHALLENGES.filter((challenge) => challenge.category === 'sql')) {
      const challenge = findChallenge(expected.id);
      expect(challenge).toBeDefined();
      if (!challenge || !isSqlChallenge(challenge)) continue;
      const query = P5_SQL_REFERENCE_QUERIES[expected.id];
      expect(query).toBeDefined();
      if (!query) continue;

      const response = await runSqlSandbox({
        id: 501,
        challengeId: expected.id,
        userSql: query,
      });
      expect(response.ok).toBe(true);
      if (!response.ok) continue;
      expect(compareSqlResult({ columns: response.columns, rows: response.rows }, challenge.expected)).toMatchObject({
        columnsMatch: true,
        rowCountMatch: true,
        rowsMatch: true,
        passed: true,
      });
    }
  }, 60_000);

  it('awards SQL reference solutions once and rejects wrong result tables', () => {
    for (const expected of P5_CHALLENGES.filter((challenge) => challenge.category === 'sql')) {
      const challenge = findChallenge(expected.id);
      expect(challenge).toBeDefined();
      if (!challenge || !isSqlChallenge(challenge)) continue;
      const query = P5_SQL_REFERENCE_QUERIES[expected.id];
      if (!query) continue;

      const rejected = submitSqlInState(createFreshState(), {
        challengeId: expected.id,
        query,
        columns: challenge.expected.columns,
        rows: challenge.expected.rows.slice(1),
        valid: true,
      });
      expect(rejected.passed).toBe(false);
      expect(rejected.xpAwarded).toBe(0);
      expect(rejected.state.rewardReceipts).toHaveLength(0);

      const first = submitSqlInState(createFreshState(), {
        challengeId: expected.id,
        query,
        columns: challenge.expected.columns,
        rows: challenge.expected.rows,
        valid: true,
      });
      expect(first.passed).toBe(true);
      expect(first.xpAwarded).toBe(XP_RULES.sql_blitz_solved);
      expect(first.alreadyClaimed).toBe(false);
      expect(first.state.rewardReceipts).toHaveLength(1);
      expect(first.state.rewardReceipts[0]).toMatchObject({
        key: challengeReceiptKey(expected.id, 'sql'),
        actionType: 'sql_blitz_solved',
        referenceId: expected.id,
        points: XP_RULES.sql_blitz_solved,
      });

      const second = submitSqlInState(first.state, {
        challengeId: expected.id,
        query,
        columns: challenge.expected.columns,
        rows: challenge.expected.rows,
        valid: true,
      });
      expect(second.passed).toBe(true);
      expect(second.xpAwarded).toBe(0);
      expect(second.alreadyClaimed).toBe(true);
      expect(second.state.rewardReceipts).toHaveLength(1);
      expect(totalXp(second.state)).toBe(TRUSTED_BASELINE_XP + XP_RULES.sql_blitz_solved);
    }
  });
});

describe('P5 typing passages', () => {
  it('adds three unique plain-English passages and preserves the original five', () => {
    expect(TYPING_PASSAGES).toHaveLength(8);
    expect(new Set(TYPING_PASSAGES).size).toBe(8);
    expect(TYPING_PASSAGES.slice(0, 5)).toEqual(ORIGINAL_TYPING_PASSAGES);
    expect(TYPING_PASSAGES.slice(5)).toEqual(P5_TYPING_PASSAGES);

    for (const passage of TYPING_PASSAGES) {
      expect(passage.trim().length).toBeGreaterThan(0);
      expect(countWords(passage)).toBeGreaterThanOrEqual(20);
      for (const codeToken of ['`', '{', '}', '[', ']', '=', '<', '>']) {
        expect(passage).not.toContain(codeToken);
      }
    }
  });

  it('builds playable typing text for every mode and every registered passage', () => {
    for (const mode of TYPING_MODES) {
      const setup: TypingSetup = {
        modeId: mode.id,
        targetType: mode.targetType,
        targetValue: mode.targetValue,
      };
      const text = buildTypingText(setup);
      expect(text.trim().length).toBeGreaterThan(0);
      if (setup.targetType === 'words') {
        expect(countWords(text)).toBe(setup.targetValue);
      } else {
        expect(countWords(text)).toBe(requiredWordCount(setup));
      }
    }

    for (const passage of TYPING_PASSAGES) {
      const setup: TypingSetup = {
        modeId: 'custom',
        targetType: 'time',
        targetValue: 15,
        passage,
      };
      const text = buildTypingText(setup);
      expect(text.startsWith(passage.split(/\s+/).slice(0, 5).join(' '))).toBe(true);
      expect(countWords(text)).toBe(requiredWordCount(setup));
    }

    const customWords: TypingSetup = {
      modeId: 'custom',
      targetType: 'words',
      targetValue: 12,
      passage: P5_TYPING_PASSAGES[0],
    };
    expect(countWords(buildTypingText(customWords))).toBe(12);
  });
});
