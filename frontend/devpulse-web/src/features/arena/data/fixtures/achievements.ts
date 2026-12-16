import type { AchievementDefinition } from '../../types/arena';

export const ACHIEVEMENT_DEFINITIONS: AchievementDefinition[] = [
  {
    id: 'first-blood',
    title: 'First Solve',
    description: 'Pass your first Arena challenge.',
    icon: 'flag',
    tone: 'mint',
  },
  {
    id: 'typing-starter',
    title: 'Warm Fingers',
    description: 'Finish your first typing sprint.',
    icon: 'keyboard',
    tone: 'pink',
  },
  {
    id: 'reasoning-thinker',
    title: 'Clear Thinker',
    description: 'Solve a logical reasoning challenge.',
    icon: 'psychology',
    tone: 'soft-blue',
  },
  {
    id: 'triple-threat',
    title: 'Double Threat',
    description: 'Pass challenges in both coding and logical reasoning.',
    icon: 'workspace_premium',
    tone: 'yellow',
  },
  {
    id: 'xp-hunter',
    title: 'XP Hunter',
    description: 'Earn 300 XP inside the Arena.',
    icon: 'bolt',
    tone: 'mint',
  },
];
