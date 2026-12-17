import React from 'react';
import type { LiveBattleStatus } from '../../types/live-battle';
import { Pill } from '../ui';

const AVATAR_TONES = [
  'bg-lavender text-on-lavender',
  'bg-mint text-on-mint',
  'bg-yellow text-on-yellow',
  'bg-pink text-on-pink',
  'bg-soft-blue text-on-soft-blue',
];

export function avatarToneClass(seed: string): string {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function initialsForName(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  if (parts.length === 0) return 'DP';
  const first = parts[0]?.charAt(0) ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1]?.charAt(0) ?? '' : '';
  return `${first}${last}`.toUpperCase() || 'DP';
}

export const PlayerAvatar: React.FC<{
  name: string;
  initials: string;
  seed: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ name, initials, seed, size = 'md', className = '' }) => {
  const sizeClass =
    size === 'lg'
      ? 'h-14 w-14 text-[18px]'
      : size === 'sm'
        ? 'h-8 w-8 text-[11px]'
        : 'h-10 w-10 text-[13px]';
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-label-sm font-semibold ${sizeClass} ${avatarToneClass(seed)} ${className}`}
      title={name}
      aria-hidden="true"
    >
      {initials || '?'}
    </span>
  );
};

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatLocalTime(timestamp: number | string): string {
  const date = typeof timestamp === 'number' ? new Date(timestamp) : new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return '—';
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function statusLabel(status: LiveBattleStatus): string {
  switch (status) {
    case 'pending':
      return 'Pending';
    case 'accepted':
      return 'Accepted';
    case 'active':
      return 'Active';
    case 'completed':
      return 'Completed';
    case 'declined':
      return 'Declined';
    case 'cancelled':
      return 'Cancelled';
    default:
      return 'Battle';
  }
}

export function statusTone(
  status: LiveBattleStatus,
): 'mint' | 'yellow' | 'lavender' | 'pink' | 'neutral' {
  switch (status) {
    case 'pending':
      return 'yellow';
    case 'accepted':
      return 'lavender';
    case 'active':
      return 'mint';
    case 'declined':
      return 'pink';
    case 'cancelled':
    case 'completed':
    default:
      return 'neutral';
  }
}

export const StatusPill: React.FC<{ status: LiveBattleStatus }> = ({ status }) => (
  <Pill tone={statusTone(status)}>{statusLabel(status)}</Pill>
);
