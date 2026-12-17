import { useEffect, useState } from 'react';
import { ProjectAvatar } from '@/features/projects/components/ProjectAvatar';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import type { ProjectMilestone, ProjectTask, ProjectTeam } from '../types';
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
} from '../types';
import type {
  CreateTaskInput,
  TaskPriority,
  TaskStatus,
  UpdateTaskInput,
} from '../types';
import { formatDateInput } from '../utils/format';

const inputClass =
  'w-full rounded-xl border border-border bg-light-surface px-3 py-2 font-body-sm text-primary-text placeholder:text-secondary-text focus:border-primary-text focus:outline-none';

interface TaskFormModalProps {
  mode: 'create' | 'edit';
  team: ProjectTeam | null;
  milestones: ProjectMilestone[];
  task?: ProjectTask;
  initialStatus?: TaskStatus;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (input: CreateTaskInput | UpdateTaskInput) => Promise<void>;
}

export function TaskFormModal({
  mode,
  team,
  milestones,
  task,
  initialStatus,
  isSubmitting,
  onClose,
  onSubmit,
}: TaskFormModalProps) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [status, setStatus] = useState<TaskStatus>(
    task?.status ?? initialStatus ?? 'todo',
  );
  const [priority, setPriority] = useState<TaskPriority>(
    task?.priority ?? 'medium',
  );
  const [assigneeId, setAssigneeId] = useState(task?.assignee?.id ?? '');
  const [dueDate, setDueDate] = useState(formatDateInput(task?.dueDate ?? null));
  const [milestoneId, setMilestoneId] = useState(task?.milestoneId ?? '');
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
      setError('Task titles need at least 3 characters.');
      return;
    }
    setError(null);
    try {
      await onSubmit({
        title: trimmed,
        description: description.trim() || null,
        status,
        priority,
        assigneeId: assigneeId || null,
        dueDate: dueDate || null,
        milestoneId: milestoneId || null,
      });
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Unable to save this task.',
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-form-title"
      onClick={onClose}
    >
      <form
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-border bg-light-surface p-6 flex flex-col gap-4 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="task-form-title" className="font-title-md text-primary-text">
              {mode === 'create' ? 'New task' : 'Edit task'}
            </h2>
            <p className="mt-0.5 font-body-sm text-secondary-text">
              Set the owner, priority, and deadline for this piece of work.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 shrink-0 rounded-full border border-border inline-flex items-center justify-center"
            aria-label="Close task form"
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
            maxLength={200}
            placeholder="e.g. Build the team dashboard"
            className={inputClass}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">Description</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={4}
            maxLength={5000}
            placeholder="Add context, acceptance criteria, or links."
            className={`${inputClass} resize-y`}
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-label-sm text-secondary-text">Status</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as TaskStatus)}
              className={inputClass}
            >
              {TASK_STATUSES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label-sm text-secondary-text">Priority</span>
            <select
              value={priority}
              onChange={(event) =>
                setPriority(event.target.value as TaskPriority)
              }
              className={inputClass}
            >
              {TASK_PRIORITIES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-label-sm text-secondary-text">Assignee</span>
            <select
              value={assigneeId}
              onChange={(event) => setAssigneeId(event.target.value)}
              className={inputClass}
            >
              <option value="">Unassigned</option>
              {team?.members.map((member) => (
                <option key={member.id} value={member.user.id}>
                  {member.user.fullName}
                  {member.isOwner ? ' (Owner)' : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label-sm text-secondary-text">Due date</span>
            <input
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              className={inputClass}
            />
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">Milestone</span>
          <select
            value={milestoneId}
            onChange={(event) => setMilestoneId(event.target.value)}
            className={inputClass}
          >
            <option value="">No milestone</option>
            {milestones.map((milestone) => (
              <option key={milestone.id} value={milestone.id}>
                {milestone.title}
              </option>
            ))}
          </select>
        </label>

        {task?.assignee && mode === 'edit' && (
          <div className="flex items-center gap-2 rounded-xl bg-light-surface-subtle px-3 py-2">
            <ProjectAvatar
              user={task.assignee}
              className="h-7 w-7 text-[10px]"
            />
            <p className="font-label-sm text-secondary-text">
              Currently assigned to{' '}
              <UserProfileLink
                userId={task.assignee.id}
                content={
                  <span className="font-medium text-primary-text transition-colors hover:text-primary-text/80">
                    {task.assignee.fullName}
                  </span>
                }
                className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
              />
            </p>
          </div>
        )}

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
                ? 'Create task'
                : 'Save changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
