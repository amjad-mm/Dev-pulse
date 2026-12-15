import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ArenaPersistedState,
  SqlAttemptInput,
  TypingModeId,
  TypingAttemptInput,
} from '../types/arena';
import {
  ARENA_SCHEMA_VERSION,
  achievementViews,
  createFreshState,
  earnedXp,
  recordTypingAttemptInState,
  resetProgressInState,
  solvedChallengeIds,
  submitChallengeInState,
  submitReasoningInState,
  submitSqlInState,
  totalXp,
} from '../data/local/state';
import {
  TRUSTED_BASELINE_XP,
  XP_RULES,
  challengeReceiptKey,
  typingReceiptKey,
} from '../data/xp-rules';
import { findChallenge } from '../data/fixtures/challenges';

const NOW = '2026-01-15T10:00:00.000Z';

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

const TYPING_INPUT: TypingAttemptInput = {
  modeId: 'time-15',
  targetType: 'time',
  targetValue: 15,
  wpm: 60,
  accuracy: 98,
  correctChars: 75,
  typedChars: 76,
  durationSec: 15,
};

const REASONING_INPUT = {
  challengeId: 'logic-scheduling',
  optionId: 'b',
  explanation: 'The chain D A B C satisfies every ordering constraint',
};

const DEBUGGING_INPUT = {
  challengeId: 'debug-stale-closure',
  optionId: 'b',
  explanation: 'The empty dependency array keeps the ref closure on the latest callback',
};

function sqlInput(overrides: Partial<SqlAttemptInput> = {}): SqlAttemptInput {
  const challenge = findChallenge('sql-top-earners');
  if (!challenge || challenge.category !== 'sql') {
    throw new Error('SQL fixture is missing from the challenge catalog.');
  }
  return {
    challengeId: 'sql-top-earners',
    query: 'SELECT batch_code, student_name, xp FROM student_scores',
    columns: challenge.expected.columns,
    rows: challenge.expected.rows,
    valid: true,
    ...overrides,
  };
}

function unlockedIds(state: ArenaPersistedState): string[] {
  return achievementViews(state)
    .filter((view) => view.unlocked)
    .map((view) => view.id);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createFreshState', () => {
  it('starts with the trusted baseline and current schema', () => {
    const state = createFreshState();
    expect(state.schemaVersion).toBe(ARENA_SCHEMA_VERSION);
    expect(state.baselineXp).toBe(TRUSTED_BASELINE_XP);
    expect(totalXp(state)).toBe(TRUSTED_BASELINE_XP);
    expect(state.rewardReceipts).toEqual([]);
    expect(state.typingRewardEvidence).toEqual([]);
    expect(state.progress.submissions).toEqual([]);
    expect(state.progress.typingAttempts).toEqual([]);
    expect(state.progress.achievements).toEqual([]);
  });
});

describe('submitChallengeInState', () => {
  it('awards coding XP on the first pass only', () => {
    const first = submitChallengeInState(createFreshState(), {
      challengeId: 'lru-cache',
      code: GOOD_LRU,
    });
    expect(first.passed).toBe(true);
    expect(first.xpAwarded).toBe(XP_RULES.challenge_solved);
    expect(first.alreadyClaimed).toBe(false);
    expect(first.sandboxValid).toBe(true);
    expect(first.state.rewardReceipts).toEqual([
      {
        key: challengeReceiptKey('lru-cache', 'coding'),
        actionType: 'challenge_solved',
        referenceId: 'lru-cache',
        points: XP_RULES.challenge_solved,
        awardedAt: NOW,
      },
    ]);
    expect(first.state.progress.submissions).toHaveLength(1);
    expect(totalXp(first.state)).toBe(TRUSTED_BASELINE_XP + XP_RULES.challenge_solved);

    const repeat = submitChallengeInState(first.state, {
      challengeId: 'lru-cache',
      code: GOOD_LRU,
    });
    expect(repeat.passed).toBe(true);
    expect(repeat.xpAwarded).toBe(0);
    expect(repeat.alreadyClaimed).toBe(true);
    expect(repeat.state.rewardReceipts).toHaveLength(1);
    expect(repeat.state.progress.submissions).toHaveLength(2);
    expect(totalXp(repeat.state)).toBe(TRUSTED_BASELINE_XP + XP_RULES.challenge_solved);
  });

  it('does not award XP for the incomplete starter code', () => {
    const starter = findChallenge('lru-cache')?.starterCode ?? '';
    const result = submitChallengeInState(createFreshState(), {
      challengeId: 'lru-cache',
      code: starter,
    });
    expect(result.passed).toBe(false);
    expect(result.xpAwarded).toBe(0);
    expect(result.state.rewardReceipts).toEqual([]);
    expect(totalXp(result.state)).toBe(TRUSTED_BASELINE_XP);
  });

  it('rejects a challenge outside the coding and debugging categories', () => {
    const result = submitChallengeInState(createFreshState(), {
      challengeId: 'logic-scheduling',
      code: 'anything',
    });
    expect(result.passed).toBe(false);
    expect(result.xpAwarded).toBe(0);
    expect(result.sandboxValid).toBe(false);
    expect(result.checks[0].label).toBe('Unknown coding or debugging challenge');
  });

  it('awards debugging XP once and records the selected option', () => {
    const first = submitChallengeInState(createFreshState(), DEBUGGING_INPUT);
    expect(first.passed).toBe(true);
    expect(first.xpAwarded).toBe(XP_RULES.debugging_solved);
    expect(first.state.rewardReceipts[0].actionType).toBe('debugging_solved');
    expect(first.state.progress.submissions[0].detail).toBe('Selected B');

    const repeat = submitChallengeInState(first.state, DEBUGGING_INPUT);
    expect(repeat.xpAwarded).toBe(0);
    expect(repeat.alreadyClaimed).toBe(true);

    const wrong = submitChallengeInState(createFreshState(), {
      ...DEBUGGING_INPUT,
      optionId: 'a',
    });
    expect(wrong.passed).toBe(false);
    expect(wrong.xpAwarded).toBe(0);
    expect(wrong.state.rewardReceipts).toEqual([]);
  });
});

describe('submitReasoningInState', () => {
  it('awards reasoning XP once for a correct, explained answer', () => {
    const first = submitReasoningInState(createFreshState(), REASONING_INPUT);
    expect(first.passed).toBe(true);
    expect(first.xpAwarded).toBe(XP_RULES.reasoning_solved);
    expect(first.state.rewardReceipts[0].actionType).toBe('reasoning_solved');
    expect(first.state.progress.submissions[0].mode).toBe('reasoning');
    expect(first.state.progress.submissions[0].detail).toBe('Selected B');

    const repeat = submitReasoningInState(first.state, REASONING_INPUT);
    expect(repeat.xpAwarded).toBe(0);
    expect(repeat.alreadyClaimed).toBe(true);
  });

  it('requires a correct option and a sufficiently long explanation', () => {
    const wrongOption = submitReasoningInState(createFreshState(), {
      ...REASONING_INPUT,
      optionId: 'a',
    });
    expect(wrongOption.passed).toBe(false);
    expect(wrongOption.checks[0].passed).toBe(false);

    const shortExplanation = submitReasoningInState(createFreshState(), {
      ...REASONING_INPUT,
      explanation: 'The chain is correct',
    });
    expect(shortExplanation.passed).toBe(false);
    expect(shortExplanation.checks[1].passed).toBe(false);
  });

  it('rejects a non-reasoning challenge', () => {
    const result = submitReasoningInState(createFreshState(), {
      challengeId: 'lru-cache',
      optionId: 'b',
      explanation: 'A sufficiently long explanation for this test case',
    });
    expect(result.passed).toBe(false);
    expect(result.sandboxValid).toBe(false);
    expect(result.checks[0].label).toBe('Unknown reasoning challenge');
  });
});

describe('submitSqlInState', () => {
  it('awards SQL XP once for the expected result set', () => {
    const first = submitSqlInState(createFreshState(), sqlInput());
    expect(first.passed).toBe(true);
    expect(first.xpAwarded).toBe(XP_RULES.sql_blitz_solved);
    expect(first.sandboxValid).toBe(true);
    expect(first.state.rewardReceipts[0].actionType).toBe('sql_blitz_solved');
    expect(first.state.progress.submissions[0].mode).toBe('sql');

    const repeat = submitSqlInState(first.state, sqlInput());
    expect(repeat.xpAwarded).toBe(0);
    expect(repeat.alreadyClaimed).toBe(true);
  });

  it('rejects an invalid query without awarding XP', () => {
    const result = submitSqlInState(
      createFreshState(),
      sqlInput({ valid: false, error: 'Statement type "delete" is not allowed.' }),
    );
    expect(result.passed).toBe(false);
    expect(result.xpAwarded).toBe(0);
    expect(result.sandboxValid).toBe(false);
    expect(result.checks[0].detail).toContain('delete');
  });

  it('rejects wrong columns and wrong row order', () => {
    const wrongColumns = submitSqlInState(
      createFreshState(),
      sqlInput({ columns: ['wrong', 'student_name', 'xp'] }),
    );
    expect(wrongColumns.passed).toBe(false);
    expect(wrongColumns.checks[0].passed).toBe(false);

    const reversedRows = [...sqlInput().rows].reverse();
    const wrongOrder = submitSqlInState(
      createFreshState(),
      sqlInput({ rows: reversedRows }),
    );
    expect(wrongOrder.passed).toBe(false);
    expect(wrongOrder.checks[2].passed).toBe(false);
  });

  it('rejects a non-SQL challenge', () => {
    const result = submitSqlInState(createFreshState(), {
      challengeId: 'lru-cache',
      query: 'SELECT 1',
      columns: [],
      rows: [],
      valid: true,
    });
    expect(result.passed).toBe(false);
    expect(result.sandboxValid).toBe(false);
    expect(result.checks[0].label).toBe('Unknown SQL challenge');
  });
});

describe('recordTypingAttemptInState', () => {
  it('awards daily typing XP once and records every attempt', () => {
    const first = recordTypingAttemptInState(createFreshState(), TYPING_INPUT);
    expect(first.xpAwarded).toBe(XP_RULES.typing_sprint_completed);
    expect(first.alreadyEarnedToday).toBe(false);
    expect(first.state.progress.typingAttempts).toHaveLength(1);
    expect(first.state.typingRewardEvidence).toHaveLength(1);
    expect(first.state.rewardReceipts).toEqual([
      {
        key: typingReceiptKey('2026-01-15'),
        actionType: 'typing_sprint_completed',
        referenceId: '2026-01-15',
        points: XP_RULES.typing_sprint_completed,
        awardedAt: NOW,
      },
    ]);
    expect(totalXp(first.state)).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.typing_sprint_completed,
    );

    const repeat = recordTypingAttemptInState(first.state, TYPING_INPUT);
    expect(repeat.xpAwarded).toBe(0);
    expect(repeat.alreadyEarnedToday).toBe(true);
    expect(repeat.state.progress.typingAttempts).toHaveLength(2);
    expect(repeat.state.typingRewardEvidence).toHaveLength(1);
    expect(repeat.state.rewardReceipts).toHaveLength(1);
    expect(totalXp(repeat.state)).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.typing_sprint_completed,
    );
  });

  it('awards again on the next IST date', () => {
    const first = recordTypingAttemptInState(createFreshState(), TYPING_INPUT);
    vi.setSystemTime(new Date('2026-01-16T10:00:00.000Z'));
    const nextDay = recordTypingAttemptInState(first.state, TYPING_INPUT);
    expect(nextDay.xpAwarded).toBe(XP_RULES.typing_sprint_completed);
    expect(nextDay.state.typingRewardEvidence).toHaveLength(2);
    expect(nextDay.state.rewardReceipts).toHaveLength(2);
    expect(totalXp(nextDay.state)).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.typing_sprint_completed * 2,
    );
  });

  it('uses the IST boundary rather than the UTC date', () => {
    vi.setSystemTime(new Date('2026-01-15T18:20:00.000Z'));
    const late = recordTypingAttemptInState(createFreshState(), TYPING_INPUT);
    expect(late.attempt.istDate).toBe('2026-01-15');
    expect(late.xpAwarded).toBe(XP_RULES.typing_sprint_completed);

    vi.setSystemTime(new Date('2026-01-15T18:40:00.000Z'));
    const early = recordTypingAttemptInState(late.state, TYPING_INPUT);
    expect(early.attempt.istDate).toBe('2026-01-16');
    expect(early.xpAwarded).toBe(XP_RULES.typing_sprint_completed);
    expect(totalXp(early.state)).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.typing_sprint_completed * 2,
    );
  });

  it('clamps implausible metric values before storing them', () => {
    const result = recordTypingAttemptInState(createFreshState(), {
      modeId: 'time-15',
      targetType: 'time',
      targetValue: 0,
      wpm: -5,
      accuracy: 150,
      correctChars: -3,
      typedChars: -2,
      durationSec: 0,
    });
    expect(result.attempt).toMatchObject({
      targetValue: 1,
      wpm: 0,
      accuracy: 100,
      correctChars: 0,
      typedChars: 0,
      durationSec: 1,
    });
  });

  it('falls back to a known mode for an unknown mode id', () => {
    const result = recordTypingAttemptInState(createFreshState(), {
      ...TYPING_INPUT,
      modeId: 'bogus' as TypingModeId,
    });
    expect(result.attempt.modeId).toBe('time-15');
  });
});

describe('resetProgressInState', () => {
  it('keeps earned rewards, evidence, and achievements while clearing attempts and failures', () => {
    const coding = submitChallengeInState(createFreshState(), {
      challengeId: 'lru-cache',
      code: GOOD_LRU,
    });
    const failed = submitChallengeInState(coding.state, {
      challengeId: 'debounce-hook',
      code: 'const notTheHook = 1;',
    });
    const typing = recordTypingAttemptInState(failed.state, TYPING_INPUT);
    const wrongReasoning = submitReasoningInState(typing.state, {
      challengeId: 'logic-scheduling',
      optionId: 'a',
      explanation: 'This explanation is long enough but the answer is wrong',
    });

    const before = wrongReasoning.state;
    const after = resetProgressInState(before);

    expect(after.baselineXp).toBe(before.baselineXp);
    expect(after.rewardReceipts).toEqual(before.rewardReceipts);
    expect(after.typingRewardEvidence).toEqual(before.typingRewardEvidence);
    expect(after.progress.achievements).toEqual(before.progress.achievements);
    expect(after.progress.typingAttempts).toEqual([]);
    expect(after.progress.submissions.map((submission) => submission.challengeId)).toEqual([
      'lru-cache',
    ]);
    expect(after.progress.submissions.every((submission) => submission.passed)).toBe(true);
    expect(totalXp(after)).toBe(totalXp(before));
  });

  it('drops a passing submission that has no matching receipt', () => {
    const state = createFreshState();
    state.progress.submissions.push({
      id: 'sub-without-receipt',
      challengeId: 'lru-cache',
      category: 'coding',
      passed: true,
      submittedAt: NOW,
      mode: 'static',
    });
    const after = resetProgressInState(state);
    expect(after.progress.submissions).toEqual([]);
  });
});

describe('achievements', () => {
  it('unlocks activity achievements as trusted progress arrives', () => {
    const fresh = createFreshState();
    expect(unlockedIds(fresh)).toEqual([]);

    const typing = recordTypingAttemptInState(fresh, TYPING_INPUT);
    expect(unlockedIds(typing.state)).toContain('typing-starter');

    const coding = submitChallengeInState(typing.state, {
      challengeId: 'lru-cache',
      code: GOOD_LRU,
    });
    expect(unlockedIds(coding.state)).toContain('first-blood');

    const sql = submitSqlInState(coding.state, sqlInput());
    expect(unlockedIds(sql.state)).toContain('sql-solver');

    const reasoning = submitReasoningInState(sql.state, REASONING_INPUT);
    expect(unlockedIds(reasoning.state)).toContain('reasoning-thinker');
    expect(unlockedIds(reasoning.state)).toContain('triple-threat');

    const firstBlood = achievementViews(reasoning.state).find(
      (view) => view.id === 'first-blood',
    );
    expect(firstBlood?.unlockedAt).toBe(NOW);
  });

  it('unlocks XP Hunter at 300 earned XP', () => {
    const state = createFreshState();
    state.rewardReceipts = Array.from({ length: 6 }, (_, index) => ({
      key: `challenge:test-${index}:coding`,
      actionType: 'challenge_solved' as const,
      referenceId: `test-${index}`,
      points: 50,
      awardedAt: NOW,
    }));
    expect(earnedXp(state)).toBe(300);
    expect(unlockedIds(state)).toContain('xp-hunter');
  });
});

describe('history caps and long-range evidence', () => {
  it('retains typing evidence across 400 IST dates without a cap', () => {
    let state = createFreshState();
    const start = Date.UTC(2025, 0, 1, 10, 0, 0);
    for (let day = 0; day < 400; day += 1) {
      vi.setSystemTime(new Date(start + day * 86_400_000));
      state = recordTypingAttemptInState(state, TYPING_INPUT).state;
    }
    expect(state.typingRewardEvidence).toHaveLength(400);
    expect(state.rewardReceipts).toHaveLength(400);
    expect(state.progress.typingAttempts).toHaveLength(200);
    expect(totalXp(state)).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.typing_sprint_completed * 400,
    );
  });

  it('caps typing attempt history at 200 while keeping one daily reward', () => {
    let state = createFreshState();
    for (let attempt = 0; attempt < 205; attempt += 1) {
      state = recordTypingAttemptInState(state, TYPING_INPUT).state;
    }
    expect(state.progress.typingAttempts).toHaveLength(200);
    expect(state.typingRewardEvidence).toHaveLength(1);
    expect(state.rewardReceipts).toHaveLength(1);
    expect(totalXp(state)).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.typing_sprint_completed,
    );
  });

  it('caps submission history at 300 while keeping a single receipt', () => {
    let state = createFreshState();
    for (let submission = 0; submission < 305; submission += 1) {
      state = submitChallengeInState(state, {
        challengeId: 'lru-cache',
        code: GOOD_LRU,
      }).state;
    }
    expect(state.progress.submissions).toHaveLength(300);
    expect(state.rewardReceipts).toHaveLength(1);
    expect(totalXp(state)).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.challenge_solved,
    );
  });
});

describe('solvedChallengeIds', () => {
  it('deduplicates repeated passes', () => {
    const first = submitChallengeInState(createFreshState(), {
      challengeId: 'lru-cache',
      code: GOOD_LRU,
    });
    const repeat = submitChallengeInState(first.state, {
      challengeId: 'lru-cache',
      code: GOOD_LRU,
    });
    expect(solvedChallengeIds(repeat.state)).toEqual(['lru-cache']);
  });
});
