import type { LearningQuestion } from '../types';

export const STACK_BADGE_TONE: Record<
  LearningQuestion['stackTone'],
  string
> = {
  yellow: 'bg-yellow text-on-yellow',
  lavender: 'bg-lavender text-on-lavender',
  pink: 'bg-pink text-on-pink',
  mint: 'bg-mint text-on-mint',
  'soft-blue': 'bg-soft-blue text-on-soft-blue',
  subtle: 'bg-light-surface-subtle text-primary-text border border-border',
};

export const STACK_DOT_TONE: Record<
  LearningQuestion['stackTone'],
  string
> = {
  yellow: 'bg-on-yellow',
  lavender: 'bg-on-lavender',
  pink: 'bg-on-pink',
  mint: 'bg-on-mint',
  'soft-blue': 'bg-on-soft-blue',
  subtle: 'bg-secondary-text/70',
};

export const TOPIC_LABELS: Record<string, string> = {
  architecture: 'Architecture',
  debugging: 'Debugging',
  performance: 'Performance',
  database: 'Database',
};

export function formatTopicLabel(topic: string): string {
  const label = TOPIC_LABELS[topic];
  if (label) return label;
  return topic.charAt(0).toUpperCase() + topic.slice(1);
}

export function formatAnswerCount(count: number): string {
  return `${count} ${count === 1 ? 'answer' : 'answers'}`;
}

export function formatExcerpt(text: string): string {
  return text.replace(/`/g, '');
}

export function getVoteActionLabel(
  count: number,
  upvoted: boolean,
  questionTitle?: string,
): string {
  const base = `${count} ${count === 1 ? 'upvote' : 'upvotes'} — ${
    upvoted ? 'remove your upvote' : 'upvote this question'
  }`;
  return questionTitle ? `${base}: ${questionTitle}` : base;
}

export function getAnswerVoteActionLabel(
  count: number,
  upvoted: boolean,
  answerAuthor: string,
): string {
  return `${count} ${count === 1 ? 'upvote' : 'upvotes'} — ${
    upvoted ? 'remove your upvote' : 'upvote this answer'
  } by ${answerAuthor}`;
}
