import type { LearningHubService } from './learningHubService';
import { localLearningHubService } from './localLearningHubService';

/**
 * Single service entry point for the Learning Hub feature.
 *
 * Swap this export for a Supabase-backed implementation of LearningHubService
 * when backend integration is ready; hooks and UI components stay unchanged.
 */
export const learningHubService: LearningHubService = localLearningHubService;

export type { LearningHubService };
