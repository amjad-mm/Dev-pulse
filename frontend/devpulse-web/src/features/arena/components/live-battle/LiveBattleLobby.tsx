import React, { useState } from 'react';
import type { LiveBattleEntry } from '../../types/live-battle';
import type {
  BattleConnectionState,
  BattlePresence,
} from '../../lib/live-battle/realtime';
import { countdownLabel } from '../../lib/live-battle/engine';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import {
  ConfirmDialog,
  FOCUS_RING_DARK,
  Panel,
  Pill,
  PrimaryButton,
  SecondaryButton,
} from '../ui';
import {
  ConnectionPill,
  CopyCodeButton,
  PlayerAvatar,
  StatusPill,
  initialsForName,
  matchConfigLabel,
  otherParticipant,
} from './battle-ui';

export interface LiveBattleLobbyProps {
  entry: LiveBattleEntry;
  now: number;
  busy: boolean;
  connection: BattleConnectionState;
  opponentPresence: BattlePresence | null;
  myReady: boolean;
  opponentReady: boolean;
  countdownEndsAt: number | null;
  onRespond: (accept: boolean) => void;
  onCancel: () => void;
  onReadyChange: (ready: boolean) => void;
}

const DARK_OUTLINE_BUTTON = `inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/20 bg-white/5 px-4 font-body-sm text-white transition-colors hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING_DARK}`;

export const LiveBattleLobby: React.FC<LiveBattleLobbyProps> = ({
  entry,
  now,
  busy,
  connection,
  opponentPresence,
  myReady,
  opponentReady,
  countdownEndsAt,
  onRespond,
  onCancel,
  onReadyChange,
}) => {
  const [cancelOpen, setCancelOpen] = useState(false);

  const me = entry.isChallenger
    ? entry.challenger
    : (entry.opponent ?? entry.challenger);
  const other = otherParticipant(entry);
  const otherName = other?.name ?? 'Opponent';
  const isPending = entry.status === 'pending';
  const isAccepted = entry.status === 'accepted';
  const isOpenRoom = isPending && !entry.opponentId;
  const isIncomingInvite = isPending && entry.isOpponent && Boolean(entry.opponentId);

  const opponentOnline = Boolean(opponentPresence?.online);
  const countdown = isAccepted ? countdownLabel(countdownEndsAt, now) : null;

  const handleConfirmCancel = () => {
    setCancelOpen(false);
    onCancel();
  };

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <Panel className="relative flex min-w-0 flex-col gap-5 overflow-hidden bg-dark-card text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-lavender/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-mint/10 blur-3xl"
        />

        <div className="relative flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Pill tone="lavender" className="uppercase tracking-[0.12em]">
              {isAccepted ? 'VS Lobby' : entry.isOpponent ? 'Incoming challenge' : 'Battle room'}
            </Pill>
            <StatusPill status={entry.status} />
          </div>
          <ConnectionPill state={connection} />
        </div>

        <div className="relative grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-5">
          <LobbyDuelist
            userId={me.id}
            name={me.name}
            seed={me.id}
            roleLabel="You"
            ready={myReady}
            online
            waitingLabel="Not ready"
            statusText={myReady ? 'Ready' : 'Waiting'}
          />
          <div className="flex min-w-0 flex-col items-center gap-2">
            <span className="arena-vs" aria-hidden="true">
              VS
            </span>
            <span className="font-label-sm uppercase tracking-[0.18em] text-white/45">
              1v1
            </span>
          </div>
          <LobbyDuelist
            userId={other?.id}
            name={otherName}
            seed={other?.id ?? entry.id}
            roleLabel={other ? 'Opponent' : 'Open slot'}
            ready={opponentReady}
            online={opponentOnline}
            align="right"
            waitingLabel={other ? 'Not ready' : 'Waiting for a challenger'}
            statusText={
              !other
                ? 'Open slot'
                : !opponentPresence
                  ? 'Connecting…'
                  : opponentReady
                    ? 'Ready'
                    : 'Waiting'
            }
          />
        </div>

        <div className="relative flex min-w-0 flex-wrap items-center justify-center gap-2">
          <Pill tone="soft-blue">
            {matchConfigLabel(entry)}
          </Pill>
          {entry.questions.map((question, index) => (
            <Pill key={question.id} tone={index === 0 ? 'soft-blue' : 'lavender'}>
              Q{index + 1}: {question.title}
            </Pill>
          ))}
        </div>

        {isPending && isOpenRoom && (
          <div className="relative flex min-w-0 flex-col items-center gap-3 rounded-2xl border border-dashed border-white/20 bg-white/[0.04] px-4 py-5 text-center">
            <p className="font-label-sm uppercase tracking-[0.18em] text-white/50">
              Share this 6-digit room code
            </p>
            <p
              className="select-all font-code text-3xl font-semibold tracking-[0.32em] text-white sm:text-4xl"
              aria-label={`Room code ${entry.roomCode}`}
            >
              {entry.roomCode}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <CopyCodeButton code={entry.roomCode} tone="dark" />
              <button
                type="button"
                disabled={busy}
                onClick={() => setCancelOpen(true)}
                className={DARK_OUTLINE_BUTTON}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  close
                </span>
                Cancel room
              </button>
            </div>
            <p className="max-w-md font-body-sm text-white/60">
              Waiting for an opponent to enter this code. You can stay here while they join —
              the lobby updates in real time.
            </p>
          </div>
        )}

        {isPending && !isOpenRoom && !isIncomingInvite && (
          <div className="relative flex min-w-0 flex-col items-center gap-3 rounded-2xl border border-dashed border-white/20 bg-white/[0.04] px-4 py-5 text-center">
            <span
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-lavender"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined animate-pulse text-[22px] motion-reduce:animate-none">
                hourglass_top
              </span>
            </span>
            <p className="font-title-md text-white">
              Waiting for{' '}
              <UserProfileLink
                userId={other?.id}
                content={
                  <span className="transition-colors hover:text-white/80">
                    {otherName}
                  </span>
                }
                className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              />{' '}
              to accept
            </p>
            <p className="max-w-md font-body-sm text-white/60">
              Your direct invite is on its way. Once they accept, you will both enter the VS
              lobby to ready up.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => setCancelOpen(true)}
              className={DARK_OUTLINE_BUTTON}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                close
              </span>
              Cancel challenge
            </button>
          </div>
        )}

        {isIncomingInvite && (
          <div className="relative flex min-w-0 flex-col items-center gap-3 rounded-2xl border border-white/15 bg-white/[0.06] px-4 py-5 text-center">
            <p className="font-title-md text-white">
              <UserProfileLink
                userId={entry.challenger.id}
                content={
                  <span className="transition-colors hover:text-white/80">
                    {entry.challenger.name}
                  </span>
                }
                className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              />{' '}
              challenged you to a live battle
            </p>
            <p className="max-w-md font-body-sm text-white/65">
              Accept to enter the VS lobby and ready up. Accepting does not start the timer —
              both players must ready up first.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <PrimaryButton
                tone="mint"
                disabled={busy}
                onClick={() => onRespond(true)}
                aria-busy={busy}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  check
                </span>
                Accept challenge
              </PrimaryButton>
              <SecondaryButton disabled={busy} onClick={() => onRespond(false)}>
                Decline
              </SecondaryButton>
            </div>
          </div>
        )}

        {isAccepted && (
          <div className="relative flex min-w-0 flex-col gap-3 rounded-2xl border border-white/15 bg-white/[0.05] px-4 py-4">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-title-md text-white">
                  {bothReadyLabel(myReady, opponentReady)}
                </p>
                <p className="mt-0.5 font-body-sm text-white/60">
                  {myReady
                    ? 'You are ready. You can toggle back until the countdown begins.'
                    : 'Hit ready when you are set. The battle starts once both duelists are ready.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <PrimaryButton
                  tone={myReady ? 'mint' : 'inverse'}
                  aria-pressed={myReady}
                  disabled={busy}
                  onClick={() => onReadyChange(!myReady)}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {myReady ? 'check_circle' : 'radio_button_unchecked'}
                  </span>
                  {myReady ? "You're Ready!" : 'Ready Up'}
                </PrimaryButton>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setCancelOpen(true)}
                  className={DARK_OUTLINE_BUTTON}
                >
                  Cancel battle
                </button>
              </div>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Pill tone={myReady ? 'mint' : 'neutral'}>
                You: {myReady ? 'Ready' : 'Not ready'}
              </Pill>
              <Pill tone={opponentReady ? 'mint' : 'neutral'}>
                {otherName}:{' '}
                {!opponentPresence ? 'Connecting…' : opponentReady ? 'Ready' : 'Not ready'}
              </Pill>
              <span className="inline-flex items-center gap-1.5 font-label-sm text-white/55">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    opponentOnline ? 'bg-green' : 'bg-yellow'
                  }`}
                  aria-hidden="true"
                />
                {opponentOnline ? `${otherName} online` : `${otherName} offline`}
              </span>
            </div>
          </div>
        )}

        {countdown && (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm motion-reduce:backdrop-blur-none"
            role="status"
            aria-live="assertive"
            aria-atomic="true"
          >
            <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-3xl border border-white/15 bg-dark-card px-6 py-8 text-center text-white shadow-2xl">
              <span className="font-label-sm uppercase tracking-[0.24em] text-lavender">
                Battle starting
              </span>
              <span
                key={countdown}
                className={`font-display text-7xl font-extrabold leading-none tracking-tight sm:text-8xl ${
                  countdown === 'BATTLE!' ? 'text-mint' : 'text-white'
                } animate-pulse motion-reduce:animate-none`}
              >
                {countdown}
              </span>
              <span className="font-body-sm text-white/60">
                {countdown === 'BATTLE!' ? 'Timer is starting…' : 'Get your fingers ready.'}
              </span>
            </div>
          </div>
        )}
      </Panel>

      <ConfirmDialog
        open={cancelOpen}
        title={isAccepted ? 'Cancel this battle?' : 'Cancel this battle room?'}
        description={
          isAccepted
            ? 'Both players will return to the battle hub. Cancelling before the battle starts awards 0 XP to everyone.'
            : 'The room will be closed and its room code will stop working. This cannot be undone.'
        }
        confirmLabel={isAccepted ? 'Cancel battle' : 'Cancel room'}
        cancelLabel="Keep it open"
        tone="danger"
        busy={busy}
        onCancel={() => setCancelOpen(false)}
        onConfirm={handleConfirmCancel}
      />
    </div>
  );
};

function bothReadyLabel(myReady: boolean, opponentReady: boolean): string {
  if (myReady && opponentReady) return 'Both ready — starting countdown!';
  if (myReady) return 'You are ready. Waiting for your opponent…';
  if (opponentReady) return 'Your opponent is ready. Ready up to start!';
  return 'Ready check';
}

const LobbyDuelist: React.FC<{
  userId?: string | null;
  name: string;
  seed: string;
  roleLabel: string;
  ready: boolean;
  online: boolean;
  waitingLabel: string;
  statusText: string;
  align?: 'left' | 'right';
}> = ({
  userId,
  name,
  seed,
  roleLabel,
  ready,
  online,
  waitingLabel,
  statusText,
  align = 'left',
}) => (
  <div
    className={`flex min-w-0 flex-col items-center gap-2 text-center ${
      align === 'right' ? 'sm:items-end sm:text-right' : 'sm:items-start sm:text-left'
    }`}
  >
    <UserProfileLink
      userId={userId}
      ariaLabel={`View ${name}'s profile`}
      className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
      content={
        <PlayerAvatar
          name={name}
          initials={initialsForName(name)}
          seed={seed}
          size="lg"
          className={ready ? 'ring-4 ring-mint/60' : 'ring-2 ring-white/10'}
        />
      }
    />
    <div className="min-w-0 max-w-full">
      <p className="truncate font-title-md text-white" title={name}>
        <UserProfileLink
          userId={userId}
          content={
            <span className="transition-colors hover:text-white/80">
              {name}
            </span>
          }
          className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        />
      </p>
      <p className="font-label-sm uppercase tracking-[0.14em] text-white/45">{roleLabel}</p>
    </div>
    <div className="flex flex-wrap items-center justify-center gap-1.5">
      <Pill tone={ready && online ? 'mint' : 'neutral'}>
        {ready && online ? 'Ready' : waitingLabel}
      </Pill>
      <span className="inline-flex items-center gap-1 font-label-sm text-white/50">
        <span
          className={`h-1.5 w-1.5 rounded-full ${online ? 'bg-green' : 'bg-yellow'}`}
          aria-hidden="true"
        />
        {statusText}
      </span>
    </div>
  </div>
);
