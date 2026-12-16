import React from 'react';
import type { LiveBattleRoomView } from '../../types/live-battle';
import {
  formatCategoryLabel,
  formatDifficultyLabel,
  formatDurationLabel,
} from '../../lib/live-battle/config';
import { Panel, Pill, SecondaryButton } from '../ui';
import { MockBadge, PlayerAvatar } from './battle-ui';

export interface BattleCountdownProps {
  room: LiveBattleRoomView;
  now: number;
  busy: boolean;
  onLeave: () => void;
}

export const BattleCountdown: React.FC<BattleCountdownProps> = ({
  room,
  now,
  busy,
  onLeave,
}) => {
  const remainingSec =
    room.countdownEndsAt !== null
      ? Math.max(0, Math.ceil((room.countdownEndsAt - now) / 1_000))
      : 0;

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <Panel className="flex min-w-0 flex-col gap-5 bg-dark-card text-white">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-label-sm uppercase tracking-wide text-lavender">
              Battle starting
            </p>
            <h2 className="mt-1 font-headline-lg text-white">Room {room.code}</h2>
            <p className="mt-1 max-w-2xl font-body-sm text-white/75">
              {formatCategoryLabel(room.config.category)} •{' '}
              {formatDifficultyLabel(room.config.difficulty)} • {room.config.questionCount}{' '}
              questions • {formatDurationLabel(room.config.durationSec)}
            </p>
          </div>
          <Pill tone="lavender">Countdown</Pill>
        </div>

        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-10 text-center">
          <span className="font-label-sm uppercase tracking-[0.2em] text-white/60">
            Get ready
          </span>
          <p
            role="timer"
            aria-live="polite"
            aria-label={`Battle starts in ${Math.max(1, remainingSec)} seconds`}
            className="font-stat-lg-mobile text-6xl leading-none text-white tabular-nums sm:text-7xl"
          >
            {Math.max(1, remainingSec)}
          </p>
          <p className="max-w-md font-body-sm text-white/75">
            The first question opens automatically. The battle timer starts when the
            countdown ends.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {room.players.map((player) => (
            <div
              key={player.playerId}
              className={`flex min-w-0 items-center gap-3 rounded-xl border p-3 ${
                player.isViewer
                  ? 'border-lavender/60 bg-lavender/15'
                  : 'border-white/10 bg-white/5'
              }`}
            >
              <PlayerAvatar
                name={player.name}
                initials={player.initials}
                seed={player.playerId}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-title-md text-white">{player.name}</p>
                <p className="font-label-sm text-white/60">
                  {player.kind === 'mock' ? 'Simulated opponent' : 'You'}
                </p>
              </div>
              {player.kind === 'mock' && <MockBadge />}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <span className="font-label-sm text-white/60">
            Local simulation only. Mock opponents are not real users.
          </span>
          <SecondaryButton onClick={onLeave} disabled={busy} className="w-full sm:w-auto">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              logout
            </span>
            Leave battle
          </SecondaryButton>
        </div>
      </Panel>
    </div>
  );
};
