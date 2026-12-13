import { apiClient } from '@/services/api-client';
import type { DashboardSummary } from '../types';

export const dashboardApi = {
  getSummary: () => apiClient.get<DashboardSummary>('/dashboard/summary'),
};
