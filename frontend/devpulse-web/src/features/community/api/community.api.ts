import { apiClient } from '@/services/api-client';
import type { CommunityPost } from '../types';

export const communityApi = {
  getPosts: () => apiClient.get<CommunityPost[]>('/community/posts'),
};
