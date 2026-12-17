import rawManifest from './achievements-manifest.json';

export type AchievementAccent =
  | 'violet'
  | 'amber'
  | 'emerald'
  | 'sky'
  | 'gold'
  | 'indigo';

export type AchievementCriteria =
  | 'onboarding'
  | 'streak_days'
  | 'resume_saved'
  | 'total_xp';

export interface Achievement {
  id: string;
  title: string;
  description: string;
  criteriaType: AchievementCriteria;
  target: number;
  xpReward: number;
  accent: AchievementAccent;
}

export const ACHIEVEMENTS = rawManifest as Achievement[];

export interface AchievementEvaluationContext {
  hasProfileSetup: boolean;
  streakDays: number;
  hasSavedResume: boolean;
  totalXp: number;
}

export function isAchievementUnlocked(
  achievement: Achievement,
  context: AchievementEvaluationContext,
): boolean {
  const safeXp = Number.isFinite(context.totalXp)
    ? Math.max(0, context.totalXp)
    : 0;
  const safeStreak = Number.isFinite(context.streakDays)
    ? Math.max(0, context.streakDays)
    : 0;

  switch (achievement.criteriaType) {
    case 'onboarding':
      return context.hasProfileSetup;
    case 'streak_days':
      return safeStreak >= achievement.target;
    case 'resume_saved':
      return context.hasSavedResume;
    case 'total_xp':
      return safeXp >= achievement.target;
    default:
      return false;
  }
}
