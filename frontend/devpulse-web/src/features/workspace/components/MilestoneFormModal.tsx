import { useEffect, useState } from 'react';
import type {
  CreateMilestoneInput,
  MilestoneStatus,
  ProjectMilestone,
  UpdateMilestoneInput,
} from '../types';
import { MILESTONE_STATUSES } from '../types';
import { formatDateInput } from '../utils/format';

const inputClass =
  'w-full rounded-xl border border-border bg-light-surface px-3 py-2 font-body-sm text-primary-text placeholder:text-secondary-text focus:border-primary-text focus:outline-none';

interface MilestoneFormModalProps {
  mode: 'create' | 'edit';
  milestone?: ProjectMilestone;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (
    input: CreateMilestoneInput | UpdateMilestoneInput,
  ) => Promise<void>;
}

function defaultTargetDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 14);
  return date.toISOString().slice(0, 10);
}

export function MilestoneFormModal({
  mode,
  milestone,
  isSubmitting,
  onClose,
  onSubmit,
}: MilestoneFormModalProps) {
  const [title, setTitle] = useState(milestone?.title ?? '');
  const [description, setDescription] = useState(milestone?.description ?? '');
  const [targetDate, setTargetDate] = useState(
    formatDateInput(milestone?.targetDate ?? null) || defaultTargetDate(),
  );
  const [status, setStatus] = useState<MilestoneStatus>(
    milestone?.status ?? 'upcoming',
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (trimmed.length < 3) {
      setError('Milestone titles need at least 3 characters.');
      return;
    }
    if (!targetDate) {
      setError('Choose a target date for this milestone.');
      return;
    }
    setError(null);
    try {
      await onSubmit({
        title: trimmed,
        description: description.trim() || null,
        targetDate,
        status,
      });
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Unable to save this milestone.',
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="milestone-form-title"
      onClick={onClose}
    >
      <form
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-border bg-light-surface p-6 flex flex-col gap-4 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="milestone-form-title"
              className="font-title-md text-primary-text"
            >
              {mode === 'create' ? 'New milestone' : 'Edit milestone'}
            </h2>
            <p className="mt-0.5 font-body-sm text-secondary-text">
              Give the team a clear checkpoint and target date.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 shrink-0 rounded-full border border-border inline-flex items-center justify-center"
            aria-label="Close milestone form"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">Title</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={160}
            placeholder="e.g. Alpha release"
            className={inputClass}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">Description</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
            maxLength={5000}
            placeholder="What should be true when this milestone is complete?"
            className={`${inputClass} resize-y`}
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-label-sm text-secondary-text">
              Target date
            </span>
            <input
              type="date"
              value={targetDate}
              onChange={(event) => setTargetDate(event.target.value)}
              className={inputClass}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label-sm text-secondary-text">Status</span>
            <select
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as MilestoneStatus)
              }
              className={inputClass}
            >
              {MILESTONE_STATUSES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error && (
          <p className="rounded-xl bg-red-50 px-3 py-2 font-body-sm text-error">
            {error}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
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
            className="h-9 rounded-full bg-dark-card px-5 font-body-sm text-white disabled:opacity-60"
          >
            {isSubmitting
              ? 'Saving…'
              : mode === 'create'
                ? 'Create milestone'
                : 'Save changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
