import { apiClient } from '@/services/api-client';
import type { ArenaChallenge } from '../types';

export const arenaApi = {
  getChallenges: () => apiClient.get<ArenaChallenge[]>('/arena/challenges'),
};
