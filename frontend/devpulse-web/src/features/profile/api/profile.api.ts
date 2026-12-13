import { apiClient } from '@/services/api-client';
import type { StudentProfile } from '../types';

export const profileApi = {
  getMyProfile: () => apiClient.get<StudentProfile>('/users/me/profile'),
};
