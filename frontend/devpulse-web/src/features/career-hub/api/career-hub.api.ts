import { apiClient } from '@/services/api-client';
import type { JobListing } from '../types';

export const careerHubApi = {
  getJobs: () => apiClient.get<JobListing[]>('/career-hub/jobs'),
};
