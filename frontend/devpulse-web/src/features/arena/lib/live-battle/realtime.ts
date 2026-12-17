import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { LiveBattleLiveStatus } from '../../types/live-battle';
import {
  BATTLE_RECONNECT_BASE_MS,
  BATTLE_RECONNECT_MAX_MS,
  battleChannelName,
} from './engine';

export type BattleConnectionState =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected';

export interface BattlePresence {
  userId: string;
  name?: string;
  ready: boolean;
  status: LiveBattleLiveStatus;
  questionIndex: number;
  solvedCount: number;
  /** Test-cases passed for the player's current question (frontend-only). */
  testsPassed?: number;
  /** Test-cases total for the player's current question (frontend-only). */
  testsTotal?: number;
  online: boolean;
  joinedAt: number;
}

export const BATTLE_REACTION_EMOJIS = ['🔥', '⚡', '👏', '😅'] as const;
export type BattleReactionEmoji = (typeof BATTLE_REACTION_EMOJIS)[number];

export interface BattleReaction {
  userId: string;
  emoji: BattleReactionEmoji;
}

export function isBattleReactionEmoji(value: unknown): value is BattleReactionEmoji {
  return (
    typeof value === 'string' &&
    (BATTLE_REACTION_EMOJIS as readonly string[]).includes(value)
  );
}

export interface BattlePresenceState {
  self: BattlePresence | null;
  opponent: BattlePresence | null;
  members: BattlePresence[];
}

export type BattleSignal =
  | { type: 'ready'; userId: string; ready: boolean }
  | {
      type: 'status';
      userId: string;
      status: LiveBattleLiveStatus;
      questionIndex?: number;
      solvedCount?: number;
      testsPassed?: number;
      testsTotal?: number;
    }
  | { type: 'countdown'; userId: string; endsAt: number }
  | { type: 'forfeit'; userId: string }
  | { type: 'rematch'; userId: string }
  | { type: 'ping'; userId: string };

export interface BattleChannelHandlers {
  battleId: string;
  userId: string;
  initialPresence: BattlePresence;
  onBattleChange?: (payload: unknown) => void;
  onPresence?: (state: BattlePresenceState) => void;
  onSignal?: (signal: BattleSignal) => void;
  onReaction?: (reaction: BattleReaction) => void;
  onStatus?: (state: BattleConnectionState) => void;
  onError?: (message: string) => void;
  reconnectBaseMs?: number;
  reconnectMaxMs?: number;
}

export interface BattleChannelConnection {
  channelName: string;
  setPresence: (presence: BattlePresence) => void;
  send: (signal: BattleSignal) => void;
  sendReaction: (emoji: BattleReactionEmoji) => void;
  unsubscribe: () => void;
  isSubscribed: () => boolean;
}

const LIVE_STATUSES: LiveBattleLiveStatus[] = [
  'idle',
  'coding',
  'testing',
  'submitted',
];

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function normalizePresence(
  value: unknown,
  fallbackUserId = '',
): BattlePresence | null {
  const record = asRecord(value);
  if (!record) return null;
  const userId = asString(record.userId, fallbackUserId).trim();
  if (!userId) return null;
  const status = LIVE_STATUSES.includes(record.status as LiveBattleLiveStatus)
    ? (record.status as LiveBattleLiveStatus)
    : 'idle';
  const testsTotal = Math.max(0, Math.round(asNumber(record.testsTotal, 0)));
  const testsPassed =
    testsTotal > 0
      ? Math.min(testsTotal, Math.max(0, Math.round(asNumber(record.testsPassed, 0))))
      : 0;
  return {
    userId,
    ...(typeof record.name === 'string' && record.name.trim().length > 0
      ? { name: record.name.trim() }
      : {}),
    ready: asBoolean(record.ready),
    status,
    questionIndex: Math.max(0, Math.round(asNumber(record.questionIndex, 0))),
    solvedCount: Math.max(0, Math.round(asNumber(record.solvedCount, 0))),
    testsPassed,
    testsTotal,
    online: asBoolean(record.online, true),
    joinedAt: Math.max(0, Math.round(asNumber(record.joinedAt, Date.now()))),
  };
}

export function normalizeBattleReaction(value: unknown): BattleReaction | null {
  const record = asRecord(value);
  if (!record) return null;
  const userId = asString(record.userId).trim();
  if (!userId) return null;
  if (!isBattleReactionEmoji(record.emoji)) return null;
  return { userId, emoji: record.emoji };
}

export function normalizeBattleSignal(value: unknown): BattleSignal | null {
  const record = asRecord(value);
  if (!record) return null;
  const type = asString(record.type);
  const userId = asString(record.userId).trim();
  if (!userId) return null;

  switch (type) {
    case 'ready':
      return { type, userId, ready: asBoolean(record.ready) };
    case 'status': {
      const status = LIVE_STATUSES.includes(record.status as LiveBattleLiveStatus)
        ? (record.status as LiveBattleLiveStatus)
        : 'idle';
      return {
        type,
        userId,
        status,
        ...(typeof record.questionIndex === 'number'
          ? { questionIndex: Math.max(0, Math.round(record.questionIndex)) }
          : {}),
        ...(typeof record.solvedCount === 'number'
          ? { solvedCount: Math.max(0, Math.round(record.solvedCount)) }
          : {}),
        ...(typeof record.testsTotal === 'number'
          ? { testsTotal: Math.max(0, Math.round(record.testsTotal)) }
          : {}),
        ...(typeof record.testsPassed === 'number'
          ? { testsPassed: Math.max(0, Math.round(record.testsPassed)) }
          : {}),
      };
    }
    case 'countdown': {
      const endsAt = asNumber(record.endsAt, NaN);
      return Number.isFinite(endsAt) ? { type, userId, endsAt } : null;
    }
    case 'forfeit':
    case 'rematch':
    case 'ping':
      return { type, userId };
    default:
      return null;
  }
}

function readPresenceState(channel: RealtimeChannel | null): BattlePresence[] {
  if (!channel || typeof channel.presenceState !== 'function') return [];
  let raw: Record<string, unknown[]>;
  try {
    raw = channel.presenceState() as Record<string, unknown[]>;
  } catch {
    return [];
  }
  const members = new Map<string, BattlePresence>();
  for (const entries of Object.values(raw)) {
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      const presence = normalizePresence(entry);
      if (!presence) continue;
      const existing = members.get(presence.userId);
      if (!existing || presence.joinedAt >= existing.joinedAt) {
        members.set(presence.userId, presence);
      }
    }
  }
  return [...members.values()];
}

/**
 * Room-scoped Supabase Realtime subscription.
 *
 * - `postgres_changes` on `arena_battles` keeps the authoritative status
 *   (`pending → accepted → active → completed/cancelled`) in sync.
 * - `presence` carries Ready + online/offline + live coding status without DB
 *   writes.
 * - `broadcast` carries countdown/status/forfeit signals.
 *
 * The connection re-subscribes with exponential backoff after a channel error
 * and always removes the channel from the client on cleanup.
 */
export function subscribeToBattleChannel(
  client: SupabaseClient,
  handlers: BattleChannelHandlers,
): BattleChannelConnection {
  const channelName = battleChannelName(handlers.battleId);
  const reconnectBaseMs = handlers.reconnectBaseMs ?? BATTLE_RECONNECT_BASE_MS;
  const reconnectMaxMs = handlers.reconnectMaxMs ?? BATTLE_RECONNECT_MAX_MS;

  let channel: RealtimeChannel | null = client.channel(channelName, {
    config: { presence: { key: handlers.userId } },
  });
  let currentPresence: BattlePresence = { ...handlers.initialPresence };
  let closed = false;
  let subscribed = false;
  let reconnectAttempt = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  const clearReconnect = () => {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const emitPresence = () => {
    if (closed) return;
    const members = readPresenceState(channel);
    const self =
      members.find((member) => member.userId === handlers.userId) ??
      (subscribed ? currentPresence : null);
    const opponent =
      members
        .filter((member) => member.userId !== handlers.userId)
        .sort((left, right) => right.joinedAt - left.joinedAt)[0] ?? null;
    handlers.onPresence?.({ self, opponent, members });
  };

  const track = () => {
    if (closed || !subscribed || !channel) return;
    try {
      void Promise.resolve(channel.track(currentPresence)).catch(() => {
        // Presence is best-effort; broadcast/DB changes still drive the UI.
      });
    } catch {
      // Ignore transient track failures during reconnect.
    }
  };

  const scheduleReconnect = () => {
    if (closed || reconnectTimer !== null) return;
    const delay = Math.min(
      reconnectBaseMs * 2 ** reconnectAttempt,
      reconnectMaxMs,
    );
    reconnectAttempt += 1;
    handlers.onStatus?.('reconnecting');
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (closed || !channel) return;
      try {
        channel.subscribe(handleStatus);
      } catch (error) {
        handlers.onError?.(
          error instanceof Error ? error.message : 'Realtime reconnect failed.',
        );
        scheduleReconnect();
      }
    }, delay);
  };

  const handleStatus = (status: string, error?: Error) => {
    if (closed) return;
    if (status === 'SUBSCRIBED') {
      subscribed = true;
      reconnectAttempt = 0;
      clearReconnect();
      handlers.onStatus?.('connected');
      track();
      emitPresence();
      return;
    }
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      subscribed = false;
      handlers.onError?.(
        error?.message ??
          'Live battle connection was interrupted. Reconnecting…',
      );
      scheduleReconnect();
      return;
    }
    if (status === 'CLOSED') {
      subscribed = false;
      if (!closed) scheduleReconnect();
    }
  };

  try {
    channel
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'arena_battles',
          filter: `id=eq.${handlers.battleId}`,
        },
        (payload) => {
          if (!closed) handlers.onBattleChange?.(payload);
        },
      )
      .on('presence', { event: 'sync' }, emitPresence)
      .on('presence', { event: 'join' }, emitPresence)
      .on('presence', { event: 'leave' }, emitPresence)
      .on(
        'broadcast',
        { event: 'battle-signal' },
        (payload: { payload?: unknown }) => {
          const signal = normalizeBattleSignal(payload?.payload);
          if (signal && !closed) handlers.onSignal?.(signal);
        },
      )
      .on(
        'broadcast',
        { event: 'emoji-reaction' },
        (payload: { payload?: unknown }) => {
          const reaction = normalizeBattleReaction(payload?.payload);
          if (reaction && !closed) handlers.onReaction?.(reaction);
        },
      );

    handlers.onStatus?.('connecting');
    channel.subscribe(handleStatus);
  } catch (error) {
    handlers.onError?.(
      error instanceof Error ? error.message : 'Live battle connection failed.',
    );
    handlers.onStatus?.('disconnected');
  }

  return {
    channelName,
    setPresence: (presence) => {
      currentPresence = { ...presence, userId: handlers.userId };
      track();
    },
    send: (signal) => {
      if (closed || !channel) return;
      try {
        void Promise.resolve(
          channel.send({
            type: 'broadcast',
            event: 'battle-signal',
            payload: signal,
          }),
        ).catch(() => {
          // Broadcast is a lightweight signal; DB changes remain authoritative.
        });
      } catch {
        // Ignore transient send failures during reconnect.
      }
    },
    sendReaction: (emoji) => {
      if (closed || !channel || !isBattleReactionEmoji(emoji)) return;
      try {
        void Promise.resolve(
          channel.send({
            type: 'broadcast',
            event: 'emoji-reaction',
            payload: { userId: handlers.userId, emoji },
          }),
        ).catch(() => {
          // Reactions are best-effort and never block the battle.
        });
      } catch {
        // Ignore transient send failures during reconnect.
      }
    },
    unsubscribe: () => {
      if (closed) return;
      closed = true;
      subscribed = false;
      clearReconnect();
      const activeChannel = channel;
      channel = null;
      if (!activeChannel) return;
      try {
        void Promise.resolve(activeChannel.untrack()).catch(() => {});
      } catch {
        // Ignore untrack failures during teardown.
      }
      try {
        void Promise.resolve(activeChannel.unsubscribe()).catch(() => {});
      } catch {
        // Ignore unsubscribe failures during teardown.
      }
      try {
        void Promise.resolve(client.removeChannel(activeChannel)).catch(() => {});
      } catch {
        // Ignore removeChannel failures during teardown.
      }
    },
    isSubscribed: () => subscribed,
  };
}
