import type {
  LearningHubService,
  LearningHubSnapshotQuery,
} from './learningHubService';
import {
  createSupabaseLearningHubService,
  supabaseLearningHubService,
} from './supabaseLearningHubService';

/**
 * Single service entry point for the Learning Hub feature.
 *
 * Production reads and writes go exclusively through the singleton Supabase
 * client. There is no local demo fallback or automatic sample seeding.
 */
export const learningHubService: LearningHubService =
  supabaseLearningHubService;

export { createSupabaseLearningHubService };
export type { LearningHubService, LearningHubSnapshotQuery };
