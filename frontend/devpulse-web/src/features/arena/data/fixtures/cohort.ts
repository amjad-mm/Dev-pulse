import type { ArenaLeaderboardRow, ArenaViewer } from '../../types/arena';
import { IMAGES, LEADERBOARD_ENTRIES } from '@/shared/data/seedData';

export const ARENA_VIEWER: ArenaViewer = {
  name: 'Arjun Menon',
  batch: 'Batch B24',
  track: 'Full-Stack React & .NET',
  avatar: IMAGES.avatarArjun,
};

export interface CohortSeedRow {
  name: string;
  batch: string;
  track: string;
  avatar: string;
  xp: number;
  solved: number;
  streakDays: number;
  isMe?: boolean;
}

export const COHORT_SEED: CohortSeedRow[] = LEADERBOARD_ENTRIES.map((entry) => ({
  name: entry.name,
  batch: entry.batch,
  track: entry.track,
  avatar: entry.avatar,
  xp: entry.xp,
  solved: entry.solved,
  streakDays: entry.streakDays,
  isMe: entry.isMe,
}));

export function buildLeaderboard(
  viewer: ArenaViewer,
  viewerXp: number,
  viewerSolved: number,
  viewerStreak: number,
): ArenaLeaderboardRow[] {
  const rows: ArenaLeaderboardRow[] = COHORT_SEED.map((row) => {
    if (row.isMe) {
      return {
        rank: 0,
        name: viewer.name,
        batch: viewer.batch,
        track: viewer.track,
        avatar: viewer.avatar,
        xp: viewerXp,
        solved: viewerSolved,
        streakDays: viewerStreak,
        isMe: true,
      };
    }
    return {
      rank: 0,
      name: row.name,
      batch: row.batch,
      track: row.track,
      avatar: row.avatar,
      xp: row.xp,
      solved: row.solved,
      streakDays: row.streakDays,
      isMe: false,
    };
  });

  if (!rows.some((row) => row.isMe)) {
    rows.push({
      rank: 0,
      name: viewer.name,
      batch: viewer.batch,
      track: viewer.track,
      avatar: viewer.avatar,
      xp: viewerXp,
      solved: viewerSolved,
      streakDays: viewerStreak,
      isMe: true,
    });
  }

  const sorted = rows
    .slice()
    .sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));

  return sorted.map((row, index) => ({ ...row, rank: index + 1 }));
}
