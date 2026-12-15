import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createCommunityProject,
  fetchCommunityProjects,
  fetchOwnerJoinRequests,
  requestToJoinProject,
  reviewProjectJoinRequest,
  withdrawProjectJoinRequest,
  type CreateProjectInput,
} from '../api/projects.api';

export const communityProjectKeys = {
  all: ['community', 'projects'] as const,
  list: (userId: string) =>
    [...communityProjectKeys.all, 'list', userId] as const,
  ownerRequests: (userId: string) =>
    [...communityProjectKeys.all, 'requests', userId] as const,
};

export function useCommunityProjects(userId: string | null | undefined) {
  return useQuery({
    queryKey: communityProjectKeys.list(userId ?? ''),
    queryFn: () => fetchCommunityProjects(userId as string),
    enabled: Boolean(userId),
  });
}

export function useOwnerJoinRequests(userId: string | null | undefined) {
  return useQuery({
    queryKey: communityProjectKeys.ownerRequests(userId ?? ''),
    queryFn: () => fetchOwnerJoinRequests(userId as string),
    enabled: Boolean(userId),
  });
}

function useInvalidateProjects(_userId: string | null | undefined) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({
      queryKey: communityProjectKeys.all,
    });
}

export function useCreateProject(userId: string | null | undefined) {
  const invalidate = useInvalidateProjects(userId);
  return useMutation({
    mutationFn: (input: CreateProjectInput & { ownerId: string }) =>
      createCommunityProject(input.ownerId, input),
    onSuccess: () => invalidate(),
  });
}

export function useRequestToJoin(userId: string | null | undefined) {
  const invalidate = useInvalidateProjects(userId);
  return useMutation({
    mutationFn: ({
      projectId,
      memberId,
      roleRequested,
    }: {
      projectId: string;
      memberId: string;
      roleRequested: string;
    }) => requestToJoinProject(projectId, memberId, roleRequested),
    onSuccess: () => invalidate(),
  });
}

export function useReviewJoinRequest(userId: string | null | undefined) {
  const invalidate = useInvalidateProjects(userId);
  return useMutation({
    mutationFn: ({
      projectId,
      memberId,
      status,
    }: {
      projectId: string;
      memberId: string;
      status: 'accepted' | 'rejected';
    }) => reviewProjectJoinRequest(projectId, memberId, status),
    onSuccess: () => invalidate(),
  });
}

export function useWithdrawJoinRequest(userId: string | null | undefined) {
  const invalidate = useInvalidateProjects(userId);
  return useMutation({
    mutationFn: ({
      projectId,
      memberId,
    }: {
      projectId: string;
      memberId: string;
    }) => withdrawProjectJoinRequest(projectId, memberId),
    onSuccess: () => invalidate(),
  });
}
