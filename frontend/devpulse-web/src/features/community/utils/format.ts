import type { CommunityTag } from '../types';

const TAG_STYLES: Record<CommunityTag, string> = {
  'Show & Tell': 'bg-mint text-on-mint',
  React: 'bg-pink text-on-pink',
  '.NET & SQL': 'bg-lavender text-on-lavender',
  'Career Tips': 'bg-yellow text-on-yellow',
};

export const COMMUNITY_TAGS: CommunityTag[] = [
  'Show & Tell',
  'React',
  '.NET & SQL',
  'Career Tips',
];

export function tagClass(tag: CommunityTag): string {
  return TAG_STYLES[tag];
}

export function formatRelativeTime(value: string): string {
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return '';

  const diffMs = Math.max(0, Date.now() - timestamp);
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;

  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: new Date(timestamp).getFullYear() === new Date().getFullYear()
      ? undefined
      : 'numeric',
  });
}

export function formatDateTime(value: string): string {
  const timestamp = new Date(value);
  if (Number.isNaN(timestamp.getTime())) return '';
  return timestamp.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function roleLabel(role: string): string {
  if (!role) return 'Developer';
  return role.charAt(0).toUpperCase() + role.slice(1);
}
