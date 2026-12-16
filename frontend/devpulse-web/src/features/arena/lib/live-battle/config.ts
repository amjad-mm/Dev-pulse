import type {
  LiveBattleCategory,
  LiveBattleConfig,
  LiveBattleDifficulty,
  LiveBattleDurationSec,
  LiveBattleQuestion,
  LiveBattleQuestionCount,
} from '../../types/live-battle';
import { shuffleWithSeed } from './rng';

export const LIVE_BATTLE_CAPACITY = 4;
export const LIVE_BATTLE_MIN_PLAYERS = 2;
export const LIVE_BATTLE_COUNTDOWN_MS = 3_000;
export const LIVE_BATTLE_AUTO_START_DELAY_MS = 2_000;

export const LIVE_BATTLE_CATEGORIES: readonly LiveBattleCategory[] = ['logic'];

export const LIVE_BATTLE_DIFFICULTIES: readonly LiveBattleDifficulty[] = [
  'Mixed',
  'Easy',
  'Medium',
  'Hard',
];

export const LIVE_BATTLE_QUESTION_COUNTS: readonly LiveBattleQuestionCount[] = [
  3,
  4,
  5,
];

export const LIVE_BATTLE_DURATIONS: readonly LiveBattleDurationSec[] = [
  60,
  90,
  120,
  180,
];

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;

export type LiveBattleConfigValidation =
  | { ok: true; questions: LiveBattleQuestion[] }
  | { ok: false; message: string };

export function isLiveBattleCategory(value: unknown): value is LiveBattleCategory {
  return LIVE_BATTLE_CATEGORIES.includes(value as LiveBattleCategory);
}

export function isLiveBattleDifficulty(value: unknown): value is LiveBattleDifficulty {
  return LIVE_BATTLE_DIFFICULTIES.includes(value as LiveBattleDifficulty);
}

export function isLiveBattleQuestionCount(
  value: unknown,
): value is LiveBattleQuestionCount {
  return LIVE_BATTLE_QUESTION_COUNTS.includes(value as LiveBattleQuestionCount);
}

export function isLiveBattleDuration(value: unknown): value is LiveBattleDurationSec {
  return LIVE_BATTLE_DURATIONS.includes(value as LiveBattleDurationSec);
}

export function normalizeRoomCode(input: string): string {
  return input.trim().toUpperCase();
}

export function isRoomCodeFormat(input: string): boolean {
  return new RegExp(`^[A-Z0-9]{${ROOM_CODE_LENGTH}}$`).test(input);
}

export function filterQuestions(
  pool: LiveBattleQuestion[],
  config: Pick<LiveBattleConfig, 'category' | 'difficulty'>,
): LiveBattleQuestion[] {
  return pool.filter((question) => {
    if (question.category !== config.category) return false;
    if (config.difficulty === 'Mixed') return true;
    return question.difficulty === config.difficulty;
  });
}

export function countAvailableQuestions(
  pool: LiveBattleQuestion[],
  config: Pick<LiveBattleConfig, 'category' | 'difficulty'>,
): number {
  return filterQuestions(pool, config).length;
}

/**
 * Difficulty choices are derived from the trusted fixtures so the form cannot
 * offer a combination that has fewer than the minimum three questions.
 */
export function difficultyOptionsForCategory(
  pool: LiveBattleQuestion[],
  category: LiveBattleCategory,
): LiveBattleDifficulty[] {
  const minimum = Math.min(...LIVE_BATTLE_QUESTION_COUNTS);
  return LIVE_BATTLE_DIFFICULTIES.filter((difficulty) => {
    const available = countAvailableQuestions(pool, { category, difficulty });
    return available >= minimum;
  });
}

export function questionCountsForConfig(
  pool: LiveBattleQuestion[],
  config: Pick<LiveBattleConfig, 'category' | 'difficulty'>,
): LiveBattleQuestionCount[] {
  const available = countAvailableQuestions(pool, config);
  return LIVE_BATTLE_QUESTION_COUNTS.filter((count) => count <= available);
}

export function validateBattleConfig(
  config: LiveBattleConfig,
  pool: LiveBattleQuestion[],
): LiveBattleConfigValidation {
  if (!isLiveBattleCategory(config.category)) {
    return { ok: false, message: 'Choose a supported battle category.' };
  }
  if (!isLiveBattleDifficulty(config.difficulty)) {
    return { ok: false, message: 'Choose a supported difficulty.' };
  }
  if (!isLiveBattleDuration(config.durationSec)) {
    return { ok: false, message: 'Choose a supported battle duration.' };
  }
  if (!isLiveBattleQuestionCount(config.questionCount)) {
    return { ok: false, message: 'Choose a supported number of questions.' };
  }

  const available = filterQuestions(pool, config);
  if (available.length < config.questionCount) {
    const label =
      config.difficulty === 'Mixed' ? config.category : `${config.difficulty} ${config.category}`;
    return {
      ok: false,
      message:
        available.length === 0
          ? `No trusted ${label} questions are available. Choose Mixed or another category.`
          : `Only ${available.length} trusted ${label} question${
              available.length === 1 ? '' : 's'
            } available. Choose ${available.length} or fewer questions, or a different difficulty.`,
    };
  }

  return { ok: true, questions: available };
}

export interface SelectQuestionsResult {
  ok: boolean;
  questions: LiveBattleQuestion[];
  message?: string;
}

/** Deterministically shuffles the eligible trusted questions using the room
 *  code as the seed, then takes the configured count. */
export function selectBattleQuestions(
  pool: LiveBattleQuestion[],
  config: LiveBattleConfig,
  seed: string,
): SelectQuestionsResult {
  const validation = validateBattleConfig(config, pool);
  if (!validation.ok) {
    return { ok: false, questions: [], message: validation.message };
  }
  const shuffled = shuffleWithSeed(validation.questions, seed);
  return { ok: true, questions: shuffled.slice(0, config.questionCount) };
}

export function formatDurationLabel(durationSec: LiveBattleDurationSec): string {
  if (durationSec < 60) return `${durationSec} sec`;
  const minutes = durationSec / 60;
  return Number.isInteger(minutes) ? `${minutes} min` : `${durationSec} sec`;
}

export function formatCategoryLabel(_category: LiveBattleCategory): string {
  return 'Reasoning';
}

export function formatDifficultyLabel(difficulty: LiveBattleDifficulty): string {
  return difficulty === 'Mixed' ? 'Mixed difficulty' : difficulty;
}
