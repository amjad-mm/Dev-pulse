import { useMutation, useQueryClient } from '@tanstack/react-query';
import { workspaceApi } from '../api/workspace.api';
import { workspaceKeys } from '../queries/workspace.keys';
import type {
  CreateMilestoneInput,
  CreateTaskInput,
  UpdateMilestoneInput,
  UpdateTaskInput,
} from '../types';

function useInvalidateWorkspace() {
  const queryClient = useQueryClient();
  return (projectId: string) => {
    queryClient.invalidateQueries({
      queryKey: workspaceKeys.project(projectId),
    });
    queryClient.invalidateQueries({
      queryKey: ['community', 'projects'],
    });
    queryClient.invalidateQueries({
      queryKey: ['profile'],
    });
    queryClient.invalidateQueries({
      queryKey: ['dashboard'],
    });
  };
}

export function useCreateTask() {
  const invalidate = useInvalidateWorkspace();
  return useMutation({
    mutationFn: ({
      projectId,
      input,
    }: {
      projectId: string;
      input: CreateTaskInput;
    }) => workspaceApi.createTask(projectId, input),
    onSuccess: (_task, variables) => invalidate(variables.projectId),
  });
}

export function useUpdateTask() {
  const invalidate = useInvalidateWorkspace();
  return useMutation({
    mutationFn: ({
      projectId,
      taskId,
      input,
    }: {
      projectId: string;
      taskId: string;
      input: UpdateTaskInput;
    }) => workspaceApi.updateTask(projectId, taskId, input),
    onSuccess: (_task, variables) => invalidate(variables.projectId),
  });
}

export function useDeleteTask() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateWorkspace();
  return useMutation({
    mutationFn: ({
      projectId,
      taskId,
    }: {
      projectId: string;
      taskId: string;
    }) => workspaceApi.deleteTask(projectId, taskId),
    onSuccess: (_data, variables) => {
      queryClient.removeQueries({
        queryKey: workspaceKeys.task(variables.projectId, variables.taskId),
      });
      invalidate(variables.projectId);
    },
  });
}

export function useCreateMilestone() {
  const invalidate = useInvalidateWorkspace();
  return useMutation({
    mutationFn: ({
      projectId,
      input,
    }: {
      projectId: string;
      input: CreateMilestoneInput;
    }) => workspaceApi.createMilestone(projectId, input),
    onSuccess: (_milestone, variables) => invalidate(variables.projectId),
  });
}

export function useUpdateMilestone() {
  const invalidate = useInvalidateWorkspace();
  return useMutation({
    mutationFn: ({
      projectId,
      milestoneId,
      input,
    }: {
      projectId: string;
      milestoneId: string;
      input: UpdateMilestoneInput;
    }) =>
      workspaceApi.updateMilestone(projectId, milestoneId, input),
    onSuccess: (_milestone, variables) => invalidate(variables.projectId),
  });
}

export function useDeleteMilestone() {
  const invalidate = useInvalidateWorkspace();
  return useMutation({
    mutationFn: ({
      projectId,
      milestoneId,
    }: {
      projectId: string;
      milestoneId: string;
    }) => workspaceApi.deleteMilestone(projectId, milestoneId),
    onSuccess: (_data, variables) => invalidate(variables.projectId),
  });
}

export function useRemoveMember() {
  const invalidate = useInvalidateWorkspace();
  return useMutation({
    mutationFn: ({
      projectId,
      memberId,
    }: {
      projectId: string;
      memberId: string;
    }) => workspaceApi.removeMember(projectId, memberId),
    onSuccess: (_data, variables) => {
      invalidate(variables.projectId);
    },
  });
}

export function useLeaveProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (projectId: string) => workspaceApi.leave(projectId),
    onSuccess: (_data, projectId) => {
      queryClient.removeQueries({
        queryKey: workspaceKeys.project(projectId),
      });
      queryClient.invalidateQueries({
        queryKey: ['community', 'projects'],
      });
      queryClient.invalidateQueries({
        queryKey: ['profile'],
      });
      queryClient.invalidateQueries({
        queryKey: ['dashboard'],
      });
    },
  });
}

export function useTransferOwnership() {
  const invalidate = useInvalidateWorkspace();
  return useMutation({
    mutationFn: ({
      projectId,
      memberId,
    }: {
      projectId: string;
      memberId: string;
    }) => workspaceApi.transferOwnership(projectId, memberId),
    onSuccess: (_data, variables) => {
      invalidate(variables.projectId);
    },
  });
}
