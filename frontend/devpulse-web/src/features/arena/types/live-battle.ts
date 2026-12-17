import type { CheckLine } from '../lib/challenge-checks';
import type { CodingProblemDefinition } from './arena';

/**
 * Live Battle domain types.
 *
 * Battles are persisted in the existing `arena_battles` table. The schema has
 * no dedicated room-code / difficulty / question-count columns, so the
 * versioned match configuration is stored inside the existing
 * `challenger_code` text column while a room is waiting, and inside the
 * per-player answer envelope once the battle starts. See
 * `lib/live-battle/codec.ts` for the exact wire format.
 */

export type LiveBattleStatus =
  | 'pending'
  | 'accepted'
  | 'active'
  | 'completed'
  | 'declined'
  | 'cancelled';

export type LiveBattleDifficulty = 'Easy' | 'Medium' | 'Hard';

export type LiveBattleQuestionCount = 1 | 2;

/** Lightweight presence/broadcast status shown in the Live VS HUD. */
export type LiveBattleLiveStatus = 'idle' | 'coding' | 'testing' | 'submitted';

export type LiveBattleCompletionReason =
  | 'first-solve'
  | 'all-solved'
  | 'timeout'
  | 'forfeit'
  | 'draw'
  | 'cancelled';

export interface LiveBattleParticipant {
  id: string;
  name: string;
  avatar: string;
  batch: string;
}

export interface LiveBattleChallengeView {
  id: string;
  title: string;
  category: 'coding' | 'logic';
  difficulty: LiveBattleDifficulty;
  prompt: string;
  starterCode: string;
  durationMins: number;
  xpReward: number;
  expectedKeywords?: string[];
  topic?: string;
}

export interface LiveBattleQuestionView extends LiveBattleChallengeView {
  index: number;
  /** Curated catalog definition enriched with the runner's test specs. */
  coding: CodingProblemDefinition;
}

export interface LiveBattleAnswerView {
  index: number;
  code: string;
  submittedAt: string | null;
  passed: boolean;
}

export interface LiveBattleConfig {
  roomCode: string;
  difficulty: LiveBattleDifficulty;
  questionCount: LiveBattleQuestionCount;
  questionIds: string[];
  durationMins: number;
}

export interface LiveBattleEntry {
  id: string;
  challengerId: string;
  opponentId: string | null;
  challengeId: string;
  status: LiveBattleStatus;
  durationMins: number;
  startedAt: string | null;
  endsAt: string | null;
  winnerId: string | null;
  createdAt: string;
  updatedAt: string;
  challenger: LiveBattleParticipant;
  opponent: LiveBattleParticipant | null;
  /** First question, retained for legacy callers. */
  challenge: LiveBattleChallengeView;
  isChallenger: boolean;
  isOpponent: boolean;
  myCode: string;
  mySubmittedAt: string | null;
  opponentSubmitted: boolean;
  viewerWon: boolean;
  /** 6-digit invite code (empty for direct invites created by legacy callers). */
  roomCode: string;
  difficulty: LiveBattleDifficulty;
  questionCount: LiveBattleQuestionCount;
  questions: LiveBattleQuestionView[];
  myAnswers: LiveBattleAnswerView[];
  opponentAnswers: LiveBattleAnswerView[];
  mySolvedCount: number;
  opponentSolvedCount: number;
  myFinishedAt: string | null;
  opponentFinishedAt: string | null;
  completionReason: LiveBattleCompletionReason | null;
  /** Product XP policy value for the viewer (+5 / +2 / +3 / 0). */
  xpAwarded: number;
  /** XP actually persisted by the existing server RPC (best effort). */
  xpServerAwarded: number;
  forfeitedBy: string | null;
  canRematch: boolean;
}

export interface LiveBattleSnapshot {
  viewer: LiveBattleParticipant;
  opponents: LiveBattleParticipant[];
  challenges: LiveBattleChallengeView[];
  battles: LiveBattleEntry[];
}

export interface LiveBattleCreateInput {
  /** Omit to create an open room that can be joined with a 6-digit code. */
  opponentId?: string;
  /** Optional first question. When omitted a question is picked by difficulty. */
  challengeId?: string;
  durationMins: number;
  difficulty?: LiveBattleDifficulty;
  questionCount?: LiveBattleQuestionCount;
}

export interface LiveBattleCreateRoomInput {
  difficulty: LiveBattleDifficulty;
  questionCount: LiveBattleQuestionCount;
  durationMins: number;
}

export interface LiveBattleJoinInput {
  roomCode: string;
}

export interface LiveBattleSubmitOutcome {
  passed: boolean;
  completed: boolean;
  won: boolean;
  xpAwarded: number;
  checks: CheckLine[];
  questionIndex: number;
  solvedCount: number;
  totalQuestions: number;
  finished: boolean;
  completionReason: LiveBattleCompletionReason | null;
  winnerId: string | null;
}

export interface LiveBattleSubmitResult {
  snapshot: LiveBattleSnapshot;
  outcome: LiveBattleSubmitOutcome;
}

export interface LiveBattleRepository {
  load(): Promise<LiveBattleSnapshot>;
  createRoom(input: LiveBattleCreateRoomInput): Promise<LiveBattleSnapshot>;
  joinRoom(input: LiveBattleJoinInput): Promise<LiveBattleSnapshot>;
  createBattle(input: LiveBattleCreateInput): Promise<LiveBattleSnapshot>;
  respondBattle(battleId: string, accept: boolean): Promise<LiveBattleSnapshot>;
  cancelBattle(battleId: string): Promise<LiveBattleSnapshot>;
  startBattle(battleId: string): Promise<LiveBattleSnapshot>;
  forfeitBattle(battleId: string): Promise<LiveBattleSnapshot>;
  claimForfeit(battleId: string): Promise<LiveBattleSnapshot>;
  rematchBattle(battleId: string): Promise<LiveBattleSnapshot>;
  submitCode(
    battleId: string,
    code: string,
    questionIndex?: number,
  ): Promise<LiveBattleSubmitResult>;
}
