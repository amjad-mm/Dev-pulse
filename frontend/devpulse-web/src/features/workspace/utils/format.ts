import type {
  MilestoneStatus,
  TaskPriority,
  TaskStatus,
} from '../types';

const TASK_STATUS_STYLES: Record<TaskStatus, string> = {
  todo: 'bg-light-surface-subtle text-secondary-text border border-border',
  in_progress: 'bg-soft-blue text-on-soft-blue',
  in_review: 'bg-yellow text-on-yellow',
  completed: 'bg-mint text-on-mint',
};

const TASK_PRIORITY_STYLES: Record<TaskPriority, string> = {
  low: 'bg-light-surface-subtle text-secondary-text border border-border',
  medium: 'bg-soft-blue text-on-soft-blue',
  high: 'bg-yellow text-on-yellow',
  urgent: 'bg-pink text-on-pink',
};

const MILESTONE_STATUS_STYLES: Record<MilestoneStatus, string> = {
  upcoming: 'bg-light-surface-subtle text-secondary-text border border-border',
  in_progress: 'bg-soft-blue text-on-soft-blue',
  completed: 'bg-mint text-on-mint',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  in_review: 'In Review',
  completed: 'Completed',
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

export const MILESTONE_STATUS_LABELS: Record<MilestoneStatus, string> = {
  upcoming: 'Upcoming',
  in_progress: 'In Progress',
  completed: 'Completed',
};

export function taskStatusClass(status: TaskStatus): string {
  return TASK_STATUS_STYLES[status];
}

export function taskPriorityClass(priority: TaskPriority): string {
  return TASK_PRIORITY_STYLES[priority];
}

export function milestoneStatusClass(status: MilestoneStatus): string {
  return MILESTONE_STATUS_STYLES[status];
}

export function formatDate(value: string | null): string {
  if (!value) return 'No deadline';
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateInput(value: string | null): string {
  if (!value) return '';
  return value.slice(0, 10);
}

export function formatMemberDetailValue(
  value: string | null | undefined,
): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length > 0 ? trimmed : 'Not provided';
}

export function activityIcon(action: string): string {
  if (action.startsWith('task.created')) return 'add_task';
  if (action.startsWith('task.status_changed')) return 'swap_horiz';
  if (action.startsWith('task.assigned')) return 'person_add';
  if (action.startsWith('task.unassigned')) return 'person_remove';
  if (action.startsWith('task.deleted')) return 'delete';
  if (action.startsWith('task.')) return 'edit_note';
  if (action === 'milestone.created') return 'flag';
  if (action === 'milestone.completed') return 'task_alt';
  if (action.startsWith('milestone.')) return 'edit';
  if (action === 'member.joined') return 'group_add';
  if (action === 'member.left') return 'logout';
  if (action === 'member.removed') return 'person_remove';
  if (action === 'member.ownership_transferred') return 'swap_horiz';
  return 'history';
}

export function activityTone(action: string): string {
  if (action === 'milestone.completed' || action === 'task.status_changed') {
    return 'bg-mint text-on-mint';
  }
  if (action === 'task.deleted' || action === 'member.removed') {
    return 'bg-pink text-on-pink';
  }
  if (action === 'member.joined' || action === 'member.ownership_transferred') {
    return 'bg-lavender text-on-lavender';
  }
  return 'bg-soft-blue text-on-soft-blue';
}
