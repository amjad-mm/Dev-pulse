import { useState } from 'react';
import type { FormEvent } from 'react';
import type { CommunityTag, CreatePostInput } from '../types';
import { COMMUNITY_TAGS } from '../utils/format';

interface PostComposerProps {
  onClose: () => void;
  onCreate: (input: CreatePostInput) => Promise<void>;
  isSubmitting: boolean;
}

const TITLE_MIN = 3;
const TITLE_MAX = 200;
const BODY_MAX = 5000;
const CODE_MAX = 5000;

export function PostComposer({
  onClose,
  onCreate,
  isSubmitting,
}: PostComposerProps) {
  const [title, setTitle] = useState('');
  const [tag, setTag] = useState<CommunityTag>('Show & Tell');
  const [body, setBody] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setError(null);

    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    const trimmedCode = code.trim();

    if (trimmedTitle.length < TITLE_MIN) {
      setError('Add a headline with at least 3 characters.');
      return;
    }
    if (!trimmedBody) {
      setError('Write something before publishing your post.');
      return;
    }
    if (trimmedBody.length > BODY_MAX) {
      setError('Post body must be 5,000 characters or fewer.');
      return;
    }

    try {
      await onCreate({
        title: trimmedTitle,
        body: trimmedBody,
        tag,
        ...(trimmedCode ? { codeSnippet: trimmedCode } : {}),
      });
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Unable to publish your post. Please try again.',
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-post-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-light-surface border border-border p-6 flex flex-col gap-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 id="create-post-title" className="font-headline-md text-primary-text">
            Share Build Log or Demo
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full border border-border inline-flex items-center justify-center"
            aria-label="Close create post dialog"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">Headline</span>
          <input
            type="text"
            value={title}
            maxLength={TITLE_MAX}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="What did you build or learn?"
            className="w-full rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text focus:outline-none focus:ring-2 focus:ring-lavender"
          />
          <span className="self-end font-label-sm text-secondary-text tabular-nums">
            {title.length}/{TITLE_MAX}
          </span>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">Tag</span>
          <select
            value={tag}
            onChange={(event) => setTag(event.target.value as CommunityTag)}
            className="w-full rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text focus:outline-none focus:ring-2 focus:ring-lavender"
          >
            {COMMUNITY_TAGS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">Details</span>
          <textarea
            rows={4}
            value={body}
            maxLength={BODY_MAX}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Share context, what you learned, and what's next."
            className="w-full rounded-xl bg-light-surface-subtle border border-border p-3 font-body-sm text-primary-text focus:outline-none focus:ring-2 focus:ring-lavender"
          />
          <span className="self-end font-label-sm text-secondary-text tabular-nums">
            {body.length}/{BODY_MAX}
          </span>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">
            Code snippet <span className="font-normal">(optional)</span>
          </span>
          <textarea
            rows={3}
            value={code}
            maxLength={CODE_MAX}
            onChange={(event) => setCode(event.target.value)}
            placeholder="Paste a short snippet..."
            className="w-full rounded-xl bg-light-surface-subtle border border-border p-3 font-code text-xs text-primary-text focus:outline-none focus:ring-2 focus:ring-lavender"
          />
        </label>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 font-body-sm text-error">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="h-9 rounded-full border border-border px-4 font-body-sm text-primary-text disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="h-9 rounded-full bg-dark-card text-white px-5 font-body-sm disabled:opacity-60"
          >
            {isSubmitting ? 'Publishing…' : 'Publish Post'}
          </button>
        </div>
      </form>
    </div>
  );
}
