import { QUESTION_CATEGORIES } from '../config/learningHubTaxonomy';
import type {
  LearningDifficulty,
  LearningQuestion,
  LearningTopic,
} from '../types';

export type DiscoveryTab =
  | 'all'
  | 'trending'
  | 'recent'
  | 'popular'
  | 'saved';

export type QuestionStatusFilter = 'all' | 'open' | 'solved';

export interface DiscoveryFilters {
  search: string;
  topic: 'all' | LearningTopic;
  difficulty: 'all' | LearningDifficulty;
  status: QuestionStatusFilter;
  category: string;
  stacks: string[];
  tab: DiscoveryTab;
  savedIds: ReadonlySet<string>;
}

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

function parseTimestamp(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function compareByCreatedDesc(a: LearningQuestion, b: LearningQuestion): number {
  return (
    parseTimestamp(b.createdAtIso) - parseTimestamp(a.createdAtIso) ||
    a.id.localeCompare(b.id)
  );
}

function compareByActivityDesc(a: LearningQuestion, b: LearningQuestion): number {
  return (
    parseTimestamp(b.lastActivityIso) - parseTimestamp(a.lastActivityIso) ||
    compareByCreatedDesc(a, b)
  );
}

function getTrendingScore(question: LearningQuestion): number {
  return question.answers.length * 4 + question.upvotes;
}

/**
 * Filters and orders the feed using only data already present in the question
 * snapshot. No view relies on simulated activity or unavailable statistics.
 */
export function filterAndSortQuestions(
  questions: LearningQuestion[],
  filters: DiscoveryFilters,
): LearningQuestion[] {
  const searchTerm = filters.search.trim().toLowerCase();
  const category = QUESTION_CATEGORIES.find(
    (entry) => entry.id === filters.category,
  );

  const filtered = questions.filter((question) => {
    if (
      category &&
      (!question.stack || !category.stacks.includes(question.stack))
    ) {
      return false;
    }
    if (
      filters.stacks.length > 0 &&
      (!question.stack || !filters.stacks.includes(question.stack))
    ) {
      return false;
    }
    if (filters.topic !== 'all' && question.topic !== filters.topic) {
      return false;
    }
    if (
      filters.difficulty !== 'all' &&
      question.difficulty !== filters.difficulty
    ) {
      return false;
    }
    if (filters.status === 'solved' && !question.solved) return false;
    if (filters.status === 'open' && question.solved) {
      return false;
    }
    if (filters.tab === 'saved' && !filters.savedIds.has(question.id)) {
      return false;
    }
    if (searchTerm) {
      const matches =
        question.title.toLowerCase().includes(searchTerm) ||
        question.body.toLowerCase().includes(searchTerm) ||
        (question.codeSnippet ?? '').toLowerCase().includes(searchTerm);
      if (!matches) return false;
    }
    return true;
  });

  switch (filters.tab) {
    case 'recent':
      return filtered.sort(compareByCreatedDesc);
    case 'popular':
      return filtered.sort(
        (a, b) =>
          b.upvotes - a.upvotes ||
          b.answers.length - a.answers.length ||
          compareByCreatedDesc(a, b),
      );
    case 'trending':
      return filtered.sort(
        (a, b) =>
          getTrendingScore(b) - getTrendingScore(a) ||
          compareByActivityDesc(a, b),
      );
    case 'saved':
    case 'all':
    default:
      return filtered.sort(compareByActivityDesc);
  }
}

export function getCategoryCounts(
  questions: LearningQuestion[],
): Array<{ id: string; count: number }> {
  return QUESTION_CATEGORIES.map((category) => ({
    id: category.id,
    count: questions.filter(
      (question) =>
        question.stack !== null && category.stacks.includes(question.stack),
    ).length,
  }));
}

/**
 * Questions added in the last seven days, ranked by real upvotes and answers.
 */
export function getPopularThisWeek(
  questions: LearningQuestion[],
  nowMs: number = Date.now(),
): LearningQuestion[] {
  const weekAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
  return questions
    .filter((question) => {
      const timestamp = Date.parse(question.createdAtIso);
      return !Number.isNaN(timestamp) && timestamp >= weekAgo;
    })
    .sort(
      (a, b) =>
        b.upvotes - a.upvotes ||
        b.answers.length - a.answers.length ||
        compareByCreatedDesc(a, b),
    )
    .slice(0, 3);
}

export function getOtherOpenQuestions(
  questions: LearningQuestion[],
  currentQuestionId: string,
  limit = 3,
): LearningQuestion[] {
  return questions
    .filter(
      (question) => question.id !== currentQuestionId && !question.solved,
    )
    .sort(compareByActivityDesc)
    .slice(0, limit);
}

export type QuestionHighlightKind = 'trending' | 'popular' | 'recent';

export function getQuestionHighlightKind(
  question: LearningQuestion,
  nowMs: number = Date.now(),
): QuestionHighlightKind {
  const trendingScore = getTrendingScore(question);
  if (trendingScore >= 6 || (question.answers.length > 0 && question.upvotes >= 2)) {
    return 'trending';
  }
  if (question.upvotes >= 2 || question.answers.length >= 2) {
    return 'popular';
  }
  const createdMs = Date.parse(question.createdAtIso);
  if (!Number.isNaN(createdMs) && nowMs - createdMs <= 72 * 60 * 60 * 1000) {
    return 'recent';
  }
  return 'popular';
}

export interface LearningHubStats {
  totalQuestions: number;
  totalAnswers: number;
  solvedQuestions: number;
}

export function getLearningHubStats(
  questions: LearningQuestion[],
): LearningHubStats {
  let totalAnswers = 0;
  let solvedQuestions = 0;
  for (const question of questions) {
    totalAnswers += question.answers.length;
    if (question.solved) solvedQuestions += 1;
  }
  return {
    totalQuestions: questions.length,
    totalAnswers,
    solvedQuestions,
  };
}
