import { useState } from 'react';
import type { FormEvent } from 'react';
import { ApiClientError } from '@/services/api-client';
import type { CreateJoinRequestInput, ProjectDetail } from '../types';

interface JoinProjectModalProps {
  project: ProjectDetail;
  onClose: () => void;
  onSubmit: (input: CreateJoinRequestInput) => Promise<void>;
  isSubmitting: boolean;
}

const MAX_INTRODUCTION = 1000;
const MIN_INTRODUCTION = 20;

function describeError(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

export function JoinProjectModal({
  project,
  onClose,
  onSubmit,
  isSubmitting,
}: JoinProjectModalProps) {
  const [introduction, setIntroduction] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmed = introduction.trim();
    if (trimmed.length > 0 && trimmed.length < MIN_INTRODUCTION) {
      setError(
        `Add at least ${MIN_INTRODUCTION} characters so the owner can review your request.`,
      );
      return;
    }
    if (trimmed.length > MAX_INTRODUCTION) {
      setError(`Introductions must be ${MAX_INTRODUCTION} characters or fewer.`);
      return;
    }

    setError(null);
    try {
      await onSubmit({ introduction: trimmed || undefined });
    } catch (submitError) {
      setError(
        describeError(
          submitError,
          'Unable to send your join request. Please try again.',
        ),
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-dark-card/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="join-project-title"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-border bg-light-surface p-6 flex flex-col gap-4 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="join-project-title" className="font-headline-md text-primary-text">
              Request to join
            </h2>
            <p className="font-body-sm text-secondary-text">{project.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 shrink-0 rounded-full border border-border inline-flex items-center justify-center"
            aria-label="Close join request form"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="rounded-xl bg-light-surface-subtle px-3 py-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <p className="font-label-sm text-secondary-text">
            Open slots:{' '}
            <span className="text-primary-text tabular-nums">
              {project.availablePositions}
            </span>
          </p>
          <p className="font-label-sm text-secondary-text">
            Team:{' '}
            <span className="text-primary-text tabular-nums">
              {project.memberCount} / {project.desiredTeamSize}
            </span>
          </p>
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">
            Introduction (optional)
          </span>
          <textarea
            rows={5}
            value={introduction}
            maxLength={MAX_INTRODUCTION}
            onChange={(event) => setIntroduction(event.target.value)}
            placeholder="Share your relevant skills, what you want to contribute, and your weekly availability."
            className="w-full rounded-xl border border-border bg-light-surface-subtle p-3 font-body-sm text-primary-text focus:outline-none focus:ring-2 focus:ring-lavender"
          />
          <span className="self-end font-label-sm text-secondary-text tabular-nums">
            {introduction.length}/{MAX_INTRODUCTION}
          </span>
        </label>

        <p className="font-label-sm text-secondary-text">
          The project owner reviews every request. Your request will stay pending
          until they accept or reject it.
        </p>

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
            {isSubmitting ? 'Sending request…' : 'Send request'}
          </button>
        </div>
      </form>
    </div>
  );
}
