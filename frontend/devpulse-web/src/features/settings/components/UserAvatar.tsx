import { cn } from '@/utils/cn';
import { getEquippedBotId } from '../lib/bot-avatars';
import { CompanionBot, type CompanionBotSize } from './CompanionBot';

export type UserAvatarSize = 'sm' | 'md' | 'lg' | 'xl';

export interface UserAvatarProps {
  avatarUrl?: string | null;
  name?: string | null;
  size?: UserAvatarSize;
  className?: string;
  /** Extra label context for screen readers, e.g. "your avatar". */
  alt?: string;
}

const SIZE_MAP: Record<UserAvatarSize, CompanionBotSize> = {
  sm: 'sm',
  md: 'md',
  lg: 'lg',
  xl: 'xl',
};

/**
 * User avatar surface. For MVP every avatar is a living companion from the
 * 10-avatar collection vault — uploaded photos, custom URLs and legacy voxel
 * renderers are intentionally gone. Unset values resolve to `bot-1`.
 */
export function UserAvatar({
  avatarUrl,
  name,
  size = 'md',
  className,
  alt,
}: UserAvatarProps) {
  const botId = getEquippedBotId(avatarUrl, 0);
  const label = alt ?? (name ? `${name} avatar` : 'Companion bot');

  return (
    <CompanionBot
      botId={botId}
      size={SIZE_MAP[size]}
      alt={label}
      className={cn('rounded-full', className)}
    />
  );
}
