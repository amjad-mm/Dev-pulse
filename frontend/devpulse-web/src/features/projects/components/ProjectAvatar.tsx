import { SmartImage } from '@/shared/components/SmartImage';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import { cn } from '@/utils/cn';
import type { ProjectUser } from '../types';

const AVATAR_TONES = [
  'bg-pink text-on-pink',
  'bg-lavender text-on-lavender',
  'bg-mint text-on-mint',
  'bg-soft-blue text-on-soft-blue',
  'bg-yellow text-on-yellow',
];

interface ProjectAvatarProps {
  user: ProjectUser;
  className?: string;
}

export function ProjectAvatar({ user, className }: ProjectAvatarProps) {
  const sizeClass = className ?? 'h-9 w-9';

  if (user.avatarUrl) {
    return (
      <UserProfileLink
        userId={user.id}
        ariaLabel={`View ${user.fullName}'s profile`}
        className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
        content={
          <SmartImage
            src={user.avatarUrl}
            alt={user.fullName}
            className={cn(sizeClass, 'rounded-full object-cover border border-border')}
          />
        }
      />
    );
  }

  const initials = user.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

  const toneIndex =
    user.fullName.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0) %
    AVATAR_TONES.length;

  return (
    <UserProfileLink
      userId={user.id}
      ariaLabel={`View ${user.fullName}'s profile`}
      className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
      content={
        <span
          className={cn(
            'inline-flex items-center justify-center rounded-full font-semibold',
            sizeClass,
            AVATAR_TONES[toneIndex],
          )}
          aria-label={user.fullName}
        >
          {initials || 'DP'}
        </span>
      }
    />
  );
}
