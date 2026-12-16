import React from 'react';
import type { LiveBattlePhase } from '../../types/live-battle';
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

export const MockBadge: React.FC<{ className?: string }> = ({ className = '' }) => (
  <Pill tone="yellow" className={className}>
    <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
      smart_toy
    </span>
    Mock
  </Pill>
);

export const SimulationNotice: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    role="note"
    className={`flex items-start gap-2.5 rounded-xl border border-dashed border-[#A9B9F7] bg-soft-blue/40 px-3.5 py-3 font-body-sm text-on-soft-blue ${className}`}
  >
    <span
      className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/75"
      aria-hidden="true"
    >
      <span className="material-symbols-outlined text-[14px]">smart_toy</span>
    </span>
    <p className="min-w-0 break-words">
      <span className="font-title-md">Local simulation. </span>
      Opponents marked <strong>Mock</strong> are simulated by this browser. No WebSocket,
      server, XP, reward receipt, or leaderboard row is involved.
    </p>
  </div>
);

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatAnswerSeconds(ms: number): string {
  return `${(Math.max(0, ms) / 1_000).toFixed(1)}s`;
}

export function phaseLabel(phase: LiveBattlePhase): string {
  switch (phase) {
    case 'waiting':
      return 'Waiting room';
    case 'countdown':
      return 'Starting';
    case 'active':
      return 'In battle';
    case 'completed':
      return 'Results ready';
    default:
      return 'Battle';
  }
}

export function phaseTone(phase: LiveBattlePhase): 'mint' | 'yellow' | 'lavender' | 'neutral' {
  switch (phase) {
    case 'waiting':
      return 'yellow';
    case 'countdown':
      return 'lavender';
    case 'active':
      return 'mint';
    case 'completed':
      return 'neutral';
    default:
      return 'neutral';
  }
}

export function formatLocalTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}
