import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { LearningHubMutationResult } from '../types';
import { FOCUS_RING } from '../utils/focus';
import {
  CODE_TEXTAREA_BASE,
  ERROR_BANNER,
  ERROR_TEXT,
  fieldBorderClass,
  TEXTAREA_BASE,
} from '../utils/styles';

interface AnswerFormProps {
  questionId: string;
  onSubmit: (
    questionId: string,
    body: string,
    codeSnippet: string,
  ) => Promise<LearningHubMutationResult<{ id: string }>>;
}

export function AnswerForm({ questionId, onSubmit }: AnswerFormProps) {
  const [body, setBody] = useState('');
  const [code, setCode] = useState('');
  const [bodyError, setBodyError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    setFormError(null);
    const trimmedBody = body.trim();
    if (!trimmedBody) {
      setBodyError('Write your answer before posting.');
      bodyRef.current?.focus();
      return;
    }
    if (trimmedBody.length < 5) {
      setBodyError('Answer must be at least 5 characters.');
      bodyRef.current?.focus();
      return;
    }
    if (trimmedBody.length > 8000) {
      setBodyError('Answer must be 8000 characters or fewer.');
      bodyRef.current?.focus();
      return;
    }
    setBodyError(null);
    setSubmitting(true);

    try {
      const result = await onSubmit(
        questionId,
        body.trim(),
        code.trim() ? code : '',
      );
      if (!mountedRef.current) return;
      if (!result.ok) {
        // Keep both fields untouched so the draft survives a failed post.
        setFormError(result.message);
        return;
      }
      setBody('');
      setCode('');
      setBodyError(null);
      setFormError(null);
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setFormError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Answer could not be posted. Please try again.',
      );
    } finally {
      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  return (
    <form
      id="learning-hub-answer-form"
      onSubmit={handleSubmit}
      noValidate
      aria-busy={submitting}
      className="rounded-[18px] border border-[#e6e7f1] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(17,18,22,0.05)] sm:p-6"
    >
      <h3 className="font-display text-[16px] font-semibold tracking-[-0.01em] text-primary-text">
        Your answer
      </h3>
      <p className="mt-1 text-[13px] leading-relaxed text-secondary-text">
        Explain the root cause and a practical fix. Keep code samples short and
        focused.
      </p>

      <div className="mt-4 space-y-4">
        <div>
          <label
            htmlFor="learning-answer-body"
            className="text-[12.5px] font-medium text-primary-text"
          >
            Answer{' '}
            <span className="font-normal text-secondary-text">
              (required)
            </span>
          </label>
          <textarea
            ref={bodyRef}
            id="learning-answer-body"
            name="answerBody"
            rows={5}
            value={body}
            onChange={(event) => {
              setBody(event.target.value);
              if (bodyError) setBodyError(null);
              if (formError) setFormError(null);
            }}
            aria-invalid={bodyError ? true : undefined}
            aria-describedby={
              bodyError ? 'learning-answer-body-error' : undefined
            }
            placeholder="Walk through the cause and the fix, and mention anything to watch out for."
            className={`mt-1.5 min-h-[124px] ${TEXTAREA_BASE} ${fieldBorderClass(
              Boolean(bodyError),
            )}`}
          />
          {bodyError && (
            <p
              id="learning-answer-body-error"
              role="alert"
              className={`mt-1.5 text-[12px] ${ERROR_TEXT}`}
            >
              {bodyError}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="learning-answer-code"
            className="text-[12.5px] font-medium text-primary-text"
          >
            Code snippet{' '}
            <span className="font-normal text-secondary-text">
              (optional)
            </span>
          </label>
          <textarea
            id="learning-answer-code"
            name="answerCode"
            rows={4}
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
              if (formError) setFormError(null);
            }}
            spellCheck={false}
            placeholder="Optional: a short before/after snippet."
            className={`mt-1.5 min-h-[96px] ${CODE_TEXTAREA_BASE} border-border`}
          />
        </div>

        {formError && (
          <p role="alert" className={ERROR_BANNER}>
            {formError}
          </p>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p className="text-[12px] text-secondary-text">
          Your draft stays here if posting fails.
        </p>
        <button
          type="submit"
          disabled={submitting}
          aria-busy={submitting}
          className={`inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#111216] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#24262c] disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
        >
          {submitting && (
            <span
              className="lh-spinner h-3.5 w-3.5 rounded-full border-2 border-white/30 border-t-white"
              aria-hidden="true"
            />
          )}
          {submitting ? 'Posting answer...' : 'Post answer'}
        </button>
      </div>
    </form>
  );
}
