/**
 * Local Live Battle domain types.
 *
 * The UI only consumes the public `LiveBattleSnapshot` / `LiveBattleRoomView`
 * shapes. A future P9 backend adapter can implement `LiveBattleRepository`
 * without changing the battle screens. Answer keys and mock plans stay inside
 * the local engine and are never part of the public room view.
 */

export type LiveBattleCategory = 'logic';

export type LiveBattleDifficulty = 'Easy' | 'Medium' | 'Hard' | 'Mixed';

export type LiveBattleQuestionCount = 3 | 4 | 5;

export type LiveBattleDurationSec = 60 | 90 | 120 | 180;

export type LiveBattlePhase = 'waiting' | 'countdown' | 'active' | 'completed';

export type LiveBattlePlayerKind = 'human' | 'mock';

export type LiveBattleCompletionReason = 'all-answered' | 'time-expired';

export type LiveBattleErrorCode =
  | 'invalid-config'
  | 'invalid-code'
  | 'room-not-found'
  | 'room-full'
  | 'room-unavailable'
  | 'already-in-room'
  | 'not-in-room'
  | 'not-host'
  | 'not-enough-players'
  | 'players-not-ready'
  | 'already-started'
  | 'not-active'
  | 'invalid-answer'
  | 'invalid-question'
  | 'duplicate-answer'
  | 'question-not-answered'
  | 'no-next-question'
  | 'timer-expired'
  | 'replay-unavailable'
  | 'unknown';

export interface LiveBattleConfig {
  category: LiveBattleCategory;
  difficulty: LiveBattleDifficulty;
  questionCount: LiveBattleQuestionCount;
  durationSec: LiveBattleDurationSec;
}

export interface LiveBattleViewer {
  id: string;
  name: string;
  initials: string;
}

export interface LiveBattleOption {
  id: string;
  label: string;
}

/** Engine-only question shape. `correctOptionId` is never sent to the UI. */
export interface LiveBattleQuestion {
  id: string;
  challengeId: string;
  title: string;
  category: LiveBattleCategory;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  prompt: string;
  context: string | null;
  options: LiveBattleOption[];
  correctOptionId: string;
  explanation: string;
}

/** Public question shape used by the battle screens. */
export interface LiveBattleQuestionView {
  id: string;
  challengeId: string;
  title: string;
  category: LiveBattleCategory;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  prompt: string;
  context: string | null;
  options: LiveBattleOption[];
  explanation: string;
}

export interface LiveBattlePlayerRecord {
  id: string;
  name: string;
  initials: string;
  kind: LiveBattlePlayerKind;
  isHost: boolean;
  ready: boolean;
  joinedAt: number;
}

export interface LiveBattlePendingMock {
  profileId: string;
  joinAt: number;
  readyAt: number;
  joined: boolean;
  ready: boolean;
}

export interface LiveBattleMockPlanEntry {
  questionIndex: number;
  optionId: string;
  correct: boolean;
  delayMs: number;
}

export interface LiveBattleAnswer {
  playerId: string;
  questionId: string;
  questionIndex: number;
  optionId: string;
  correct: boolean;
  points: number;
  answerTimeMs: number;
  answeredAt: number;
}

/** Answer shape exposed to the UI. The correct option is revealed only for
 *  answers the local viewer already submitted. */
export interface LiveBattleAnswerView extends LiveBattleAnswer {
  correctOptionId?: string;
}

export interface LiveBattlePlayerStats {
  playerId: string;
  name: string;
  initials: string;
  kind: LiveBattlePlayerKind;
  isHost: boolean;
  isViewer: boolean;
  ready: boolean;
  score: number;
  correctAnswers: number;
  answeredCount: number;
  totalAnswerTimeMs: number;
  finished: boolean;
}

export interface LiveBattleResultRow extends LiveBattlePlayerStats {
  rank: number;
}

export interface LiveBattleResults {
  rows: LiveBattleResultRow[];
  winnerIds: string[];
  isDraw: boolean;
  completionReason: LiveBattleCompletionReason;
  completedAt: number;
  durationSec: LiveBattleDurationSec;
  totalQuestions: number;
}

/** Internal room state owned by the local engine/repository. */
export interface LiveBattleRoomState {
  code: string;
  config: LiveBattleConfig;
  questions: LiveBattleQuestion[];
  players: LiveBattlePlayerRecord[];
  hostId: string;
  viewerId: string | null;
  phase: LiveBattlePhase;
  createdAt: number;
  countdownEndsAt: number | null;
  activeStartedAt: number | null;
  endsAt: number | null;
  completedAt: number | null;
  completionReason: LiveBattleCompletionReason | null;
  viewerQuestionIndex: number;
  viewerQuestionStartedAt: number | null;
  answers: LiveBattleAnswer[];
  mockPlans: Record<string, LiveBattleMockPlanEntry[]>;
  pendingMocks: LiveBattlePendingMock[];
  autoStartAt: number | null;
  results: LiveBattleResults | null;
  seededTemplateId: string | null;
}

export interface LiveBattleRoomView {
  code: string;
  config: LiveBattleConfig;
  questions: LiveBattleQuestionView[];
  players: LiveBattlePlayerStats[];
  hostId: string;
  viewerId: string;
  phase: LiveBattlePhase;
  createdAt: number;
  countdownEndsAt: number | null;
  activeStartedAt: number | null;
  endsAt: number | null;
  completedAt: number | null;
  completionReason: LiveBattleCompletionReason | null;
  viewerQuestionIndex: number;
  viewerQuestionStartedAt: number | null;
  viewerAnswers: LiveBattleAnswerView[];
  pendingMockCount: number;
  autoStartAt: number | null;
  results: LiveBattleResults | null;
}

export interface LiveBattleRoomSummary {
  code: string;
  config: LiveBattleConfig;
  hostName: string;
  hostKind: LiveBattlePlayerKind;
  playerCount: number;
  capacity: number;
  mockCount: number;
  phase: LiveBattlePhase;
  canJoin: boolean;
  isFull: boolean;
}

export interface LiveBattleSnapshot {
  viewer: LiveBattleViewer;
  availableRooms: LiveBattleRoomSummary[];
  activeRoom: LiveBattleRoomView | null;
}

export interface LiveBattleActionError {
  code: LiveBattleErrorCode;
  message: string;
}

export type LiveBattleActionResult =
  | { ok: true; snapshot: LiveBattleSnapshot }
  | { ok: false; error: LiveBattleActionError; snapshot: LiveBattleSnapshot };

/**
 * P9 seam: swap the local implementation for a Supabase/HTTP-backed adapter.
 * The battle screens only call these methods and render `LiveBattleSnapshot`.
 */
export interface LiveBattleRepository {
  load(): Promise<LiveBattleSnapshot>;
  getSnapshot(): LiveBattleSnapshot;
  subscribe(listener: () => void): () => void;
  createRoom(config: LiveBattleConfig): Promise<LiveBattleActionResult>;
  joinRoom(code: string): Promise<LiveBattleActionResult>;
  leaveRoom(): Promise<LiveBattleActionResult>;
  setReady(ready: boolean): Promise<LiveBattleActionResult>;
  startBattle(): Promise<LiveBattleActionResult>;
  submitAnswer(questionIndex: number, optionId: string): Promise<LiveBattleActionResult>;
  nextQuestion(): Promise<LiveBattleActionResult>;
  replay(): Promise<LiveBattleActionResult>;
  /** Local simulation clock. A realtime adapter can omit this hook. */
  tick?(nowMs?: number): void;
}
