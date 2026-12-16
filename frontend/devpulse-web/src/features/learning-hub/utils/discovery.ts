import type {
  LearningQuestion,
  LearningStatusFilter,
  LearningTab,
} from '../types';

export type DiscoveryTab = LearningTab;
export type QuestionStatusFilter = LearningStatusFilter;

export const DISCOVERY_TABS: Array<{ id: DiscoveryTab; label: string }> = [
  { id: 'all', label: 'All Questions' },
  { id: 'trending', label: 'Trending' },
  { id: 'recent', label: 'Recent' },
  { id: 'popular', label: 'Popular' },
  { id: 'saved', label: 'Saved' },
];

export const STATUS_FILTER_OPTIONS: Array<{
  value: QuestionStatusFilter;
  label: string;
}> = [
  { value: 'all', label: 'Any Status' },
  { value: 'open', label: 'Open' },
  { value: 'solved', label: 'Solved' },
];

export type QuestionHighlightKind = 'trending' | 'popular' | 'recent';

function getAnswerCount(question: LearningQuestion): number {
  return typeof question.answersCount === 'number'
    ? question.answersCount
    : question.answers.length;
}

/**
 * Derives only the presentation badge for a question row. Feed filtering,
 * ordering, counts, and pagination all happen in the Supabase service.
 */
export function getQuestionHighlightKind(
  question: LearningQuestion,
  nowMs: number = Date.now(),
): QuestionHighlightKind {
  const trendingScore = getAnswerCount(question) * 4 + question.upvotes;
  const answerCount = getAnswerCount(question);
  if (trendingScore >= 6 || (answerCount > 0 && question.upvotes >= 2)) {
    return 'trending';
  }
  if (question.upvotes >= 2 || answerCount >= 2) {
    return 'popular';
  }
  const createdMs = Date.parse(question.createdAtIso);
  if (!Number.isNaN(createdMs) && nowMs - createdMs <= 72 * 60 * 60 * 1000) {
    return 'recent';
  }
  return 'popular';
}
