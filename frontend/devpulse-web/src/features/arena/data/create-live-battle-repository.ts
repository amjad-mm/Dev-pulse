import type { LiveBattleRepository } from '../types/live-battle';
import { LocalLiveBattleRepository } from './local/live-battle-repository';

let repository: LiveBattleRepository | null = null;

/**
 * Single local repository for the browser session. Keeping it outside React
 * lets an active room survive Arena mode switches. P9 can replace this factory
 * with a Supabase/HTTP-backed implementation of `LiveBattleRepository`.
 */
export function getLiveBattleRepository(): LiveBattleRepository {
  if (!repository) {
    repository = new LocalLiveBattleRepository();
  }
  return repository;
}
