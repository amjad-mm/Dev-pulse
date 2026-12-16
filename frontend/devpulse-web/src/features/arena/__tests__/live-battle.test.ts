import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  LiveBattleActionResult,
  LiveBattleAnswer,
  LiveBattleConfig,
  LiveBattleErrorCode,
  LiveBattlePlayerRecord,
  LiveBattlePlayerStats,
  LiveBattleViewer,
} from '../types/live-battle';
import { LocalLiveBattleRepository } from '../data/local/live-battle-repository';
import { getBattleQuestionPool } from '../data/live-battle/question-bank';
import { addViewerToRoom, createSeededRoom, LiveBattleRuleError } from '../lib/live-battle/room';
import {
  buildBattleResults,
  rankPlayerStats,
  scoreAnswer,
} from '../lib/live-battle/scoring';
import { MOCK_PROFILES, buildMockPlan } from '../lib/live-battle/simulation';
import { seededRandom } from '../lib/live-battle/rng';
import {
  LIVE_BATTLE_CAPACITY,
  LIVE_BATTLE_COUNTDOWN_MS,
} from '../lib/live-battle/config';

const VIEWER: LiveBattleViewer = {
  id: 'test-viewer',
  name: 'Test Viewer',
  initials: 'TV',
};

const BASE_CONFIG: LiveBattleConfig = {
  category: 'logic',
  difficulty: 'Mixed',
  questionCount: 3,
  durationSec: 60,
};

class FakeClock {
  private value: number;

  constructor(start = 1_700_000_000_000) {
    this.value = start;
  }

  now = (): number => this.value;

  advance(ms: number): number {
    this.value += ms;
    return this.value;
  }
}

function makeRepository(options: {
  seedRooms?: boolean;
  clock?: FakeClock;
  random?: () => number;
} = {}): { repository: LocalLiveBattleRepository; clock: FakeClock } {
  const clock = options.clock ?? new FakeClock();
  const repository = new LocalLiveBattleRepository({
    now: () => clock.now(),
    random: options.random ?? seededRandom('live-battle-tests'),
    viewer: VIEWER,
    seedRooms: options.seedRooms ?? false,
  });
  return { repository, clock };
}

function expectSuccess(result: LiveBattleActionResult): void {
  if (!result.ok) {
    throw new Error(`Expected success but received ${result.error.code}: ${result.error.message}`);
  }
}

function expectFailure(result: LiveBattleActionResult, code: LiveBattleErrorCode): void {
  expect(result.ok).toBe(false);
  if (result.ok) {
    throw new Error(`Expected failure ${code} but the action succeeded.`);
  }
  expect(result.error.code).toBe(code);
}

function currentRoom(repository: LocalLiveBattleRepository) {
  const room = repository.getSnapshot().activeRoom;
  if (!room) throw new Error('Expected an active local battle room.');
  return room;
}

function correctOptionId(questionId: string): string {
  const question = getBattleQuestionPool().find((entry) => entry.id === questionId);
  if (!question) throw new Error(`No trusted battle question found for ${questionId}.`);
  return question.correctOptionId;
}

async function reachCountdown(
  repository: LocalLiveBattleRepository,
  clock: FakeClock,
  config: LiveBattleConfig = BASE_CONFIG,
) {
  expectSuccess(await repository.createRoom(config));
  expectSuccess(await repository.setReady(true));

  // Let both scheduled mock opponents join and become ready.
  clock.advance(3_500);
  repository.tick();

  expectSuccess(await repository.startBattle());
  const room = currentRoom(repository);
  expect(room.phase).toBe('countdown');
  return room;
}

async function startActiveBattle(
  repository: LocalLiveBattleRepository,
  clock: FakeClock,
  config: LiveBattleConfig = BASE_CONFIG,
) {
  const countdownRoom = await reachCountdown(repository, clock, config);
  clock.advance(LIVE_BATTLE_COUNTDOWN_MS);
  repository.tick();
  const room = currentRoom(repository);
  expect(room.phase).toBe('active');
  expect(room.countdownEndsAt).toBe(countdownRoom.countdownEndsAt);
  return room;
}

async function answerAllCorrectly(
  repository: LocalLiveBattleRepository,
  clock: FakeClock,
  delayMs = 2_000,
): Promise<void> {
  const room = currentRoom(repository);
  for (let index = 0; index < room.questions.length; index += 1) {
    clock.advance(delayMs);
    const active = currentRoom(repository);
    expect(active.viewerQuestionIndex).toBe(index);
    expectSuccess(
      await repository.submitAnswer(index, correctOptionId(active.questions[index].id)),
    );
    if (index < room.questions.length - 1) {
      expectSuccess(await repository.nextQuestion());
    }
  }
}

async function completeBattle(): Promise<{
  repository: LocalLiveBattleRepository;
  clock: FakeClock;
  code: string;
}> {
  const { repository, clock } = makeRepository();
  await startActiveBattle(repository, clock);
  await answerAllCorrectly(repository, clock);

  clock.advance(30_000);
  repository.tick();
  const room = currentRoom(repository);
  expect(room.phase).toBe('completed');
  expect(room.completionReason).toBe('all-answered');
  expect(room.results).not.toBeNull();
  return { repository, clock, code: room.code };
}

function stat(
  playerId: string,
  score: number,
  correctAnswers: number,
  totalAnswerTimeMs: number,
): LiveBattlePlayerStats {
  return {
    playerId,
    name: playerId,
    initials: playerId.slice(0, 2).toUpperCase(),
    kind: 'human',
    isHost: false,
    isViewer: false,
    ready: true,
    score,
    correctAnswers,
    answeredCount: correctAnswers,
    totalAnswerTimeMs,
    finished: true,
  };
}

function playerRecord(id: string, isHost = false): LiveBattlePlayerRecord {
  return {
    id,
    name: id,
    initials: id.slice(0, 2).toUpperCase(),
    kind: 'human',
    isHost,
    ready: true,
    joinedAt: 0,
  };
}

function answerRecord(
  playerId: string,
  questionIndex: number,
  points: number,
  answerTimeMs: number,
): LiveBattleAnswer {
  return {
    playerId,
    questionId: `q-${questionIndex}`,
    questionIndex,
    optionId: 'a',
    correct: points > 0,
    points,
    answerTimeMs,
    answeredAt: answerTimeMs,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('local Live Battle — room creation and codes', () => {
  it('creates a waiting room with validated config and trusted questions', async () => {
    const { repository } = makeRepository();
    const result = await repository.createRoom(BASE_CONFIG);
    expectSuccess(result);

    const snapshot = repository.getSnapshot();
    const room = currentRoom(repository);
    expect(room.code).toMatch(/^[A-Z0-9]{6}$/);
    expect(room.phase).toBe('waiting');
    expect(room.config).toEqual(BASE_CONFIG);
    expect(room.questions).toHaveLength(3);
    expect(room.questions.every((question) => question.category === 'logic')).toBe(true);
    expect(room.hostId).toBe(VIEWER.id);
    expect(room.viewerId).toBe(VIEWER.id);
    expect(room.players).toHaveLength(1);
    expect(room.players[0].isViewer).toBe(true);
    expect(room.players[0].isHost).toBe(true);
    expect(room.pendingMockCount).toBe(2);
    expect(snapshot.availableRooms).toHaveLength(0);
  });

  it('rejects unsupported configs and unavailable question counts', async () => {
    const { repository } = makeRepository();

    expectFailure(
      await repository.createRoom({
        ...BASE_CONFIG,
        questionCount: 6,
      } as unknown as LiveBattleConfig),
      'invalid-config',
    );
    expectFailure(
      await repository.createRoom({
        ...BASE_CONFIG,
        category: 'coding',
      } as unknown as LiveBattleConfig),
      'invalid-config',
    );
    expectFailure(
      await repository.createRoom({
        ...BASE_CONFIG,
        durationSec: 42,
      } as unknown as LiveBattleConfig),
      'invalid-config',
    );
    expectFailure(
      await repository.createRoom({
        ...BASE_CONFIG,
        difficulty: 'Hard',
      }),
      'invalid-config',
    );

    expect(repository.getSnapshot().activeRoom).toBeNull();
  });

  it('generates unique room codes across create/leave cycles', async () => {
    const { repository } = makeRepository();
    const codes = new Set<string>();

    for (let index = 0; index < 5; index += 1) {
      expectSuccess(await repository.createRoom(BASE_CONFIG));
      const code = currentRoom(repository).code;
      expect(code).toMatch(/^[A-Z0-9]{6}$/);
      codes.add(code);
      expectSuccess(await repository.leaveRoom());
    }

    expect(codes.size).toBe(5);
  });
});

describe('local Live Battle — joining rooms', () => {
  it('joins a seeded mock room case-insensitively and becomes the second player', async () => {
    const { repository } = makeRepository({ seedRooms: true });
    expectSuccess(await repository.joinRoom('pulse7'));

    const room = currentRoom(repository);
    expect(room.code).toBe('PULSE7');
    expect(room.phase).toBe('waiting');
    expect(room.players).toHaveLength(2);
    expect(room.players.map((player) => player.kind).sort()).toEqual(['human', 'mock']);
    const viewer = room.players.find((player) => player.isViewer);
    expect(viewer?.ready).toBe(false);
    expect(room.hostId).toBe('mock-riya');
  });

  it('rejects invalid formats and unknown room codes', async () => {
    const { repository } = makeRepository({ seedRooms: true });

    expectFailure(await repository.joinRoom('ABC'), 'invalid-code');
    expectFailure(await repository.joinRoom('PULSE!'), 'invalid-code');
    expectFailure(await repository.joinRoom('ZZZZZZ'), 'room-not-found');
    expect(repository.getSnapshot().activeRoom).toBeNull();
  });

  it('rejects full rooms and reports capacity honestly', async () => {
    const { repository } = makeRepository({ seedRooms: true });

    const full = repository
      .getSnapshot()
      .availableRooms.find((room) => room.code === 'LGCY8N');
    expect(full).toBeDefined();
    expect(full?.isFull).toBe(true);
    expect(full?.canJoin).toBe(false);
    expect(full?.playerCount).toBe(LIVE_BATTLE_CAPACITY);

    expectFailure(await repository.joinRoom('LGCY8N'), 'room-full');
    expect(repository.getSnapshot().activeRoom).toBeNull();
  });

  it('rejects joining another room while already seated', async () => {
    const { repository } = makeRepository({ seedRooms: true });
    expectSuccess(await repository.joinRoom('PULSE7'));
    expectFailure(await repository.joinRoom('M4CK42'), 'already-in-room');
  });

  it('rejects joining a room that is no longer waiting', () => {
    const questions = getBattleQuestionPool().filter(
      (question) => question.category === 'logic',
    );
    const activeRoom = {
      ...createSeededRoom({
        code: 'ACTIVE',
        config: BASE_CONFIG,
        questions,
        hostProfileId: 'mock-riya',
        mockProfileIds: ['mock-riya'],
        now: 0,
      }),
      phase: 'active' as const,
    };

    let error: unknown;
    try {
      addViewerToRoom(activeRoom, VIEWER, 1);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(LiveBattleRuleError);
    expect((error as LiveBattleRuleError).code).toBe('room-unavailable');
  });
});

describe('local Live Battle — ready, joins and start validation', () => {
  it('blocks start before the minimum player count and tracks mock joins/readies', async () => {
    const { repository, clock } = makeRepository();
    expectSuccess(await repository.createRoom(BASE_CONFIG));

    expectFailure(await repository.startBattle(), 'not-enough-players');
    expect(currentRoom(repository).phase).toBe('waiting');

    clock.advance(1_200);
    repository.tick();
    let room = currentRoom(repository);
    expect(room.players).toHaveLength(2);
    expect(room.pendingMockCount).toBe(2);

    clock.advance(2_200);
    repository.tick();
    room = currentRoom(repository);
    expect(room.players).toHaveLength(3);
    expect(room.pendingMockCount).toBe(0);
    expect(
      room.players
        .filter((player) => player.kind === 'mock')
        .every((player) => player.ready),
    ).toBe(true);
    expect(room.players.find((player) => player.isViewer)?.ready).toBe(false);

    expectFailure(await repository.startBattle(), 'players-not-ready');

    expectSuccess(await repository.setReady(true));
    expect(currentRoom(repository).players.find((player) => player.isViewer)?.ready).toBe(true);
    expectSuccess(await repository.setReady(false));
    expect(currentRoom(repository).players.find((player) => player.isViewer)?.ready).toBe(false);
    expectSuccess(await repository.setReady(true));

    expectSuccess(await repository.startBattle());
    expect(currentRoom(repository).phase).toBe('countdown');
    expectFailure(await repository.setReady(false), 'already-started');
  });

  it('lets a joined mock host auto-start after the local viewer is ready', async () => {
    const { repository, clock } = makeRepository({ seedRooms: true });
    expectSuccess(await repository.joinRoom('PULSE7'));

    const beforeReady = currentRoom(repository);
    expect(beforeReady.autoStartAt).toBeNull();
    expectFailure(await repository.startBattle(), 'not-host');

    expectSuccess(await repository.setReady(true));
    const scheduled = currentRoom(repository);
    expect(scheduled.autoStartAt).not.toBeNull();

    clock.advance(scheduled.autoStartAt! - clock.now());
    repository.tick();
    expect(currentRoom(repository).phase).toBe('countdown');

    clock.advance(LIVE_BATTLE_COUNTDOWN_MS);
    repository.tick();
    expect(currentRoom(repository).phase).toBe('active');
  });
});

describe('local Live Battle — countdown and gameplay', () => {
  it('waits for the full countdown and activates the configured battle window', async () => {
    const { repository, clock } = makeRepository();
    const countdownRoom = await reachCountdown(repository, clock);
    expect(countdownRoom.countdownEndsAt).toBe(clock.now() + LIVE_BATTLE_COUNTDOWN_MS);

    clock.advance(LIVE_BATTLE_COUNTDOWN_MS - 1);
    repository.tick();
    expect(currentRoom(repository).phase).toBe('countdown');

    clock.advance(1);
    repository.tick();
    const active = currentRoom(repository);
    expect(active.phase).toBe('active');
    expect(active.activeStartedAt).toBe(countdownRoom.countdownEndsAt);
    expect(active.endsAt).toBe(
      countdownRoom.countdownEndsAt! + BASE_CONFIG.durationSec * 1_000,
    );
    expect(active.viewerQuestionIndex).toBe(0);
    expect(active.viewerAnswers).toHaveLength(0);
  });

  it('validates answers, hides keys in the public view and scores once', async () => {
    const { repository, clock } = makeRepository();
    const active = await startActiveBattle(repository, clock);

    expect(JSON.stringify(active.questions)).not.toContain('correctOptionId');
    const first = active.questions[0];

    expectFailure(await repository.submitAnswer(0, 'not-an-option'), 'invalid-answer');
    expectFailure(await repository.submitAnswer(1, first.options[0].id), 'invalid-question');
    expect(currentRoom(repository).viewerAnswers).toHaveLength(0);

    clock.advance(2_000);
    const correct = correctOptionId(first.id);
    expectSuccess(await repository.submitAnswer(0, correct));

    let room = currentRoom(repository);
    const viewer = room.players.find((player) => player.isViewer);
    expect(viewer?.score).toBe(140);
    expect(viewer?.answeredCount).toBe(1);
    expect(room.viewerAnswers).toHaveLength(1);
    expect(room.viewerAnswers[0].correct).toBe(true);
    expect(room.viewerAnswers[0].correctOptionId).toBe(correct);

    expectFailure(await repository.submitAnswer(0, correct), 'duplicate-answer');
    room = currentRoom(repository);
    expect(room.players.find((player) => player.isViewer)?.score).toBe(140);
    expect(room.viewerAnswers).toHaveLength(1);

    expectSuccess(await repository.nextQuestion());
    expect(currentRoom(repository).viewerQuestionIndex).toBe(1);
    expectFailure(await repository.nextQuestion(), 'question-not-answered');
  });

  it('rejects answers before the battle becomes active', async () => {
    const { repository } = makeRepository();
    expectSuccess(await repository.createRoom(BASE_CONFIG));
    expectFailure(await repository.submitAnswer(0, 'a'), 'not-active');
  });

  it('expires on the battle timer, completes once and refuses late scoring', async () => {
    const { repository, clock } = makeRepository();
    const active = await startActiveBattle(repository, clock);
    expect(active.endsAt).not.toBeNull();

    clock.advance(BASE_CONFIG.durationSec * 1_000 + 1);
    repository.tick();

    const completed = currentRoom(repository);
    expect(completed.phase).toBe('completed');
    expect(completed.completionReason).toBe('time-expired');
    expect(completed.completedAt).toBe(active.endsAt);
    expect(completed.results?.completionReason).toBe('time-expired');
    const viewer = completed.players.find((player) => player.isViewer);
    expect(viewer?.answeredCount).toBe(0);
    expect(viewer?.score).toBe(0);

    const late = await repository.submitAnswer(
      0,
      correctOptionId(completed.questions[0].id),
    );
    expectFailure(late, 'timer-expired');
    if (!late.ok) {
      expect(late.error.message).toContain('Time ran out');
    }
    expect(currentRoom(repository).viewerAnswers).toHaveLength(0);
  });

  it('reports an already-finished battle instead of a timer expiry after all-answered completion', async () => {
    const { repository } = await completeBattle();
    const completed = currentRoom(repository);
    expect(completed.completionReason).toBe('all-answered');
    const scoreBefore = completed.players.find((player) => player.isViewer)?.score;

    const late = await repository.submitAnswer(
      0,
      correctOptionId(completed.questions[0].id),
    );
    expectFailure(late, 'not-active');
    if (!late.ok) {
      expect(late.error.message).toContain('already complete');
      expect(late.error.message).not.toContain('Time ran out');
    }

    const after = currentRoom(repository);
    expect(after.phase).toBe('completed');
    expect(after.completionReason).toBe('all-answered');
    expect(after.viewerAnswers).toHaveLength(3);
    expect(after.players.find((player) => player.isViewer)?.score).toBe(scoreBefore);
  });

  it('completes with all answers and produces a deterministic result snapshot', async () => {
    const { repository, clock } = makeRepository();
    await startActiveBattle(repository, clock);
    await answerAllCorrectly(repository, clock);

    clock.advance(30_000);
    repository.tick();

    const completed = currentRoom(repository);
    expect(completed.phase).toBe('completed');
    expect(completed.completionReason).toBe('all-answered');
    expect(completed.results).not.toBeNull();
    expect(completed.results?.totalQuestions).toBe(3);
    expect(completed.results?.rows).toHaveLength(3);
    expect(completed.results?.rows.every((row) => row.finished)).toBe(true);
    expect(completed.players.find((player) => player.isViewer)?.score).toBe(420);
    expect(completed.viewerAnswers).toHaveLength(3);

    const scoresBefore = completed.results?.rows.map((row) => row.score);
    expect(scoresBefore).toEqual(completed.results?.rows.map((row) => row.score));
  });
});

describe('local Live Battle — scoring, winners and ties', () => {
  it('awards 100 base points plus a speed bonus capped at 50', () => {
    expect(scoreAnswer(true, 0)).toBe(150);
    expect(scoreAnswer(true, 999)).toBe(150);
    expect(scoreAnswer(true, 1_000)).toBe(145);
    expect(scoreAnswer(true, 5_000)).toBe(125);
    expect(scoreAnswer(true, 9_999)).toBe(105);
    expect(scoreAnswer(true, 10_000)).toBe(100);
    expect(scoreAnswer(true, 60_000)).toBe(100);
    expect(scoreAnswer(false, 0)).toBe(0);
    expect(scoreAnswer(false, 5_000)).toBe(0);
    expect(scoreAnswer(true, -1_000)).toBe(150);
    expect(scoreAnswer(true, Number.NaN)).toBe(150);
  });

  it('assigns the winner by score', () => {
    const players = [playerRecord('alice'), playerRecord('bob')];
    const answers = [
      answerRecord('alice', 0, scoreAnswer(true, 2_000), 2_000),
      answerRecord('bob', 0, scoreAnswer(true, 5_000), 5_000),
    ];
    const results = buildBattleResults({
      players,
      answers,
      config: BASE_CONFIG,
      viewerId: 'alice',
      completionReason: 'all-answered',
      completedAt: 10_000,
    });

    expect(results.winnerIds).toEqual(['alice']);
    expect(results.isDraw).toBe(false);
    expect(results.rows.map((row) => row.playerId)).toEqual(['alice', 'bob']);
    expect(results.rows.map((row) => row.rank)).toEqual([1, 2]);
  });

  it('shares rank on an exact tie and reports a draw', () => {
    const players = [playerRecord('alice'), playerRecord('bob'), playerRecord('cara')];
    const answers = [
      answerRecord('alice', 0, 150, 0),
      answerRecord('bob', 0, 150, 0),
      answerRecord('cara', 0, 100, 10_000),
    ];
    const results = buildBattleResults({
      players,
      answers,
      config: BASE_CONFIG,
      viewerId: 'alice',
      completionReason: 'all-answered',
      completedAt: 10_000,
    });

    expect(results.winnerIds.sort()).toEqual(['alice', 'bob']);
    expect(results.isDraw).toBe(true);
    expect(results.rows.map((row) => [row.playerId, row.rank])).toEqual([
      ['alice', 1],
      ['bob', 1],
      ['cara', 3],
    ]);
  });

  it('breaks score ties by correct answers and then lower total answer time', () => {
    const rows = rankPlayerStats([
      stat('three-correct', 300, 3, 12_000),
      stat('two-fast', 300, 2, 6_000),
      stat('slower', 250, 2, 10_999),
      stat('faster', 250, 2, 10_000),
    ]);

    expect(rows.map((row) => [row.playerId, row.rank])).toEqual([
      ['three-correct', 1],
      ['two-fast', 2],
      ['faster', 3],
      ['slower', 4],
    ]);
  });
});

describe('local Live Battle — mock simulation', () => {
  it('builds a deterministic, valid mock plan with at least one correct answer', () => {
    const questions = getBattleQuestionPool()
      .filter((question) => question.category === 'logic')
      .slice(0, 3);
    const profile = MOCK_PROFILES.find((entry) => entry.id === 'mock-riya');
    expect(profile).toBeDefined();

    const first = buildMockPlan('ROOM42', 'mock-riya', profile!, questions);
    const second = buildMockPlan('ROOM42', 'mock-riya', profile!, questions);

    expect(first).toEqual(second);
    expect(first).toHaveLength(3);
    expect(first.some((entry) => entry.correct)).toBe(true);
    first.forEach((entry, index) => {
      expect(entry.delayMs).toBeGreaterThanOrEqual(profile!.minDelayMs);
      expect(entry.delayMs).toBeLessThanOrEqual(profile!.maxDelayMs);
      expect(questions[index].options.some((option) => option.id === entry.optionId)).toBe(true);
      expect(entry.correct).toBe(entry.optionId === questions[index].correctOptionId);
    });
  });

  it('replays the same join, ready and answer schedule for identical seeds', async () => {
    const run = async () => {
      const { repository, clock } = makeRepository();
      await startActiveBattle(repository, clock);
      clock.advance(30_000);
      repository.tick();
      return currentRoom(repository);
    };

    const first = await run();
    const second = await run();

    expect(first.code).toBe(second.code);
    expect(first.players).toEqual(second.players);

    const mocks = first.players.filter((player) => player.kind === 'mock');
    expect(mocks).toHaveLength(2);
    expect(mocks.every((player) => player.score > 0)).toBe(true);
    expect(mocks.every((player) => player.answeredCount === first.questions.length)).toBe(true);
  });
});

describe('local Live Battle — replay, leave and session state', () => {
  it('offers replay only after completion and starts a fresh waiting room', async () => {
    const { repository, clock } = makeRepository();
    await startActiveBattle(repository, clock);
    expectFailure(await repository.replay(), 'replay-unavailable');

    const completed = await completeBattle();
    const oldCode = completed.code;
    expectSuccess(await completed.repository.replay());

    const replayRoom = currentRoom(completed.repository);
    expect(replayRoom.phase).toBe('waiting');
    expect(replayRoom.code).not.toBe(oldCode);
    expect(replayRoom.results).toBeNull();
    expect(replayRoom.viewerAnswers).toHaveLength(0);
    expect(replayRoom.players).toHaveLength(1);
    expect(replayRoom.players.every((player) => player.score === 0)).toBe(true);
    expect(replayRoom.pendingMockCount).toBe(2);
    expect(completed.repository.getSnapshot().availableRooms).toHaveLength(0);
  });

  it('leaves a created room without leaving a joinable ghost', async () => {
    const { repository } = makeRepository();
    expectSuccess(await repository.createRoom(BASE_CONFIG));
    const code = currentRoom(repository).code;

    expectSuccess(await repository.leaveRoom());
    expect(repository.getSnapshot().activeRoom).toBeNull();
    expect(repository.getSnapshot().availableRooms).toHaveLength(0);
    expectFailure(await repository.joinRoom(code), 'room-not-found');
    expectFailure(await repository.leaveRoom(), 'not-in-room');
  });

  it('restores a seeded room to the waiting list after a safe leave', async () => {
    const { repository } = makeRepository({ seedRooms: true });
    expectSuccess(await repository.joinRoom('PULSE7'));
    expectSuccess(await repository.leaveRoom());

    expect(repository.getSnapshot().activeRoom).toBeNull();
    const restored = repository
      .getSnapshot()
      .availableRooms.find((room) => room.code === 'PULSE7');
    expect(restored).toBeDefined();
    expect(restored?.phase).toBe('waiting');
    expect(restored?.playerCount).toBe(1);
    expect(restored?.canJoin).toBe(true);
  });

  it('discards an active battle safely when leaving', async () => {
    const { repository, clock } = makeRepository();
    await startActiveBattle(repository, clock);
    expectSuccess(await repository.leaveRoom());
    expect(repository.getSnapshot().activeRoom).toBeNull();
    expect(repository.getSnapshot().availableRooms).toHaveLength(0);
  });

  it('keeps the active room across load() in this session but not in a new repository', async () => {
    const { repository, clock } = makeRepository();
    await startActiveBattle(repository, clock);

    const before = currentRoom(repository);
    const loaded = await repository.load();
    expect(loaded.activeRoom?.code).toBe(before.code);
    expect(loaded.activeRoom?.phase).toBe('active');

    const fresh = new LocalLiveBattleRepository({
      now: () => clock.now(),
      random: seededRandom('fresh-session'),
      viewer: VIEWER,
      seedRooms: false,
    });
    const freshLoaded = await fresh.load();
    expect(freshLoaded.activeRoom).toBeNull();
  });
});

describe('local Live Battle — reward and storage isolation', () => {
  it('never reads or writes browser storage and exposes no XP or leaderboard data', async () => {
    const localStorageMock = {
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
      key: vi.fn(),
      length: 0,
    };
    const sessionStorageMock = {
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
      key: vi.fn(),
      length: 0,
    };
    vi.stubGlobal('localStorage', localStorageMock);
    vi.stubGlobal('sessionStorage', sessionStorageMock);

    const { repository } = await completeBattle();

    expect(localStorageMock.setItem).not.toHaveBeenCalled();
    expect(localStorageMock.getItem).not.toHaveBeenCalled();
    expect(sessionStorageMock.setItem).not.toHaveBeenCalled();
    expect(sessionStorageMock.getItem).not.toHaveBeenCalled();

    const snapshot = repository.getSnapshot();
    expect(Object.keys(snapshot).sort()).toEqual(['activeRoom', 'availableRooms', 'viewer']);
    expect('totalXp' in snapshot).toBe(false);
    expect('rewardReceipts' in snapshot).toBe(false);
    expect('leaderboard' in snapshot).toBe(false);
    expect(JSON.stringify(snapshot.activeRoom?.questions)).not.toContain('correctOptionId');
    expect(snapshot.activeRoom?.results?.rows.some((row) => row.kind === 'mock')).toBe(true);
  });
});
