import React, { useState } from 'react';
import type {
  LiveBattleCompletionReason,
  LiveBattleEntry,
  LiveBattleLiveStatus,
  LiveBattleParticipant,
  LiveBattleStatus,
} from '../../types/live-battle';
import type { BattleConnectionState } from '../../lib/live-battle/realtime';
import { Pill, SecondaryButton } from '../ui';

const AVATAR_TONES = [
  'border border-[color:var(--dp-accent-border)] bg-[var(--dp-accent-soft)] text-[color:var(--dp-accent)]',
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
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}> = ({ name, initials, seed, size = 'md', className = '' }) => {
  const sizeClass =
    size === 'xl'
      ? 'h-20 w-20 text-[24px]'
      : size === 'lg'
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

export const DUELIST_RANKS = [
  'Rookie',
  'Contender',
  'Challenger',
  'Veteran',
  'Elite',
] as const;

export type DuelistRank = (typeof DUELIST_RANKS)[number];

export interface DuelistStanding {
  rank: DuelistRank;
  tier: number;
  xpValue: number;
  xp: string;
}

export function formatXp(value: number): string {
  return `${String(value).replace(/\B(?=(?:\d{3})+(?!\d))/g, ',')} XP`;
}

/**
 * Presentation-only standing for the cinematic intro and results screens.
 * Battle payloads do not carry rank/XP fields (and we do not add queries), so
 * the badge is derived deterministically from the participant identity.
 */
export function duelistStanding(participant: {
  id: string;
  name: string;
}): DuelistStanding {
  const seed = `${participant.id}:${participant.name}`;
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  const xpValue = 240 + (Math.abs(hash) % 3600);
  const tier = Math.min(DUELIST_RANKS.length - 1, Math.floor(xpValue / 800));
  return {
    rank: DUELIST_RANKS[tier],
    tier,
    xpValue,
    xp: formatXp(xpValue),
  };
}

export function nextDuelistRank(standing: DuelistStanding): DuelistRank {
  return DUELIST_RANKS[Math.min(DUELIST_RANKS.length - 1, standing.tier + 1)];
}

export type BattleHistoryOutcome = 'win' | 'loss' | 'draw' | 'cancelled';

export interface BattleHistoryOutcomeInfo {
  outcome: BattleHistoryOutcome;
  letter: 'W' | 'L' | 'D' | 'C';
  label: string;
}

export function battleHistoryOutcome(entry: LiveBattleEntry): BattleHistoryOutcomeInfo {
  if (entry.status === 'completed') {
    if (entry.winnerId === null) {
      return { outcome: 'draw', letter: 'D', label: 'Draw' };
    }
    if (entry.viewerWon) {
      return { outcome: 'win', letter: 'W', label: 'Win' };
    }
    return { outcome: 'loss', letter: 'L', label: 'Loss' };
  }
  if (entry.status === 'declined') {
    return { outcome: 'cancelled', letter: 'C', label: 'Declined — cancelled' };
  }
  return { outcome: 'cancelled', letter: 'C', label: 'Cancelled' };
}

/**
 * Current win streak scanning newest-first history. Cancelled/declined rooms
 * are skipped without breaking the streak; any completed non-win ends it.
 */
export function currentWinStreak(entries: LiveBattleEntry[]): number {
  let streak = 0;
  for (const entry of entries) {
    if (entry.status !== 'completed') continue;
    if (entry.winnerId !== null && entry.viewerWon) {
      streak += 1;
      continue;
    }
    break;
  }
  return streak;
}

export const BattleHistoryPip: React.FC<{
  entry: LiveBattleEntry;
  className?: string;
}> = ({ entry, className = '' }) => {
  const info = battleHistoryOutcome(entry);
  return (
    <span
      className={`lb-history-pip ${className}`}
      data-outcome={info.outcome}
      role="img"
      aria-label={info.label}
      title={info.label}
    >
      {info.letter}
    </span>
  );
};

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

export function liveStatusLabel(status: LiveBattleLiveStatus): string {
  switch (status) {
    case 'coding':
      return 'Coding';
    case 'testing':
      return 'Running tests';
    case 'submitted':
      return 'Submitted';
    case 'idle':
    default:
      return 'Idle';
  }
}

export function liveStatusTone(
  status: LiveBattleLiveStatus,
): 'mint' | 'yellow' | 'lavender' | 'pink' | 'neutral' {
  switch (status) {
    case 'coding':
      return 'lavender';
    case 'testing':
      return 'yellow';
    case 'submitted':
      return 'mint';
    case 'idle':
    default:
      return 'neutral';
  }
}

export const LiveStatusPill: React.FC<{
  status: LiveBattleLiveStatus;
  className?: string;
}> = ({ status, className = '' }) => (
  <Pill tone={liveStatusTone(status)} className={className}>
    <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
      {status === 'submitted'
        ? 'check_circle'
        : status === 'testing'
          ? 'science'
          : status === 'coding'
            ? 'code'
            : 'hourglass_empty'}
    </span>
    {liveStatusLabel(status)}
  </Pill>
);

export function connectionLabel(state: BattleConnectionState): string {
  switch (state) {
    case 'connected':
      return 'Realtime live';
    case 'connecting':
      return 'Connecting…';
    case 'reconnecting':
      return 'Reconnecting…';
    case 'disconnected':
    default:
      return 'Realtime offline';
  }
}

export const ConnectionPill: React.FC<{
  state: BattleConnectionState;
  className?: string;
}> = ({ state, className = '' }) => {
  const toneClass =
    state === 'connected'
      ? 'bg-mint text-on-mint'
      : state === 'connecting'
        ? 'bg-soft-blue text-on-soft-blue'
        : state === 'reconnecting'
          ? 'bg-yellow text-on-yellow'
          : 'border border-border bg-light-surface-subtle text-secondary-text';
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 font-label-sm ${toneClass} ${className}`}
    >
      <span
        className={`h-1.5 w-1.5 shrink-0 rounded-full bg-current ${
          state === 'connecting' || state === 'reconnecting'
            ? 'animate-pulse motion-reduce:animate-none'
            : ''
        }`}
        aria-hidden="true"
      />
      {connectionLabel(state)}
    </span>
  );
};

export function otherParticipant(
  entry: LiveBattleEntry,
  viewerIsChallenger?: boolean,
): LiveBattleParticipant | null {
  if (viewerIsChallenger === undefined) {
    return entry.isChallenger ? entry.opponent : entry.challenger;
  }
  return viewerIsChallenger ? entry.opponent : entry.challenger;
}

export function matchConfigLabel(entry: {
  difficulty: string;
  questionCount: number;
  durationMins: number;
}): string {
  return `${entry.difficulty} · ${entry.questionCount} ${
    entry.questionCount === 1 ? 'question' : 'questions'
  } · ${entry.durationMins} min`;
}

export function completionReasonLabel(reason: LiveBattleCompletionReason | null): string {
  switch (reason) {
    case 'first-solve':
      return 'First verified solution';
    case 'all-solved':
      return 'Fastest full solve';
    case 'timeout':
      return 'Time ran out';
    case 'forfeit':
      return 'Forfeit';
    case 'draw':
      return 'Dead heat';
    case 'cancelled':
      return 'Cancelled before start';
    default:
      return 'Battle complete';
  }
}

export interface BattleResultDescription {
  headline: string;
  detail: string;
  won: boolean;
  draw: boolean;
}

export function describeBattleResult(entry: LiveBattleEntry): BattleResultDescription {
  if (entry.status === 'completed') {
    if (entry.forfeitedBy === entry.challengerId || entry.forfeitedBy === entry.opponentId) {
      if (entry.viewerWon) {
        return {
          headline: 'Victory by forfeit',
          detail: 'Your opponent left the battle.',
          won: true,
          draw: false,
        };
      }
      return {
        headline: 'You forfeited',
        detail: 'Leaving an active battle awards no XP.',
        won: false,
        draw: false,
      };
    }
    if (entry.winnerId === null) {
      return {
        headline: 'Draw',
        detail: 'Neither duelist edged ahead before the final bell.',
        won: false,
        draw: true,
      };
    }
    if (entry.viewerWon) {
      return {
        headline: 'Victory!',
        detail: completionReasonLabel(entry.completionReason),
        won: true,
        draw: false,
      };
    }
    return {
      headline: 'Defeat',
      detail: `${otherParticipant(entry)?.name ?? 'Opponent'} won this battle.`,
      won: false,
      draw: false,
    };
  }
  if (entry.status === 'declined') {
    return {
      headline: 'Challenge declined',
      detail: 'Your opponent declined this challenge.',
      won: false,
      draw: false,
    };
  }
  if (entry.status === 'cancelled') {
    return {
      headline: 'Battle cancelled',
      detail: 'This battle was cancelled before a result was recorded.',
      won: false,
      draw: false,
    };
  }
  if (entry.status === 'active') {
    return {
      headline: 'Battle live',
      detail: 'The shared timer is running.',
      won: false,
      draw: false,
    };
  }
  if (entry.status === 'accepted') {
    return {
      headline: 'Lobby ready',
      detail: 'Both players are in the lobby. Ready up to start the countdown.',
      won: false,
      draw: false,
    };
  }
  return {
    headline: 'Open room',
    detail: 'Waiting for an opponent to join with the room code.',
    won: false,
    draw: false,
  };
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy path.
  }
  try {
    if (typeof document === 'undefined') return false;
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', 'true');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    if (typeof area.select === 'function') area.select();
    if (typeof document.execCommand === 'function') {
      const copied = document.execCommand('copy');
      document.body.removeChild(area);
      return copied;
    }
    document.body.removeChild(area);
  } catch {
    // Clipboard access can be blocked by the browser.
  }
  return false;
}

export const CopyCodeButton: React.FC<{
  code: string;
  className?: string;
  tone?: 'light' | 'dark';
  label?: string;
}> = ({ code, className = '', tone = 'light', label = 'Copy Code' }) => {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleCopy = async () => {
    const ok = await copyToClipboard(code);
    if (ok) {
      setCopied(true);
      setFailed(false);
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      setFailed(true);
      window.setTimeout(() => setFailed(false), 2400);
    }
  };

  if (tone === 'dark') {
    return (
      <button
        type="button"
        onClick={() => void handleCopy()}
        aria-label="Copy room code"
        className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 font-body-sm text-white transition-colors hover:bg-white/20 ${className}`}
      >
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          {copied ? 'check' : 'content_copy'}
        </span>
        {copied ? 'Copied!' : failed ? 'Select & copy' : label}
      </button>
    );
  }

  return (
    <SecondaryButton onClick={() => void handleCopy()} aria-label="Copy room code" className={className}>
      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
        {copied ? 'check' : 'content_copy'}
      </span>
      {copied ? 'Copied!' : failed ? 'Select & copy' : label}
    </SecondaryButton>
  );
};
