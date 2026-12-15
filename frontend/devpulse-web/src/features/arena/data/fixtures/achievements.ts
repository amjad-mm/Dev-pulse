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
    id: 'sql-solver',
    title: 'Query Runner',
    description: 'Pass a SQL Blitz challenge.',
    icon: 'database',
    tone: 'lavender',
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
    title: 'Triple Threat',
    description: 'Pass challenges in three different categories.',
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
