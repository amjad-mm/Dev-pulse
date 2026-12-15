import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { projectsApi } from '../api/projects.api';
import { projectKeys } from '../queries/project.keys';
import type {
  JoinRequestStatus,
  ProjectFilters,
  ProjectStatus,
} from '../types';

export function useProjects(filters: ProjectFilters = {}, pageSize = 9) {
  return useInfiniteQuery({
    queryKey: projectKeys.list(filters, pageSize),
    queryFn: ({ pageParam }) =>
      projectsApi.list({ ...filters, page: pageParam, pageSize }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.hasNext ? lastPage.page + 1 : undefined,
  });
}

export function useProject(projectId: string | null) {
  return useQuery({
    queryKey: projectKeys.detail(projectId ?? ''),
    queryFn: () => projectsApi.get(projectId as string),
    enabled: Boolean(projectId),
  });
}

export function useOwnedProjects(
  status?: ProjectStatus,
  pageSize = 9,
) {
  return useInfiniteQuery({
    queryKey: projectKeys.owned(status, pageSize),
    queryFn: ({ pageParam }) =>
      projectsApi.listOwned(pageParam, pageSize, status),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.hasNext ? lastPage.page + 1 : undefined,
  });
}

export function useJoinedProjects(pageSize = 9) {
  return useInfiniteQuery({
    queryKey: projectKeys.joined(pageSize),
    queryFn: ({ pageParam }) => projectsApi.listJoined(pageParam, pageSize),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.hasNext ? lastPage.page + 1 : undefined,
  });
}

export function useMyJoinRequests(
  status?: JoinRequestStatus,
  pageSize = 10,
) {
  return useInfiniteQuery({
    queryKey: projectKeys.myJoinRequests(status),
    queryFn: ({ pageParam }) =>
      projectsApi.listMyJoinRequests({
        page: pageParam,
        pageSize,
        ...(status ? { status } : {}),
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.hasNext ? lastPage.page + 1 : undefined,
  });
}

export function useProjectJoinRequests(
  projectId: string | null,
  status?: JoinRequestStatus,
  pageSize = 10,
) {
  return useInfiniteQuery({
    queryKey: projectKeys.joinRequests(projectId ?? '', status),
    queryFn: ({ pageParam }) =>
      projectsApi.listProjectJoinRequests(projectId as string, {
        page: pageParam,
        pageSize,
        ...(status ? { status } : {}),
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.hasNext ? lastPage.page + 1 : undefined,
    enabled: Boolean(projectId),
  });
}
