import type {
  LiveBattleCategory,
  LiveBattleQuestion,
} from '../../types/live-battle';
import { CHALLENGE_CATALOG } from '../fixtures/challenges';
import { REASONING_ANSWER_KEYS } from '../fixtures/reasoning-key.local';

/**
 * Builds the local battle question bank from the same trusted challenge
 * fixtures used by the rest of the Arena. Only multiple-choice reasoning
 * challenges have a trusted local answer key, so reasoning is the supported
 * Live Battle category.
 *
 * The returned objects contain answer keys and must stay inside the local
 * engine. `toQuestionView` in the room module strips them before the UI sees
 * them.
 */
export function buildTrustedBattleQuestions(): LiveBattleQuestion[] {
  const questions: LiveBattleQuestion[] = [];

  for (const challenge of CHALLENGE_CATALOG) {
    if (challenge.category !== 'logic') continue;
    const options = challenge.options ?? [];
    if (options.length < 2) continue;

    const correctOptionId = REASONING_ANSWER_KEYS[challenge.id] ?? null;
    if (!correctOptionId || !options.some((option) => option.id === correctOptionId)) {
      continue;
    }

    questions.push({
      id: challenge.id,
      challengeId: challenge.id,
      title: challenge.title,
      category: 'logic',
      difficulty: challenge.difficulty,
      prompt: challenge.promptDetails,
      context: null,
      options: options.map((option) => ({ id: option.id, label: option.label })),
      correctOptionId,
      explanation: challenge.hint,
    });
  }

  return questions;
}

let cachedQuestionPool: LiveBattleQuestion[] | null = null;

export function getBattleQuestionPool(): LiveBattleQuestion[] {
  if (!cachedQuestionPool) {
    cachedQuestionPool = buildTrustedBattleQuestions();
  }
  return cachedQuestionPool;
}

export function questionsForCategory(
  category: LiveBattleCategory,
  pool: LiveBattleQuestion[] = getBattleQuestionPool(),
): LiveBattleQuestion[] {
  return pool.filter((question) => question.category === category);
}
