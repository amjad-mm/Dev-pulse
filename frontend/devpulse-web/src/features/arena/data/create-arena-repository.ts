import type { ArenaRepository } from '../types/arena';
import { LocalArenaRepository } from './local/local-arena-repository';

/**
 * The demo runs entirely on the local adapter. A future Supabase adapter will
 * implement the same interface and replace this factory implementation.
 */
export function createArenaRepository(): ArenaRepository {
  return new LocalArenaRepository();
}

export const arenaRepository: ArenaRepository = createArenaRepository();
