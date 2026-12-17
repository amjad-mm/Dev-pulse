import { useState } from 'react';
import { UserProfileLink } from '@/shared/components/UserProfileLink';

type AvatarSize = 'sm' | 'md';

interface AuthorAvatarProps {
  name: string;
  avatarUrl?: string | null;
  userId?: string | null;
  size?: AvatarSize;
  className?: string;
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  sm: 'h-6 w-6 text-[9.5px]',
  md: 'h-8 w-8 text-[11.5px]',
};

const FALLBACK_TONES = [
  'bg-lavender text-on-lavender',
  'bg-soft-blue text-on-soft-blue',
  'bg-mint text-on-mint',
  'bg-pink text-on-pink',
  'bg-yellow text-on-yellow',
];

export function getAuthorInitials(name: string): string {
  const parts = name
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  return parts
    .slice(0, 2)
    .map((part) => Array.from(part)[0]?.toUpperCase() ?? '')
    .join('');
}

export function AuthorAvatar({
  name,
  avatarUrl,
  userId,
  size = 'md',
  className = '',
}: AuthorAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const trimmedUrl = typeof avatarUrl === 'string' ? avatarUrl.trim() : '';
  const showImage = Boolean(trimmedUrl) && failedUrl !== trimmedUrl;
  const sizing = SIZE_CLASSES[size];

  if (showImage) {
    return (
      <UserProfileLink
        userId={userId}
        ariaLabel={`View ${name}'s profile`}
        className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent-border)]"
        content={
          <img
            src={trimmedUrl}
            alt=""
            onError={() => setFailedUrl(trimmedUrl)}
            className={`${sizing} shrink-0 rounded-full border border-border object-cover ${className}`}
          />
        }
      />
    );
  }

  const safeName = name.replace(/\s+/g, ' ').trim() || 'User';
  const initials = getAuthorInitials(safeName);
  const toneIndex =
    Array.from(safeName).reduce(
      (sum, char) => sum + (char.codePointAt(0) ?? 0),
      0,
    ) % FALLBACK_TONES.length;

  return (
    <UserProfileLink
      userId={userId}
      ariaLabel={`View ${name}'s profile`}
      className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent-border)]"
      content={
        <span
          aria-hidden="true"
          className={`inline-flex ${sizing} shrink-0 select-none items-center justify-center rounded-full border border-border font-semibold leading-none ${FALLBACK_TONES[toneIndex]} ${className}`}
        >
          {initials}
        </span>
      }
    />
  );
}
