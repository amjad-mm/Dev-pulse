import type { ArenaCategory, RewardActionType } from '../types/arena';

export const XP_RULES: Record<RewardActionType, number> = {
  challenge_solved: 50,
  sql_blitz_solved: 40,
  debugging_solved: 50,
  reasoning_solved: 35,
  typing_sprint_completed: 20,
};

export const CATEGORY_ACTION: Record<ArenaCategory, RewardActionType> = {
  coding: 'challenge_solved',
  debugging: 'debugging_solved',
  sql: 'sql_blitz_solved',
  logic: 'reasoning_solved',
};

export const TYPING_REWARD_POINTS = XP_RULES.typing_sprint_completed;

/** Fixed, trusted demo baseline. Never derived from persisted data. */
export const TRUSTED_BASELINE_XP = 2480;

export function categoryXpPoints(category: ArenaCategory): number {
  return XP_RULES[CATEGORY_ACTION[category]];
}

export function challengeReceiptKey(
  challengeId: string,
  category: ArenaCategory,
): string {
  return `challenge:${challengeId}:${category}`;
}

export function typingReceiptKey(istDate: string): string {
  return `typing:${istDate}`;
}
