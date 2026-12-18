import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronDown, MessageSquarePlus, X } from 'lucide-react';
import { HoverNeonAIButton } from '@/components/ui/HoverNeonAIButton';
import { runTailorCV } from '@/shared/lib/ai-engine';
import { InlinePulseDots } from '@/shared/ui/LoadingState';
import {
  DIFFICULTY_FILTER_OPTIONS,
  STACK_OPTIONS,
  TOPIC_FILTER_OPTIONS,
} from '../config/learningHubTaxonomy';
import type {
  CreateLearningQuestionInput,
  LearningDifficulty,
  LearningHubMutationResult,
  LearningTopic,
} from '../types';
import { FOCUS_RING } from '../utils/focus';
import {
  CODE_TEXTAREA_BASE,
  ERROR_BANNER,
  ERROR_TEXT,
  FIELD_BASE,
  fieldBorderClass,
  SECONDARY_BUTTON,
  TEXTAREA_BASE,
} from '../utils/styles';

interface AskQuestionModalProps {
  onClose: () => void;
  onPublish: (
    input: CreateLearningQuestionInput,
  ) => Promise<LearningHubMutationResult<{ id: string }>>;
}

interface AskErrors {
  title?: string;
  body?: string;
}

export function AskQuestionModal({
  onClose,
  onPublish,
}: AskQuestionModalProps) {
  const [title, setTitle] = useState('');
  const [stack, setStack] = useState('React');
  const [topic, setTopic] = useState<LearningTopic>('architecture');
  const [difficulty, setDifficulty] =
    useState<LearningDifficulty>('Intermediate');
  const [body, setBody] = useState('');
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState<AskErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [polishError, setPolishError] = useState<string | null>(null);
  const [polishing, setPolishing] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const dialogRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const scrollContainer = document.querySelector('main');
    const previousOverflow =
      scrollContainer instanceof HTMLElement
        ? scrollContainer.style.overflow
        : '';
    if (scrollContainer instanceof HTMLElement) {
      scrollContainer.style.overflow = 'hidden';
    }
    titleRef.current?.focus();

    return () => {
      mountedRef.current = false;
      if (scrollContainer instanceof HTMLElement) {
        scrollContainer.style.overflow = previousOverflow;
      }
      if (previousFocus && document.contains(previousFocus)) {
        previousFocus.focus();
      }
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!publishing) {
          event.preventDefault();
          onClose();
        }
        return;
      }
      if (event.key !== 'Tab') return;
      const panel = dialogRef.current;
      if (!panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter(
        (element) =>
          element.getAttribute('aria-hidden') !== 'true' &&
          element.offsetParent !== null,
      );
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !panel.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !panel.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, publishing]);

  const validate = (): boolean => {
    const nextErrors: AskErrors = {};
    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    if (!trimmedTitle) {
      nextErrors.title = 'Enter a title for your question.';
    } else if (trimmedTitle.length < 5) {
      nextErrors.title = 'Question title must be at least 5 characters.';
    } else if (trimmedTitle.length > 220) {
      nextErrors.title = 'Question title must be 220 characters or fewer.';
    }
    if (!trimmedBody) {
      nextErrors.body =
        'Describe what you tried and what happened instead.';
    } else if (trimmedBody.length < 10) {
      nextErrors.body =
        'Question description must be at least 10 characters.';
    } else if (trimmedBody.length > 8000) {
      nextErrors.body =
        'Question description must be 8000 characters or fewer.';
    }
    setErrors(nextErrors);
    if (nextErrors.title) {
      titleRef.current?.focus();
      return false;
    }
    if (nextErrors.body) {
      bodyRef.current?.focus();
      return false;
    }
    return true;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (publishing) return;
    setFormError(null);
    if (!validate()) return;

    setPublishing(true);
    try {
      const result = await onPublish({
        title: title.trim(),
        body: body.trim(),
        difficulty,
        techStack: stack,
        topic,
        codeSnippet: code.trim() ? code : undefined,
      });
      if (!result.ok && mountedRef.current) {
        setFormError(result.message);
      }
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setFormError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Question could not be posted. Please try again.',
      );
    } finally {
      if (mountedRef.current) {
        setPublishing(false);
      }
    }
  };

  const canPolish = title.trim().length >= 15 || body.trim().length >= 15;

  const handlePolishDraft = async () => {
    if (polishing || publishing || !canPolish) return;
    setPolishing(true);
    setPolishError(null);
    setFormError(null);

    const rawTitle = title.trim();
    const rawBody = body.trim();
    const draftSource = [
      rawTitle ? `Title: ${rawTitle}` : '',
      rawBody ? `Description: ${rawBody}` : '',
      `Stack: ${stack}. Topic: ${topic}. Difficulty: ${difficulty}.`,
      code.trim() ? `Code snippet:\n${code.trim().slice(0, 600)}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const result = await runTailorCV(draftSource, {
        id: 'learning-hub-polish-draft',
        title: `Technical Question (${stack} / ${topic})`,
        company: 'DevPulse Learning Hub',
        location: difficulty,
        skills: [stack, topic],
        requirements: [
          'Tighten grammar and clarity for Problem',
          'Summarize What I tried',
          'State Expected result concisely',
        ],
        summary:
          'Polish a developer question draft into Problem, What I tried, and Expected result.',
      });

      if (!mountedRef.current) return;

      const polishedLines = result.bullets
        .map((item) => item.after.trim())
        .filter(Boolean);

      if (polishedLines.length === 0) {
        throw new Error('AI is busy right now. Please try again in a moment.');
      }

      const problem = polishedLines[0] || rawBody || rawTitle;
      const tried =
        polishedLines[1] ||
        `Tested this in ${stack} (${topic}) and reviewed the current behavior.`;
      const expected =
        polishedLines[2] ||
        `Expected ${stack} to handle this cleanly without the observed issue.`;

      const formattedBody = [
        `Problem:\n${problem}`,
        `What I tried:\n${tried}`,
        `Expected result:\n${expected}`,
      ].join('\n\n');

      if (!rawTitle && polishedLines[0]) {
        const derivedTitle = polishedLines[0].replace(/[.?!]+$/, '').slice(0, 120);
        setTitle(derivedTitle);
      }
      setBody(formattedBody);
      setErrors((prev) => ({ ...prev, body: undefined }));
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      const msg =
        err instanceof Error && err.message.trim() && !err.message.trim().startsWith('{')
          ? err.message.trim()
          : 'AI is busy right now. Please try again in a moment.';
      setPolishError(msg);
    } finally {
      if (mountedRef.current) {
        setPolishing(false);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[3px] sm:items-center sm:p-4"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !publishing) {
          onClose();
        }
      }}
    >
      <form
        ref={dialogRef}
        onSubmit={handleSubmit}
        noValidate
        role="dialog"
        aria-modal="true"
        aria-labelledby="ask-question-heading"
        aria-describedby="ask-question-description"
        aria-busy={publishing}
        className="lh-modal-panel dp-card flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[24px] sm:max-h-[min(780px,calc(100dvh-2rem))] sm:rounded-[24px]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border bg-[var(--dp-inset-bg)] px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-start gap-3">
            <span
              aria-hidden="true"
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--dp-obsidian)] text-[#f2743f]"
            >
              <MessageSquarePlus className="h-4.5 w-4.5" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <h2
                id="ask-question-heading"
                className="font-display text-[19px] font-bold tracking-[-0.015em] text-[var(--dp-text)]"
              >
                Ask a technical question
              </h2>
              <p
                id="ask-question-description"
                className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text"
              >
                Be specific about what you tried and what happened instead.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={publishing}
            aria-label="Close ask question dialog"
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-secondary-text transition-colors hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)] disabled:cursor-wait disabled:opacity-50 ${FOCUS_RING}`}
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
          <div>
            <label
              htmlFor="ask-question-title"
              className="text-[12.5px] font-semibold text-[var(--dp-text)]"
            >
              Title{' '}
              <span className="font-normal text-secondary-text">
                (required)
              </span>
            </label>
            <input
              ref={titleRef}
              id="ask-question-title"
              name="questionTitle"
              type="text"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (errors.title) {
                  setErrors((prev) => ({ ...prev, title: undefined }));
                }
                if (formError) setFormError(null);
              }}
              aria-invalid={errors.title ? true : undefined}
              aria-describedby={
                errors.title ? 'ask-question-title-error' : undefined
              }
              placeholder="e.g. Why does my React effect run twice in development?"
              className={`mt-1.5 h-10 ${FIELD_BASE} ${fieldBorderClass(
                Boolean(errors.title),
              )}`}
            />
            {errors.title && (
              <p
                id="ask-question-title-error"
                role="alert"
                className={`mt-1.5 text-[12px] ${ERROR_TEXT}`}
              >
                {errors.title}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="min-w-0">
              <label
                htmlFor="ask-question-stack"
                className="text-[12.5px] font-semibold text-[var(--dp-text)]"
              >
                Stack
              </label>
              <div className="relative mt-1.5">
                <select
                  id="ask-question-stack"
                  name="questionStack"
                  value={stack}
                  onChange={(event) => {
                    setStack(event.target.value);
                    if (formError) setFormError(null);
                  }}
                  className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                >
                  {STACK_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <div
                  aria-hidden="true"
                  className={`${FIELD_BASE} flex h-10 items-center justify-between gap-2 peer-focus:border-[var(--dp-accent)]`}
                >
                  <span className="min-w-0 truncate">
                    {STACK_OPTIONS.find((option) => option.value === stack)
                      ?.label ?? stack}
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-secondary-text" />
                </div>
              </div>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="ask-question-topic"
                className="text-[12.5px] font-semibold text-[var(--dp-text)]"
              >
                Topic
              </label>
              <div className="relative mt-1.5">
                <select
                  id="ask-question-topic"
                  name="questionTopic"
                  value={topic}
                  onChange={(event) => {
                    setTopic(event.target.value as LearningTopic);
                    if (formError) setFormError(null);
                  }}
                  className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                >
                  {TOPIC_FILTER_OPTIONS.filter(
                    (option) => option.value !== 'all',
                  ).map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <div
                  aria-hidden="true"
                  className={`${FIELD_BASE} flex h-10 items-center justify-between gap-2 peer-focus:border-[var(--dp-accent)]`}
                >
                  <span className="min-w-0 truncate">
                    {TOPIC_FILTER_OPTIONS.find(
                      (option) => option.value === topic,
                    )?.label ?? topic}
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-secondary-text" />
                </div>
              </div>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="ask-question-difficulty"
                className="text-[12.5px] font-semibold text-[var(--dp-text)]"
              >
                Difficulty
              </label>
              <div className="relative mt-1.5">
                <select
                  id="ask-question-difficulty"
                  name="questionDifficulty"
                  value={difficulty}
                  onChange={(event) => {
                    setDifficulty(event.target.value as LearningDifficulty);
                    if (formError) setFormError(null);
                  }}
                  className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                >
                  {DIFFICULTY_FILTER_OPTIONS.filter(
                    (option) => option.value !== 'all',
                  ).map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <div
                  aria-hidden="true"
                  className={`${FIELD_BASE} flex h-10 items-center justify-between gap-2 peer-focus:border-[var(--dp-accent)]`}
                >
                  <span className="min-w-0 truncate">
                    {DIFFICULTY_FILTER_OPTIONS.find(
                      (option) => option.value === difficulty,
                    )?.label ?? difficulty}
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-secondary-text" />
                </div>
              </div>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="ask-question-body"
                className="text-[12.5px] font-semibold text-[var(--dp-text)]"
              >
                Description{' '}
                <span className="font-normal text-secondary-text">
                  (required)
                </span>
              </label>
              <HoverNeonAIButton
                size="sm"
                disabled={!canPolish || polishing || publishing}
                onClick={() => void handlePolishDraft()}
                title={
                  canPolish
                    ? 'Tighten grammar and format into Problem, What I tried, and Expected result'
                    : 'Enter at least 15 characters in Title or Description to polish'
                }
              >
                {polishing ? (
                  <span className="inline-flex items-center gap-1.5">
                    <InlinePulseDots />
                    <span>Polishing…</span>
                  </span>
                ) : (
                  'Polish with AI'
                )}
              </HoverNeonAIButton>
            </div>
            {polishError && (
              <p role="alert" className={`mt-1.5 text-[12px] ${ERROR_TEXT}`}>
                {polishError}
              </p>
            )}
            <textarea
              ref={bodyRef}
              id="ask-question-body"
              name="questionBody"
              rows={4}
              value={body}
              onChange={(event) => {
                setBody(event.target.value);
                if (errors.body) {
                  setErrors((prev) => ({ ...prev, body: undefined }));
                }
                if (polishError) setPolishError(null);
                if (formError) setFormError(null);
              }}
              aria-invalid={errors.body ? true : undefined}
              aria-describedby={
                errors.body ? 'ask-question-body-error' : undefined
              }
              placeholder="What are you trying to do, what have you tried, and what happened instead?"
              className={`mt-1.5 min-h-[112px] ${TEXTAREA_BASE} ${fieldBorderClass(
                Boolean(errors.body),
              )}`}
            />
            {errors.body && (
              <p
                id="ask-question-body-error"
                role="alert"
                className={`mt-1.5 text-[12px] ${ERROR_TEXT}`}
              >
                {errors.body}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="ask-question-code"
              className="text-[12.5px] font-semibold text-[var(--dp-text)]"
            >
              Code snippet{' '}
              <span className="font-normal text-secondary-text">
                (optional)
              </span>
            </label>
            <textarea
              id="ask-question-code"
              name="questionCode"
              rows={3}
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
                if (formError) setFormError(null);
              }}
              spellCheck={false}
              placeholder="Paste the smallest snippet that shows the issue."
              className={`mt-1.5 min-h-[96px] ${CODE_TEXTAREA_BASE} border-border`}
            />
          </div>
        </div>

        <div className="border-t border-border bg-[var(--dp-inset-bg)] px-5 py-3.5 sm:px-6">
          {formError && (
            <p role="alert" className={`mb-2.5 ${ERROR_BANNER}`}>
              {formError}
            </p>
          )}
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={publishing}
              className={`${SECONDARY_BUTTON} rounded-full px-4`}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={publishing}
              aria-busy={publishing}
              className={`dp-btn-primary inline-flex h-10 items-center justify-center gap-2 px-5 text-[13px] font-semibold disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
            >
              {publishing && <InlinePulseDots className="h-4 w-4" />}
              {publishing ? 'Publishing...' : 'Publish question'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
