import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { workspaceApi } from '../api/workspace.api';
import { workspaceKeys } from '../queries/workspace.keys';
import type { TaskFilters } from '../types';

export function useWorkspace(projectId: string | null) {
  return useQuery({
    queryKey: workspaceKeys.overview(projectId ?? ''),
    queryFn: () => workspaceApi.get(projectId as string),
    enabled: Boolean(projectId),
    retry: false,
  });
}

export function useWorkspaceTeam(projectId: string | null) {
  return useQuery({
    queryKey: workspaceKeys.team(projectId ?? ''),
    queryFn: () => workspaceApi.getTeam(projectId as string),
    enabled: Boolean(projectId),
  });
}

export function useMemberDetails(
  projectId: string | null,
  memberId: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: workspaceKeys.memberDetails(
      projectId ?? '',
      memberId ?? '',
    ),
    queryFn: () =>
      workspaceApi.getMemberDetails(
        projectId as string,
        memberId as string,
      ),
    enabled: Boolean(projectId && memberId && enabled),
    retry: false,
  });
}

export function useMilestones(projectId: string | null) {
  return useQuery({
    queryKey: workspaceKeys.milestones(projectId ?? ''),
    queryFn: () => workspaceApi.listMilestones(projectId as string),
    enabled: Boolean(projectId),
  });
}

export function useWorkspaceTasks(
  projectId: string | null,
  filters: TaskFilters = {},
  pageSize = 50,
) {
  return useInfiniteQuery({
    queryKey: workspaceKeys.tasks(projectId ?? '', filters),
    queryFn: ({ pageParam }) =>
      workspaceApi.listTasks(projectId as string, {
        ...filters,
        page: pageParam,
        pageSize,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.hasNext ? lastPage.page + 1 : undefined,
    enabled: Boolean(projectId),
  });
}

export function useProjectTask(
  projectId: string | null,
  taskId: string | null,
) {
  return useQuery({
    queryKey: workspaceKeys.task(projectId ?? '', taskId ?? ''),
    queryFn: () =>
      workspaceApi.getTask(projectId as string, taskId as string),
    enabled: Boolean(projectId && taskId),
  });
}

export function useWorkspaceActivity(
  projectId: string | null,
  pageSize = 20,
) {
  return useInfiniteQuery({
    queryKey: workspaceKeys.activity(projectId ?? ''),
    queryFn: ({ pageParam }) =>
      workspaceApi.listActivity(projectId as string, pageParam, pageSize),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.hasNext ? lastPage.page + 1 : undefined,
    enabled: Boolean(projectId),
  });
}
