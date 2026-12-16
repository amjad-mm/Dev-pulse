import type { ArenaRepository } from '../types/arena';
import { SupabaseArenaRepository } from './supabase-arena-repository';

/**
 * Arena data is persisted to Supabase through the shared browser client.
 * Mutations are serialized inside the repository so concurrent submissions
 * cannot drop updates.
 */
export function createArenaRepository(): ArenaRepository {
  return new SupabaseArenaRepository();
}

export const arenaRepository: ArenaRepository = createArenaRepository();
