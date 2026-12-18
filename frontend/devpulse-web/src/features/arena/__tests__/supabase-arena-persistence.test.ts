import { afterEach, describe, expect, it, vi } from 'vitest';
import { codingChallenges } from '../data/fixtures/coding-challenges';
import { LOCAL_LOGIC_CHALLENGES } from '../data/fixtures/logic-challenges';
import {
  SupabaseArenaRepository,
  isMissingColumnError,
  mapChallengeRow,
} from '../data/supabase-arena-repository';
import type { ChallengeRow } from '../data/supabase-arena-repository';
import type { CodingProblemDefinition } from '../types/arena';
import {
  challengeRowFromFixture,
  createFakeSupabase,
  logicChallengeRowFromFixture,
} from './helpers/fake-supabase';

const supabaseHolder = vi.hoisted(() => ({
  client: null as unknown,
}));

vi.mock('@/shared/lib/supabase', () => ({
  requireSupabaseClient: () => supabaseHolder.client,
}));

afterEach(() => {
  supabaseHolder.client = null;
});

const CODING = codingChallenges as CodingProblemDefinition[];
const TWO_SUM = CODING.find((challenge) => challenge.id === 'two-sum') as CodingProblemDefinition;
const EASY_LOGIC = LOCAL_LOGIC_CHALLENGES[0];

const TWO_SUM_JS_REFERENCE = `var twoSum = function(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i += 1) {
    const complement = target - nums[i];
    if (seen.has(complement)) {
      return [seen.get(complement), i];
    }
    seen.set(nums[i], i);
  }
  return [];
};`;

describe('SupabaseArenaRepository full persistence compatibility', () => {
  it('maps leaderboard_view solved_count (and legacy fields) into leaderboard solved counts', async () => {
    const harness = createFakeSupabase({
      userId: 'user-1',
      leaderboard: [
        {
          id: 'user-1',
          full_name: 'Aisha Khan',
          avatar_url: '',
          batch_code: 'Batch 01',
          domain: 'Frontend',
          total_xp: 420,
          current_streak: 5,
          weekly_xp: 120,
          rank: 1,
          solved_count: 7,
        },
        {
          id: 'user-2',
          full_name: 'Bilal Ahmed',
          avatar_url: '',
          batch_code: 'Batch 01',
          domain: 'Backend',
          total_xp: 220,
          current_streak: 2,
          weekly_xp: 40,
          rank: 2,
          challenges_solved: 4,
        },
        {
          id: 'user-3',
          full_name: 'Careem Noor',
          avatar_url: '',
          batch_code: 'Batch 02',
          domain: 'Design',
          total_xp: 100,
          current_streak: 1,
          weekly_xp: 10,
          rank: 3,
        },
      ],
    });
    supabaseHolder.client = harness.client;

    const snapshot = await new SupabaseArenaRepository().load();

    expect(
      snapshot.leaderboard.map((row) => ({
        id: row.id,
        rank: row.rank,
        xp: row.xp,
        solved: row.solved,
        isMe: row.isMe,
      })),
    ).toEqual([
      { id: 'user-1', rank: 1, xp: 420, solved: 7, isMe: true },
      { id: 'user-2', rank: 2, xp: 220, solved: 4, isMe: false },
      { id: 'user-3', rank: 3, xp: 100, solved: 0, isMe: false },
    ]);
  });

  it('falls back to legacy leaderboard columns pre-0021 and defaults solved to 0', async () => {
    const harness = createFakeSupabase({
      userId: 'user-1',
      missingColumns: ['solved_count'],
      leaderboard: [
        {
          id: 'user-1',
          full_name: 'Aisha Khan',
          avatar_url: '',
          batch_code: 'Batch 01',
          domain: 'Frontend',
          total_xp: 420,
          current_streak: 5,
          weekly_xp: 120,
          rank: 1,
        },
      ],
    });
    supabaseHolder.client = harness.client;

    const snapshot = await new SupabaseArenaRepository().load();

    expect(snapshot.leaderboard).toHaveLength(1);
    expect(snapshot.leaderboard[0]).toMatchObject({
      id: 'user-1',
      rank: 1,
      xp: 420,
      solved: 0,
    });
  });

  it('recognizes PostgREST missing-column errors for optional columns', () => {
    expect(
      isMissingColumnError(
        { message: 'column challenges.slug does not exist', code: '42703' },
        'slug',
      ),
    ).toBe(true);
    expect(
      isMissingColumnError(
        { message: "Could not find the 'solved_count' column of 'leaderboard_view' in the schema cache" },
        'solved_count',
      ),
    ).toBe(true);
    expect(
      isMissingColumnError(
        { message: 'permission denied for table challenges', code: '42501' },
        'slug',
      ),
    ).toBe(false);
  });

  it('falls back to legacy challenge columns pre-0021 and keeps raw UUID ids when slug is absent', async () => {
    const legacyCodingId = '11111111-1111-4111-8111-111111111111';
    const legacyLogicId = '22222222-2222-4222-8222-222222222222';
    const codingRow = challengeRowFromFixture(TWO_SUM, { id: legacyCodingId });
    delete codingRow.slug;
    const logicRow = logicChallengeRowFromFixture(EASY_LOGIC, { id: legacyLogicId });
    delete logicRow.slug;

    const harness = createFakeSupabase({
      userId: 'user-1',
      missingColumns: ['slug'],
      challenges: [codingRow, logicRow],
    });
    supabaseHolder.client = harness.client;

    const snapshot = await new SupabaseArenaRepository().load();

    expect(snapshot.catalog.find((entry) => entry.id === legacyCodingId)).toMatchObject({
      id: legacyCodingId,
      sourceId: legacyCodingId,
      category: 'coding',
      xp: 50,
    });
    expect(snapshot.catalog.find((entry) => entry.id === legacyLogicId)).toMatchObject({
      id: legacyLogicId,
      sourceId: legacyLogicId,
      category: 'logic',
      xp: 35,
    });

    const mappedLegacy = mapChallengeRow({
      ...logicRow,
      slug: undefined,
    } as unknown as ChallengeRow);
    expect(mappedLegacy).toMatchObject({
      id: legacyLogicId,
      sourceId: legacyLogicId,
      category: 'logic',
    });
    expect(mappedLegacy?.slug).toBeUndefined();
  });

  it('canonicalizes slug ids in the UI while writing submissions and XP against raw DB UUIDs', async () => {
    const rawCodingId = '33333333-3333-4333-8333-333333333333';
    const rawLogicId = '44444444-4444-4444-8444-444444444444';
    const harness = createFakeSupabase({
      userId: 'logic-user',
      challenges: [
        challengeRowFromFixture(TWO_SUM, { id: rawCodingId, slug: TWO_SUM.id }),
        logicChallengeRowFromFixture(EASY_LOGIC, {
          id: rawLogicId,
          slug: EASY_LOGIC.id,
        }),
      ],
    });
    supabaseHolder.client = harness.client;
    const repository = new SupabaseArenaRepository();

    const loaded = await repository.load();
    expect(loaded.catalog.find((entry) => entry.title === TWO_SUM.title)).toMatchObject({
      id: 'two-sum',
      sourceId: rawCodingId,
      category: 'coding',
      xp: 50,
    });
    expect(loaded.catalog.find((entry) => entry.title === EASY_LOGIC.title)).toMatchObject({
      id: EASY_LOGIC.id,
      sourceId: rawLogicId,
      category: 'logic',
      xp: 35,
    });

    const codingOutcome = await repository.submitChallenge({
      challengeId: TWO_SUM.id,
      code: TWO_SUM_JS_REFERENCE,
      language: 'javascript',
    });
    expect(codingOutcome.passed).toBe(true);
    expect(codingOutcome.xpAwarded).toBe(50);
    expect(codingOutcome.alreadyClaimed).toBe(false);
    expect(
      harness.db.tables.challenge_submissions.find(
        (row) => row.challenge_id === rawCodingId,
      ),
    ).toMatchObject({ status: 'passed', xp_awarded: 50 });
    expect(
      harness.db.tables.activity_logs.find(
        (row) => row.action_type === 'challenge_solved',
      ),
    ).toMatchObject({ reference_id: rawCodingId, points: 50 });
    expect(codingOutcome.snapshot.solvedChallengeIds).toContain('two-sum');
    expect(codingOutcome.snapshot.solvedChallengeIds).not.toContain(rawCodingId);

    const logicOutcome = await repository.submitReasoningAnswer({
      challengeId: EASY_LOGIC.id,
      optionId: EASY_LOGIC.metadata.correctOptionId,
      explanation: EASY_LOGIC.metadata.answerExplanation,
    });
    expect(logicOutcome.passed).toBe(true);
    expect(logicOutcome.xpAwarded).toBe(35);
    expect(logicOutcome.alreadyClaimed).toBe(false);
    expect(
      harness.db.tables.challenge_submissions.find(
        (row) => row.challenge_id === rawLogicId,
      ),
    ).toMatchObject({ status: 'passed', xp_awarded: 35 });
    expect(
      harness.db.tables.activity_logs.find(
        (row) => row.action_type === 'reasoning_solved',
      ),
    ).toMatchObject({
      reference_id: `lr:${EASY_LOGIC.id}:logic-user`,
      points: 35,
    });
    expect(logicOutcome.snapshot.solvedChallengeIds).toContain(EASY_LOGIC.id);
    expect(logicOutcome.snapshot.solvedChallengeIds).not.toContain(rawLogicId);
    expect(logicOutcome.snapshot.solvedChallengeIds).toContain('two-sum');
  });
});
