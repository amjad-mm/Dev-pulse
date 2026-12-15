import { apiClient } from '@/services/api-client';
import type {
  ActivityPage,
  CreateMilestoneInput,
  CreateTaskInput,
  ProjectMilestone,
  ProjectStats,
  ProjectTask,
  ProjectTeam,
  ProjectWorkspace,
  TaskListParams,
  TaskPage,
  UpdateMilestoneInput,
  UpdateTaskInput,
} from '../types';

function buildTaskQuery(params: TaskListParams): string {
  const search = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
  });
  if (params.status) search.set('status', params.status);
  if (params.priority) search.set('priority', params.priority);
  if (params.assigneeId) search.set('assigneeId', params.assigneeId);
  if (params.search) search.set('search', params.search);
  if (params.overdue !== undefined) search.set('overdue', String(params.overdue));
  if (params.dueBefore) search.set('dueBefore', params.dueBefore);
  if (params.dueAfter) search.set('dueAfter', params.dueAfter);
  return search.toString();
}

export const workspaceApi = {
  get: (projectId: string) =>
    apiClient.get<ProjectWorkspace>(`/projects/${projectId}/workspace`),

  getOverview: (projectId: string) =>
    apiClient.get<ProjectWorkspace>(`/projects/${projectId}/overview`),

  getStats: (projectId: string) =>
    apiClient.get<ProjectStats>(`/projects/${projectId}/stats`),

  getTeam: (projectId: string) =>
    apiClient.get<ProjectTeam>(`/projects/${projectId}/members`),

  removeMember: (projectId: string, memberId: string) =>
    apiClient.delete<ProjectTeam>(
      `/projects/${projectId}/members/${memberId}`,
    ),

  leave: (projectId: string) =>
    apiClient.post<void>(`/projects/${projectId}/leave`),

  transferOwnership: (projectId: string, memberId: string) =>
    apiClient.post<ProjectTeam>(
      `/projects/${projectId}/transfer-ownership`,
      { memberId },
    ),

  listTasks: (projectId: string, params: TaskListParams) =>
    apiClient.get<TaskPage>(
      `/projects/${projectId}/tasks?${buildTaskQuery(params)}`,
    ),

  getTask: (projectId: string, taskId: string) =>
    apiClient.get<ProjectTask>(`/projects/${projectId}/tasks/${taskId}`),

  createTask: (projectId: string, input: CreateTaskInput) =>
    apiClient.post<ProjectTask>(`/projects/${projectId}/tasks`, input),

  updateTask: (
    projectId: string,
    taskId: string,
    input: UpdateTaskInput,
  ) =>
    apiClient.patch<ProjectTask>(
      `/projects/${projectId}/tasks/${taskId}`,
      input,
    ),

  deleteTask: (projectId: string, taskId: string) =>
    apiClient.delete<void>(`/projects/${projectId}/tasks/${taskId}`),

  listMilestones: (projectId: string) =>
    apiClient.get<ProjectMilestone[]>(
      `/projects/${projectId}/milestones`,
    ),

  createMilestone: (projectId: string, input: CreateMilestoneInput) =>
    apiClient.post<ProjectMilestone>(
      `/projects/${projectId}/milestones`,
      input,
    ),

  updateMilestone: (
    projectId: string,
    milestoneId: string,
    input: UpdateMilestoneInput,
  ) =>
    apiClient.patch<ProjectMilestone>(
      `/projects/${projectId}/milestones/${milestoneId}`,
      input,
    ),

  deleteMilestone: (projectId: string, milestoneId: string) =>
    apiClient.delete<void>(
      `/projects/${projectId}/milestones/${milestoneId}`,
    ),

  listActivity: (projectId: string, page: number, pageSize: number) =>
    apiClient.get<ActivityPage>(
      `/projects/${projectId}/activity?${new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      }).toString()}`,
    ),
};
