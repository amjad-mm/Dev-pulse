import type { CheckLine } from '../lib/challenge-checks';

/**
 * Live Battle domain types.
 *
 * Battles are single-challenge 1v1 matches persisted in `arena_battles`.
 * Both participants work on the same active challenge; the first verified
 * solution completes the battle and determines the winner.
 */

export type LiveBattleStatus =
  | 'pending'
  | 'accepted'
  | 'active'
  | 'completed'
  | 'declined'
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
  difficulty: 'Easy' | 'Medium' | 'Hard';
  prompt: string;
  starterCode: string;
  durationMins: number;
  xpReward: number;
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
  challenge: LiveBattleChallengeView;
  isChallenger: boolean;
  isOpponent: boolean;
  myCode: string;
  mySubmittedAt: string | null;
  opponentSubmitted: boolean;
  viewerWon: boolean;
}

export interface LiveBattleSnapshot {
  viewer: LiveBattleParticipant;
  opponents: LiveBattleParticipant[];
  challenges: LiveBattleChallengeView[];
  battles: LiveBattleEntry[];
}

export interface LiveBattleCreateInput {
  opponentId: string;
  challengeId: string;
  durationMins: number;
}

export interface LiveBattleSubmitOutcome {
  passed: boolean;
  completed: boolean;
  won: boolean;
  xpAwarded: number;
  checks: CheckLine[];
}

export interface LiveBattleSubmitResult {
  snapshot: LiveBattleSnapshot;
  outcome: LiveBattleSubmitOutcome;
}

export interface LiveBattleRepository {
  load(): Promise<LiveBattleSnapshot>;
  createBattle(input: LiveBattleCreateInput): Promise<LiveBattleSnapshot>;
  respondBattle(battleId: string, accept: boolean): Promise<LiveBattleSnapshot>;
  cancelBattle(battleId: string): Promise<LiveBattleSnapshot>;
  startBattle(battleId: string): Promise<LiveBattleSnapshot>;
  submitCode(battleId: string, code: string): Promise<LiveBattleSubmitResult>;
}
