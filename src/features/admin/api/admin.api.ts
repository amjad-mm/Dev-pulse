import { apiClient } from '@/services/api-client';
import type { AdminOverview } from '../types';

export const adminApi = {
  getOverview: () => apiClient.get<AdminOverview>('/admin/overview'),
};
