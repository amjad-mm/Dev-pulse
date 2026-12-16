import { useMemo, useState } from 'react';
import { cn } from '@/utils/cn';
import { parsePresetAvatar } from '../lib/avatar-presets';
import { getDefaultVoxelAvatar, parseVoxelAvatar } from '../lib/voxel-avatars';
import { AvatarIllustration } from './AvatarIllustration';
import { VoxelAvatar } from './VoxelAvatar';

export type UserAvatarSize = 'sm' | 'md' | 'lg' | 'xl';

export interface UserAvatarProps {
  avatarUrl?: string | null;
  name?: string | null;
  size?: UserAvatarSize;
  className?: string;
  /** Extra label context for screen readers, e.g. "your avatar". */
  alt?: string;
}

const SIZE_CLASSES: Record<UserAvatarSize, string> = {
  sm: 'h-8 w-8 text-[10px]',
  md: 'h-9 w-9 text-[11px]',
  lg: 'h-14 w-14 text-base',
  xl: 'h-24 w-24 text-2xl',
};

const MONOGRAM_GRADIENTS = [
  'linear-gradient(135deg, #e0e7ff 0%, #a5b4fc 100%)',
  'linear-gradient(135deg, #d1fae5 0%, #6ee7b7 100%)',
  'linear-gradient(135deg, #fef3c7 0%, #fcd34d 100%)',
  'linear-gradient(135deg, #ffe4e6 0%, #fda4af 100%)',
  'linear-gradient(135deg, #e0f2fe 0%, #7dd3fc 100%)',
  'linear-gradient(135deg, #ede9fe 0%, #c4b5fd 100%)',
] as const;

function initialsFromName(name: string | null | undefined): string {
  const parts = (name ?? '')
    .replace(/@.*$/, '')
    .split(/[\s._-]+/)
    .filter(Boolean);
  if (parts.length === 0) return 'DP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

/**
 * Renders, in order of preference:
 *   1. a voxel pixel avatar (`voxel:<id>`, legacy ids/paths, or the default),
 *   2. a hand-crafted preset illustration (`preset:<id>:<backdrop>`),
 *   3. an uploaded photo (`data:image/*`) or hosted `https://` image,
 *   4. a clean initials monogram.
 *
 * Empty or unrecognised values resolve to the default Dev Rookie voxel so
 * every surface — profile, navbar, sidebar — always shows the chosen avatar.
 */
export function UserAvatar({
  avatarUrl,
  name,
  size = 'md',
  className,
  alt,
}: UserAvatarProps) {
  const source = avatarUrl?.trim() ?? '';
  const preset = useMemo(() => parsePresetAvatar(source || null), [source]);
  const voxel = useMemo(() => {
    if (preset) return null;
    if (source.startsWith('data:image/')) return null;
    if (/^https?:\/\//i.test(source)) return null;
    return parseVoxelAvatar(source) ?? getDefaultVoxelAvatar();
  }, [preset, source]);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage =
    !preset && !voxel && source.length > 0 && failedSrc !== source;
  const initials = useMemo(() => initialsFromName(name), [name]);
  const gradient = useMemo(() => {
    let hash = 0;
    const key = name ?? 'DevPulse';
    for (let i = 0; i < key.length; i += 1) {
      hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
    }
    return MONOGRAM_GRADIENTS[hash % MONOGRAM_GRADIENTS.length];
  }, [name]);

  const label = alt ?? (name ? `${name} avatar` : 'User avatar');

  if (voxel) {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 overflow-hidden rounded-full border border-border bg-light-surface-subtle',
          SIZE_CLASSES[size],
          className,
        )}
        aria-label={label}
        role="img"
      >
        <VoxelAvatar
          source={voxel}
          label={label}
          className="h-full w-full rounded-full"
          animate={false}
        />
      </span>
    );
  }

  if (preset) {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 overflow-hidden rounded-full ring-1 ring-border',
          SIZE_CLASSES[size],
          className,
        )}
        aria-label={label}
        role="img"
      >
        <AvatarIllustration
          presetId={preset.presetId}
          backdropId={preset.backdropId}
          className="h-full w-full"
        />
      </span>
    );
  }

  if (showImage) {
    return (
      <img
        src={source}
        alt={label}
        onError={() => setFailedSrc(source)}
        className={cn(
          'shrink-0 rounded-full object-cover ring-1 ring-border',
          SIZE_CLASSES[size],
          className,
        )}
      />
    );
  }

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-bold tracking-tight text-[#1f2937] ring-1 ring-border',
        SIZE_CLASSES[size],
        className,
      )}
      style={{ backgroundImage: gradient }}
      aria-label={label}
      role="img"
    >
      {initials}
    </span>
  );
}
