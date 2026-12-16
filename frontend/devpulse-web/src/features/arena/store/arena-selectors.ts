import type { ArenaLeaderboardRow, ArenaSnapshot } from '../types/arena';
import { buildLeaderboard } from '../data/fixtures/cohort';
import { viewerStreakDays } from '../data/local/local-arena-repository';

export const VIEWER_STREAK_DAYS = viewerStreakDays;

export function solvedCount(snapshot: ArenaSnapshot | null): number {
  return snapshot ? snapshot.solvedChallengeIds.length : 0;
}

export function leaderboardRows(
  snapshot: ArenaSnapshot | null,
  streakDays: number = VIEWER_STREAK_DAYS,
): ArenaLeaderboardRow[] {
  if (!snapshot) return [];
  return buildLeaderboard(
    snapshot.viewer,
    snapshot.totalXp,
    snapshot.solvedChallengeIds.length,
    streakDays,
  );
}

export function viewerRank(snapshot: ArenaSnapshot | null): number {
  const rows = leaderboardRows(snapshot);
  return rows.find((row) => row.isMe)?.rank ?? rows.length;
}

export function topLeaderboardRows(
  snapshot: ArenaSnapshot | null,
  count = 3,
): ArenaLeaderboardRow[] {
  return leaderboardRows(snapshot).slice(0, count);
}

export function typingSprintsCompleted(snapshot: ArenaSnapshot | null): number {
  return snapshot?.typingAttempts.length ?? 0;
}

export function bestTypingWpm(snapshot: ArenaSnapshot | null): number {
  if (!snapshot) return 0;
  return snapshot.typingAttempts
    .filter((attempt) => !attempt.flagged)
    .reduce((best, attempt) => Math.max(best, attempt.wpm), 0);
}

export function bestTypingAccuracy(snapshot: ArenaSnapshot | null): number {
  if (!snapshot) return 0;
  return snapshot.typingAttempts
    .filter((attempt) => !attempt.flagged)
    .reduce((best, attempt) => Math.max(best, attempt.accuracy), 0);
}

export function claimedTypingDays(snapshot: ArenaSnapshot | null): number {
  return snapshot?.typingEvidence.length ?? 0;
}
