import { apiClient } from '@/services/api-client';
import type {
  CreateJoinRequestInput,
  CreateProjectInput,
  JoinRequest,
  JoinRequestListParams,
  JoinRequestPage,
  JoinRequestStatus,
  ProjectDetail,
  ProjectListParams,
  ProjectPage,
  ProjectStatus,
  UpdateProjectInput,
} from '../types';

function buildProjectQuery(params: ProjectListParams): string {
  const search = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
  });
  if (params.search) search.set('search', params.search);
  if (params.category) search.set('category', params.category);
  if (params.technology) search.set('technology', params.technology);
  if (params.skill) search.set('skill', params.skill);
  if (params.status) search.set('status', params.status);
  return search.toString();
}

function buildJoinRequestQuery(params: JoinRequestListParams): string {
  const search = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
  });
  if (params.status) search.set('status', params.status);
  return search.toString();
}

export const projectsApi = {
  list: (params: ProjectListParams) =>
    apiClient.get<ProjectPage>(`/projects?${buildProjectQuery(params)}`),

  get: (projectId: string) =>
    apiClient.get<ProjectDetail>(`/projects/${projectId}`),

  create: (input: CreateProjectInput) =>
    apiClient.post<ProjectDetail>('/projects', input),

  update: (projectId: string, input: UpdateProjectInput) =>
    apiClient.patch<ProjectDetail>(`/projects/${projectId}`, input),

  remove: (projectId: string) =>
    apiClient.delete<void>(`/projects/${projectId}`),

  listOwned: (page: number, pageSize: number, status?: ProjectStatus) => {
    const search = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
    });
    if (status) search.set('status', status);
    return apiClient.get<ProjectPage>(`/projects/me/owned?${search.toString()}`);
  },

  listJoined: (page: number, pageSize: number) =>
    apiClient.get<ProjectPage>(
      `/projects/me/joined?${new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      }).toString()}`,
    ),

  listMyJoinRequests: (params: JoinRequestListParams) =>
    apiClient.get<JoinRequestPage>(
      `/projects/me/join-requests?${buildJoinRequestQuery(params)}`,
    ),

  listProjectJoinRequests: (
    projectId: string,
    params: JoinRequestListParams,
  ) =>
    apiClient.get<JoinRequestPage>(
      `/projects/${projectId}/join-requests?${buildJoinRequestQuery(params)}`,
    ),

  createJoinRequest: (projectId: string, input: CreateJoinRequestInput) =>
    apiClient.post<JoinRequest>(
      `/projects/${projectId}/join-requests`,
      input,
    ),

  reviewJoinRequest: (
    projectId: string,
    requestId: string,
    status: 'accepted' | 'rejected',
  ) =>
    apiClient.patch<JoinRequest>(
      `/projects/${projectId}/join-requests/${requestId}`,
      { status },
    ),

  cancelJoinRequest: (projectId: string, requestId: string) =>
    apiClient.delete<void>(
      `/projects/${projectId}/join-requests/${requestId}`,
    ),
};

export type JoinRequestFilter = JoinRequestStatus | undefined;
