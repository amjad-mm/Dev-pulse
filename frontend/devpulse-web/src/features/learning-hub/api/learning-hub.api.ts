import { apiClient } from '@/services/api-client';
import type { LearningQuestion, TechCategory } from '../types';

export const learningHubApi = {
  getCategories: () => apiClient.get<TechCategory[]>('/learning-hub/categories'),
  getQuestions: () => apiClient.get<LearningQuestion[]>('/learning-hub/questions'),
};
