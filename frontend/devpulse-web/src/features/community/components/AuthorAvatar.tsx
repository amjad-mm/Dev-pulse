import { SmartImage } from '@/shared/components/SmartImage';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import { cn } from '@/utils/cn';
import type { CommunityAuthor } from '../types';

const AVATAR_TONES = [
  'bg-pink text-on-pink',
  'bg-lavender text-on-lavender',
  'bg-mint text-on-mint',
  'bg-soft-blue text-on-soft-blue',
  'bg-yellow text-on-yellow',
];

interface AuthorAvatarProps {
  author: CommunityAuthor;
  className?: string;
}

export function AuthorAvatar({ author, className }: AuthorAvatarProps) {
  const sizeClass = className ?? 'h-9 w-9';

  if (author.avatarUrl) {
    return (
      <UserProfileLink
        userId={author.id}
        ariaLabel={`View ${author.fullName}'s profile`}
        className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
        content={
          <SmartImage
            src={author.avatarUrl}
            alt={author.fullName}
            className={cn(sizeClass, 'rounded-full object-cover border border-border')}
          />
        }
      />
    );
  }

  const initials = author.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

  const toneIndex =
    author.fullName.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0) %
    AVATAR_TONES.length;

  return (
    <UserProfileLink
      userId={author.id}
      ariaLabel={`View ${author.fullName}'s profile`}
      className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
      content={
        <span
          className={cn(
            'inline-flex items-center justify-center rounded-full font-semibold',
            sizeClass,
            AVATAR_TONES[toneIndex],
          )}
          aria-label={author.fullName}
        >
          {initials || 'DP'}
        </span>
      }
    />
  );
}
