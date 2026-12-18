import { Link } from 'react-router-dom';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bookmark,
  CheckCircle2,
  Clock,
  MessageSquare,
  Star,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { LearningQuestion } from '../types';
import {
  getQuestionHighlightKind,
  type QuestionHighlightKind,
} from '../utils/discovery';
import {
  STACK_BADGE_TONE,
  formatAnswerCount,
  formatExcerpt,
  getVoteActionLabel,
} from '../utils/format';
import { FOCUS_RING } from '../utils/focus';
import { getQuestionLocation } from '../utils/links';
import { AuthorAvatar } from './AuthorAvatar';

interface QuestionRowProps {
  question: LearningQuestion;
  currentUserId: string;
  saved: boolean;
  votePending: boolean;
  savePending: boolean;
  onToggleVote: (questionId: string) => void;
  onToggleSave: (questionId: string) => void;
  onDelete: (question: LearningQuestion, trigger?: HTMLElement | null) => void;
  showGuidedHint?: boolean;
  compact?: boolean;
}

const HIGHLIGHT_META: Record<
  QuestionHighlightKind,
  {
    label: string;
    className: string;
    Icon: typeof TrendingUp;
  }
> = {
  trending: {
    label: 'Trending',
    className:
      'border-[var(--dp-accent-border)] bg-[var(--dp-accent-soft)] text-[var(--dp-accent)]',
    Icon: TrendingUp,
  },
  popular: {
    label: 'Popular',
    className: 'border-[#fde68a] bg-[#fffbeb] text-[#b45309]',
    Icon: Star,
  },
  recent: {
    label: 'Recent',
    className: 'border-success-border bg-success-surface text-success-text',
    Icon: Clock,
  },
};

export function QuestionRow({
  question,
  currentUserId,
  saved,
  votePending,
  savePending,
  onToggleVote,
  onToggleSave,
  onDelete,
  showGuidedHint = false,
  compact = false,
}: QuestionRowProps) {
  const questionLocation = getQuestionLocation(question.id);
  const highlightKind = getQuestionHighlightKind(question);
  const highlight = HIGHLIGHT_META[highlightKind];
  const HighlightIcon = highlight.Icon;
  const isOwnQuestion =
    Boolean(currentUserId) && question.authorId === currentUserId;

  const answerAria = question.solved
    ? `Solved with ${formatAnswerCount(question.answersCount)}. View question: ${question.title}`
    : `${formatAnswerCount(question.answersCount)}. View question: ${question.title}`;
  const guidedHint = question.solved
    ? 'Guided hint: solved — open the thread to see the accepted approach.'
    : question.answersCount === 0
      ? 'Guided hint: no answers yet — be the first to help.'
      : 'Guided hint: answers are in — see what the community suggested.';

  return (
    <article
      className={`lh-question-card group/card rounded-[18px] border ${
        compact
          ? 'px-3.5 py-3 sm:px-4 sm:py-3.5'
          : 'px-4 py-4 sm:px-5 sm:py-4.5'
      }`}
    >
      <div
        className={`flex items-stretch ${
          compact ? 'gap-2.5 sm:gap-3.5' : 'gap-3.5 sm:gap-5'
        }`}
      >
        {/* Left: Vertical voting column */}
        <div className="flex w-10 shrink-0 flex-col items-center justify-center gap-0.5 self-center rounded-xl py-1 sm:w-11">
          <button
            type="button"
            onClick={() => onToggleVote(question.id)}
            disabled={votePending}
            aria-pressed={question.upvotedByMe}
            aria-busy={votePending}
            aria-label={getVoteActionLabel(
              question.upvotes,
              question.upvotedByMe,
              question.title,
            )}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING} ${
              question.upvotedByMe
                ? 'bg-[var(--dp-accent-soft)] text-[var(--dp-accent)] hover:bg-[var(--dp-inset-bg)]'
                : 'text-[var(--dp-text-muted)] hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)]'
            }`}
          >
            {votePending ? (
              <span
                className="lh-spinner h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent"
                aria-hidden="true"
              />
            ) : (
              <ArrowUp className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
            )}
          </button>

          <span className="py-0.5 text-[16px] font-bold leading-tight tabular-nums text-[var(--dp-text)] sm:text-[17px]">
            {question.upvotes}
          </span>

          <button
            type="button"
            onClick={() => {
              if (question.upvotedByMe) {
                onToggleVote(question.id);
              }
            }}
            disabled={!question.upvotedByMe || votePending}
            aria-label={
              question.upvotedByMe
                ? `Remove your upvote from: ${question.title}`
                : `Downvote unavailable unless removing your upvote`
            }
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${FOCUS_RING} ${
              question.upvotedByMe
                ? 'text-[var(--dp-text-muted)] hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)]'
                : 'cursor-default text-[var(--dp-text-muted)] opacity-50'
            }`}
          >
            <ArrowDown className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>

        {/* Middle + Right responsive container */}
        <div
          className={`flex min-w-0 flex-1 flex-col justify-between sm:flex-row sm:items-stretch ${
            compact ? 'gap-2 sm:gap-3' : 'gap-3 sm:gap-4'
          }`}
        >
          {/* Middle: Badges, title, description, author metadata */}
          <div className="flex min-w-0 flex-1 flex-col justify-between">
            <div>
              <div
                className={`flex flex-wrap items-center ${
                  compact ? 'gap-1.5' : 'gap-2'
                }`}
              >
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${STACK_BADGE_TONE[question.stackTone]}`}
                >
                  {question.stack ?? 'General'}
                </span>

                {question.solved && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-success-border bg-success-surface px-2.5 py-0.5 text-[11.5px] font-semibold text-success-text">
                    <CheckCircle2
                      className="h-3.5 w-3.5"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                    Solved
                  </span>
                )}

                <span className="inline-flex items-center rounded-full border border-border bg-light-surface-subtle px-2.5 py-0.5 text-[11.5px] font-medium text-secondary-text">
                  {question.difficulty}
                </span>

                {/* Compact highlight pill on mobile only (desktop sits in right column) */}
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold sm:hidden ${highlight.className}`}
                >
                  <HighlightIcon
                    className="h-3 w-3"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                  {highlight.label}
                </span>
              </div>

              <h2
                className={`font-display font-bold tracking-[-0.015em] text-[var(--dp-text)] ${
                  compact
                    ? 'mt-1.5 text-[15.5px] leading-[1.32] sm:text-[16px]'
                    : 'mt-2 text-[16px] leading-[1.35] sm:text-[17px]'
                }`}
              >
                <Link
                  to={questionLocation}
                  className={`block break-words rounded-sm decoration-[var(--dp-accent-border)] underline-offset-[3px] transition-colors hover:text-[var(--dp-accent)] hover:underline ${FOCUS_RING}`}
                >
                  {question.title}
                </Link>
              </h2>

              <p
                className={`mt-1 max-w-[74ch] text-[var(--dp-text-secondary)] ${
                  compact
                    ? 'line-clamp-1 text-[12.5px] leading-[1.5]'
                    : 'line-clamp-2 text-[13px] leading-[1.58]'
                }`}
              >
                {formatExcerpt(question.excerpt)}
              </p>

              {showGuidedHint && (
                <p className="mt-1.5 inline-flex max-w-full items-center gap-1.5 text-[11.5px] font-medium leading-snug text-[var(--dp-accent)]">
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--dp-accent)]"
                    aria-hidden="true"
                  />
                  <span className="truncate">{guidedHint}</span>
                </p>
              )}
            </div>

            <div
              className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[var(--dp-text-muted)] ${
                compact ? 'mt-2' : 'mt-3'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <AuthorAvatar
                  userId={question.authorId}
                  name={question.author}
                  avatarUrl={question.authorAvatar}
                  size="sm"
                />
                <UserProfileLink
                  userId={question.authorId}
                  content={
                    <span className="block truncate font-semibold text-[var(--dp-text)] transition-colors hover:text-[var(--dp-accent)]">
                      {question.author}
                    </span>
                  }
                  className={`block min-w-0 max-w-full truncate rounded-sm ${FOCUS_RING}`}
                />
              </div>
              <span aria-hidden="true" className="text-[var(--dp-text-muted)] opacity-60">
                •
              </span>
              <span className="shrink-0">{question.timeAgo}</span>
              {question.authorMeta && (
                <>
                  <span
                    aria-hidden="true"
                    className="hidden text-[var(--dp-text-muted)] opacity-60 md:inline"
                  >
                    •
                  </span>
                  <span className="hidden truncate md:inline">
                    {question.authorMeta}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Right: Popularity badge (top), Answer count + Bookmark + Arrow (bottom) */}
          <div
            className={`flex shrink-0 items-center justify-between gap-2 border-t border-border sm:flex-col sm:items-end sm:justify-between sm:border-t-0 sm:pt-0 ${
              compact ? 'pt-2' : 'pt-2.5'
            }`}
          >
            <span
              className={`hidden items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold sm:inline-flex ${highlight.className}`}
            >
              <HighlightIcon
                className="h-3.5 w-3.5"
                strokeWidth={2.2}
                aria-hidden="true"
              />
              {highlight.label}
            </span>

            <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end">
              <Link
                to={questionLocation}
                aria-label={answerAria}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium text-[var(--dp-text-secondary)] transition-colors hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)] ${FOCUS_RING}`}
              >
                <MessageSquare
                  className="h-3.5 w-3.5 text-[var(--dp-text-muted)]"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  {formatAnswerCount(question.answersCount)}
                </span>
              </Link>

              <div className="flex items-center gap-1">
                {isOwnQuestion && (
                  <button
                    type="button"
                    onClick={(event) =>
                      onDelete(question, event.currentTarget)
                    }
                    aria-label={`Delete question: ${question.title}`}
                    title="Delete question"
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent bg-transparent text-[var(--dp-text-muted)] transition-all duration-150 hover:bg-danger-surface hover:text-danger-text ${FOCUS_RING}`}
                  >
                    <Trash2
                      className="h-4 w-4"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onToggleSave(question.id)}
                  disabled={savePending}
                  aria-pressed={saved}
                  aria-busy={savePending}
                  aria-label={
                    saved
                      ? `Remove from saved questions: ${question.title}`
                      : `Save question for later: ${question.title}`
                  }
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-all duration-150 disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING} ${
                    saved
                      ? 'border-[var(--dp-obsidian)] bg-[var(--dp-obsidian)] text-[var(--dp-obsidian-text)] hover:bg-[var(--dp-obsidian-2)]'
                      : 'border-transparent bg-transparent text-[var(--dp-text-muted)] hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)]'
                  }`}
                >
                  {savePending ? (
                    <span
                      className="lh-spinner h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent"
                      aria-hidden="true"
                    />
                  ) : (
                    <Bookmark
                      className="h-4 w-4"
                      strokeWidth={2}
                      fill={saved ? 'currentColor' : 'none'}
                      aria-hidden="true"
                    />
                  )}
                </button>

                <Link
                  to={questionLocation}
                  aria-label={`Open question: ${question.title}`}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--dp-text-muted)] transition-all duration-150 hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)] group-hover/card:translate-x-0.5 ${FOCUS_RING}`}
                >
                  <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
