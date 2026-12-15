import type { ProjectTask, TaskStatus } from '../types';
import { TASK_STATUSES } from '../types';
import { TASK_STATUS_LABELS, taskStatusClass } from '../utils/format';
import { TaskCard } from './TaskCard';

interface TaskBoardProps {
  tasks: ProjectTask[];
  pendingTaskId: string | null;
  onEdit: (task: ProjectTask) => void;
  onDelete: (task: ProjectTask) => void;
  onStatusChange: (task: ProjectTask, status: TaskStatus) => void;
  onCreate?: () => void;
  canCreate: boolean;
  hasFilters: boolean;
}

export function TaskBoard({
  tasks,
  pendingTaskId,
  onEdit,
  onDelete,
  onStatusChange,
  onCreate,
  canCreate,
  hasFilters,
}: TaskBoardProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 items-start">
      {TASK_STATUSES.map((column) => {
        const columnTasks = tasks.filter((task) => task.status === column.value);
        return (
          <section
            key={column.value}
            className="rounded-2xl border border-border bg-light-surface-subtle/60 p-2.5 flex flex-col gap-2.5 min-h-40"
          >
            <header className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-1.5">
                <span
                  className={`font-label-sm rounded-full px-2 py-0.5 ${taskStatusClass(column.value)}`}
                >
                  {TASK_STATUS_LABELS[column.value]}
                </span>
                <span className="font-label-sm text-secondary-text tabular-nums">
                  {columnTasks.length}
                </span>
              </div>
              {canCreate && onCreate && (
                <button
                  type="button"
                  onClick={onCreate}
                  aria-label={`Add task to ${column.label}`}
                  className="h-6 w-6 inline-flex items-center justify-center rounded-full text-secondary-text hover:bg-light-surface hover:text-primary-text"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    add
                  </span>
                </button>
              )}
            </header>

            {columnTasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-3 py-6 text-center">
                <p className="font-label-sm text-secondary-text">
                  {hasFilters ? 'No matching tasks' : 'Nothing here yet'}
                </p>
              </div>
            ) : (
              columnTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onStatusChange={onStatusChange}
                  statusPending={pendingTaskId === task.id}
                />
              ))
            )}
          </section>
        );
      })}
    </div>
  );
}
