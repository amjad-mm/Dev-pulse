import type { ArenaCategory, RewardActionType } from '../types/arena';

export const XP_RULES: Record<RewardActionType, number> = {
  challenge_solved: 10,
  sql_blitz_solved: 40,
  debugging_solved: 50,
  reasoning_solved: 35,
  typing_sprint_completed: 20,
  battle_completed: 25,
  battle_won: 75,
};

export const CATEGORY_ACTION: Record<ArenaCategory, RewardActionType> = {
  coding: 'challenge_solved',
  logic: 'reasoning_solved',
};

export const TYPING_REWARD_POINTS = XP_RULES.typing_sprint_completed;

export const ARENA_REWARD_ACTIONS: RewardActionType[] = [
  'challenge_solved',
  'sql_blitz_solved',
  'debugging_solved',
  'reasoning_solved',
  'typing_sprint_completed',
  'battle_completed',
  'battle_won',
];

export function isRewardActionType(value: unknown): value is RewardActionType {
  return typeof value === 'string' && (ARENA_REWARD_ACTIONS as string[]).includes(value);
}

export function categoryXpPoints(category: ArenaCategory): number {
  return XP_RULES[CATEGORY_ACTION[category]];
}

export function challengeReceiptKey(
  challengeId: string,
  actionType: RewardActionType,
): string {
  return `challenge:${challengeId}:${actionType}`;
}

export function typingReceiptKey(istDate: string): string {
  return `typing:${istDate}`;
}
