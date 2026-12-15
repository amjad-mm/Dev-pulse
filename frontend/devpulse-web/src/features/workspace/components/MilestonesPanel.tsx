import type { MilestoneStatus, ProjectMilestone } from '../types';
import { MILESTONE_STATUSES } from '../types';
import { formatDate } from '../utils/format';
import { ProgressBar } from './ProgressBar';
import { MilestoneStatusPill } from './WorkspacePills';

interface MilestonesPanelProps {
  milestones: ProjectMilestone[];
  canManage: boolean;
  pendingMilestoneId: string | null;
  onCreate: () => void;
  onEdit: (milestone: ProjectMilestone) => void;
  onDelete: (milestone: ProjectMilestone) => void;
  onStatusChange: (milestone: ProjectMilestone, status: MilestoneStatus) => void;
}

export function MilestonesPanel({
  milestones,
  canManage,
  pendingMilestoneId,
  onCreate,
  onEdit,
  onDelete,
  onStatusChange,
}: MilestonesPanelProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-title-md text-primary-text">
            Milestones ({milestones.length})
          </h2>
          <p className="font-label-sm text-secondary-text">
            Checkpoints along the project timeline. Task progress is calculated
            automatically.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={onCreate}
            className="h-9 inline-flex items-center gap-1.5 rounded-full bg-dark-card px-4 font-body-sm text-white"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              flag
            </span>
            New milestone
          </button>
        )}
      </div>

      {milestones.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-light-surface p-10 text-center flex flex-col items-center gap-2">
          <span
            className="material-symbols-outlined text-[30px] text-secondary-text"
            aria-hidden="true"
          >
            flag
          </span>
          <p className="font-title-md text-primary-text">No milestones yet</p>
          <p className="max-w-md font-body-sm text-secondary-text">
            {canManage
              ? 'Create a milestone to give the team a clear target and track progress against it.'
              : 'The project owner has not created any milestones yet.'}
          </p>
          {canManage && (
            <button
              type="button"
              onClick={onCreate}
              className="mt-1 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white"
            >
              Create the first milestone
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {milestones.map((milestone) => {
            const pending = pendingMilestoneId === milestone.id;
            return (
              <article
                key={milestone.id}
                className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-title-md text-primary-text text-pretty">
                      {milestone.title}
                    </h3>
                    <p className="font-label-sm text-secondary-text">
                      Target {formatDate(milestone.targetDate)}
                      {milestone.isOverdue ? ' • Overdue' : ''}
                    </p>
                  </div>
                  <MilestoneStatusPill status={milestone.status} />
                </div>

                {milestone.description && (
                  <p className="font-body-sm text-secondary-text text-pretty">
                    {milestone.description}
                  </p>
                )}

                <ProgressBar
                  value={milestone.progressPercent}
                  label={`${milestone.completedTasks} of ${milestone.totalTasks} tasks complete`}
                  tone={milestone.status === 'completed' ? 'mint' : 'dark'}
                />

                {canManage && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
                    {milestone.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => onStatusChange(milestone, 'completed')}
                        disabled={pending}
                        className="font-label-sm rounded-full bg-mint px-3 py-1 text-on-mint disabled:opacity-60"
                      >
                        {pending ? 'Saving…' : 'Mark complete'}
                      </button>
                    )}
                    <select
                      value={milestone.status}
                      disabled={pending}
                      onChange={(event) =>
                        onStatusChange(
                          milestone,
                          event.target.value as MilestoneStatus,
                        )
                      }
                      aria-label={`Update status for ${milestone.title}`}
                      className="font-label-sm rounded-full border border-border bg-light-surface px-2.5 py-1 text-primary-text disabled:opacity-60"
                    >
                      {MILESTONE_STATUSES.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => onEdit(milestone)}
                      className="font-label-sm rounded-full border border-border px-3 py-1 text-primary-text hover:bg-light-surface-subtle"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(milestone)}
                      className="font-label-sm rounded-full border border-border px-3 py-1 text-secondary-text hover:text-error"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
