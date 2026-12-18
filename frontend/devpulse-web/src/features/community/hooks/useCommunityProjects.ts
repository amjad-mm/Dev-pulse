import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  applyToCommunityProject,
  createCommunityProject,
  deleteCommunityProject,
  fetchCommunityProjectsPage,
  fetchMyCommunityProjects,
  fetchOpenCommunityProjectCount,
  fetchOwnerJoinRequests,
  reviewProjectJoinRequest,
  setCommunityProjectClosed,
  updateCommunityProject,
  withdrawProjectJoinRequest,
  type ApplyToProjectInput,
  type CreateProjectInput,
  type UpdateProjectInput,
} from '../api/projects.api';

export const communityProjectKeys = {
  all: ['community', 'projects'] as const,
  list: (userId: string) =>
    [...communityProjectKeys.all, 'list', userId] as const,
  mine: (userId: string) =>
    [...communityProjectKeys.all, 'mine', userId] as const,
  openCount: (userId: string) =>
    [...communityProjectKeys.all, 'open-count', userId] as const,
  ownerRequests: (userId: string) =>
    [...communityProjectKeys.all, 'requests', userId] as const,
};

function invalidateProjectData(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: communityProjectKeys.all });
  queryClient.invalidateQueries({ queryKey: ['workspace'] });
  queryClient.invalidateQueries({ queryKey: ['profile'] });
  queryClient.invalidateQueries({ queryKey: ['dashboard'] });
}

function useInvalidateProjects() {
  const queryClient = useQueryClient();
  return () => invalidateProjectData(queryClient);
}

export function useCommunityProjects(userId: string | null | undefined) {
  return useInfiniteQuery({
    queryKey: communityProjectKeys.list(userId ?? 'guest'),
    queryFn: ({ pageParam }) =>
      fetchCommunityProjectsPage(userId ?? null, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextOffset ?? undefined,
  });
}

export function useMyCommunityProjects(userId: string | null | undefined) {
  return useQuery({
    queryKey: communityProjectKeys.mine(userId ?? ''),
    queryFn: () => fetchMyCommunityProjects(userId as string),
    enabled: Boolean(userId),
  });
}

export function useOpenCommunityProjectCount(
  userId: string | null | undefined,
) {
  return useQuery({
    queryKey: communityProjectKeys.openCount(userId ?? 'guest'),
    queryFn: fetchOpenCommunityProjectCount,
  });
}

export function useOwnerJoinRequests(userId: string | null | undefined) {
  return useQuery({
    queryKey: communityProjectKeys.ownerRequests(userId ?? ''),
    queryFn: () => fetchOwnerJoinRequests(userId as string),
    enabled: Boolean(userId),
  });
}

export function useCreateProject(userId: string | null | undefined) {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: (input: CreateProjectInput) => {
      if (!userId) throw new Error('Please sign in to publish a project.');
      return createCommunityProject(userId, input);
    },
    onSuccess: () => invalidate(),
  });
}

export function useUpdateProject() {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: ({
      projectId,
      input,
    }: {
      projectId: string;
      input: UpdateProjectInput;
    }) => updateCommunityProject(projectId, input),
    onSuccess: () => invalidate(),
  });
}

export function useSetProjectClosed() {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: ({
      projectId,
      closed,
    }: {
      projectId: string;
      closed: boolean;
    }) => setCommunityProjectClosed(projectId, closed),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteProject() {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: ({ projectId }: { projectId: string }) =>
      deleteCommunityProject(projectId),
    onSuccess: () => invalidate(),
  });
}

export function useApplyToProject(userId: string | null | undefined) {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: ({
      projectId,
      input,
    }: {
      projectId: string;
      input: ApplyToProjectInput;
    }) => {
      if (!userId) throw new Error('Please sign in to join a project.');
      return applyToCommunityProject(projectId, userId, input);
    },
    onSuccess: () => invalidate(),
  });
}

export function useReviewJoinRequest() {
  const invalidate = useInvalidateProjects();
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

export function useWithdrawJoinRequest() {
  const invalidate = useInvalidateProjects();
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
