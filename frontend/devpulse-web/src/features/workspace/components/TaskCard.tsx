import { ProjectAvatar } from '@/features/projects/components/ProjectAvatar';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import type { ProjectTask, TaskStatus } from '../types';
import { TASK_STATUSES } from '../types';
import { formatDate } from '../utils/format';
import { formatRelativeTime } from '@/features/projects/utils/format';
import { TaskPriorityPill } from './WorkspacePills';

interface TaskCardProps {
  task: ProjectTask;
  onEdit: (task: ProjectTask) => void;
  onDelete: (task: ProjectTask) => void;
  onStatusChange: (task: ProjectTask, status: TaskStatus) => void;
  statusPending: boolean;
}

export function TaskCard({
  task,
  onEdit,
  onDelete,
  onStatusChange,
  statusPending,
}: TaskCardProps) {
  return (
    <article className="rounded-xl border border-border bg-light-surface p-3 flex flex-col gap-2.5 shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <h4 className="font-title-md text-primary-text text-pretty">
          {task.title}
        </h4>
        <TaskPriorityPill priority={task.priority} />
      </div>

      {task.description && (
        <p className="font-body-sm text-secondary-text line-clamp-2">
          {task.description}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {task.milestoneTitle && (
          <span className="font-label-sm inline-flex items-center gap-1 rounded-full bg-lavender/60 px-2 py-0.5 text-on-lavender">
            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
              flag
            </span>
            {task.milestoneTitle}
          </span>
        )}
        {task.dueDate && (
          <span
            className={`font-label-sm inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
              task.isOverdue
                ? 'bg-pink text-on-pink'
                : 'bg-light-surface-subtle text-secondary-text'
            }`}
          >
            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
              schedule
            </span>
            {task.isOverdue ? 'Overdue · ' : ''}
            {formatDate(task.dueDate)}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {task.assignee ? (
            <>
              <ProjectAvatar
                user={task.assignee}
                className="h-6 w-6 text-[9px]"
              />
              <span className="font-label-sm text-secondary-text truncate">
                <UserProfileLink
                  userId={task.assignee.id}
                  content={
                    <span className="transition-colors hover:text-primary-text">
                      {task.assignee.fullName}
                    </span>
                  }
                  className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                />
              </span>
            </>
          ) : (
            <span className="font-label-sm text-secondary-text">Unassigned</span>
          )}
        </div>
        <span className="font-label-sm text-secondary-text shrink-0">
          {formatRelativeTime(task.createdAt)}
        </span>
      </div>

      {(task.canUpdateStatus || task.canEdit || task.canDelete) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {task.canUpdateStatus && (
            <select
              value={task.status}
              disabled={statusPending}
              onChange={(event) =>
                onStatusChange(task, event.target.value as TaskStatus)
              }
              aria-label={`Update status for ${task.title}`}
              className="font-label-sm rounded-full border border-border bg-light-surface px-2.5 py-1 text-primary-text disabled:opacity-60"
            >
              {TASK_STATUSES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
          {task.canEdit && (
            <button
              type="button"
              onClick={() => onEdit(task)}
              className="font-label-sm inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-primary-text hover:bg-light-surface-subtle"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                edit
              </span>
              Edit
            </button>
          )}
          {task.canDelete && (
            <button
              type="button"
              onClick={() => onDelete(task)}
              className="font-label-sm inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-secondary-text hover:text-error"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                delete
              </span>
              Delete
            </button>
          )}
        </div>
      )}
    </article>
  );
}
