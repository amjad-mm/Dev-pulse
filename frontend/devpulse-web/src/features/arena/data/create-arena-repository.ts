import type { ArenaRepository } from '../types/arena';
import { LocalFirstArenaRepository } from './local-first-arena-repository';

/**
 * Arena data uses the local-first wrapper: Logical Reasoning runs entirely in
 * the browser, while coding, typing, and battle progress persist to Supabase
 * through the underlying repository. Mutations are serialized so concurrent
 * submissions cannot drop updates.
 */
export function createArenaRepository(): ArenaRepository {
  return new LocalFirstArenaRepository();
}

export const arenaRepository: ArenaRepository = createArenaRepository();
