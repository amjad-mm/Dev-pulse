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
  'bg-[#EBE4FF] text-[#4C1D95]',
  'bg-[#E3EEFF] text-[#1E4E8C]',
  'bg-[#DDF5EC] text-[#0B6B51]',
  'bg-[#FBE6F0] text-[#8F2D5B]',
  'bg-[#FFF1D6] text-[#8A5A12]',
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
        className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6d4aff]/40"
        content={
          <img
            src={trimmedUrl}
            alt=""
            onError={() => setFailedUrl(trimmedUrl)}
            className={`${sizing} shrink-0 rounded-full border border-[#e6e7f1] object-cover ${className}`}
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
      className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6d4aff]/40"
      content={
        <span
          aria-hidden="true"
          className={`inline-flex ${sizing} shrink-0 select-none items-center justify-center rounded-full border border-[#e6e7f1] font-semibold leading-none ${FALLBACK_TONES[toneIndex]} ${className}`}
        >
          {initials}
        </span>
      }
    />
  );
}
