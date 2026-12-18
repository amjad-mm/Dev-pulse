import type { ArenaRepository } from '../types/arena';
import { LocalFirstArenaRepository } from './local-first-arena-repository';

/**
 * Arena data uses an online-first wrapper with a local reasoning fallback:
 * Logical Reasoning submits `lr-*` answers to Supabase so they persist to
 * `challenge_submissions` and award server XP, falling back to the browser
 * cache only when Supabase is unavailable or the viewer is unauthenticated.
 * Coding, typing, and battle progress always persist to Supabase. Mutations
 * are serialized so concurrent submissions cannot drop updates.
 */
export function createArenaRepository(): ArenaRepository {
  return new LocalFirstArenaRepository();
}

export const arenaRepository: ArenaRepository = createArenaRepository();
