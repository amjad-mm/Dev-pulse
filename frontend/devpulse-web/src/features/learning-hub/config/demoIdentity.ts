import {
  INITIAL_DEVPULSE_STATE,
  LEADERBOARD_ENTRIES,
} from '@/shared/data/seedData';
import type { LearningActor, LearningProfile } from '../types';

/**
 * Temporary local demo identity.
 *
 * These IDs are deliberately non-UUID local identifiers, not fake Supabase
 * UUIDs. When real authentication is integrated, replace the actor resolver
 * and profile lookup below with the authenticated user's profile ID and
 * profile data; Learning Hub operations do not need to change.
 */
export const LOCAL_DEMO_USER_ID = 'local-demo-user-arjun-menon';
export const LOCAL_DEMO_DIYA_ID = 'local-demo-user-diya-thomas';
export const LOCAL_DEMO_MEERA_ID = 'local-demo-user-meera-krishnan';

const arjunSeedProfile = INITIAL_DEVPULSE_STATE.profile;
const diyaSeedProfile = LEADERBOARD_ENTRIES.find(
  (entry) => entry.name === 'Diya Thomas',
);
const meeraSeedProfile = LEADERBOARD_ENTRIES.find(
  (entry) => entry.name === 'Meera Krishnan',
);

const DEMO_PROFILES: Record<string, LearningProfile> = {
  [LOCAL_DEMO_USER_ID]: {
    id: LOCAL_DEMO_USER_ID,
    displayName: arjunSeedProfile.name,
    role: arjunSeedProfile.track,
    batch: arjunSeedProfile.batch,
    avatarUrl: arjunSeedProfile.avatar,
  },
  [LOCAL_DEMO_DIYA_ID]: {
    id: LOCAL_DEMO_DIYA_ID,
    displayName: diyaSeedProfile?.name ?? 'Diya Thomas',
    role: diyaSeedProfile?.track ?? 'Full-Stack React + .NET',
    batch: diyaSeedProfile?.batch ?? 'Batch B24',
    avatarUrl: diyaSeedProfile?.avatar ?? '',
  },
  [LOCAL_DEMO_MEERA_ID]: {
    id: LOCAL_DEMO_MEERA_ID,
    displayName: meeraSeedProfile?.name ?? 'Meera Krishnan',
    role: meeraSeedProfile?.track ?? 'React + PostgreSQL',
    batch: meeraSeedProfile?.batch ?? 'Batch B24',
    avatarUrl: meeraSeedProfile?.avatar ?? '',
  },
};

export function getLearningHubActor(): LearningActor {
  return {
    userId: LOCAL_DEMO_USER_ID,
    source: 'local-demo',
  };
}

export function resolveLearningHubProfile(
  userId: string,
): LearningProfile | null {
  return DEMO_PROFILES[userId] ?? null;
}
