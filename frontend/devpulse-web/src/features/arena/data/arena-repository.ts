import type { ArenaRepository } from '../types/arena';

/**
 * Repository contract for the Arena feature.
 *
 * The local-first demo resolves this through `createArenaRepository`. A future
 * Supabase-backed adapter will implement the same interface without changing
 * the UI layer.
 */
export type ArenaRepositoryContract = ArenaRepository;
