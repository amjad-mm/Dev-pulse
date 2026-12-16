import type { LiveBattleRepository } from '../types/live-battle';
import { SupabaseLiveBattleRepository } from './supabase-live-battle-repository';

/**
 * Live Battle state is persisted in `arena_battles` through the shared
 * Supabase browser client.
 */
let repository: LiveBattleRepository | null = null;

export function getLiveBattleRepository(): LiveBattleRepository {
  if (!repository) {
    repository = new SupabaseLiveBattleRepository();
  }
  return repository;
}
