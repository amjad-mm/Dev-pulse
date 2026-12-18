import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ArenaChallengeDefinition,
  ArenaSnapshot,
  ArenaSubmission,
  RewardReceipt,
} from '../types/arena';
import {
  LOCAL_LOGIC_CHALLENGES,
  LOGIC_TECHNOLOGIES,
  LOGIC_XP_BY_DIFFICULTY,
  findLocalLogicChallenge,
} from '../data/fixtures/logic-challenges';
import {
  LOCAL_LOGIC_NO_STORAGE_WARNING,
  LOCAL_LOGIC_OFFLINE_WARNING,
  LOCAL_LOGIC_PARSE_ERROR,
  LOCAL_LOGIC_PROGRESS_KEY,
  LOCAL_LOGIC_READ_ERROR,
  LOCAL_LOGIC_WRITE_ERROR,
  evaluateLocalReasoningAnswer,
  mergeLocalLogicSnapshot,
  readLocalLogicProgress,
  writeLocalLogicProgress,
  type LocalLogicCompletion,
} from '../lib/logic/local-logic-progress';
import { LocalFirstArenaRepository } from '../data/local-first-arena-repository';
import { SupabaseArenaRepository } from '../data/supabase-arena-repository';
import { createArenaRepository } from '../data/create-arena-repository';
import { REASONING_MIN_WORDS } from '../lib/explanation-validation';
import type { StorageLike } from '../lib/coding/drafts';
import { ChoiceArena, normalizeCodeBlock } from '../components/ChoiceArena';
import {
  challengeRowFromFixture,
  createFakeSupabase,
  logicChallengeRowFromFixture,
} from './helpers/fake-supabase';
import { codingChallenges } from '../data/fixtures/coding-challenges';
import type { CodingProblemDefinition } from '../types/arena';

const supabaseHolder = vi.hoisted(() => ({
  client: null as unknown,
}));

vi.mock('@/shared/lib/supabase', () => ({
  requireSupabaseClient: () => supabaseHolder.client,
}));

const arenaMock = vi.hoisted(() => ({
  snapshot: null as ArenaSnapshot | null,
  loading: false,
  loadError: null as string | null,
  reload: vi.fn(),
  submitChallenge: vi.fn(),
  submitReasoning: vi.fn(),
}));

vi.mock('../store/arena-store', () => ({
  useArena: () => arenaMock,
}));

const noop = () => {};

function createMemoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

function createBlockedStorage(): StorageLike {
  return {
    getItem: () => {
      throw new Error('storage blocked');
    },
    setItem: () => {
      throw new Error('storage blocked');
    },
  };
}

function baseSnapshot(overrides: Partial<ArenaSnapshot> = {}): ArenaSnapshot {
  return {
    viewer: { name: 'Test Member', batch: '', track: '', avatar: '' },
    baselineXp: 0,
    totalXp: 0,
    earnedXp: 0,
    solvedChallengeIds: [],
    submissions: [],
    typingAttempts: [],
    typingEvidence: [],
    rewardReceipts: [],
    achievements: [],
    quarantineCount: 0,
    typingRewardToday: false,
    todayIstDate: '2026-12-18',
    persistenceWarning: null,
    catalog: [],
    leaderboard: [],
    ...overrides,
  };
}

function completionFor(
  challengeId: string,
  completedAt = '2026-03-01T10:00:00.000Z',
): LocalLogicCompletion {
  const challenge = findLocalLogicChallenge(challengeId);
  if (!challenge) throw new Error(`Missing local logic challenge ${challengeId}`);
  return {
    challengeId,
    optionId: challenge.metadata.correctOptionId,
    explanation: challenge.metadata.answerExplanation,
    xpAwarded: challenge.xp,
    completedAt,
  };
}

function expectedTechnologyCounts(): Record<string, number> {
  return {
    Python: 6,
    JavaScript: 6,
    Java: 4,
    Go: 3,
    'C#': 3,
    HTML: 4,
    CSS: 3,
    React: 5,
    Redux: 3,
    Dart: 3,
  };
}

describe('Logical Reasoning local catalog', () => {
  it('contains exactly 40 unique questions with the required technology spread', () => {
    expect(LOCAL_LOGIC_CHALLENGES).toHaveLength(40);

    const ids = LOCAL_LOGIC_CHALLENGES.map((challenge) => challenge.id);
    const titles = LOCAL_LOGIC_CHALLENGES.map((challenge) => challenge.title);
    expect(new Set(ids).size).toBe(40);
    expect(new Set(titles).size).toBe(40);
    expect(ids.every((id) => /^lr-[a-z]+-\d{2}$/.test(id))).toBe(true);

    const technologyCounts: Record<string, number> = {};
    for (const challenge of LOCAL_LOGIC_CHALLENGES) {
      const technology = challenge.metadata.technology;
      technologyCounts[technology] = (technologyCounts[technology] ?? 0) + 1;
    }
    expect(technologyCounts).toEqual(expectedTechnologyCounts());
    expect([...LOGIC_TECHNOLOGIES].sort()).toEqual(
      Object.keys(expectedTechnologyCounts()).sort(),
    );
    expect(LOCAL_LOGIC_CHALLENGES.every((challenge) => challenge.category === 'logic')).toBe(
      true,
    );
    expect(
      LOCAL_LOGIC_CHALLENGES.every((challenge) => challenge.actionType === 'reasoning_solved'),
    ).toBe(true);
  });

  it('uses the exact difficulty spread and XP mapping', () => {
    expect(LOGIC_XP_BY_DIFFICULTY).toEqual({ Easy: 35, Medium: 35, Hard: 35 });

    const difficultyCounts = { Easy: 0, Medium: 0, Hard: 0 };
    for (const challenge of LOCAL_LOGIC_CHALLENGES) {
      difficultyCounts[challenge.difficulty] += 1;
      expect(challenge.xp).toBe(LOGIC_XP_BY_DIFFICULTY[challenge.difficulty]);
    }
    expect(difficultyCounts).toEqual({ Easy: 22, Medium: 14, Hard: 4 });

    // Every technology includes at least one question that is not Easy.
    for (const technology of LOGIC_TECHNOLOGIES) {
      const entries = LOCAL_LOGIC_CHALLENGES.filter(
        (challenge) => challenge.metadata.technology === technology,
      );
      expect(entries.some((challenge) => challenge.difficulty !== 'Easy')).toBe(true);
    }
  });

  it('has 4 valid options, exactly one correct answer, and clean formatted text for each question', () => {
    for (const challenge of LOCAL_LOGIC_CHALLENGES) {
      expect(challenge.title.trim().length, challenge.id).toBeGreaterThan(0);
      expect(challenge.description.trim().length, challenge.id).toBeGreaterThan(0);
      expect(challenge.promptDetails.trim().length, challenge.id).toBeGreaterThan(0);
      expect(challenge.hint.trim().length, challenge.id).toBeGreaterThan(0);
      expect(challenge.starterCode.length, challenge.id).toBeGreaterThan(0);
      expect(challenge.starterCode, challenge.id).toContain('\n');

      expect(challenge.options, challenge.id).toHaveLength(4);
      expect(challenge.options.map((option) => option.id)).toEqual(['a', 'b', 'c', 'd']);
      for (const option of challenge.options) {
        expect(option.label.trim().length, `${challenge.id}:${option.id}`).toBeGreaterThan(0);
        expect(option.label, `${challenge.id}:${option.id}`).not.toMatch(/\\[nt]/);
      }

      const correctOptions = challenge.options.filter(
        (option) => option.id === challenge.metadata.correctOptionId,
      );
      expect(correctOptions, challenge.id).toHaveLength(1);
      expect(challenge.metadata.answerExplanation.trim().length, challenge.id).toBeGreaterThan(0);
      expect(challenge.metadata.answerExplanation, challenge.id).not.toMatch(/\\[nt]/);
      expect(challenge.description, challenge.id).not.toMatch(/\\[nt]/);
      expect(challenge.starterCode, challenge.id).not.toMatch(/\\[nt]/);
    }
  });

  it('has an official explanation that passes local grading for all 40 questions', () => {
    for (const challenge of LOCAL_LOGIC_CHALLENGES) {
      const evaluation = evaluateLocalReasoningAnswer(challenge, {
        optionId: challenge.metadata.correctOptionId,
        explanation: challenge.metadata.answerExplanation,
      });
      expect(evaluation.passed, challenge.id).toBe(true);
      expect(evaluation.checks.every((check) => check.passed), challenge.id).toBe(true);
    }
  });
});

describe('Local Logical Reasoning grading and progress', () => {
  const easyChallenge = LOCAL_LOGIC_CHALLENGES[0];

  it('grades correct and incorrect options together with explanation validation', () => {
    const correct = evaluateLocalReasoningAnswer(easyChallenge, {
      optionId: easyChallenge.metadata.correctOptionId,
      explanation: easyChallenge.metadata.answerExplanation,
    });
    expect(correct.passed).toBe(true);
    expect(correct.correct).toBe(true);
    expect(correct.correctOptionId).toBe(easyChallenge.metadata.correctOptionId);
    expect(correct.correctOptionLabel).toBe(easyChallenge.options[0].label);
    expect(correct.answerExplanation).toBe(easyChallenge.metadata.answerExplanation);

    const wrongOption = evaluateLocalReasoningAnswer(easyChallenge, {
      optionId: 'b',
      explanation: easyChallenge.metadata.answerExplanation,
    });
    expect(wrongOption.passed).toBe(false);
    expect(wrongOption.correct).toBe(false);
    expect(wrongOption.checks[0].label).toBe('Correct answer selected');
    expect(wrongOption.checks[0].passed).toBe(false);
    expect(wrongOption.checks.slice(1).every((check) => check.passed)).toBe(true);

    const missingOption = evaluateLocalReasoningAnswer(easyChallenge, {
      optionId: '',
      explanation: easyChallenge.metadata.answerExplanation,
    });
    expect(missingOption.passed).toBe(false);
    expect(missingOption.checks[0].detail).toBe('Choose one of the provided options.');

    const shortExplanation = evaluateLocalReasoningAnswer(easyChallenge, {
      optionId: easyChallenge.metadata.correctOptionId,
      explanation: 'Because the loop adds up the numbers.',
    });
    expect(shortExplanation.passed).toBe(false);
    expect(
      shortExplanation.checks.find(
        (check) => check.label === `Explanation has at least ${REASONING_MIN_WORDS} words`,
      )?.passed,
    ).toBe(false);

    const irrelevantExplanation = evaluateLocalReasoningAnswer(easyChallenge, {
      optionId: easyChallenge.metadata.correctOptionId,
      explanation:
        'Bananas and oranges grow on sunny tropical trees across many warm islands every year.',
    });
    expect(irrelevantExplanation.passed).toBe(false);
    expect(
      irrelevantExplanation.checks.find(
        (check) => check.label === 'Explanation addresses the scenario',
      )?.passed,
    ).toBe(false);

    const keywordList = evaluateLocalReasoningAnswer(easyChallenge, {
      optionId: easyChallenge.metadata.correctOptionId,
      explanation: 'python range loop total print python range loop total',
    });
    expect(keywordList.passed).toBe(false);
    expect(
      keywordList.checks.find(
        (check) => check.label === 'Explanation is more than a keyword list',
      )?.passed,
    ).toBe(false);
  });

  it('normalizes accidental literal code escapes into real whitespace', () => {
    expect(normalizeCodeBlock('first line\\nsecond line')).toBe(
      'first line\nsecond line',
    );
    expect(normalizeCodeBlock('a\\tb\\r\\nc')).toBe('a\tb\nc');
    expect(normalizeCodeBlock('plain\r\nlines')).toBe('plain\nlines');
  });

  it('reads, writes, and safely rejects corrupt local progress', () => {
    const storage = createMemoryStorage();
    expect(readLocalLogicProgress(storage)).toEqual({
      progress: { completions: {} },
      warning: null,
    });

    const completion = completionFor('lr-py-01');
    expect(writeLocalLogicProgress({ completions: { 'lr-py-01': completion } }, storage)).toEqual({
      ok: true,
      warning: null,
    });
    expect(readLocalLogicProgress(storage)).toEqual({
      progress: { completions: { 'lr-py-01': completion } },
      warning: null,
    });

    storage.setItem(
      LOCAL_LOGIC_PROGRESS_KEY,
      JSON.stringify({
        version: 1,
        completions: {
          'lr-py-01': { optionId: 'z', completedAt: completion.completedAt },
          'lr-unknown-99': completion,
        },
      }),
    );
    expect(readLocalLogicProgress(storage).progress.completions).toEqual({});

    storage.setItem(LOCAL_LOGIC_PROGRESS_KEY, '{not-json');
    const corrupt = readLocalLogicProgress(storage);
    expect(corrupt.progress.completions).toEqual({});
    expect(corrupt.warning).toBe(LOCAL_LOGIC_PARSE_ERROR);

    const blocked = createBlockedStorage();
    expect(readLocalLogicProgress(blocked)).toEqual({
      progress: { completions: {} },
      warning: LOCAL_LOGIC_READ_ERROR,
    });
    expect(writeLocalLogicProgress({ completions: {} }, blocked)).toEqual({
      ok: false,
      warning: LOCAL_LOGIC_WRITE_ERROR,
    });
    expect(writeLocalLogicProgress({ completions: {} }, null)).toEqual({
      ok: false,
      warning: LOCAL_LOGIC_NO_STORAGE_WARNING,
    });
  });

  it('synthesizes offline cached reasoning completions without double XP or legacy logic rows', () => {
    const codingChallenge: ArenaChallengeDefinition = {
      id: 'coding-row-1',
      title: 'Coding Row',
      category: 'coding',
      difficulty: 'Easy',
      xp: 10,
      actionType: 'challenge_solved',
      duration: '15 mins',
      language: 'javascript',
      description: 'Coding',
      promptDetails: 'Coding',
      starterCode: 'function solve() {}',
      hint: 'Hint',
      testCases: [],
    };
    const brokenRow = {
      id: 'leaked-two-sum',
      title: 'Two Sum Index Finder',
      category: 'logic',
      difficulty: 'Easy',
      xp: 3,
      actionType: 'reasoning_solved',
      duration: '2 mins',
      language: 'text',
      description: 'Broken row',
      promptDetails: 'Broken row',
      starterCode: '',
      hint: 'Hint',
      testCases: [],
      options: [],
    } satisfies ArenaChallengeDefinition;

    const brokenSubmission: ArenaSubmission = {
      id: 'sub-broken',
      challengeId: 'leaked-two-sum',
      category: 'logic',
      passed: true,
      submittedAt: '2026-02-01T10:00:00.000Z',
      mode: 'reasoning',
    };
    const codingSubmission: ArenaSubmission = {
      id: 'sub-coding',
      challengeId: 'coding-row-1',
      category: 'coding',
      passed: true,
      submittedAt: '2026-02-02T10:00:00.000Z',
      mode: 'static',
    };
    const brokenReceipt: RewardReceipt = {
      key: 'challenge:leaked-two-sum:reasoning_solved',
      actionType: 'reasoning_solved',
      referenceId: 'leaked-two-sum',
      points: 3,
      awardedAt: '2026-02-01T10:00:00.000Z',
    };
    const codingReceipt: RewardReceipt = {
      key: 'challenge:coding-row-1:challenge_solved',
      actionType: 'challenge_solved',
      referenceId: 'coding-row-1',
      points: 10,
      awardedAt: '2026-02-02T10:00:00.000Z',
    };
    const base = baseSnapshot({
      catalog: [brokenRow, codingChallenge],
      solvedChallengeIds: ['leaked-two-sum', 'coding-row-1'],
      submissions: [brokenSubmission, codingSubmission],
      rewardReceipts: [brokenReceipt, codingReceipt],
      earnedXp: 13,
      totalXp: 13,
    });
    const completion = completionFor('lr-py-01');
    const merged = mergeLocalLogicSnapshot(
      base,
      { completions: { 'lr-py-01': completion } },
      'storage note',
      { online: false },
    );

    expect(merged.catalog.filter((entry) => entry.category === 'logic')).toHaveLength(40);
    expect(merged.catalog.some((entry) => entry.id === 'leaked-two-sum')).toBe(false);
    expect(merged.catalog.some((entry) => entry.id === 'coding-row-1')).toBe(true);
    expect(merged.solvedChallengeIds).toContain('lr-py-01');
    expect(merged.solvedChallengeIds).toContain('coding-row-1');
    expect(merged.solvedChallengeIds).not.toContain('leaked-two-sum');
    expect(merged.submissions.map((submission) => submission.challengeId)).toEqual([
      'coding-row-1',
      'lr-py-01',
    ]);
    expect(merged.earnedXp).toBe(45);
    expect(merged.totalXp).toBe(48);
    expect(
      merged.rewardReceipts.find(
        (receipt) => receipt.key === 'challenge:lr-py-01:reasoning_solved',
      ),
    ).toMatchObject({ points: 35, referenceId: 'lr-py-01' });
    expect(
      merged.rewardReceipts.some((receipt) => receipt.referenceId === 'leaked-two-sum'),
    ).toBe(false);
    expect(merged.persistenceWarning).toBe('storage note');

    const achievement = (id: string) =>
      merged.achievements.find((entry) => entry.id === id)?.unlocked;
    expect(achievement('first-blood')).toBe(true);
    expect(achievement('reasoning-thinker')).toBe(true);
    expect(achievement('triple-threat')).toBe(true);

    const mergedAgain = mergeLocalLogicSnapshot(
      merged,
      { completions: { 'lr-py-01': completion } },
      undefined,
      { online: false },
    );
    expect(mergedAgain.earnedXp).toBe(merged.earnedXp);
    expect(mergedAgain.totalXp).toBe(merged.totalXp);
    expect(mergedAgain.rewardReceipts).toHaveLength(merged.rewardReceipts.length);
    expect(mergedAgain.solvedChallengeIds.filter((id) => id === 'lr-py-01')).toHaveLength(1);

    const baseAlreadyRewarded = baseSnapshot({
      rewardReceipts: [
        {
          key: 'challenge:lr-py-01:reasoning_solved',
          actionType: 'reasoning_solved',
          referenceId: 'lr-py-01',
          points: 35,
          awardedAt: '2026-01-15T10:00:00.000Z',
        },
      ],
      earnedXp: 35,
      totalXp: 35,
    });
    const mergedRewarded = mergeLocalLogicSnapshot(
      baseAlreadyRewarded,
      { completions: { 'lr-py-01': completion } },
      undefined,
      { online: false },
    );
    expect(mergedRewarded.earnedXp).toBe(35);
    expect(mergedRewarded.totalXp).toBe(35);
    expect(mergedRewarded.rewardReceipts).toHaveLength(1);
    expect(mergedRewarded.solvedChallengeIds).toContain('lr-py-01');
  });

  it('keeps online snapshots server-authoritative and never adds cached local XP on top', () => {
    const completion = completionFor('lr-py-01');
    const serverReceipt: RewardReceipt = {
      key: 'challenge:lr:lr-py-01:user-1:reasoning_solved',
      actionType: 'reasoning_solved',
      referenceId: 'lr:lr-py-01:user-1',
      points: 35,
      awardedAt: '2026-02-03T10:00:00.000Z',
    };
    const serverSubmission: ArenaSubmission = {
      id: 'sub-lr',
      challengeId: 'lr-py-01',
      category: 'logic',
      passed: true,
      submittedAt: '2026-02-03T10:00:00.000Z',
      mode: 'reasoning',
    };
    const base = baseSnapshot({
      totalXp: 35,
      earnedXp: 35,
      solvedChallengeIds: ['lr-py-01'],
      submissions: [serverSubmission],
      rewardReceipts: [serverReceipt],
    });
    const merged = mergeLocalLogicSnapshot(base, {
      completions: {
        'lr-py-01': completion,
        'lr-py-02': completionFor('lr-py-02'),
      },
    });

    expect(merged.totalXp).toBe(35);
    expect(merged.earnedXp).toBe(35);
    expect(merged.rewardReceipts).toEqual([serverReceipt]);
    expect(merged.submissions).toEqual([serverSubmission]);
    expect(merged.solvedChallengeIds).toEqual(['lr-py-01']);
    expect(merged.catalog.filter((entry) => entry.category === 'logic')).toHaveLength(40);
  });
});

describe('Local-first Arena repository', () => {
  const codingFixture = (codingChallenges as CodingProblemDefinition[])[0];

  function setupRepository(storage?: StorageLike | null) {
    const harness = createFakeSupabase({
      challenges: [
        challengeRowFromFixture(codingFixture),
        {
          id: 'leaked-two-sum',
          title: 'Two Sum Index Finder',
          category: 'Logical Reasoning',
          difficulty: 'Easy',
          duration_mins: 2,
          xp_reward: 3,
          prompt: 'Which two indices add to the target?',
          starter_code: '',
          expected_keywords: [],
          options: [],
          metadata: {},
          is_active: true,
          created_at: '2026-01-01T00:00:01.000Z',
        },
      ],
    });
    supabaseHolder.client = harness.client;
    const memory = createMemoryStorage();
    const targetStorage = storage === undefined ? memory : storage;
    let tick = 0;
    const now = () => new Date(Date.UTC(2026, 2, 1, 10, 0, tick++));
    const repository = new LocalFirstArenaRepository({
      base: new SupabaseArenaRepository(),
      storage: targetStorage,
      now,
    });
    return { harness, memory, repository, now, targetStorage };
  }

  it('is the repository returned by the shared factory', () => {
    expect(createArenaRepository()).toBeInstanceOf(LocalFirstArenaRepository);
  });

  it('injects the 40 local questions, filters broken logic rows, and falls back to cached local XP with a warning when Supabase has no row', async () => {
    const { harness, memory, repository } = setupRepository();
    const loaded = await repository.load();

    const logicCatalog = loaded.catalog.filter((entry) => entry.category === 'logic');
    expect(logicCatalog).toHaveLength(40);
    expect(logicCatalog.map((entry) => entry.id)).toEqual(
      LOCAL_LOGIC_CHALLENGES.map((challenge) => challenge.id),
    );
    expect(logicCatalog.every((entry) => (entry.options?.length ?? 0) === 4)).toBe(true);
    expect(loaded.catalog.some((entry) => entry.id === 'leaked-two-sum')).toBe(false);
    expect(loaded.catalog.some((entry) => entry.id === codingFixture.id)).toBe(true);
    expect(loaded.totalXp).toBe(0);
    expect(loaded.earnedXp).toBe(0);
    expect(loaded.solvedChallengeIds).toEqual([]);

    const easy = LOCAL_LOGIC_CHALLENGES[0];
    const wrong = await repository.submitReasoningAnswer({
      challengeId: easy.id,
      optionId: 'b',
      explanation: easy.metadata.answerExplanation,
    });
    expect(wrong.passed).toBe(false);
    expect(wrong.xpAwarded).toBe(0);
    expect(wrong.alreadyClaimed).toBe(false);
    expect(wrong.warning).toContain(LOCAL_LOGIC_OFFLINE_WARNING);
    expect(wrong.checks.find((check) => check.label === 'Correct answer selected')?.passed).toBe(
      false,
    );
    expect(wrong.snapshot.totalXp).toBe(0);
    expect(wrong.snapshot.solvedChallengeIds).not.toContain(easy.id);

    const shortExplanation = await repository.submitReasoningAnswer({
      challengeId: easy.id,
      optionId: easy.metadata.correctOptionId,
      explanation: 'It is ten.',
    });
    expect(shortExplanation.passed).toBe(false);
    expect(shortExplanation.xpAwarded).toBe(0);
    expect(shortExplanation.snapshot.totalXp).toBe(0);

    const first = await repository.submitReasoningAnswer({
      challengeId: easy.id,
      optionId: easy.metadata.correctOptionId,
      explanation: easy.metadata.answerExplanation,
    });
    expect(first.passed).toBe(true);
    expect(first.xpAwarded).toBe(35);
    expect(first.alreadyClaimed).toBe(false);
    expect(first.warning).toContain(LOCAL_LOGIC_OFFLINE_WARNING);
    expect(first.checks.every((check) => check.passed)).toBe(true);
    expect(first.snapshot.totalXp).toBe(35);
    expect(first.snapshot.earnedXp).toBe(35);
    expect(first.snapshot.solvedChallengeIds).toContain(easy.id);
    expect(
      first.snapshot.rewardReceipts.filter(
        (receipt) => receipt.key === `challenge:${easy.id}:reasoning_solved`,
      ),
    ).toHaveLength(1);
    expect(
      first.snapshot.submissions.find(
        (submission) => submission.challengeId === easy.id,
      ),
    ).toMatchObject({ category: 'logic', passed: true, mode: 'reasoning' });
    expect(
      first.snapshot.achievements.find((entry) => entry.id === 'reasoning-thinker')?.unlocked,
    ).toBe(true);
    expect(
      first.snapshot.achievements.find((entry) => entry.id === 'first-blood')?.unlocked,
    ).toBe(true);

    const stored = JSON.parse(memory.getItem(LOCAL_LOGIC_PROGRESS_KEY) ?? '{}');
    expect(stored.completions[easy.id]).toMatchObject({
      optionId: easy.metadata.correctOptionId,
      xpAwarded: 35,
    });

    const repeat = await repository.submitReasoningAnswer({
      challengeId: easy.id,
      optionId: easy.metadata.correctOptionId,
      explanation: easy.metadata.answerExplanation,
    });
    expect(repeat.passed).toBe(true);
    expect(repeat.xpAwarded).toBe(0);
    expect(repeat.alreadyClaimed).toBe(true);
    expect(repeat.warning).toContain(LOCAL_LOGIC_OFFLINE_WARNING);
    expect(repeat.snapshot.totalXp).toBe(35);
    expect(repeat.snapshot.earnedXp).toBe(35);
    expect(
      repeat.snapshot.submissions.filter((submission) => submission.challengeId === easy.id),
    ).toHaveLength(1);
    expect(
      repeat.snapshot.rewardReceipts.filter(
        (receipt) => receipt.key === `challenge:${easy.id}:reasoning_solved`,
      ),
    ).toHaveLength(1);

    const medium = LOCAL_LOGIC_CHALLENGES.find(
      (challenge) => challenge.difficulty === 'Medium',
    );
    if (!medium) throw new Error('Expected a Medium reasoning challenge');
    const mediumPass = await repository.submitReasoningAnswer({
      challengeId: medium.id,
      optionId: medium.metadata.correctOptionId,
      explanation: medium.metadata.answerExplanation,
    });
    expect(mediumPass.passed).toBe(true);
    expect(mediumPass.xpAwarded).toBe(35);
    expect(mediumPass.snapshot.totalXp).toBe(70);
    expect(mediumPass.snapshot.earnedXp).toBe(70);
    expect(mediumPass.snapshot.solvedChallengeIds).toEqual(
      expect.arrayContaining([easy.id, medium.id]),
    );

    // Offline fallback never touches Supabase activity logs or submissions.
    expect(harness.db.tables.activity_logs).toHaveLength(0);
    expect(harness.db.tables.challenge_submissions).toHaveLength(0);

    // A later online load stays server-authoritative and ignores cached local XP.
    const reloaded = await new LocalFirstArenaRepository({
      base: new SupabaseArenaRepository(),
      storage: memory,
    }).load();
    expect(reloaded.totalXp).toBe(0);
    expect(reloaded.earnedXp).toBe(0);
    expect(reloaded.solvedChallengeIds).toEqual([]);
    expect(reloaded.rewardReceipts).toHaveLength(0);
  });

  it('persists seeded lr-* solves, awards reasoning_solved once with lr:<slug>:<uid>, and hydrates online', async () => {
    const userId = 'logic-user-1';
    const harness = createFakeSupabase({
      userId,
      challenges: [
        challengeRowFromFixture(codingFixture),
        ...LOCAL_LOGIC_CHALLENGES.map((challenge) =>
          logicChallengeRowFromFixture(challenge),
        ),
      ],
    });
    supabaseHolder.client = harness.client;
    const memory = createMemoryStorage();
    let tick = 0;
    const now = () => new Date(Date.UTC(2026, 2, 1, 10, 0, tick++));
    const repository = new LocalFirstArenaRepository({
      base: new SupabaseArenaRepository(),
      storage: memory,
      now,
    });
    const easy = LOCAL_LOGIC_CHALLENGES[0];

    const loaded = await repository.load();
    const logicCatalog = loaded.catalog.filter((entry) => entry.category === 'logic');
    expect(logicCatalog).toHaveLength(40);
    const mappedEasy = logicCatalog.find((entry) => entry.id === easy.id);
    expect(mappedEasy).toBeDefined();
    expect(mappedEasy?.description).toBe(easy.description);
    expect(mappedEasy?.promptDetails).toBe(easy.promptDetails);
    expect(mappedEasy?.description).not.toContain(easy.promptDetails);
    expect(mappedEasy?.xp).toBe(35);
    expect(loaded.totalXp).toBe(0);
    expect(loaded.earnedXp).toBe(0);

    const wrong = await repository.submitReasoningAnswer({
      challengeId: easy.id,
      optionId: 'b',
      explanation: easy.metadata.answerExplanation,
    });
    expect(wrong.passed).toBe(false);
    expect(wrong.xpAwarded).toBe(0);
    expect(wrong.warning).toBeUndefined();
    expect(wrong.checks.find((check) => check.label === 'Correct answer selected')?.passed).toBe(
      false,
    );
    expect(wrong.snapshot.totalXp).toBe(0);

    const shortExplanation = await repository.submitReasoningAnswer({
      challengeId: easy.id,
      optionId: easy.metadata.correctOptionId,
      explanation: 'It is ten.',
    });
    expect(shortExplanation.passed).toBe(false);
    expect(shortExplanation.xpAwarded).toBe(0);
    expect(shortExplanation.snapshot.totalXp).toBe(0);

    const first = await repository.submitReasoningAnswer({
      challengeId: easy.id,
      optionId: easy.metadata.correctOptionId,
      explanation: easy.metadata.answerExplanation,
    });
    const referenceId = `lr:${easy.id}:${userId}`;
    expect(first.passed).toBe(true);
    expect(first.xpAwarded).toBe(35);
    expect(first.alreadyClaimed).toBe(false);
    expect(first.warning).toBeUndefined();
    expect(first.checks.every((check) => check.passed)).toBe(true);
    expect(first.snapshot.totalXp).toBe(35);
    expect(first.snapshot.earnedXp).toBe(35);
    expect(first.snapshot.solvedChallengeIds).toEqual([easy.id]);
    expect(
      first.snapshot.rewardReceipts.find(
        (receipt) => receipt.actionType === 'reasoning_solved',
      ),
    ).toMatchObject({
      key: `challenge:${referenceId}:reasoning_solved`,
      actionType: 'reasoning_solved',
      referenceId,
      points: 35,
    });
    expect(first.snapshot.submissions).toHaveLength(1);
    expect(first.snapshot.submissions[0]).toMatchObject({
      challengeId: easy.id,
      category: 'logic',
      passed: true,
      mode: 'reasoning',
    });

    const logs = harness.db.tables.activity_logs.filter(
      (row) => row.action_type === 'reasoning_solved',
    );
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ user_id: userId, reference_id: referenceId, points: 35 });
    const profile = harness.db.tables.profiles.find((row) => row.id === userId);
    expect(profile?.total_xp).toBe(35);
    expect(harness.db.tables.challenge_submissions).toHaveLength(1);
    expect(harness.db.tables.challenge_submissions[0]).toMatchObject({
      challenge_id: easy.id,
      status: 'passed',
      xp_awarded: 35,
      attempts: 2,
    });

    const stored = JSON.parse(memory.getItem(LOCAL_LOGIC_PROGRESS_KEY) ?? '{}');
    expect(stored.completions[easy.id]).toMatchObject({ xpAwarded: 35 });

    const repeat = await repository.submitReasoningAnswer({
      challengeId: easy.id,
      optionId: easy.metadata.correctOptionId,
      explanation: easy.metadata.answerExplanation,
    });
    expect(repeat.passed).toBe(true);
    expect(repeat.xpAwarded).toBe(0);
    expect(repeat.alreadyClaimed).toBe(true);
    expect(repeat.snapshot.totalXp).toBe(35);
    expect(repeat.snapshot.earnedXp).toBe(35);
    expect(repeat.snapshot.submissions).toHaveLength(1);
    expect(
      repeat.snapshot.rewardReceipts.filter(
        (receipt) => receipt.actionType === 'reasoning_solved',
      ),
    ).toHaveLength(1);
    expect(
      harness.db.tables.activity_logs.filter(
        (row) => row.action_type === 'reasoning_solved',
      ),
    ).toHaveLength(1);
    expect(harness.db.tables.challenge_submissions).toHaveLength(1);
    expect(harness.db.tables.challenge_submissions[0].attempts).toBe(3);
    expect(profile?.total_xp).toBe(35);

    // Cached local completions never stack on top of online server XP.
    const second = LOCAL_LOGIC_CHALLENGES[1];
    writeLocalLogicProgress(
      {
        completions: {
          ...readLocalLogicProgress(memory).progress.completions,
          [second.id]: completionFor(second.id),
        },
      },
      memory,
    );
    const hydrated = await new LocalFirstArenaRepository({
      base: new SupabaseArenaRepository(),
      storage: memory,
      now,
    }).load();
    expect(hydrated.totalXp).toBe(35);
    expect(hydrated.earnedXp).toBe(35);
    expect(hydrated.solvedChallengeIds).toEqual([easy.id]);
    expect(hydrated.rewardReceipts).toHaveLength(1);

    // A fresh browser with empty local storage hydrates solved lr-* rows from Supabase.
    const fresh = await new LocalFirstArenaRepository({
      base: new SupabaseArenaRepository(),
      storage: createMemoryStorage(),
      now,
    }).load();
    expect(fresh.totalXp).toBe(35);
    expect(fresh.earnedXp).toBe(35);
    expect(fresh.solvedChallengeIds).toEqual([easy.id]);
    expect(fresh.submissions).toHaveLength(1);
    expect(
      fresh.rewardReceipts.find((receipt) => receipt.actionType === 'reasoning_solved'),
    ).toMatchObject({ referenceId, points: 35 });
    expect(fresh.persistenceWarning).toBeNull();
  });

  it('reports corrupt storage and keeps unsaved session progress when storage is blocked', async () => {
    const corruptSetup = setupRepository();
    corruptSetup.memory.setItem(LOCAL_LOGIC_PROGRESS_KEY, 'not-json');
    const corruptLoaded = await corruptSetup.repository.load();
    expect(corruptLoaded.persistenceWarning).toContain(LOCAL_LOGIC_PARSE_ERROR);
    expect(corruptLoaded.solvedChallengeIds).toEqual([]);

    const blockedSetup = setupRepository(createBlockedStorage());
    const challenge = LOCAL_LOGIC_CHALLENGES[0];
    const loadedBlocked = await blockedSetup.repository.load();
    expect(loadedBlocked.persistenceWarning).toBe(LOCAL_LOGIC_READ_ERROR);

    const outcome = await blockedSetup.repository.submitReasoningAnswer({
      challengeId: challenge.id,
      optionId: challenge.metadata.correctOptionId,
      explanation: challenge.metadata.answerExplanation,
    });
    expect(outcome.passed).toBe(true);
    expect(outcome.xpAwarded).toBe(35);
    expect(outcome.warning).toContain(LOCAL_LOGIC_WRITE_ERROR);
    expect(outcome.warning).toContain(LOCAL_LOGIC_READ_ERROR);
    expect(outcome.snapshot.persistenceWarning).toContain(LOCAL_LOGIC_WRITE_ERROR);
    expect(outcome.snapshot.totalXp).toBe(35);
    expect(outcome.snapshot.solvedChallengeIds).toContain(challenge.id);

    const repeat = await blockedSetup.repository.submitReasoningAnswer({
      challengeId: challenge.id,
      optionId: challenge.metadata.correctOptionId,
      explanation: challenge.metadata.answerExplanation,
    });
    expect(repeat.alreadyClaimed).toBe(true);
    expect(repeat.xpAwarded).toBe(0);
    expect(repeat.snapshot.totalXp).toBe(35);
  });
});

describe('Logical Reasoning UI', () => {
  beforeEach(() => {
    arenaMock.snapshot = null;
    arenaMock.loading = false;
    arenaMock.loadError = null;
    arenaMock.reload.mockClear();
    arenaMock.submitReasoning.mockClear();
  });

  afterEach(() => {
    arenaMock.snapshot = null;
  });

  it('renders the compact 40-question grid, filter bar, and no Supabase or description preview clutter', () => {
    arenaMock.snapshot = baseSnapshot({
      solvedChallengeIds: [LOCAL_LOGIC_CHALLENGES[0].id],
      totalXp: 35,
      earnedXp: 35,
    });
    const html = renderToStaticMarkup(
      React.createElement(ChoiceArena, {
        activeChallengeId: null,
        onOpenChallenge: noop,
        onCloseChallenge: noop,
      }),
    );

    expect(html).toContain('Logical Reasoning');
    expect(html).toContain('Choose the correct answer and explain your reasoning.');
    expect(html).not.toContain('live Supabase catalog');
    expect(html).not.toContain('Puzzles come from');
    expect(html).not.toContain('No answer options are configured for this puzzle yet.');
    expect(html).toContain('1 / 40 Solved');

    for (const technology of LOGIC_TECHNOLOGIES) {
      expect(html).toContain(`data-filter-chip="tech-${technology}"`);
    }
    expect(html).toContain('data-filter-chip="tech-All"');
    for (const difficulty of ['All', 'Easy', 'Medium', 'Hard']) {
      expect(html).toContain(`data-filter-chip="difficulty-${difficulty}"`);
    }

    expect((html.match(/data-logic-card="/g) ?? []).length).toBe(40);
    expect(html).toContain('+35 XP');
    expect(html).not.toContain('+3 XP');
    expect(html).not.toContain('+7 XP');
    expect(html).not.toContain('+10 XP');
    for (const challenge of LOCAL_LOGIC_CHALLENGES) {
      expect(html).toContain(challenge.title);
      expect(html).not.toContain(challenge.description);
      expect(html).not.toContain(challenge.metadata.answerExplanation);
    }

    const solvedCard = html.match(
      /<article[^>]*data-logic-card="lr-py-01"[\s\S]*?<\/article>/,
    )?.[0];
    expect(solvedCard).toContain('Solved');
    expect(solvedCard).toContain('Review');
    expect(solvedCard).toContain('Python');
    expect(solvedCard).toContain('+35 XP');
    expect(solvedCard).not.toContain(LOCAL_LOGIC_CHALLENGES[0].description);

    const openCard = html.match(
      /<article[^>]*data-logic-card="lr-py-02"[\s\S]*?<\/article>/,
    )?.[0];
    expect(openCard).toContain('Open');
    expect(openCard).not.toContain('Solved');
    expect(openCard).not.toContain(LOCAL_LOGIC_CHALLENGES[1].description);
  });

  it('renders the solver with readable typography, real multiline code, and four option cards', () => {
    const challenge = LOCAL_LOGIC_CHALLENGES[0];
    arenaMock.snapshot = baseSnapshot();
    const html = renderToStaticMarkup(
      React.createElement(ChoiceArena, {
        activeChallengeId: challenge.id,
        onOpenChallenge: noop,
        onCloseChallenge: noop,
      }),
    );

    expect(html).toContain(challenge.title);
    expect(html).toContain(challenge.description);
    expect(html).toContain('text-xl sm:text-2xl font-bold tracking-tight text-slate-900');
    expect(html).toContain(
      'text-[15px] sm:text-base font-medium leading-7 text-slate-900',
    );
    expect(html).toContain('font-code');
    expect(html).toContain('total = 0\nfor n in range(1, 5):');
    expect(html).not.toContain('\\n');
    expect(html).toContain('role="radiogroup"');
    expect(html).toMatch(/type="radio"/);
    for (const id of ['a', 'b', 'c', 'd']) {
      expect(html).toContain(`data-option-id="${id}"`);
    }
    expect((html.match(/data-option-state="idle"/g) ?? []).length).toBe(4);
    expect(html).toContain('+35 XP on first success');
    expect(html).toContain('Submit reasoning');
    expect(html).not.toContain('No answer options are configured for this puzzle yet.');
  });
});
