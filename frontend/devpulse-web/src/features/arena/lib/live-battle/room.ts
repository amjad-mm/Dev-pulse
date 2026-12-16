import type {
  LiveBattleAnswer,
  LiveBattleAnswerView,
  LiveBattleConfig,
  LiveBattleErrorCode,
  LiveBattlePendingMock,
  LiveBattlePlayerRecord,
  LiveBattleQuestion,
  LiveBattleQuestionView,
  LiveBattleRoomState,
  LiveBattleRoomSummary,
  LiveBattleRoomView,
  LiveBattleViewer,
} from '../../types/live-battle';
import {
  LIVE_BATTLE_AUTO_START_DELAY_MS,
  LIVE_BATTLE_CAPACITY,
  LIVE_BATTLE_COUNTDOWN_MS,
  LIVE_BATTLE_MIN_PLAYERS,
} from './config';
import {
  buildMockJoinSchedule,
  buildMockPlan,
  initialsForName,
  mockProfileById,
} from './simulation';
import { buildBattleResults, buildPlayerStats, scoreAnswer } from './scoring';

export class LiveBattleRuleError extends Error {
  readonly code: LiveBattleErrorCode;

  constructor(code: LiveBattleErrorCode, message: string) {
    super(message);
    this.name = 'LiveBattleRuleError';
    this.code = code;
  }
}

export function createViewerPlayer(
  viewer: LiveBattleViewer,
  now: number,
): LiveBattlePlayerRecord {
  return {
    id: viewer.id,
    name: viewer.name,
    initials: viewer.initials || initialsForName(viewer.name),
    kind: 'human',
    isHost: false,
    ready: false,
    joinedAt: now,
  };
}

export function createMockPlayer(
  profileId: string,
  now: number,
  isHost: boolean,
): LiveBattlePlayerRecord {
  const profile = mockProfileById(profileId);
  if (!profile) {
    throw new LiveBattleRuleError('unknown', 'A simulated opponent profile is missing.');
  }
  return {
    id: profile.id,
    name: profile.name,
    initials: profile.initials,
    kind: 'mock',
    isHost,
    ready: true,
    joinedAt: now,
  };
}

export function createCreatedRoom(params: {
  code: string;
  config: LiveBattleConfig;
  questions: LiveBattleQuestion[];
  viewer: LiveBattleViewer;
  now: number;
}): LiveBattleRoomState {
  const host = {
    ...createViewerPlayer(params.viewer, params.now),
    isHost: true,
  };
  return {
    code: params.code,
    config: params.config,
    questions: params.questions,
    players: [host],
    hostId: host.id,
    viewerId: host.id,
    phase: 'waiting',
    createdAt: params.now,
    countdownEndsAt: null,
    activeStartedAt: null,
    endsAt: null,
    completedAt: null,
    completionReason: null,
    viewerQuestionIndex: 0,
    viewerQuestionStartedAt: null,
    answers: [],
    mockPlans: {},
    pendingMocks: buildMockJoinSchedule(params.now),
    autoStartAt: null,
    results: null,
    seededTemplateId: null,
  };
}

export function createSeededRoom(params: {
  code: string;
  config: LiveBattleConfig;
  questions: LiveBattleQuestion[];
  hostProfileId: string;
  mockProfileIds: readonly string[];
  now: number;
}): LiveBattleRoomState {
  const players = params.mockProfileIds.map((profileId) =>
    createMockPlayer(profileId, params.now, profileId === params.hostProfileId),
  );
  return {
    code: params.code,
    config: params.config,
    questions: params.questions,
    players,
    hostId: params.hostProfileId,
    viewerId: null,
    phase: 'waiting',
    createdAt: params.now,
    countdownEndsAt: null,
    activeStartedAt: null,
    endsAt: null,
    completedAt: null,
    completionReason: null,
    viewerQuestionIndex: 0,
    viewerQuestionStartedAt: null,
    answers: [],
    mockPlans: {},
    pendingMocks: [],
    autoStartAt: null,
    results: null,
    seededTemplateId: params.code,
  };
}

export function addViewerToRoom(
  room: LiveBattleRoomState,
  viewer: LiveBattleViewer,
  now: number,
): LiveBattleRoomState {
  if (room.phase !== 'waiting') {
    throw new LiveBattleRuleError('room-unavailable', 'This room is no longer waiting for players.');
  }
  if (room.players.length >= LIVE_BATTLE_CAPACITY) {
    throw new LiveBattleRuleError('room-full', 'This room is full.');
  }
  if (room.players.some((player) => player.id === viewer.id)) {
    throw new LiveBattleRuleError('already-in-room', 'You are already in this room.');
  }
  return {
    ...room,
    players: [...room.players, createViewerPlayer(viewer, now)],
    viewerId: viewer.id,
  };
}

export interface StartCheck {
  ok: boolean;
  message?: string;
}

export function canStartBattle(room: LiveBattleRoomState): StartCheck {
  if (room.phase !== 'waiting') {
    return { ok: false, message: 'This battle has already started.' };
  }
  if (room.players.length < LIVE_BATTLE_MIN_PLAYERS) {
    return {
      ok: false,
      message: `At least ${LIVE_BATTLE_MIN_PLAYERS} players are needed to start.`,
    };
  }
  if (room.pendingMocks.some((pending) => !pending.ready)) {
    return { ok: false, message: 'Mock opponents are still joining and getting ready.' };
  }
  if (room.players.some((player) => !player.ready)) {
    return { ok: false, message: 'Everyone must be ready before the battle can start.' };
  }
  return { ok: true };
}

function beginCountdown(room: LiveBattleRoomState, now: number): LiveBattleRoomState {
  return {
    ...room,
    phase: 'countdown',
    countdownEndsAt: now + LIVE_BATTLE_COUNTDOWN_MS,
    activeStartedAt: null,
    endsAt: null,
    completedAt: null,
    completionReason: null,
    viewerQuestionIndex: 0,
    viewerQuestionStartedAt: null,
    answers: [],
    mockPlans: {},
    autoStartAt: null,
    results: null,
  };
}

export function startBattle(
  room: LiveBattleRoomState,
  actorId: string,
  now: number,
): LiveBattleRoomState {
  if (room.phase !== 'waiting') {
    throw new LiveBattleRuleError('already-started', 'This battle has already started.');
  }
  if (room.hostId !== actorId) {
    throw new LiveBattleRuleError('not-host', 'Only the host can start this battle.');
  }
  const check = canStartBattle(room);
  if (!check.ok) {
    const code =
      room.players.length < LIVE_BATTLE_MIN_PLAYERS
        ? 'not-enough-players'
        : 'players-not-ready';
    throw new LiveBattleRuleError(code, check.message ?? 'The battle cannot start yet.');
  }
  return beginCountdown(room, now);
}

function pendingMocksReady(room: LiveBattleRoomState): boolean {
  return room.pendingMocks.every((pending) => pending.ready);
}

function allPlayersReady(room: LiveBattleRoomState): boolean {
  return room.players.length >= LIVE_BATTLE_MIN_PLAYERS && room.players.every((player) => player.ready);
}

function maybeScheduleAutoStart(
  room: LiveBattleRoomState,
  now: number,
): LiveBattleRoomState {
  if (room.phase !== 'waiting' || room.viewerId === null) {
    if (room.autoStartAt === null) return room;
    return { ...room, autoStartAt: null };
  }
  const viewer = room.players.find((player) => player.id === room.viewerId);
  const shouldAutoStart =
    !!viewer &&
    !viewer.isHost &&
    viewer.ready &&
    pendingMocksReady(room) &&
    allPlayersReady(room);

  if (!shouldAutoStart) {
    if (room.autoStartAt === null) return room;
    return { ...room, autoStartAt: null };
  }
  if (room.autoStartAt !== null) return room;
  return { ...room, autoStartAt: now + LIVE_BATTLE_AUTO_START_DELAY_MS };
}

export function setViewerReady(
  room: LiveBattleRoomState,
  ready: boolean,
  now: number,
): LiveBattleRoomState {
  if (room.phase !== 'waiting') {
    throw new LiveBattleRuleError('already-started', 'The battle has already started.');
  }
  if (room.viewerId === null) {
    throw new LiveBattleRuleError('not-in-room', 'Join a room before choosing ready.');
  }
  const next: LiveBattleRoomState = {
    ...room,
    players: room.players.map((player) =>
      player.id === room.viewerId ? { ...player, ready } : player,
    ),
  };
  return maybeScheduleAutoStart(next, now);
}

function applyPendingMocks(
  room: LiveBattleRoomState,
  now: number,
): LiveBattleRoomState {
  if (room.pendingMocks.length === 0) return room;
  let players = room.players;
  let changed = false;
  const pendingMocks = room.pendingMocks.map((pending) => {
    if (pending.ready) return pending;
    let next = pending;
    if (!next.joined && now >= next.joinAt) {
      if (!players.some((player) => player.id === next.profileId)) {
        players = [...players, createMockPlayer(next.profileId, next.joinAt, false)];
      }
      next = { ...next, joined: true };
      changed = true;
    }
    if (next.joined && now >= next.readyAt) {
      players = players.map((player) =>
        player.id === next.profileId ? { ...player, ready: true } : player,
      );
      next = { ...next, ready: true };
      changed = true;
    }
    return next;
  });

  if (!changed) return room;
  const nextRoom = { ...room, players, pendingMocks };
  return maybeScheduleAutoStart(nextRoom, now);
}

function activateRoom(room: LiveBattleRoomState, now: number): LiveBattleRoomState {
  const activeStartedAt = room.countdownEndsAt ?? now;
  const endsAt = activeStartedAt + room.config.durationSec * 1_000;
  const mockPlans: LiveBattleRoomState['mockPlans'] = {};
  for (const player of room.players) {
    if (player.kind !== 'mock') continue;
    const profile = mockProfileById(player.id);
    if (!profile) continue;
    mockPlans[player.id] = buildMockPlan(room.code, player.id, profile, room.questions);
  }
  return {
    ...room,
    phase: 'active',
    activeStartedAt,
    endsAt,
    viewerQuestionIndex: 0,
    viewerQuestionStartedAt: room.viewerId ? activeStartedAt : null,
    mockPlans,
  };
}

function answerKey(playerId: string, questionIndex: number): string {
  return `${playerId}:${questionIndex}`;
}

function allPlayersAnswered(room: LiveBattleRoomState): boolean {
  if (room.questions.length === 0) return false;
  const answered = new Set(
    room.answers.map((answer) => answerKey(answer.playerId, answer.questionIndex)),
  );
  return room.players.every((player) =>
    room.questions.every((_question, questionIndex) =>
      answered.has(answerKey(player.id, questionIndex)),
    ),
  );
}

function completeRoom(
  room: LiveBattleRoomState,
  completionReason: LiveBattleRoomState['completionReason'],
  completedAt: number,
): LiveBattleRoomState {
  if (room.completionReason === null) {
    const reason = completionReason ?? 'time-expired';
    return {
      ...room,
      phase: 'completed',
      completionReason: reason,
      completedAt,
      autoStartAt: null,
      results: buildBattleResults({
        players: room.players,
        answers: room.answers,
        config: room.config,
        viewerId: room.viewerId ?? '',
        completionReason: reason,
        completedAt,
      }),
    };
  }
  return room;
}

function processMockAnswers(
  room: LiveBattleRoomState,
  now: number,
): LiveBattleRoomState {
  if (room.activeStartedAt === null || room.endsAt === null) return room;
  const elapsedLimit = Math.min(now, room.endsAt) - room.activeStartedAt;
  if (elapsedLimit < 0) return room;

  let answers = room.answers;
  let changed = false;
  const answerCounts = new Map<string, number>();
  for (const answer of answers) {
    answerCounts.set(answer.playerId, (answerCounts.get(answer.playerId) ?? 0) + 1);
  }

  for (const player of room.players) {
    if (player.kind !== 'mock') continue;
    const plan = room.mockPlans[player.id] ?? [];
    let count = answerCounts.get(player.id) ?? 0;
    let cumulative = plan.slice(0, count).reduce((sum, entry) => sum + entry.delayMs, 0);

    while (count < plan.length) {
      const entry = plan[count];
      cumulative += entry.delayMs;
      if (cumulative > elapsedLimit) break;
      const question = room.questions[entry.questionIndex];
      if (!question) break;
      answers = [
        ...answers,
        {
          playerId: player.id,
          questionId: question.id,
          questionIndex: entry.questionIndex,
          optionId: entry.optionId,
          correct: entry.correct,
          points: scoreAnswer(entry.correct, entry.delayMs),
          answerTimeMs: entry.delayMs,
          answeredAt: room.activeStartedAt + cumulative,
        },
      ];
      count += 1;
      changed = true;
    }
  }

  return changed ? { ...room, answers } : room;
}

export interface TickResult {
  room: LiveBattleRoomState;
  changed: boolean;
}

export function tickRoom(room: LiveBattleRoomState, now: number): TickResult {
  let next = room;
  let changed = false;

  if (next.phase === 'waiting') {
    const withMocks = applyPendingMocks(next, now);
    if (withMocks !== next) {
      next = withMocks;
      changed = true;
    }
    if (next.autoStartAt !== null && now >= next.autoStartAt) {
      if (canStartBattle(next).ok) {
        next = beginCountdown(next, now);
        changed = true;
      } else {
        next = { ...next, autoStartAt: null };
        changed = true;
      }
    }
  }

  if (
    next.phase === 'countdown' &&
    next.countdownEndsAt !== null &&
    now >= next.countdownEndsAt
  ) {
    next = activateRoom(next, now);
    changed = true;
  }

  if (next.phase === 'active') {
    const withAnswers = processMockAnswers(next, now);
    if (withAnswers !== next) {
      next = withAnswers;
      changed = true;
    }
    if (allPlayersAnswered(next)) {
      next = completeRoom(next, 'all-answered', now);
      changed = true;
    } else if (next.endsAt !== null && now >= next.endsAt) {
      next = completeRoom(next, 'time-expired', next.endsAt);
      changed = true;
    }
  }

  return { room: next, changed };
}

export function submitViewerAnswer(
  room: LiveBattleRoomState,
  questionIndex: number,
  optionId: string,
  now: number,
): { room: LiveBattleRoomState; answer: LiveBattleAnswer } {
  if (room.phase !== 'active') {
    throw new LiveBattleRuleError('not-active', 'The battle is not accepting answers right now.');
  }
  if (room.viewerId === null) {
    throw new LiveBattleRuleError('not-in-room', 'You are not in this battle room.');
  }
  if (room.endsAt === null || now >= room.endsAt) {
    throw new LiveBattleRuleError('timer-expired', 'Time ran out before the answer was submitted.');
  }
  if (questionIndex !== room.viewerQuestionIndex) {
    throw new LiveBattleRuleError(
      'invalid-question',
      'That question is no longer active. Reload the current question.',
    );
  }
  const question = room.questions[questionIndex];
  if (!question) {
    throw new LiveBattleRuleError('invalid-question', 'The battle question data is unavailable.');
  }
  if (
    room.answers.some(
      (answer) =>
        answer.playerId === room.viewerId && answer.questionIndex === questionIndex,
    )
  ) {
    throw new LiveBattleRuleError(
      'duplicate-answer',
      'You already answered this question. Duplicate answers cannot score again.',
    );
  }
  if (!question.options.some((option) => option.id === optionId)) {
    throw new LiveBattleRuleError('invalid-answer', 'Choose one of the available answer options.');
  }

  const startedAt = room.viewerQuestionStartedAt ?? room.activeStartedAt ?? now;
  const answerTimeMs = Math.max(0, now - startedAt);
  const correct = optionId === question.correctOptionId;
  const answer: LiveBattleAnswer = {
    playerId: room.viewerId,
    questionId: question.id,
    questionIndex,
    optionId,
    correct,
    points: scoreAnswer(correct, answerTimeMs),
    answerTimeMs,
    answeredAt: now,
  };
  let next: LiveBattleRoomState = {
    ...room,
    answers: [...room.answers, answer],
  };
  if (allPlayersAnswered(next)) {
    next = completeRoom(next, 'all-answered', now);
  }
  return { room: next, answer };
}

export function advanceViewerQuestion(
  room: LiveBattleRoomState,
  now: number,
): LiveBattleRoomState {
  if (room.phase !== 'active' || room.viewerId === null) {
    throw new LiveBattleRuleError('not-active', 'The battle is not accepting answers right now.');
  }
  const answeredCurrent = room.answers.some(
    (answer) =>
      answer.playerId === room.viewerId && answer.questionIndex === room.viewerQuestionIndex,
  );
  if (!answeredCurrent) {
    throw new LiveBattleRuleError(
      'question-not-answered',
      'Submit an answer before moving to the next question.',
    );
  }
  if (room.viewerQuestionIndex >= room.questions.length - 1) {
    throw new LiveBattleRuleError('no-next-question', 'This was the final question.');
  }
  return {
    ...room,
    viewerQuestionIndex: room.viewerQuestionIndex + 1,
    viewerQuestionStartedAt: now,
  };
}

function toQuestionView(question: LiveBattleQuestion): LiveBattleQuestionView {
  return {
    id: question.id,
    challengeId: question.challengeId,
    title: question.title,
    category: question.category,
    difficulty: question.difficulty,
    prompt: question.prompt,
    context: question.context,
    options: question.options.map((option) => ({ ...option })),
    explanation: question.explanation,
  };
}

export function toRoomView(room: LiveBattleRoomState): LiveBattleRoomView {
  const viewerId = room.viewerId ?? '';
  const viewerAnswers: LiveBattleAnswerView[] = room.answers
    .filter((answer) => answer.playerId === viewerId)
    .sort((a, b) => a.questionIndex - b.questionIndex)
    .map((answer) => ({
      ...answer,
      correctOptionId: room.questions[answer.questionIndex]?.correctOptionId,
    }));

  return {
    code: room.code,
    config: { ...room.config },
    questions: room.questions.map(toQuestionView),
    players: buildPlayerStats(room.players, room.answers, room.questions.length, viewerId),
    hostId: room.hostId,
    viewerId,
    phase: room.phase,
    createdAt: room.createdAt,
    countdownEndsAt: room.countdownEndsAt,
    activeStartedAt: room.activeStartedAt,
    endsAt: room.endsAt,
    completedAt: room.completedAt,
    completionReason: room.completionReason,
    viewerQuestionIndex: room.viewerQuestionIndex,
    viewerQuestionStartedAt: room.viewerQuestionStartedAt,
    viewerAnswers,
    pendingMockCount: room.pendingMocks.filter((pending) => !pending.ready).length,
    autoStartAt: room.autoStartAt,
    results: room.results,
  };
}

export function toRoomSummary(room: LiveBattleRoomState): LiveBattleRoomSummary {
  const host = room.players.find((player) => player.id === room.hostId);
  return {
    code: room.code,
    config: { ...room.config },
    hostName: host?.name ?? 'Host',
    hostKind: host?.kind ?? 'mock',
    playerCount: room.players.length,
    capacity: LIVE_BATTLE_CAPACITY,
    mockCount: room.players.filter((player) => player.kind === 'mock').length,
    phase: room.phase,
    canJoin:
      room.phase === 'waiting' && room.players.length < LIVE_BATTLE_CAPACITY,
    isFull: room.players.length >= LIVE_BATTLE_CAPACITY,
  };
}

export function pendingMockProfiles(
  pendingMocks: LiveBattlePendingMock[],
): string[] {
  return pendingMocks.filter((pending) => !pending.ready).map((pending) => pending.profileId);
}
