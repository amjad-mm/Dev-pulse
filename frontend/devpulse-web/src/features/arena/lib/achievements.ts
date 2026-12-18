import type {
  AchievementView,
  ArenaSubmission,
  RewardReceipt,
  TypingAttempt,
  TypingRewardEvidence,
} from '../types/arena';
import { ACHIEVEMENT_DEFINITIONS } from '../data/fixtures/achievements';

/**
 * Derives achievement unlock state from the merged Arena activity ledger.
 * Shared by the Supabase repository and the local-first reasoning repository
 * so locally graded completions unlock the same badges as server activity.
 */
export function buildAchievements(
  submissions: ArenaSubmission[],
  typingAttempts: TypingAttempt[],
  typingEvidence: TypingRewardEvidence[],
  arenaEarnedXp: number,
  receipts: RewardReceipt[],
): AchievementView[] {
  const passed = submissions.filter((submission) => submission.passed);
  const earliest = (values: string[]): string | null => {
    if (values.length === 0) return null;
    return values.reduce((min, value) => (value < min ? value : min));
  };
  const latest = (values: string[]): string | null => {
    if (values.length === 0) return null;
    return values.reduce((max, value) => (value > max ? value : max));
  };

  const firstPassed = earliest(passed.map((submission) => submission.submittedAt));
  const firstCoding = earliest(
    passed
      .filter((submission) => submission.category === 'coding')
      .map((submission) => submission.submittedAt),
  );
  const firstLogic = earliest(
    passed
      .filter((submission) => submission.category === 'logic')
      .map((submission) => submission.submittedAt),
  );
  const firstTyping = earliest([
    ...typingAttempts.map((attempt) => attempt.completedAt),
    ...typingEvidence.map((evidence) => evidence.earnedAt),
  ]);
  const latestReceipt = latest(receipts.map((receipt) => receipt.awardedAt));

  const unlockedAt: Record<string, string | null> = {
    'first-blood': firstPassed,
    'typing-starter': firstTyping,
    'reasoning-thinker': firstLogic,
    'triple-threat':
      firstCoding && firstLogic
        ? firstCoding > firstLogic
          ? firstCoding
          : firstLogic
        : null,
    'xp-hunter': arenaEarnedXp >= 300 ? latestReceipt : null,
  };

  return ACHIEVEMENT_DEFINITIONS.map((definition) => {
    const at = unlockedAt[definition.id] ?? null;
    return {
      ...definition,
      unlocked: at !== null,
      unlockedAt: at,
    };
  });
}
