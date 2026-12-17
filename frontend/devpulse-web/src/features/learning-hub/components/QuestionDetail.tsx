import { useEffect, useRef } from 'react';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import {
  ArrowLeft,
  ArrowUp,
  Bookmark,
  Check,
  CheckCircle2,
  Clock,
  Link2,
  MessageSquare,
  MinusCircle,
  Trash2,
} from 'lucide-react';
import type {
  LearningHubMutationResult,
  LearningQuestion,
} from '../types';
import {
  STACK_BADGE_TONE,
  formatTopicLabel,
  getAnswerVoteActionLabel,
  getVoteActionLabel,
} from '../utils/format';
import {
  FOCUS_RING,
  FOCUS_RING_WORKSPACE,
} from '../utils/focus';
import { AnswerForm } from './AnswerForm';
import { AuthorAvatar } from './AuthorAvatar';
import { CodeBlock } from './CodeBlock';
import { ProseText } from './ProseText';

export type CopyLinkState = 'idle' | 'copied' | 'error';

interface QuestionDetailProps {
  question: LearningQuestion;
  saved: boolean;
  votePending: boolean;
  savePending: boolean;
  pendingAcceptIds: ReadonlySet<string>;
  pendingAnswerVoteIds: ReadonlySet<string>;
  currentUserId: string;
  copyState: CopyLinkState;
  onBack: () => void;
  onCopyLink: () => void;
  onToggleVote: (questionId: string) => void;
  onToggleAnswerVote: (answerId: string) => void;
  onToggleSave: (questionId: string) => void;
  onDelete: (question: LearningQuestion, trigger?: HTMLElement | null) => void;
  onAcceptAnswer: (
    questionId: string,
    answerId: string,
    wasAccepted: boolean,
  ) => void;
  onSubmitAnswer: (
    questionId: string,
    body: string,
    codeSnippet: string,
  ) => Promise<LearningHubMutationResult<{ id: string }>>;
}

export function QuestionDetail({
  question,
  saved,
  votePending,
  savePending,
  pendingAcceptIds,
  pendingAnswerVoteIds,
  currentUserId,
  copyState,
  onBack,
  onCopyLink,
  onToggleVote,
  onToggleAnswerVote,
  onToggleSave,
  onDelete,
  onAcceptAnswer,
  onSubmitAnswer,
}: QuestionDetailProps) {
  const isQuestionAuthor =
    Boolean(currentUserId) && question.authorId === currentUserId;
  const answerCount = question.answersCount;
  const hasAnswers = answerCount > 0;
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [question.id]);

  const copyLabel =
    copyState === 'copied'
      ? 'Link copied'
      : copyState === 'error'
        ? 'Copy failed'
        : 'Copy link';
  const copyAriaLabel =
    copyState === 'copied'
      ? 'Question link copied to clipboard'
      : copyState === 'error'
        ? 'Could not copy link. Try again'
        : 'Copy link to this question';

  const focusAnswerForm = () => {
    const field = document.getElementById('learning-answer-body');
    if (field instanceof HTMLTextAreaElement) {
      field.focus();
      field.scrollIntoView({ block: 'center' });
    }
  };

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-4xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className={`dp-inset inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium text-[var(--dp-text)] transition-colors hover:border-[var(--dp-accent-border)] ${FOCUS_RING_WORKSPACE}`}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to questions
        </button>

        <div className="flex flex-wrap items-center gap-2">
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
            className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[12.5px] font-medium transition-colors disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING_WORKSPACE} ${
              saved
                ? 'border-[var(--dp-obsidian)] bg-[var(--dp-obsidian)] text-[var(--dp-obsidian-text)] hover:bg-[var(--dp-obsidian-2)]'
                : 'border-border bg-light-surface text-[var(--dp-text)] hover:bg-light-surface-subtle'
            }`}
          >
            {savePending ? (
              <span
                className="lh-spinner h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent"
                aria-hidden="true"
              />
            ) : (
              <Bookmark
                className="h-3.5 w-3.5"
                fill={saved ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
            )}
            {saved ? 'Saved' : 'Save'}
          </button>

          <button
            type="button"
            onClick={onCopyLink}
            aria-label={copyAriaLabel}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full border bg-light-surface px-3.5 text-[12.5px] font-medium transition-colors hover:bg-light-surface-subtle ${FOCUS_RING_WORKSPACE} ${
              copyState === 'error'
                ? 'border-error/40 text-danger-text'
                : copyState === 'copied'
                  ? 'border-success-border bg-success-surface text-success-text'
                  : 'border-border text-[var(--dp-text)]'
            }`}
          >
            {copyState === 'copied' ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copyLabel}
          </button>

          {isQuestionAuthor && (
            <button
              type="button"
              onClick={(event) => onDelete(question, event.currentTarget)}
              aria-label={`Delete question: ${question.title}`}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-light-surface px-3.5 text-[12.5px] font-medium text-danger-text transition-colors hover:border-danger-border hover:bg-danger-surface ${FOCUS_RING_WORKSPACE}`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete
            </button>
          )}
        </div>
      </div>

      <article className="dp-card min-w-0 p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${STACK_BADGE_TONE[question.stackTone]}`}
          >
            {question.stack ?? 'General'}
          </span>

          {question.solved && (
            <span className="inline-flex items-center gap-1 rounded-full border border-success-border bg-success-surface px-2.5 py-0.5 text-[11.5px] font-semibold text-success-text">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Solved
            </span>
          )}

          <span className="inline-flex items-center rounded-full border border-border bg-light-surface-subtle px-2.5 py-0.5 text-[11.5px] font-medium text-secondary-text">
            {question.difficulty}
          </span>

          {question.topic && (
            <span className="inline-flex items-center rounded-full border border-border bg-light-surface-subtle px-2.5 py-0.5 text-[11.5px] text-secondary-text">
              {formatTopicLabel(question.topic)}
            </span>
          )}
        </div>

        <h1
          ref={headingRef}
          tabIndex={-1}
          className="mt-3.5 font-display text-[22px] font-bold leading-[1.28] tracking-[-0.02em] text-[var(--dp-text)] outline-none sm:text-[27px]"
        >
          {question.title}
        </h1>

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border pb-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <AuthorAvatar
              userId={question.authorId}
              name={question.author}
              avatarUrl={question.authorAvatar}
              size="md"
            />
            <span className="min-w-0">
              <UserProfileLink
                userId={question.authorId}
                content={
                  <span className="block truncate text-[13px] font-semibold text-[var(--dp-text)] transition-colors hover:text-[var(--dp-accent)]">
                    {question.author}
                  </span>
                }
                className={`block max-w-full rounded-sm ${FOCUS_RING}`}
              />
              <span className="mt-0.5 block truncate text-[12px] text-secondary-text">
                {question.authorMeta}
              </span>
            </span>
          </div>
          <span
            className="hidden h-4 w-px bg-border sm:inline"
            aria-hidden="true"
          />
          <span className="inline-flex shrink-0 items-center gap-1.5 text-[12px] text-secondary-text">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Asked {question.timeAgo}
          </span>
        </div>

        <div className="mt-5">
          <ProseText
            text={question.body}
            className="max-w-[74ch] text-[15px] leading-[1.75] text-[var(--dp-text)]"
          />
        </div>

        {question.codeSnippet && (
          <CodeBlock
            code={question.codeSnippet}
            label="Question code snippet"
            className="mt-5"
          />
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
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
            className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-[12.5px] font-semibold tabular-nums transition-colors disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING} ${
              question.upvotedByMe
                ? 'border-[var(--dp-accent-border)] bg-[var(--dp-accent-soft)] text-[var(--dp-accent)] hover:bg-[var(--dp-inset-bg)]'
                : 'border-border bg-light-surface text-[var(--dp-text)] hover:bg-light-surface-subtle'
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
            <span>
              {question.upvotes} {question.upvotes === 1 ? 'upvote' : 'upvotes'}
            </span>
          </button>

          {question.solved ? (
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-success-text">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Solved
            </span>
          ) : hasAnswers ? (
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-secondary-text">
              <Clock className="h-4 w-4" aria-hidden="true" />
              Open question
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-secondary-text">
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              Unanswered
            </span>
          )}
        </div>
      </article>

      <section
        aria-labelledby="learning-hub-answers-heading"
        className="flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
          <h2
            id="learning-hub-answers-heading"
            className="font-display text-[19px] font-bold tracking-[-0.015em] text-[var(--dp-text)]"
          >
            Answers{' '}
            <span className="font-semibold text-secondary-text">
              ({answerCount})
            </span>
          </h2>
          {hasAnswers && (
            <p className="text-[12px] text-secondary-text">
              Accepted answers are marked by the question author.
            </p>
          )}
        </div>

        {!hasAnswers ? (
          <div className="dp-card flex flex-col items-start gap-2.5 p-5 sm:p-6">
            <div className="flex items-center gap-2 text-[var(--dp-text)]">
              <MessageSquare
                className="h-4.5 w-4.5 text-[var(--dp-accent)]"
                aria-hidden="true"
              />
              <p className="text-[14px] font-semibold">No answers yet</p>
            </div>
            <p className="max-w-lg text-[13px] leading-relaxed text-secondary-text">
              Be the first to share an explanation or fix. Clear, focused
              answers help everyone who lands on this question.
            </p>
            <button
              type="button"
              onClick={focusAnswerForm}
              className={`dp-inset inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold text-[var(--dp-text)] transition-colors hover:border-[var(--dp-accent-border)] ${FOCUS_RING}`}
            >
              Write an answer
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {question.answers.map((answer) => {
              const accepting = pendingAcceptIds.has(answer.id);
              const answerVotePending = pendingAnswerVoteIds.has(answer.id);
              return (
                <article
                  key={answer.id}
                  className={`min-w-0 rounded-[18px] border p-5 transition-colors sm:p-6 ${
                    answer.accepted
                      ? 'border-success-border bg-success-surface shadow-[inset_4px_0_0_#16a34a,0_2px_10px_-4px_rgba(22,163,74,0.1)]'
                      : 'border-border bg-light-surface shadow-[0_2px_10px_-4px_rgba(17,18,22,0.04)]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AuthorAvatar
                        userId={answer.authorId}
                        name={answer.author}
                        avatarUrl={answer.authorAvatar}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <UserProfileLink
                            userId={answer.authorId}
                            content={
                              <span className="block truncate text-[13px] font-semibold text-[var(--dp-text)] transition-colors hover:text-[var(--dp-accent)]">
                                {answer.author}
                              </span>
                            }
                            className={`block max-w-full rounded-sm ${FOCUS_RING}`}
                          />
                          {answer.accepted && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-success-surface px-2 py-0.5 text-[11px] font-semibold text-success-text">
                              <CheckCircle2
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                              Accepted answer
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[12px] text-secondary-text">
                          {answer.authorRole} • {answer.createdAt}
                        </p>
                      </div>
                    </div>

                    {isQuestionAuthor && (
                      <button
                        type="button"
                        onClick={() =>
                          onAcceptAnswer(
                            question.id,
                            answer.id,
                            answer.accepted,
                          )
                        }
                        disabled={accepting}
                        aria-pressed={answer.accepted}
                        aria-busy={accepting}
                        aria-label={
                          answer.accepted
                            ? `Unmark answer by ${answer.author} as accepted`
                            : `Accept answer by ${answer.author}`
                        }
                        className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold transition-colors disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING} ${
                          answer.accepted
                            ? 'border-success-border bg-light-surface text-success-text hover:bg-success-surface'
                            : 'border-border bg-light-surface text-[var(--dp-text)] hover:bg-light-surface-subtle'
                        }`}
                      >
                        {accepting ? (
                          <span
                            className="lh-spinner h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent"
                            aria-hidden="true"
                          />
                        ) : answer.accepted ? (
                          <MinusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {accepting
                          ? 'Updating...'
                          : answer.accepted
                            ? 'Unmark accepted'
                            : 'Accept answer'}
                      </button>
                    )}
                  </div>

                  <ProseText
                    text={answer.body}
                    className="mt-3.5 max-w-[74ch] text-[14.5px] leading-[1.7] text-[var(--dp-text)]"
                  />
                  {answer.code && (
                    <CodeBlock
                      code={answer.code}
                      label="Answer code snippet"
                      className="mt-4"
                    />
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <button
                      type="button"
                      onClick={() => onToggleAnswerVote(answer.id)}
                      disabled={answerVotePending}
                      aria-pressed={answer.upvotedByMe}
                      aria-busy={answerVotePending}
                      aria-label={getAnswerVoteActionLabel(
                        answer.upvotes,
                        answer.upvotedByMe,
                        answer.author,
                      )}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold tabular-nums transition-colors disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING} ${
                        answer.upvotedByMe
                          ? 'border-[var(--dp-accent-border)] bg-[var(--dp-accent-soft)] text-[var(--dp-accent)] hover:bg-[var(--dp-inset-bg)]'
                          : 'border-border bg-light-surface text-[var(--dp-text)] hover:bg-light-surface-subtle'
                      }`}
                    >
                      {answerVotePending ? (
                        <span
                          className="lh-spinner h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent"
                          aria-hidden="true"
                        />
                      ) : (
                        <ArrowUp
                          className="h-3.5 w-3.5"
                          strokeWidth={2.2}
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {answer.upvotes}{' '}
                        {answer.upvotes === 1 ? 'upvote' : 'upvotes'}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <AnswerForm
        key={question.id}
        questionId={question.id}
        onSubmit={onSubmitAnswer}
      />
    </div>
  );
}
