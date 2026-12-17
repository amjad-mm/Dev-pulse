import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/context/AuthContext';
import type { EditableProfilePatch } from '@/features/auth/types';
import {
  fetchProfileActivity,
  fetchProfileProjects,
  fetchProfileRank,
  fetchPublicProfile,
  fetchPublicProfileStats,
  isValidProfileUserId,
  updateMyProfile,
} from '../api/profile.api';

export const profileKeys = {
  all: ['profile'] as const,
  activity: (userId: string) => [...profileKeys.all, 'activity', userId] as const,
  rank: (userId: string) => [...profileKeys.all, 'rank', userId] as const,
  projects: (userId: string) => [...profileKeys.all, 'projects', userId] as const,
  publicProfile: (userId: string) =>
    [...profileKeys.all, 'public-profile', userId] as const,
  publicStats: (userId: string) =>
    [...profileKeys.all, 'public-stats', userId] as const,
};

export function activityWindowStartIso(days = 84): string {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));
  return start.toISOString();
}

export function useProfileActivity(userId: string | null | undefined) {
  return useQuery({
    queryKey: profileKeys.activity(userId ?? ''),
    queryFn: () =>
      fetchProfileActivity(userId as string, activityWindowStartIso(84)),
    enabled: Boolean(userId),
  });
}

export function useProfileRank(userId: string | null | undefined) {
  const normalizedId = userId?.trim() ?? '';
  const isValidId = isValidProfileUserId(normalizedId);
  return useQuery({
    queryKey: profileKeys.rank(normalizedId),
    queryFn: ({ signal }) => fetchProfileRank(normalizedId, signal),
    enabled: isValidId,
    retry: false,
  });
}

export function useProfileProjects(userId: string | null | undefined) {
  const normalizedId = userId?.trim() ?? '';
  const isValidId = isValidProfileUserId(normalizedId);
  return useQuery({
    queryKey: profileKeys.projects(normalizedId),
    queryFn: ({ signal }) => fetchProfileProjects(normalizedId, signal),
    enabled: isValidId,
  });
}

export function usePublicProfile(userId: string | null | undefined) {
  const normalizedId = userId?.trim() ?? '';
  const isValidId = isValidProfileUserId(normalizedId);
  return useQuery({
    queryKey: profileKeys.publicProfile(isValidId ? normalizedId : ''),
    queryFn: ({ signal }) => fetchPublicProfile(normalizedId, signal),
    enabled: isValidId,
    retry: false,
  });
}

export function usePublicProfileStats(userId: string | null | undefined) {
  const normalizedId = userId?.trim() ?? '';
  const isValidId = isValidProfileUserId(normalizedId);
  return useQuery({
    queryKey: profileKeys.publicStats(isValidId ? normalizedId : ''),
    queryFn: ({ signal }) => fetchPublicProfileStats(normalizedId, signal),
    enabled: isValidId,
    retry: false,
  });
}

export function useUpdateMyProfile(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const { refreshProfile } = useAuth();
  return useMutation({
    mutationFn: (patch: EditableProfilePatch) =>
      updateMyProfile(userId as string, patch),
    onSuccess: async () => {
      await refreshProfile();
      await queryClient.invalidateQueries({ queryKey: profileKeys.all });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}
