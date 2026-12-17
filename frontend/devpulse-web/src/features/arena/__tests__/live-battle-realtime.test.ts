import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LiveBattleHome } from '../components/live-battle/LiveBattleHome';
import { LiveBattleLobby } from '../components/live-battle/LiveBattleLobby';
import { LiveBattleResultsModal } from '../components/live-battle/LiveBattleResultsModal';
import { LiveBattleRoom } from '../components/live-battle/LiveBattleRoom';
import { codingChallenges } from '../data/fixtures/coding-challenges';
import type { CodingProblemDefinition } from '../types/arena';
import { SupabaseLiveBattleRepository } from '../data/supabase-live-battle-repository';
import { CODING_CHALLENGE_CATALOG } from '../lib/coding/catalog';
import {
  BATTLE_COUNTDOWN_SECONDS,
  BATTLE_XP_RUNNER_UP,
  BATTLE_XP_RUNNER_UP_FINISHED,
  BATTLE_XP_WINNER,
  battleChannelName,
  calculateBattleXp,
  countdownLabel,
  generateRoomCode,
  isFinishedBeforeTimeout,
  resolveBattleOutcome,
  selectBattleQuestions,
} from '../lib/live-battle/engine';
import {
  clampBattleDuration,
  createAnswerEnvelope,
  isSixDigitRoomCode,
  normalizeAnswerEnvelope,
  normalizeRoomCode,
  parseBattleCodeColumn,
  readBattleConfig,
  serializeAnswerEnvelope,
  serializeBattleConfig,
} from '../lib/live-battle/codec';
import {
  normalizeBattleSignal,
  normalizePresence,
  subscribeToBattleChannel,
  type BattlePresence,
  type BattlePresenceState,
  type BattleSignal,
} from '../lib/live-battle/realtime';
import {
  runBattleCode,
  verifyBattleCode,
} from '../lib/live-battle/questions';
import {
  challengeRowFromFixture,
  createFakeSupabase,
  type FakeSupabaseHarness,
} from './helpers/fake-supabase';

const CHALLENGER = '11111111-1111-4111-8111-111111111111';
const OPPONENT = '22222222-2222-4222-8222-222222222222';
const BATTLE_CHALLENGES = (codingChallenges as CodingProblemDefinition[]).map(
  challengeRowFromFixture,
);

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
  'debounce-hook': `import { useEffect, useState } from 'react';

export function useDebounce<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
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

function solutionFor(questionId: string): string {
  const solution = JS_REFERENCES[questionId];
  if (!solution) throw new Error(`Missing JS reference for ${questionId}`);
  return solution;
}

function seedProfiles() {
  return [
    {
      id: CHALLENGER,
      full_name: 'Majid Challenger',
      batch_code: 'Batch 07',
      avatar_url: '',
      total_xp: 0,
    },
    {
      id: OPPONENT,
      full_name: 'Ayesha Opponent',
      batch_code: 'Batch 09',
      avatar_url: '',
      total_xp: 0,
    },
  ];
}

function setupBattleHarness(): {
  harness: FakeSupabaseHarness;
  repository: SupabaseLiveBattleRepository;
  asUser: (userId: string) => void;
} {
  const harness = createFakeSupabase({
    userId: CHALLENGER,
    profiles: seedProfiles(),
    challenges: BATTLE_CHALLENGES,
  });
  const repository = new SupabaseLiveBattleRepository(() => harness.client);
  return {
    harness,
    repository,
    asUser: (userId: string) => harness.setUser(userId),
  };
}

async function createStartedBattle(options: {
  difficulty?: 'Easy' | 'Medium' | 'Hard';
  questionCount?: 1 | 2;
  roomCode?: boolean;
}) {
  const context = setupBattleHarness();
  const { repository, asUser } = context;
  const difficulty = options.difficulty ?? 'Easy';
  const questionCount = options.questionCount ?? 1;

  asUser(CHALLENGER);
  let battleId: string;
  let roomCode = '';
  if (options.roomCode) {
    const created = await repository.createRoom({
      difficulty,
      questionCount,
      durationMins: 10,
    });
    const room = created.battles[0];
    roomCode = room.roomCode;
    battleId = room.id;
    asUser(OPPONENT);
    await repository.joinRoom({ roomCode });
  } else {
    const created = await repository.createBattle({
      opponentId: OPPONENT,
      difficulty,
      questionCount,
      durationMins: 10,
    });
    battleId = created.battles[0].id;
    asUser(OPPONENT);
    await repository.respondBattle(battleId, true);
  }
  asUser(CHALLENGER);
  const started = await repository.startBattle(battleId);
  const entry = started.battles.find((battle) => battle.id === battleId);
  if (!entry) throw new Error('Started battle missing from snapshot');
  return {
    ...context,
    battleId,
    roomCode,
    started,
    entry,
  };
}

describe('live battle domain helpers', () => {
  it('generates unique 6-digit room codes and normalizes user input', () => {
    expect(generateRoomCode([], () => 0)).toBe('100000');
    expect(generateRoomCode(['100000'], () => 0.5)).toBe('550000');
    const codes = new Set<string>();
    for (let index = 0; index < 20; index += 1) {
      const code = generateRoomCode(codes);
      expect(code).toMatch(/^\d{6}$/);
      codes.add(code);
    }
    expect(normalizeRoomCode(' 12a-34 56 ')).toBe('123456');
    expect(normalizeRoomCode('abc')).toBe('');
    expect(isSixDigitRoomCode('123456')).toBe(true);
    expect(isSixDigitRoomCode('12345')).toBe(false);
    expect(isSixDigitRoomCode('1234567')).toBe(false);
    expect(clampBattleDuration(1)).toBe(5);
    expect(clampBattleDuration(120)).toBe(60);
    expect(clampBattleDuration(undefined, 10)).toBe(10);
  });

  it('selects catalog questions for the chosen difficulty and keeps two unique questions', () => {
    const easy = selectBattleQuestions(
      CODING_CHALLENGE_CATALOG,
      'Easy',
      2,
      'room-seed',
    );
    expect(easy).toHaveLength(2);
    expect(easy.every((question) => question.difficulty === 'Easy')).toBe(true);
    expect(new Set(easy.map((question) => question.id)).size).toBe(2);

    const hard = selectBattleQuestions(
      CODING_CHALLENGE_CATALOG,
      'Hard',
      2,
      'room-seed',
    );
    expect(hard).toHaveLength(2);
    expect(hard[0]?.difficulty).toBe('Hard');
    expect(hard[0]?.id).toBe('minimum-window-substring');
    // Hard only has one curated question, so the pool widens gracefully.
    expect(hard[1]?.id).not.toBe(hard[0]?.id);
  });

  it('computes countdown labels 3 → 2 → 1 → BATTLE!', () => {
    const now = 1_000_000;
    const endsAt = now + BATTLE_COUNTDOWN_SECONDS * 1000;
    expect(countdownLabel(endsAt, now)).toBe('3');
    expect(countdownLabel(endsAt, now + 1001)).toBe('2');
    expect(countdownLabel(endsAt, now + 2001)).toBe('1');
    expect(countdownLabel(endsAt, now + 3000)).toBe('BATTLE!');
    expect(countdownLabel(null, now)).toBeNull();
  });

  it('serializes and parses the room config and answer envelopes safely', () => {
    const config = {
      roomCode: '654321',
      difficulty: 'Medium' as const,
      questionCount: 2 as const,
      questionIds: ['lru-cache', 'merge-intervals'],
      durationMins: 10,
    };
    const raw = serializeBattleConfig(config);
    const parsed = parseBattleCodeColumn(raw);
    expect(parsed.kind).toBe('config');
    if (parsed.kind === 'config') {
      expect(parsed.config).toEqual(config);
    }
    expect(readBattleConfig(raw, '')).toEqual(config);

    const envelope = createAnswerEnvelope(config);
    envelope.answers[0] = {
      index: 0,
      code: 'class LRUCache {}',
      submittedAt: new Date().toISOString(),
      passed: true,
    };
    const rawEnvelope = serializeAnswerEnvelope(envelope);
    const normalized = normalizeAnswerEnvelope(JSON.parse(rawEnvelope));
    expect(normalized?.config.questionCount).toBe(2);
    expect(normalized?.answers[0]?.passed).toBe(true);
    expect(normalized?.answers[1]?.passed).toBe(false);

    expect(parseBattleCodeColumn('123456')).toEqual({
      kind: 'legacy-room-code',
      code: '123456',
    });
    expect(parseBattleCodeColumn('function twoSum() {}')).toEqual({
      kind: 'legacy-code',
      code: 'function twoSum() {}',
    });
    expect(parseBattleCodeColumn('')).toEqual({ kind: 'empty' });
  });

  it('applies +5 winner, +2 runner-up, +3 runner-up finish bonus and 0 forfeit/cancel XP', () => {
    expect(BATTLE_XP_WINNER).toBe(5);
    expect(BATTLE_XP_RUNNER_UP).toBe(2);
    expect(BATTLE_XP_RUNNER_UP_FINISHED).toBe(3);

    expect(
      calculateBattleXp({
        viewerId: 'a',
        winnerId: 'a',
        allSolved: true,
        finishedBeforeTimeout: true,
      }),
    ).toBe(5);
    expect(
      calculateBattleXp({
        viewerId: 'b',
        winnerId: 'a',
        allSolved: false,
        finishedBeforeTimeout: false,
      }),
    ).toBe(2);
    expect(
      calculateBattleXp({
        viewerId: 'b',
        winnerId: 'a',
        allSolved: true,
        finishedBeforeTimeout: true,
      }),
    ).toBe(3);
    // Runner-up who finished after the timeout only gets +2.
    expect(
      calculateBattleXp({
        viewerId: 'b',
        winnerId: 'a',
        allSolved: true,
        finishedBeforeTimeout: false,
      }),
    ).toBe(2);
    expect(
      calculateBattleXp({
        viewerId: 'a',
        winnerId: 'b',
        allSolved: false,
        finishedBeforeTimeout: false,
        forfeitedBy: 'a',
      }),
    ).toBe(0);
    expect(
      calculateBattleXp({
        viewerId: 'b',
        winnerId: 'b',
        allSolved: false,
        finishedBeforeTimeout: false,
        forfeitedBy: 'a',
      }),
    ).toBe(5);
    expect(
      calculateBattleXp({
        viewerId: 'a',
        winnerId: null,
        allSolved: false,
        finishedBeforeTimeout: false,
        cancelledBeforeStart: true,
      }),
    ).toBe(0);
    expect(
      isFinishedBeforeTimeout('2026-01-01T00:10:00.000Z', '2026-01-01T00:10:00.000Z'),
    ).toBe(true);
    expect(
      isFinishedBeforeTimeout('2026-01-01T00:10:01.000Z', '2026-01-01T00:10:00.000Z'),
    ).toBe(false);
  });

  it('resolves forfeit, first-solve, tie and timeout outcomes deterministically', () => {
    const startedAt = '2026-01-01T00:00:00.000Z';
    const endsAt = '2026-01-01T00:10:00.000Z';
    const passedAt = (iso: string) => ({
      index: 0,
      code: 'ok',
      submittedAt: iso,
      passed: true,
    });

    const forfeit = resolveBattleOutcome({
      challengerId: 'a',
      opponentId: 'b',
      challengerAnswers: [],
      opponentAnswers: [],
      startedAt,
      endsAt,
      forfeitedBy: 'b',
    });
    expect(forfeit).toMatchObject({
      complete: true,
      winnerId: 'a',
      reason: 'forfeit',
    });

    const firstSolve = resolveBattleOutcome({
      challengerId: 'a',
      opponentId: 'b',
      challengerAnswers: [passedAt('2026-01-01T00:01:00.000Z')],
      opponentAnswers: [],
      startedAt,
      endsAt,
      nowMs: Date.parse('2026-01-01T00:02:00.000Z'),
    });
    expect(firstSolve).toMatchObject({
      complete: true,
      winnerId: 'a',
      reason: 'first-solve',
    });

    const draw = resolveBattleOutcome({
      challengerId: 'a',
      opponentId: 'b',
      challengerAnswers: [],
      opponentAnswers: [],
      startedAt,
      endsAt,
      nowMs: Date.parse('2026-01-01T00:10:00.000Z'),
    });
    expect(draw).toMatchObject({
      complete: true,
      winnerId: null,
      reason: 'draw',
    });

    const timeoutWin = resolveBattleOutcome({
      challengerId: 'a',
      opponentId: 'b',
      challengerAnswers: [
        passedAt('2026-01-01T00:02:00.000Z'),
        { index: 1, code: '', submittedAt: null, passed: false },
      ],
      opponentAnswers: [
        { index: 0, code: '', submittedAt: null, passed: false },
        { index: 1, code: '', submittedAt: null, passed: false },
      ],
      startedAt,
      endsAt,
      nowMs: Date.parse('2026-01-01T00:10:01.000Z'),
    });
    expect(timeoutWin).toMatchObject({
      complete: true,
      winnerId: 'a',
      reason: 'timeout',
    });
  });

  it('runs and verifies curated battle code through the hybrid runner', async () => {
    const { entry } = await createStartedBattle({ difficulty: 'Easy', questionCount: 1 });
    const question = entry.questions[0];
    const reference = solutionFor(question.id);

    const run = await runBattleCode(question, reference, 'run');
    expect(run.status).toBe('accepted');
    expect(run.passedCount).toBe(run.totalCount);

    const verification = await verifyBattleCode(question, reference);
    expect(verification.passed).toBe(true);
    expect(verification.checks.every((check) => check.passed)).toBe(true);

    const failed = await verifyBattleCode(question, 'function wrongAnswer() { return null; }');
    expect(failed.passed).toBe(false);
    expect(failed.checks.some((check) => !check.passed)).toBe(true);
  });
});

describe('live battle repository — rooms, invites and realtime persistence', () => {
  it('creates open rooms with unique 6-digit codes and stores only in arena_battles', async () => {
    const { harness, repository, asUser } = setupBattleHarness();
    asUser(CHALLENGER);

    const first = await repository.createRoom({
      difficulty: 'Medium',
      questionCount: 2,
      durationMins: 10,
    });
    expect(first.battles).toHaveLength(1);
    const room = first.battles[0];
    expect(room.status).toBe('pending');
    expect(room.opponentId).toBeNull();
    expect(room.isChallenger).toBe(true);
    expect(room.roomCode).toMatch(/^\d{6}$/);
    expect(room.difficulty).toBe('Medium');
    expect(room.questionCount).toBe(2);
    expect(room.questions).toHaveLength(2);
    expect(room.durationMins).toBe(10);
    expect(room.questions.every((question) => question.difficulty === 'Medium')).toBe(true);

    const row = harness.db.tables.arena_battles[0];
    expect(row.opponent_id).toBeNull();
    expect(row.opponent_code).toBe('');
    expect(typeof row.challenger_code).toBe('string');
    expect(String(row.challenger_code)).toContain('dp-battle-config');
    expect(harness.db.tables.activity_logs).toHaveLength(0);

    const second = await repository.createRoom({
      difficulty: 'Easy',
      questionCount: 1,
      durationMins: 10,
    });
    const secondRoom = second.battles.find(
      (battle) => battle.id !== room.id && battle.status === 'pending',
    );
    expect(secondRoom?.roomCode).toMatch(/^\d{6}$/);
    expect(secondRoom?.roomCode).not.toBe(room.roomCode);
  });

  it('lets an opponent join an open room by its 6-digit code and rejects invalid, unknown or own codes', async () => {
    const { harness, repository, asUser } = setupBattleHarness();
    asUser(CHALLENGER);
    const created = await repository.createRoom({
      difficulty: 'Easy',
      questionCount: 1,
      durationMins: 10,
    });
    const room = created.battles[0];

    await expect(
      repository.joinRoom({ roomCode: '123' }),
    ).rejects.toThrow('Enter the 6-digit room code.');
    await expect(
      repository.joinRoom({ roomCode: '000000' }),
    ).rejects.toThrow('No open battle room matches that code.');
    await expect(
      repository.joinRoom({ roomCode: room.roomCode }),
    ).rejects.toThrow('You cannot join your own battle room.');

    asUser(OPPONENT);
    const joined = await repository.joinRoom({ roomCode: room.roomCode });
    const joinedEntry = joined.battles.find((battle) => battle.id === room.id);
    expect(joinedEntry).toBeDefined();
    expect(joinedEntry?.status).toBe('accepted');
    expect(joinedEntry?.isOpponent).toBe(true);
    expect(joinedEntry?.opponentId).toBe(OPPONENT);
    expect(joinedEntry?.roomCode).toBe(room.roomCode);

    const row = harness.db.tables.arena_battles.find((entry) => entry.id === room.id);
    expect(row?.opponent_id).toBe(OPPONENT);
    expect(row?.status).toBe('accepted');
    // Config manifest stays in challenger_code until the battle starts.
    expect(String(row?.challenger_code)).toContain('dp-battle-config');
    expect(row?.opponent_code).toBe('');

    // The challenger sees the accepted lobby on the next load.
    asUser(CHALLENGER);
    const lobby = await repository.load();
    expect(lobby.battles.find((battle) => battle.id === room.id)?.status).toBe('accepted');
  });

  it('supports direct invites with accept/decline and lets the opponent cancel before start', async () => {
    const { repository, asUser } = setupBattleHarness();
    asUser(CHALLENGER);
    const created = await repository.createBattle({
      opponentId: OPPONENT,
      difficulty: 'Easy',
      questionCount: 1,
      durationMins: 10,
    });
    const invite = created.battles[0];
    expect(invite.status).toBe('pending');
    expect(invite.opponentId).toBe(OPPONENT);
    expect(invite.isChallenger).toBe(true);
    expect(invite.roomCode).toMatch(/^\d{6}$/);

    await expect(
      repository.createBattle({
        opponentId: CHALLENGER,
        durationMins: 10,
      }),
    ).rejects.toThrow('Choose an opponent from the list.');

    asUser(OPPONENT);
    const pending = await repository.load();
    expect(pending.battles.find((battle) => battle.id === invite.id)?.isOpponent).toBe(true);

    const accepted = await repository.respondBattle(invite.id, true);
    expect(accepted.battles.find((battle) => battle.id === invite.id)?.status).toBe('accepted');

    // Both players can cancel a lobby battle before it starts.
    const cancelled = await repository.cancelBattle(invite.id);
    const cancelledEntry = cancelled.battles.find((battle) => battle.id === invite.id);
    expect(cancelledEntry?.status).toBe('cancelled');
    expect(cancelledEntry?.xpAwarded).toBe(0);
    expect(cancelledEntry?.completionReason).toBe('cancelled');

    asUser(CHALLENGER);
    const seenByChallenger = await repository.load();
    const historyEntry = seenByChallenger.battles.find((battle) => battle.id === invite.id);
    expect(historyEntry?.status).toBe('cancelled');
    expect(historyEntry?.xpAwarded).toBe(0);
    expect(historyEntry?.canRematch).toBe(true);

    // A declined direct invite also resolves without XP.
    const second = await repository.createBattle({
      opponentId: OPPONENT,
      difficulty: 'Easy',
      questionCount: 1,
      durationMins: 10,
    });
    const secondInvite = second.battles.find(
      (battle) => battle.status === 'pending' && battle.id !== invite.id,
    );
    if (!secondInvite) throw new Error('Second invite missing');
    asUser(OPPONENT);
    const declined = await repository.respondBattle(secondInvite.id, false);
    const declinedEntry = declined.battles.find((battle) => battle.id === secondInvite.id);
    expect(declinedEntry?.status).toBe('declined');
    expect(declinedEntry?.xpAwarded).toBe(0);
  });

  it('starts a battle, writes answer envelopes, awards +5/+2 XP on first solve and creates a rematch', async () => {
    const { harness, repository, asUser, battleId, entry, started } =
      await createStartedBattle({ difficulty: 'Easy', questionCount: 1, roomCode: true });

    expect(entry.status).toBe('active');
    expect(entry.startedAt).toBeTruthy();
    expect(entry.endsAt).toBeTruthy();
    expect(entry.questions).toHaveLength(1);
    const endsMs = Date.parse(entry.endsAt ?? '');
    const startedMs = Date.parse(entry.startedAt ?? '');
    expect(endsMs - startedMs).toBe(10 * 60 * 1000);
    expect(entry.opponent?.name).toBe('Ayesha Opponent');
    expect(entry.challenger.name).toBe('Majid Challenger');

    const persistedRow = harness.db.tables.arena_battles.find((row) => row.id === battleId);
    expect(persistedRow?.status).toBe('active');
    expect(String(persistedRow?.challenger_code)).toContain('dp-battle-answers');
    expect(String(persistedRow?.opponent_code)).toContain('dp-battle-answers');
    expect(
      parseBattleCodeColumn(persistedRow?.challenger_code).kind,
    ).toBe('answers');

    // Sanity: snapshot did not mutate any local storage or other tables.
    expect(started.viewer.id).toBe(CHALLENGER);

    const reference = solutionFor(entry.questions[0].id);

    // A failing submission is recorded but does not complete the battle.
    const failed = await repository.submitCode(
      battleId,
      'function wrongAnswer() { return null; }',
      0,
    );
    expect(failed.outcome.passed).toBe(false);
    expect(failed.outcome.completed).toBe(false);
    const afterFailed = failed.snapshot.battles.find((battle) => battle.id === battleId);
    expect(afterFailed?.status).toBe('active');
    expect(afterFailed?.myAnswers[0]?.submittedAt).toBeTruthy();
    expect(afterFailed?.myAnswers[0]?.passed).toBe(false);

    // First solved verifies and immediately completes the battle.
    const solved = await repository.submitCode(battleId, reference, 0);
    expect(solved.outcome.passed).toBe(true);
    expect(solved.outcome.completed).toBe(true);
    expect(solved.outcome.won).toBe(true);
    expect(solved.outcome.xpAwarded).toBe(5);
    expect(solved.outcome.completionReason).toBe('first-solve');
    const winnerEntry = solved.snapshot.battles.find((battle) => battle.id === battleId);
    expect(winnerEntry?.status).toBe('completed');
    expect(winnerEntry?.winnerId).toBe(CHALLENGER);
    expect(winnerEntry?.xpAwarded).toBe(5);
    expect(winnerEntry?.xpServerAwarded).toBeGreaterThan(0);
    expect(winnerEntry?.canRematch).toBe(true);

    // Existing xp ledger/RPC is used to keep dashboard/leaderboard totals in sync.
    const winnerLog = harness.db.tables.activity_logs.find(
      (row) => row.user_id === CHALLENGER && row.reference_id === battleId,
    );
    expect(winnerLog?.action_type).toBe('battle_won');
    const winnerProfile = harness.db.tables.profiles.find((row) => row.id === CHALLENGER);
    expect(winnerProfile?.total_xp).toBe(75);

    // Opponent sees the completed result with runner-up +2 XP.
    asUser(OPPONENT);
    const opponentSnapshot = await repository.load();
    const loserEntry = opponentSnapshot.battles.find((battle) => battle.id === battleId);
    expect(loserEntry?.status).toBe('completed');
    expect(loserEntry?.viewerWon).toBe(false);
    expect(loserEntry?.winnerId).toBe(CHALLENGER);
    expect(loserEntry?.xpAwarded).toBe(2);
    expect(loserEntry?.completionReason).toBe('first-solve');
    const loserLog = harness.db.tables.activity_logs.find(
      (row) => row.user_id === OPPONENT && row.reference_id === battleId,
    );
    expect(loserLog?.action_type).toBe('battle_completed');
    const loserProfile = harness.db.tables.profiles.find((row) => row.id === OPPONENT);
    expect(loserProfile?.total_xp).toBe(25);

    // Rematch creates a fresh pending direct invite instead of mutating history.
    const rematched = await repository.rematchBattle(battleId);
    const rematchEntry = rematched.battles.find(
      (battle) => battle.id !== battleId && battle.status === 'pending',
    );
    expect(rematchEntry).toBeDefined();
    expect(rematchEntry?.isChallenger).toBe(true);
    expect(rematchEntry?.opponentId).toBe(CHALLENGER);
    expect(rematchEntry?.roomCode).toMatch(/^\d{6}$/);
    expect(rematchEntry?.roomCode).not.toBe(entry.roomCode);
    expect(
      rematched.battles.find((battle) => battle.id === battleId)?.status,
    ).toBe('completed');
  });

  it('tracks two-question progress per question and resolves the winner by final solve', async () => {
    const { repository, asUser, battleId, entry } = await createStartedBattle({
      difficulty: 'Medium',
      questionCount: 2,
    });
    expect(entry.questions).toHaveLength(2);
    const [first, second] = entry.questions;
    const firstSolution = solutionFor(first.id);
    const secondSolution = solutionFor(second.id);

    // Challenger solves Q1 only: still active, recorded on index 0.
    const q1 = await repository.submitCode(battleId, firstSolution, 0);
    expect(q1.outcome.passed).toBe(true);
    expect(q1.outcome.completed).toBe(false);
    expect(q1.outcome.solvedCount).toBe(1);
    expect(q1.outcome.totalQuestions).toBe(2);
    const stillActive = q1.snapshot.battles.find((battle) => battle.id === battleId);
    expect(stillActive?.status).toBe('active');
    expect(stillActive?.myAnswers[0]?.passed).toBe(true);
    expect(stillActive?.myAnswers[1]?.passed).toBe(false);

    // Opponent solves Q1 too.
    asUser(OPPONENT);
    const opponentQ1 = await repository.submitCode(battleId, firstSolution, 0);
    expect(opponentQ1.outcome.solvedCount).toBe(1);
    expect(opponentQ1.outcome.completed).toBe(false);

    // Challenger solves Q2 and wins; opponent is runner-up with 1/2 solved → +2.
    asUser(CHALLENGER);
    const q2 = await repository.submitCode(battleId, secondSolution, 1);
    expect(q2.outcome.passed).toBe(true);
    expect(q2.outcome.completed).toBe(true);
    expect(q2.outcome.won).toBe(true);
    expect(q2.outcome.xpAwarded).toBe(5);
    expect(q2.outcome.solvedCount).toBe(2);
    expect(q2.snapshot.battles.find((battle) => battle.id === battleId)?.winnerId).toBe(
      CHALLENGER,
    );

    asUser(OPPONENT);
    const opponentResult = await repository.load();
    const runnerUp = opponentResult.battles.find((battle) => battle.id === battleId);
    expect(runnerUp?.mySolvedCount).toBe(1);
    expect(runnerUp?.opponentSolvedCount).toBe(2);
    expect(runnerUp?.xpAwarded).toBe(2);
    expect(runnerUp?.completionReason).toBe('first-solve');
  });

  it('resolves an expired battle on load as a timeout win by solved count', async () => {
    const { harness, repository, asUser, battleId, entry } = await createStartedBattle({
      difficulty: 'Medium',
      questionCount: 2,
    });
    const first = entry.questions[0];
    const firstSolution = solutionFor(first.id);

    // Opponent solves only Q1; battle stays active.
    asUser(OPPONENT);
    const partial = await repository.submitCode(battleId, firstSolution, 0);
    expect(partial.outcome.completed).toBe(false);

    // Simulate the shared timer running out.
    const row = harness.db.tables.arena_battles.find((item) => item.id === battleId);
    if (!row) throw new Error('Battle row missing');
    const past = Date.now() - 5_000;
    row.started_at = new Date(past - 10 * 60_000).toISOString();
    row.ends_at = new Date(past).toISOString();
    row.updated_at = new Date(past).toISOString();

    // Challenger loads after expiry → repository finalizes the row as completed.
    asUser(CHALLENGER);
    const timedOut = await repository.load();
    const finalEntry = timedOut.battles.find((battle) => battle.id === battleId);
    expect(finalEntry?.status).toBe('completed');
    expect(finalEntry?.winnerId).toBe(OPPONENT);
    expect(finalEntry?.completionReason).toBe('timeout');
    expect(finalEntry?.xpAwarded).toBe(2);
    expect(finalEntry?.mySolvedCount).toBe(0);
    expect(finalEntry?.opponentSolvedCount).toBe(1);

    // Submitting after timeout is rejected because the battle is complete.
    await expect(
      repository.submitCode(battleId, solutionFor(secondQuestionId(entry)), 1),
    ).rejects.toThrow('This battle has already finished.');

    const rowAfter = harness.db.tables.arena_battles.find((item) => item.id === battleId);
    expect(rowAfter?.status).toBe('completed');
    expect(rowAfter?.winner_id).toBe(OPPONENT);
  });

  it('handles opponent forfeit and disconnect claim with 0 XP for the forfeiter and +5 for the winner', async () => {
    const forfeited = await createStartedBattle({ difficulty: 'Easy', questionCount: 1 });
    forfeited.asUser(OPPONENT);
    const afterForfeit = await forfeited.repository.forfeitBattle(forfeited.battleId);
    const forfeiterEntry = afterForfeit.battles.find(
      (battle) => battle.id === forfeited.battleId,
    );
    expect(forfeiterEntry?.status).toBe('completed');
    expect(forfeiterEntry?.forfeitedBy).toBe(OPPONENT);
    expect(forfeiterEntry?.winnerId).toBe(CHALLENGER);
    expect(forfeiterEntry?.completionReason).toBe('forfeit');
    expect(forfeiterEntry?.xpAwarded).toBe(0);

    forfeited.asUser(CHALLENGER);
    const winnerSnapshot = await forfeited.repository.load();
    const winnerEntry = winnerSnapshot.battles.find(
      (battle) => battle.id === forfeited.battleId,
    );
    expect(winnerEntry?.viewerWon).toBe(true);
    expect(winnerEntry?.xpAwarded).toBe(5);
    expect(winnerEntry?.forfeitedBy).toBe(OPPONENT);

    const claimed = await createStartedBattle({ difficulty: 'Easy', questionCount: 1 });
    claimed.asUser(CHALLENGER);
    const afterClaim = await claimed.repository.claimForfeit(claimed.battleId);
    const claimedEntry = afterClaim.battles.find(
      (battle) => battle.id === claimed.battleId,
    );
    expect(claimedEntry?.status).toBe('completed');
    expect(claimedEntry?.winnerId).toBe(CHALLENGER);
    expect(claimedEntry?.forfeitedBy).toBe(OPPONENT);
    expect(claimedEntry?.xpAwarded).toBe(5);
  });

  it('handles opponent cancellation after start attempt and keeps cancelled battle non-submittable', async () => {
    const context = setupBattleHarness();
    const { repository, asUser } = context;
    asUser(CHALLENGER);
    const created = await repository.createRoom({
      difficulty: 'Easy',
      questionCount: 1,
      durationMins: 10,
    });
    const room = created.battles[0];
    asUser(OPPONENT);
    await repository.joinRoom({ roomCode: room.roomCode });
    await repository.cancelBattle(room.id);

    await expect(
      repository.startBattle(room.id),
    ).rejects.toThrow('Only accepted battles can be started.');

    asUser(CHALLENGER);
    await expect(
      repository.submitCode(room.id, solutionFor(room.questions[0].id), 0),
    ).rejects.toThrow('This battle is not active.');
  });

  it('parses legacy plain-code rows without migrating the schema', async () => {
    const { repository, asUser } = setupBattleHarness();
    const legacyId = 'legacy-battle-1';
    const challengeId = BATTLE_CHALLENGES[0].id as string;
    const row = {
      id: legacyId,
      challenger_id: CHALLENGER,
      opponent_id: OPPONENT,
      challenge_id: challengeId,
      status: 'pending',
      duration_mins: 15,
      started_at: null,
      ends_at: null,
      challenger_code: '123456',
      opponent_code: '',
      challenger_submitted_at: null,
      opponent_submitted_at: null,
      winner_id: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const harness = createFakeSupabase({
      userId: CHALLENGER,
      profiles: seedProfiles(),
      challenges: BATTLE_CHALLENGES,
      battles: [row],
    });
    const legacyRepository = new SupabaseLiveBattleRepository(() => harness.client);
    asUser(CHALLENGER);
    const snapshot = await legacyRepository.load();
    const entry = snapshot.battles.find((battle) => battle.id === legacyId);
    expect(entry?.status).toBe('pending');
    expect(entry?.roomCode).toBe('123456');
    expect(entry?.durationMins).toBe(15);
    expect(entry?.questionCount).toBe(1);
    expect(entry?.challenge.id).toBe(challengeId);
    void repository;
  });

  it('awards +3 XP to a runner-up who solved every question before timeout', async () => {
    const { harness, repository, asUser, battleId, entry } =
      await createStartedBattle({ difficulty: 'Easy', questionCount: 1 });
    const startedMs = Date.parse(entry.startedAt ?? '');
    const config = {
      roomCode: entry.roomCode,
      difficulty: entry.difficulty,
      questionCount: entry.questionCount,
      questionIds: entry.questions.map((question) => question.id),
      durationMins: entry.durationMins,
    };
    const reference = solutionFor(entry.questions[0].id);
    const winnerEnvelope = createAnswerEnvelope(config);
    winnerEnvelope.answers[0] = {
      index: 0,
      code: reference,
      submittedAt: new Date(startedMs + 15_000).toISOString(),
      passed: true,
    };
    const runnerUpEnvelope = createAnswerEnvelope(config);
    runnerUpEnvelope.answers[0] = {
      index: 0,
      code: reference,
      submittedAt: new Date(startedMs + 20_000).toISOString(),
      passed: true,
    };

    // Both full solves are persisted before the timeout window closes.
    const row = harness.db.tables.arena_battles.find((item) => item.id === battleId);
    if (!row) throw new Error('Battle row missing');
    row.status = 'active';
    row.winner_id = null;
    row.challenger_code = serializeAnswerEnvelope(winnerEnvelope);
    row.opponent_code = serializeAnswerEnvelope(runnerUpEnvelope);
    row.updated_at = new Date().toISOString();

    asUser(OPPONENT);
    const runnerUpSnapshot = await repository.load();
    const runnerUpEntry = runnerUpSnapshot.battles.find(
      (battle) => battle.id === battleId,
    );
    expect(runnerUpEntry?.status).toBe('completed');
    expect(runnerUpEntry?.winnerId).toBe(CHALLENGER);
    expect(runnerUpEntry?.completionReason).toBe('all-solved');
    expect(runnerUpEntry?.mySolvedCount).toBe(1);
    expect(runnerUpEntry?.xpAwarded).toBe(3);
    expect(runnerUpEntry?.xpServerAwarded).toBeGreaterThan(0);

    asUser(CHALLENGER);
    const winnerSnapshot = await repository.load();
    const winnerEntry = winnerSnapshot.battles.find((battle) => battle.id === battleId);
    expect(winnerEntry?.winnerId).toBe(CHALLENGER);
    expect(winnerEntry?.xpAwarded).toBe(5);
  });
});

describe('live battle UI rendering', () => {
  const noop = () => {};

  it('renders the create/join dashboard with fixed 10-minute rooms and Copy Code', async () => {
    const harness = createFakeSupabase({
      userId: CHALLENGER,
      profiles: seedProfiles(),
      challenges: BATTLE_CHALLENGES,
    });
    const repository = new SupabaseLiveBattleRepository(() => harness.client);
    const snapshot = await repository.createRoom({
      difficulty: 'Easy',
      questionCount: 2,
      durationMins: 10,
    });
    const room = snapshot.battles[0];
    const html = renderToStaticMarkup(
      React.createElement(LiveBattleHome, {
        snapshot,
        busy: false,
        onCreateRoom: noop,
        onDirectInvite: noop,
        onJoinRoom: noop,
        onOpenBattle: noop,
        onRespond: noop,
        onCancel: noop,
      }),
    );

    expect(html).toContain('Create a Battle Room');
    expect(html).toContain('Create Room');
    expect(html).toContain('Get Code');
    expect(html).toContain('Fixed 10-minute battle');
    expect(html).toContain('10:00');
    expect(html).toContain('Join a Battle Room');
    expect(html).toContain('Copy Code');
    expect(html).toContain('2 questions');
    expect(html).toContain(room.roomCode);
    // The only select is the opponent picker; duration is fixed and not configurable.
    expect(html.match(/<select/g)).toHaveLength(1);
    expect(html).toContain('Open room — share the 6-digit code');
  });

  it('renders the VS lobby with avatars, names, Ready toggle and countdown', async () => {
    const harness = createFakeSupabase({
      userId: CHALLENGER,
      profiles: seedProfiles(),
      challenges: BATTLE_CHALLENGES,
    });
    const repository = new SupabaseLiveBattleRepository(() => harness.client);
    const created = await repository.createRoom({
      difficulty: 'Medium',
      questionCount: 1,
      durationMins: 10,
    });
    const roomId = created.battles[0].id;
    harness.setUser(OPPONENT);
    await repository.joinRoom({ roomCode: created.battles[0].roomCode });
    harness.setUser(CHALLENGER);
    const snapshot = await repository.load();
    const entry = snapshot.battles.find((battle) => battle.id === roomId);
    if (!entry) throw new Error('Accepted lobby missing');

    const lobbyProps = {
      entry,
      now: 1_000,
      busy: false,
      connection: 'connected' as const,
      opponentPresence: {
        userId: OPPONENT,
        name: 'Ayesha Opponent',
        ready: true,
        status: 'idle' as const,
        questionIndex: 0,
        solvedCount: 0,
        online: true,
        joinedAt: 1,
      },
      myReady: false,
      opponentReady: true,
      countdownEndsAt: null,
      onRespond: noop,
      onCancel: noop,
      onReadyChange: noop,
    };
    const html = renderToStaticMarkup(React.createElement(LiveBattleLobby, lobbyProps));
    expect(html).toContain('VS Lobby');
    expect(html).toContain('Majid Challenger');
    expect(html).toContain('Ayesha Opponent');
    expect(html).toContain('Ready Up');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('Realtime live');

    const readyHtml = renderToStaticMarkup(
      React.createElement(LiveBattleLobby, { ...lobbyProps, myReady: true }),
    );
    expect(readyHtml).toContain('aria-pressed="true"');
    expect(readyHtml).toContain("You&#x27;re Ready!");

    const countdownHtml = renderToStaticMarkup(
      React.createElement(LiveBattleLobby, {
        ...lobbyProps,
        countdownEndsAt: 1_000 + 3_000,
      }),
    );
    expect(countdownHtml).toContain('Battle starting');
    expect(countdownHtml).toContain('>3</span>');
    const battleFlashHtml = renderToStaticMarkup(
      React.createElement(LiveBattleLobby, {
        ...lobbyProps,
        countdownEndsAt: 500,
      }),
    );
    expect(battleFlashHtml).toContain('BATTLE!');
  });

  it('renders the live battle room HUD and the results modal actions', async () => {
    const started = await createStartedBattle({ difficulty: 'Easy', questionCount: 1 });
    const { entry, battleId, repository } = started;
    const startedMs = Date.parse(entry.startedAt ?? '');
    const roomHtml = renderToStaticMarkup(
      React.createElement(LiveBattleRoom, {
        entry,
        now: startedMs + 5_000,
        busy: false,
        connection: 'connected',
        myPresence: initialBattlePresence({ status: 'coding' }),
        opponentPresence: initialBattlePresence({
          userId: OPPONENT,
          name: 'Ayesha Opponent',
          status: 'coding',
          solvedCount: 0,
        }),
        canClaimForfeit: false,
        opponentOfflineSince: null,
        onForfeit: async () => undefined,
        onClaimForfeit: noop,
        onSubmit: async () => null,
        onLiveStatus: noop,
        onQuestionIndexChange: noop,
      }),
    );
    expect(roomHtml).toContain('Shared timer');
    expect(roomHtml).toContain('Forfeit');
    expect(roomHtml).toContain('Run Code');
    expect(roomHtml).toContain('Submit Solution');
    expect(roomHtml).toContain(entry.questions[0].title);
    expect(roomHtml).toContain('9:55');

    started.asUser(CHALLENGER);
    const solved = await repository.submitCode(
      battleId,
      solutionFor(entry.questions[0].id),
      0,
    );
    const completed = solved.snapshot.battles.find((battle) => battle.id === battleId);
    if (!completed) throw new Error('Completed battle missing');
    const modalHtml = renderToStaticMarkup(
      React.createElement(LiveBattleResultsModal, {
        entry: completed,
        busy: false,
        onRematch: noop,
        onBackToLobby: noop,
      }),
    );
    expect(modalHtml).toContain('Victory!');
    expect(modalHtml).toContain('+5');
    expect(modalHtml).toContain('Rematch');
    expect(modalHtml).toContain('Back to Lobby');
  });
});

function secondQuestionId(entry: { questions: Array<{ id: string }> }): string {
  return entry.questions[1]?.id ?? entry.questions[0]?.id ?? '';
}

function initialBattlePresence(overrides: Partial<BattlePresence> = {}): BattlePresence {
  return {
    userId: CHALLENGER,
    name: 'Majid Challenger',
    ready: false,
    status: 'idle',
    questionIndex: 0,
    solvedCount: 0,
    online: true,
    joinedAt: 100,
    ...overrides,
  };
}

describe('live battle realtime channel', () => {
  it('normalizes presence payloads and battle signals', () => {
    const presence = normalizePresence({
      userId: OPPONENT,
      name: 'Ayesha Opponent',
      ready: true,
      status: 'coding',
      questionIndex: 1.4,
      solvedCount: 2,
      online: true,
      joinedAt: 500,
    });
    expect(presence).toMatchObject({
      userId: OPPONENT,
      name: 'Ayesha Opponent',
      ready: true,
      status: 'coding',
      questionIndex: 1,
      solvedCount: 2,
      online: true,
      joinedAt: 500,
    });
    expect(normalizePresence(null)).toBeNull();
    expect(normalizePresence({ ready: true })).toBeNull();

    expect(
      normalizeBattleSignal({ type: 'ready', userId: OPPONENT, ready: true }),
    ).toEqual({ type: 'ready', userId: OPPONENT, ready: true });
    expect(
      normalizeBattleSignal({
        type: 'status',
        userId: OPPONENT,
        status: 'testing',
        questionIndex: 1,
        solvedCount: 1,
      }),
    ).toEqual({
      type: 'status',
      userId: OPPONENT,
      status: 'testing',
      questionIndex: 1,
      solvedCount: 1,
    });
    expect(
      normalizeBattleSignal({ type: 'countdown', userId: OPPONENT, endsAt: 12345 }),
    ).toEqual({ type: 'countdown', userId: OPPONENT, endsAt: 12345 });
    expect(normalizeBattleSignal({ type: 'unknown', userId: OPPONENT })).toBeNull();
    expect(normalizeBattleSignal({ type: 'ready' })).toBeNull();
  });

  it('subscribes to arena-battle:<battleId>, relays changes/presence/signals and tears down cleanly', async () => {
    const harness = createFakeSupabase({ userId: CHALLENGER });
    const onBattleChange = vi.fn();
    const onPresence = vi.fn<(state: BattlePresenceState) => void>();
    const onSignal = vi.fn<(signal: BattleSignal) => void>();
    const onStatus = vi.fn();
    const onError = vi.fn();

    const connection = subscribeToBattleChannel(harness.client, {
      battleId: 'battle-42',
      userId: CHALLENGER,
      initialPresence: initialBattlePresence(),
      onBattleChange,
      onPresence,
      onSignal,
      onStatus,
      onError,
      reconnectBaseMs: 5,
      reconnectMaxMs: 10,
    });

    expect(connection.channelName).toBe(battleChannelName('battle-42'));
    expect(connection.channelName).toBe('arena-battle:battle-42');
    expect(harness.channels).toHaveLength(1);
    const channel = harness.channels[0];
    expect(channel.name).toBe('arena-battle:battle-42');

    const postgresRegistration = channel.registrations.find(
      (registration) => registration.type === 'postgres_changes',
    );
    expect(postgresRegistration?.config).toMatchObject({
      event: '*',
      schema: 'public',
      table: 'arena_battles',
      filter: 'id=eq.battle-42',
    });
    expect(
      channel.registrations
        .filter((registration) => registration.type === 'presence')
        .map((registration) => registration.config.event)
        .sort(),
    ).toEqual(['join', 'leave', 'sync']);
    expect(
      channel.registrations.find((registration) => registration.type === 'broadcast')
        ?.config,
    ).toEqual({ event: 'battle-signal' });

    expect(onStatus).toHaveBeenCalledWith('connecting');
    expect(onStatus).toHaveBeenCalledWith('connected');
    expect(connection.isSubscribed()).toBe(true);
    expect(channel.trackCalls).toHaveLength(1);
    const initialPresenceCall = onPresence.mock.calls.at(-1)?.[0];
    expect(initialPresenceCall?.self?.userId).toBe(CHALLENGER);
    expect(initialPresenceCall?.opponent).toBeNull();

    // postgres_changes drives status updates.
    channel.emitPostgresChange({
      eventType: 'UPDATE',
      new: { id: 'battle-42', status: 'active' },
      old: { id: 'battle-42', status: 'accepted' },
    });
    expect(onBattleChange).toHaveBeenCalledTimes(1);

    // Presence sync exposes the opponent ready state.
    channel.emitPresenceState({
      [CHALLENGER]: [initialBattlePresence()],
      [OPPONENT]: [
        {
          userId: OPPONENT,
          name: 'Ayesha Opponent',
          ready: true,
          status: 'coding',
          questionIndex: 0,
          solvedCount: 1,
          online: true,
          joinedAt: 200,
        },
      ],
    });
    const synced = onPresence.mock.calls.at(-1)?.[0];
    expect(synced?.opponent).toMatchObject({
      userId: OPPONENT,
      ready: true,
      status: 'coding',
      solvedCount: 1,
      online: true,
    });

    // Local presence updates call track() with the new payload.
    connection.setPresence(initialBattlePresence({ ready: true, status: 'coding' }));
    expect(channel.trackCalls).toHaveLength(2);
    expect(channel.trackCalls.at(-1)).toMatchObject({
      userId: CHALLENGER,
      ready: true,
      status: 'coding',
    });

    // Broadcast signals from the opponent reach the handler.
    channel.emitBroadcast('battle-signal', {
      type: 'countdown',
      userId: OPPONENT,
      endsAt: 1_700_000_000_000,
    });
    expect(onSignal).toHaveBeenLastCalledWith({
      type: 'countdown',
      userId: OPPONENT,
      endsAt: 1_700_000_000_000,
    });
    channel.emitBroadcast('battle-signal', {
      type: 'forfeit',
      userId: OPPONENT,
    });
    expect(onSignal).toHaveBeenLastCalledWith({
      type: 'forfeit',
      userId: OPPONENT,
    });

    // Outbound signals are sent as battle-signal broadcasts.
    connection.send({ type: 'ready', userId: CHALLENGER, ready: true });
    expect(channel.sentMessages.at(-1)).toMatchObject({
      type: 'broadcast',
      event: 'battle-signal',
      payload: { type: 'ready', userId: CHALLENGER, ready: true },
    });

    // Transient channel error triggers reconnect with backoff and re-tracks.
    channel.emitStatus('CHANNEL_ERROR', new Error('socket dropped'));
    expect(onError).toHaveBeenCalledWith('socket dropped');
    expect(onStatus).toHaveBeenCalledWith('reconnecting');
    expect(connection.isSubscribed()).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(connection.isSubscribed()).toBe(true);
    expect(channel.trackCalls.length).toBeGreaterThanOrEqual(3);
    expect(onStatus).toHaveBeenLastCalledWith('connected');

    // Cleanup untracks, unsubscribes and removes the channel; no further delivery.
    connection.unsubscribe();
    expect(channel.untrackCalls).toBe(1);
    expect(channel.unsubscribeCalls).toBe(1);
    expect(channel.removed).toBe(true);
    expect(connection.isSubscribed()).toBe(false);

    const signalCallsAfterCleanup = onSignal.mock.calls.length;
    channel.emitBroadcast('battle-signal', {
      type: 'status',
      userId: OPPONENT,
      status: 'submitted',
    });
    expect(onSignal.mock.calls.length).toBe(signalCallsAfterCleanup);

    connection.unsubscribe();
    expect(channel.untrackCalls).toBe(1);
    expect(channel.unsubscribeCalls).toBe(1);
    expect(harness.channels).toHaveLength(1);
  });

  it('does not reconnect after unsubscribe while a backoff timer is pending', async () => {
    const harness = createFakeSupabase({ userId: CHALLENGER });
    const onStatus = vi.fn();
    const connection = subscribeToBattleChannel(harness.client, {
      battleId: 'battle-99',
      userId: CHALLENGER,
      initialPresence: initialBattlePresence(),
      onStatus,
      reconnectBaseMs: 40,
      reconnectMaxMs: 80,
    });
    const channel = harness.channels[0];
    const subscribeCallback = channel.registrations.length;
    expect(subscribeCallback).toBeGreaterThan(0);

    channel.emitStatus('TIMED_OUT', new Error('timeout'));
    expect(onStatus).toHaveBeenLastCalledWith('reconnecting');
    connection.unsubscribe();
    const statusCalls = onStatus.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 70));
    expect(onStatus.mock.calls.length).toBe(statusCalls);
    expect(connection.isSubscribed()).toBe(false);
  });
});
