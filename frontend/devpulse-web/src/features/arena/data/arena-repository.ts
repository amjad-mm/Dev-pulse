import type { ArenaRepository } from '../types/arena';

/**
 * Repository contract for the Arena feature.
 *
 * The UI resolves this through `createArenaRepository`, which returns the
 * Supabase-backed adapter, so data access stays isolated from presentation.
 */
export type ArenaRepositoryContract = ArenaRepository;
