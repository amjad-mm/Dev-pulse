import { useQuery } from '@tanstack/react-query';
import { activityWindowStartIso } from '@/features/profile/hooks/useProfileData';
import {
  fetchDashboardActivity,
  fetchDashboardChallenges,
  fetchDashboardLeaderboard,
  fetchDashboardPosts,
  fetchDashboardProjectTeams,
} from '../api/dashboard.api';

export const dashboardKeys = {
  all: ['dashboard'] as const,
  activity: (userId: string) =>
    [...dashboardKeys.all, 'activity', userId] as const,
  leaderboard: (userId: string) =>
    [...dashboardKeys.all, 'leaderboard', userId] as const,
  challenges: () => [...dashboardKeys.all, 'challenges'] as const,
  posts: () => [...dashboardKeys.all, 'posts'] as const,
  projects: () => [...dashboardKeys.all, 'projects'] as const,
};

export function useDashboardActivity(userId: string | null | undefined) {
  return useQuery({
    queryKey: dashboardKeys.activity(userId ?? ''),
    queryFn: () =>
      fetchDashboardActivity(userId as string, activityWindowStartIso(84)),
    enabled: Boolean(userId),
  });
}

export function useDashboardLeaderboard(userId: string | null | undefined) {
  return useQuery({
    queryKey: dashboardKeys.leaderboard(userId ?? ''),
    queryFn: () => fetchDashboardLeaderboard(userId as string),
    enabled: Boolean(userId),
  });
}

export function useDashboardChallenges() {
  return useQuery({
    queryKey: dashboardKeys.challenges(),
    queryFn: fetchDashboardChallenges,
  });
}

export function useDashboardPosts() {
  return useQuery({
    queryKey: dashboardKeys.posts(),
    queryFn: fetchDashboardPosts,
  });
}

export function useDashboardProjectTeams() {
  return useQuery({
    queryKey: dashboardKeys.projects(),
    queryFn: fetchDashboardProjectTeams,
  });
}
