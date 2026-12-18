import type { TaskFilters } from '../types';

export const workspaceKeys = {
  all: ['workspace'] as const,
  project: (projectId: string) =>
    [...workspaceKeys.all, projectId] as const,
  overview: (projectId: string) =>
    [...workspaceKeys.project(projectId), 'overview'] as const,
  stats: (projectId: string) =>
    [...workspaceKeys.project(projectId), 'stats'] as const,
  team: (projectId: string) =>
    [...workspaceKeys.project(projectId), 'team'] as const,
  memberDetails: (projectId: string, memberId: string) =>
    [
      ...workspaceKeys.project(projectId),
      'member-details',
      memberId,
    ] as const,
  milestones: (projectId: string) =>
    [...workspaceKeys.project(projectId), 'milestones'] as const,
  activity: (projectId: string) =>
    [...workspaceKeys.project(projectId), 'activity'] as const,
  tasks: (projectId: string, filters: TaskFilters) =>
    [...workspaceKeys.project(projectId), 'tasks', filters] as const,
  task: (projectId: string, taskId: string) =>
    [...workspaceKeys.project(projectId), 'task', taskId] as const,
};
