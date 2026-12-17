import {
  Check,
  Crown,
  FileText,
  Flag,
  Flame,
  Gem,
  Lock,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import { InteractiveBentoCard } from '@/features/settings/components/InteractivePrimitives';
import {
  ACHIEVEMENTS,
  isAchievementUnlocked,
  type Achievement,
  type AchievementAccent,
} from '@/features/settings/lib/achievements';
import { cn } from '@/utils/cn';

export interface AchievementsCardProps {
  totalXp: number;
  streakDays: number;
  hasProfileSetup: boolean;
  hasSavedResume: boolean;
  index?: number;
}

const ACCENT_ICONS: Record<AchievementAccent, LucideIcon> = {
  violet: Flag,
  amber: Flame,
  emerald: FileText,
  sky: Trophy,
  gold: Crown,
  indigo: Gem,
};

function lockedHintFor(achievement: Achievement): string {
  switch (achievement.criteriaType) {
    case 'onboarding':
      return 'Complete your profile setup';
    case 'streak_days':
      return `Reach a ${achievement.target}-day streak`;
    case 'resume_saved':
      return 'Save a resume in Career & Resume';
    case 'total_xp':
      return `Earn ${achievement.target.toLocaleString()} XP`;
    default:
      return achievement.description;
  }
}

function AchievementSticker({
  achievement,
  unlocked,
}: {
  achievement: Achievement;
  unlocked: boolean;
}) {
  const Icon = ACCENT_ICONS[achievement.accent] ?? Trophy;
  const hint = unlocked ? achievement.description : lockedHintFor(achievement);

  return (
    <div
      role="img"
      aria-label={`${achievement.title} achievement — ${
        unlocked ? 'unlocked' : `locked. ${hint}`
      }`}
      data-accent={achievement.accent}
      data-unlocked={unlocked ? 'true' : 'false'}
      className="dp-achievement-sticker relative flex h-full flex-col items-center rounded-2xl border px-2.5 pb-3 pt-4 text-center transition-transform duration-200"
    >
      <span
        className="dp-achievement-medal relative inline-flex h-14 w-14 shrink-0 items-center justify-center"
        aria-hidden="true"
      >
        <span className="dp-achievement-medal-ring" />
        <span className="dp-achievement-medal-core">
          <Icon className="h-[19px] w-[19px]" strokeWidth={2.1} />
        </span>
        <span
          className={cn(
            'dp-achievement-state absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2',
          )}
        >
          {unlocked ? (
            <Check className="h-2.5 w-2.5" strokeWidth={3} />
          ) : (
            <Lock className="h-2.5 w-2.5" strokeWidth={2.4} />
          )}
        </span>
      </span>

      <span className="mt-3 block w-full text-[12.5px] font-semibold leading-tight text-primary-text">
        {achievement.title}
      </span>
      <span className="mt-1 block w-full text-[10.5px] leading-snug text-secondary-text">
        {hint}
      </span>
      <span className="dp-achievement-xp mt-auto inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums">
        +{achievement.xpReward} XP
      </span>
    </div>
  );
}

/**
 * Achievements card on `/profile`. Reads the six milestones directly from
 * `achievements-manifest.json` and renders geometric badge stickers: unlocked
 * badges glow in their accent colour, locked badges stay grayscale with a
 * concrete hint until earned. Deliberately no sparkle/AI ornamentation.
 */
export function AchievementsCard({
  totalXp,
  streakDays,
  hasProfileSetup,
  hasSavedResume,
  index = 0,
}: AchievementsCardProps) {
  const context = { totalXp, streakDays, hasProfileSetup, hasSavedResume };
  const unlockedCount = ACHIEVEMENTS.filter((achievement) =>
    isAchievementUnlocked(achievement, context),
  ).length;

  return (
    <InteractiveBentoCard index={index} className="p-5">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-primary-text">
              Achievements
            </h2>
            <p className="mt-0.5 text-[12.5px] text-secondary-text">
              Milestones that light up as you grow with your companion
            </p>
          </div>
          <span className="dp-violet-chip inline-flex items-center rounded-full px-3 py-1 text-[11.5px] font-semibold tabular-nums">
            {unlockedCount} / {ACHIEVEMENTS.length} Unlocked
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
          {ACHIEVEMENTS.map((achievement) => (
            <AchievementSticker
              key={achievement.id}
              achievement={achievement}
              unlocked={isAchievementUnlocked(achievement, context)}
            />
          ))}
        </div>
      </div>
    </InteractiveBentoCard>
  );
}
