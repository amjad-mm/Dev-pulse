import { apiClient } from '@/services/api-client';
import type { NotificationItem } from '../types';

export const notificationsApi = {
  getNotifications: () => apiClient.get<NotificationItem[]>('/notifications'),
};
