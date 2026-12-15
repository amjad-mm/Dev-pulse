import type {
  JoinRequestStatus,
  ProjectFilters,
  ProjectStatus,
} from '../types';

export const projectKeys = {
  all: ['projects'] as const,
  lists: () => [...projectKeys.all, 'list'] as const,
  list: (filters: ProjectFilters, pageSize: number) =>
    [...projectKeys.lists(), filters, pageSize] as const,
  owned: (status: ProjectStatus | undefined, pageSize: number) =>
    [...projectKeys.all, 'owned', status ?? 'all', pageSize] as const,
  joined: (pageSize: number) =>
    [...projectKeys.all, 'joined', pageSize] as const,
  detail: (projectId: string) =>
    [...projectKeys.all, 'detail', projectId] as const,
  joinRequests: (projectId: string, status: JoinRequestStatus | undefined) =>
    [...projectKeys.all, 'join-requests', projectId, status ?? 'all'] as const,
  myJoinRequests: (status: JoinRequestStatus | undefined) =>
    [...projectKeys.all, 'my-join-requests', status ?? 'all'] as const,
};
