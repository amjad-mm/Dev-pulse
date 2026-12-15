import type {
  MilestoneStatus,
  TaskPriority,
  TaskStatus,
} from '../types';
import {
  MILESTONE_STATUS_LABELS,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  milestoneStatusClass,
  taskPriorityClass,
  taskStatusClass,
} from '../utils/format';

export function TaskStatusPill({ status }: { status: TaskStatus }) {
  return (
    <span
      className={`font-label-sm inline-flex items-center rounded-full px-2.5 py-0.5 ${taskStatusClass(status)}`}
    >
      {TASK_STATUS_LABELS[status]}
    </span>
  );
}

export function TaskPriorityPill({ priority }: { priority: TaskPriority }) {
  return (
    <span
      className={`font-label-sm inline-flex items-center rounded-full px-2.5 py-0.5 ${taskPriorityClass(priority)}`}
    >
      {TASK_PRIORITY_LABELS[priority]}
    </span>
  );
}

export function MilestoneStatusPill({
  status,
}: {
  status: MilestoneStatus;
}) {
  return (
    <span
      className={`font-label-sm inline-flex items-center rounded-full px-2.5 py-0.5 ${milestoneStatusClass(status)}`}
    >
      {MILESTONE_STATUS_LABELS[status]}
    </span>
  );
}
