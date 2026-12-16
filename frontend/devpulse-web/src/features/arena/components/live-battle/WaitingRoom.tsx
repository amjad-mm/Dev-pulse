import React, { useMemo, useState } from 'react';
import type { LiveBattleRoomView } from '../../types/live-battle';
import {
  formatCategoryLabel,
  formatDifficultyLabel,
  formatDurationLabel,
} from '../../lib/live-battle/config';
import { Panel, Pill, PrimaryButton, SecondaryButton } from '../ui';
import { MockBadge, PlayerAvatar } from './battle-ui';

export interface WaitingRoomProps {
  room: LiveBattleRoomView;
  now: number;
  busy: boolean;
  onReady: (ready: boolean) => void;
  onStart: () => void;
  onLeave: () => void;
}

export const WaitingRoom: React.FC<WaitingRoomProps> = ({
  room,
  now,
  busy,
  onReady,
  onStart,
  onLeave,
}) => {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const viewer = room.players.find((player) => player.isViewer);
  const host = room.players.find((player) => player.playerId === room.hostId);
  const viewerIsHost = room.hostId === room.viewerId;
  const allReady = room.players.length >= 2 && room.players.every((player) => player.ready);
  const canStart = viewerIsHost && allReady && room.pendingMockCount === 0;
  const autoStartInSec =
    room.autoStartAt !== null
      ? Math.max(0, Math.ceil((room.autoStartAt - now) / 1_000))
      : null;

  const sortedPlayers = useMemo(
    () =>
      room.players.slice().sort((a, b) => {
        if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
        if (a.isViewer !== b.isViewer) return a.isViewer ? -1 : 1;
        return a.name.localeCompare(b.name);
      }),
    [room.players],
  );

  const statusText = (() => {
    if (room.pendingMockCount > 0) {
      return `${room.pendingMockCount} mock opponent${
        room.pendingMockCount === 1 ? '' : 's'
      } joining and getting ready…`;
    }
    if (room.players.length < 2) {
      return 'At least 2 players are needed before the battle can start.';
    }
    if (!allReady) {
      return viewerIsHost
        ? 'Everyone must be ready before you can start.'
        : 'Ready up and the mock host will start automatically.';
    }
    if (viewerIsHost) return 'Everyone is ready. You can start the battle.';
    return autoStartInSec !== null && autoStartInSec > 0
      ? `Everyone is ready. The mock host starts in ${autoStartInSec}s.`
      : 'Everyone is ready. The mock host is starting the battle…';
  })();

  const copyCode = async () => {
    setCopyStatus('idle');
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(room.code);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('error');
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {copyStatus === 'copied'
          ? 'Room code copied to the clipboard.'
          : copyStatus === 'error'
            ? 'The room code could not be copied. Select it manually.'
            : ''}
      </p>

      <Panel className="flex min-w-0 flex-col gap-4 bg-dark-card text-white">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-label-sm uppercase tracking-wide text-lavender">
              Waiting room
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h2 className="font-headline-lg text-white">Room {room.code}</h2>
              <Pill tone="yellow">Waiting for players</Pill>
            </div>
            <p className="mt-1 max-w-2xl break-words font-body-sm text-white/75">
              {formatCategoryLabel(room.config.category)} •{' '}
              {formatDifficultyLabel(room.config.difficulty)} • {room.config.questionCount}{' '}
              questions • {formatDurationLabel(room.config.durationSec)}. Opponents are
              labelled as mock and run only in this browser.
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <PrimaryButton
              tone="inverse"
              onClick={() => void copyCode()}
              className="w-full sm:w-auto"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                content_copy
              </span>
              Copy room code
            </PrimaryButton>
            <SecondaryButton onClick={onLeave} disabled={busy} className="w-full sm:w-auto">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                logout
              </span>
              Leave room
            </SecondaryButton>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-xl border border-white/10 bg-white/10 px-4 py-2 font-code text-2xl tracking-[0.25em] text-white">
            {room.code}
          </span>
          <span className="font-label-sm text-white/65">
            This code identifies your local room for this browser session.
          </span>
        </div>
      </Panel>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <Panel
          as="section"
          aria-labelledby="waiting-players-heading"
          className="flex min-w-0 flex-col gap-3 xl:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 id="waiting-players-heading" className="font-headline-md text-primary-text">
                Players ({room.players.length}/4)
              </h2>
              <p className="mt-0.5 font-body-sm text-secondary-text">
                Host: {host?.name ?? 'Unknown'}
                {host?.kind === 'mock' ? ' (mock)' : ''}
              </p>
            </div>
            <Pill tone={allReady ? 'mint' : 'yellow'}>
              {allReady ? 'All ready' : 'Not ready yet'}
            </Pill>
          </div>

          <ul className="flex min-w-0 flex-col gap-2">
            {sortedPlayers.map((player) => (
              <li
                key={player.playerId}
                className={`flex min-w-0 flex-wrap items-center gap-3 rounded-xl border p-3 ${
                  player.isViewer
                    ? 'border-lavender bg-lavender/20'
                    : 'border-border bg-light-surface-subtle'
                }`}
              >
                <PlayerAvatar
                  name={player.name}
                  initials={player.initials}
                  seed={player.playerId}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 truncate font-title-md text-primary-text">
                      {player.name}
                    </p>
                    {player.isHost && <Pill tone="lavender">Host</Pill>}
                    {player.isViewer && <Pill tone="soft-blue">You</Pill>}
                    {player.kind === 'mock' && <MockBadge />}
                  </div>
                  <p className="font-label-sm text-secondary-text">
                    {player.kind === 'mock'
                      ? 'Simulated opponent • local only'
                      : 'Local player profile'}
                  </p>
                </div>
                <Pill tone={player.ready ? 'mint' : 'neutral'}>
                  {player.ready ? 'Ready' : 'Not ready'}
                </Pill>
              </li>
            ))}

            {room.pendingMockCount > 0 &&
              Array.from({ length: room.pendingMockCount }).map((_value, index) => (
                <li
                  key={`pending-${index}`}
                  className="flex min-w-0 items-center gap-3 rounded-xl border border-dashed border-border bg-light-surface p-3"
                  aria-hidden="true"
                >
                  <span className="h-10 w-10 animate-pulse rounded-full bg-light-surface-subtle motion-reduce:animate-none" />
                  <div className="min-w-0 flex-1">
                    <span className="block h-3.5 w-28 max-w-full animate-pulse rounded-full bg-light-surface-subtle motion-reduce:animate-none" />
                    <span className="mt-2 block h-2.5 w-40 max-w-full animate-pulse rounded-full bg-light-surface-subtle motion-reduce:animate-none" />
                  </div>
                  <Pill tone="neutral">Joining…</Pill>
                </li>
              ))}
          </ul>

          <p role="status" aria-live="polite" className="font-body-sm text-secondary-text">
            {statusText}
          </p>
        </Panel>

        <Panel
          as="section"
          aria-labelledby="waiting-controls-heading"
          className="flex min-w-0 flex-col gap-4 xl:col-span-5"
        >
          <div className="min-w-0">
            <h2 id="waiting-controls-heading" className="font-headline-md text-primary-text">
              Ready check
            </h2>
            <p className="mt-1 font-body-sm text-secondary-text">
              {viewerIsHost
                ? 'You are the host. Ready up, wait for the mock opponents, then start.'
                : `${host?.name ?? 'The mock host'} (mock) will start automatically once everyone is ready.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-light-surface-subtle p-3">
            <span className="font-body-sm text-secondary-text">Your status:</span>
            <Pill tone={viewer?.ready ? 'mint' : 'yellow'}>
              {viewer?.ready ? 'Ready' : 'Not ready'}
            </Pill>
          </div>

          <div className="flex flex-col gap-2">
            <PrimaryButton
              onClick={() => onReady(!(viewer?.ready ?? false))}
              disabled={busy}
              aria-busy={busy}
              className="w-full"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {viewer?.ready ? 'cancel' : 'check_circle'}
              </span>
              {viewer?.ready ? 'Set as not ready' : "I'm ready"}
            </PrimaryButton>

            {viewerIsHost && (
              <PrimaryButton
                onClick={onStart}
                disabled={busy || !canStart}
                aria-busy={busy}
                className="w-full"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  play_arrow
                </span>
                {canStart ? 'Start battle' : 'Waiting to start'}
              </PrimaryButton>
            )}
          </div>

          <ul className="flex flex-col gap-2 font-body-sm text-secondary-text">
            <li className="flex items-start gap-2">
              <span
                className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]"
                aria-hidden="true"
              >
                groups
              </span>
              <span>Minimum 2 players. Room capacity is 4 players.</span>
            </li>
            <li className="flex items-start gap-2">
              <span
                className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]"
                aria-hidden="true"
              >
                smart_toy
              </span>
              <span>
                Mock opponents join on a fixed local schedule and become ready automatically.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span
                className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]"
                aria-hidden="true"
              >
                timer
              </span>
              <span>
                The {formatDurationLabel(room.config.durationSec)} battle timer starts after a
                3-second countdown.
              </span>
            </li>
          </ul>

          {viewerIsHost && !canStart && (
            <p className="rounded-xl bg-yellow/60 p-3 font-body-sm text-on-yellow">
              {room.pendingMockCount > 0
                ? 'Waiting for mock opponents to join and ready up.'
                : !allReady
                  ? 'Everyone must be ready before you can start.'
                  : 'At least 2 players are needed to start.'}
            </p>
          )}
        </Panel>
      </div>
    </div>
  );
};
