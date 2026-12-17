import React, { useEffect, useRef, useState } from 'react';
import type { LiveBattleEntry } from '../../types/live-battle';
import type {
  BattleConnectionState,
  BattlePresence,
} from '../../lib/live-battle/realtime';
import {
  BATTLE_COUNTDOWN_SECONDS,
  BATTLE_INTRO_MS,
  countdownLabel,
} from '../../lib/live-battle/engine';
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
  PlayerAvatar,
  StatusPill,
  copyToClipboard,
  duelistStanding,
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

const ARRIVAL_SEQUENCE_MS = 1300;
const COPY_FEEDBACK_MS = 1800;
const CONFETTI_MS = 900;
const TIP_ROTATE_MS = 4200;

const LOBBY_TIPS = [
  'Ready up together — the 10:00 clock starts only after both duelists are set.',
  'Run Code checks the sample tests. Submit Solution locks in your final answer.',
  'The first verified solution ends the battle instantly — correctness beats speed.',
  'Share the room code on WhatsApp so your opponent can jump straight into the VS lobby.',
  'Both duelists see live status updates while the shared timer runs.',
] as const;

const COPY_CONFETTI = [
  { x: '-36px', y: '-42px', rotate: '-70deg', delay: '0ms', color: '#e8632b', width: '5px', height: '9px' },
  { x: '8px', y: '-50px', rotate: '40deg', delay: '20ms', color: '#34d399', width: '6px', height: '6px' },
  { x: '38px', y: '-30px', rotate: '90deg', delay: '10ms', color: '#fbbf24', width: '5px', height: '10px' },
  { x: '-46px', y: '-12px', rotate: '-110deg', delay: '35ms', color: '#f43f5e', width: '4px', height: '8px' },
  { x: '46px', y: '-6px', rotate: '60deg', delay: '0ms', color: '#d9531e', width: '5px', height: '9px' },
  { x: '-28px', y: '-52px', rotate: '20deg', delay: '25ms', color: '#f59e0b', width: '4px', height: '4px' },
  { x: '26px', y: '-54px', rotate: '-40deg', delay: '40ms', color: '#6ee7b7', width: '4px', height: '4px' },
  { x: '-10px', y: '-56px', rotate: '120deg', delay: '15ms', color: '#fde68a', width: '3px', height: '7px' },
  { x: '54px', y: '2px', rotate: '140deg', delay: '30ms', color: '#e8632b', width: '4px', height: '8px' },
  { x: '-56px', y: '4px', rotate: '-30deg', delay: '5ms', color: '#34d399', width: '4px', height: '8px' },
] as const;

const COUNTDOWN_SHARDS = Array.from({ length: 18 }, (_, index) => {
  const angle = (index / 18) * Math.PI * 2;
  const distance = 62 + (index % 4) * 22;
  return {
    x: `${Math.round(Math.cos(angle) * distance)}px`,
    y: `${Math.round(Math.sin(angle) * distance)}px`,
    rotate: `${(index % 2 === 0 ? 1 : -1) * (70 + index * 17)}deg`,
    size: `${5 + (index % 3) * 3}px`,
    delay: `${(index % 5) * 14}ms`,
  };
});

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return true;
  if (
    typeof document !== 'undefined' &&
    document.documentElement.dataset.reduceMotion === 'true'
  ) {
    return true;
  }
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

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
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [copyNonce, setCopyNonce] = useState(0);
  const [confettiActive, setConfettiActive] = useState(false);
  const [arrivalActive, setArrivalActive] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);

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
  const countdownRemainingMs =
    isAccepted && typeof countdownEndsAt === 'number' ? countdownEndsAt - now : null;
  const introActive =
    countdownRemainingMs !== null &&
    countdownRemainingMs > BATTLE_COUNTDOWN_SECONDS * 1000;
  const introDuration = `${BATTLE_INTRO_MS}ms`;
  const difficultyKey = entry.difficulty.toLowerCase();
  const bothReady = myReady && opponentReady;
  const introOther =
    other ?? {
      id: entry.id,
      name: 'Opponent',
      avatar: '',
      batch: '',
    };
  const myStanding = duelistStanding(me);
  const otherStanding = duelistStanding(introOther);
  const arrivalTarget = other
    ? `${other.id}:${isAccepted ? 'in' : 'invited'}`
    : '';
  const whatsAppShareUrl = `https://wa.me/?text=Join%20my%20DevPulse%20battle%3A%20${encodeURIComponent(entry.roomCode)}`;

  const copyTimerRef = useRef<number | null>(null);
  const confettiTimerRef = useRef<number | null>(null);
  const arrivalTimerRef = useRef<number | null>(null);
  const previousArrivalTargetRef = useRef(arrivalTarget);

  useEffect(() => {
    const previous = previousArrivalTargetRef.current;
    previousArrivalTargetRef.current = arrivalTarget;
    if (!arrivalTarget || previous === arrivalTarget) return;
    if (!arrivalTarget.endsWith(':in')) return;
    setArrivalActive(true);
    if (arrivalTimerRef.current !== null) window.clearTimeout(arrivalTimerRef.current);
    arrivalTimerRef.current = window.setTimeout(() => {
      setArrivalActive(false);
      arrivalTimerRef.current = null;
    }, ARRIVAL_SEQUENCE_MS);
  }, [arrivalTarget]);

  useEffect(() => {
    if (!isOpenRoom) return;
    if (prefersReducedMotion()) return;
    const timer = window.setInterval(() => {
      setTipIndex((index) => (index + 1) % LOBBY_TIPS.length);
    }, TIP_ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [isOpenRoom]);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (confettiTimerRef.current !== null) {
        window.clearTimeout(confettiTimerRef.current);
      }
      if (arrivalTimerRef.current !== null) {
        window.clearTimeout(arrivalTimerRef.current);
      }
    },
    [],
  );

  const handleConfirmCancel = () => {
    setCancelOpen(false);
    onCancel();
  };

  const handleCopyCode = async () => {
    if (!entry.roomCode) return;
    const ok = await copyToClipboard(entry.roomCode);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    if (confettiTimerRef.current !== null) {
      window.clearTimeout(confettiTimerRef.current);
    }
    if (ok) {
      setCopyState('copied');
      setCopyNonce((value) => value + 1);
      setConfettiActive(true);
      copyTimerRef.current = window.setTimeout(() => {
        setCopyState('idle');
        copyTimerRef.current = null;
      }, COPY_FEEDBACK_MS);
      confettiTimerRef.current = window.setTimeout(() => {
        setConfettiActive(false);
        confettiTimerRef.current = null;
      }, CONFETTI_MS);
    } else {
      setCopyState('failed');
      copyTimerRef.current = window.setTimeout(() => {
        setCopyState('idle');
        copyTimerRef.current = null;
      }, 2400);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <Panel
        className={`lb-lobby-panel lb-lobby-tone-${difficultyKey} relative flex min-w-0 flex-col gap-5 overflow-hidden bg-dark-card text-white`}
      >
        <div className="lb-lobby-backdrop" aria-hidden="true">
          <div className="lb-lobby-glow lb-lobby-glow--left" />
          <div className="lb-lobby-glow lb-lobby-glow--right" />
          <div className="lb-lobby-grid-lines" />
          <div className="lb-lobby-floor" />
        </div>
        {arrivalActive && <div className="lb-arrival-vignette" aria-hidden="true" />}

        <div className="relative z-10 flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Pill tone="lavender" className="uppercase tracking-[0.12em]">
              {isAccepted ? 'VS Lobby' : entry.isOpponent ? 'Incoming challenge' : 'Battle room'}
            </Pill>
            <StatusPill status={entry.status} />
          </div>
          <ConnectionPill state={connection} />
        </div>

        <div className="lb-lobby-stage relative z-10 grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-1.5 sm:gap-4">
          <LobbyDuelist
            userId={me.id}
            name={me.name}
            seed={me.id}
            roleLabel="You"
            ready={myReady}
            online
            waitingLabel="Not ready"
            statusText={myReady ? 'Ready' : 'Waiting'}
            side="left"
          />
          <div className="flex min-w-0 flex-col items-center justify-center gap-2">
            <div
              className="lb-vs-emblem"
              data-armed={bothReady ? 'true' : 'false'}
              data-arrival={arrivalActive ? 'true' : 'false'}
              aria-hidden="true"
            >
              <span className="lb-vs-emblem__ring" />
              <span className="lb-vs-emblem__text font-display">VS</span>
            </div>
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
            side="right"
            empty={!other}
            arrival={arrivalActive}
            typeOut={arrivalActive}
          />
        </div>

        <div className="lb-lobby-briefing relative z-10 flex min-w-0 flex-wrap items-center justify-center gap-2">
          <span className="lb-lobby-chip lb-lobby-chip--config">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              tune
            </span>
            {matchConfigLabel(entry)}
          </span>
          {entry.questions.map((question, index) => (
            <span
              key={question.id}
              className="lb-lobby-chip"
              data-variant={index === 0 ? 'primary' : 'secondary'}
            >
              <span className="lb-lobby-chip__q" aria-hidden="true">
                Q{index + 1}:
              </span>
              <span className="min-w-0 break-words">{question.title}</span>
            </span>
          ))}
        </div>

        {isPending && isOpenRoom && (
          <div className="lb-lobby-note lb-share-ticket relative z-10 flex min-w-0 flex-col items-center gap-4 rounded-2xl px-4 py-6 text-center">
            <div className="lb-share-ticket__notch lb-share-ticket__notch--left" aria-hidden="true" />
            <div className="lb-share-ticket__notch lb-share-ticket__notch--right" aria-hidden="true" />
            <p className="font-label-sm uppercase tracking-[0.2em] text-white/50">
              Share this 6-digit room code
            </p>
            <p
              className="lb-share-code select-all font-code text-white"
              aria-label={`Room code ${entry.roomCode}`}
            >
              {entry.roomCode.split('').map((digit, index) => (
                <span
                  key={`${index}-${copyNonce}`}
                  className={`lb-share-code__digit${
                    copyState === 'copied'
                      ? ' lb-share-code__digit--flash'
                      : ''
                  }`}
                  style={
                    {
                      '--lb-flash-delay': `${index * 50}ms`,
                    } as React.CSSProperties
                  }
                >
                  {digit}
                </span>
              ))}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="lb-copy-wrap relative inline-flex">
                {confettiActive && (
                  <span key={copyNonce} className="lb-confetti" aria-hidden="true">
                    {COPY_CONFETTI.map((piece, index) => (
                      <span
                        key={index}
                        className="lb-confetti__piece"
                        style={
                          {
                            '--lb-confetti-x': piece.x,
                            '--lb-confetti-y': piece.y,
                            '--lb-confetti-rot': piece.rotate,
                            '--lb-confetti-delay': piece.delay,
                            '--lb-confetti-color': piece.color,
                            '--lb-confetti-w': piece.width,
                            '--lb-confetti-h': piece.height,
                          } as React.CSSProperties
                        }
                      />
                    ))}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  aria-label="Copy room code"
                  data-state={copyState}
                  className={`lb-copy-btn inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full border px-4 font-body-sm ${FOCUS_RING_DARK}`}
                >
                  <span
                    className="material-symbols-outlined lb-copy-icon text-[16px]"
                    aria-hidden="true"
                  >
                    {copyState === 'copied' ? 'check' : 'content_copy'}
                  </span>
                  {copyState === 'copied'
                    ? 'Copied!'
                    : copyState === 'failed'
                      ? 'Select & copy'
                      : 'Copy Code'}
                </button>
              </span>
              <a
                href={whatsAppShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Share room code on WhatsApp"
                className={`${DARK_OUTLINE_BUTTON} lb-whatsapp-btn no-underline`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  chat
                </span>
                WhatsApp
              </a>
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
            <div className="lb-tips">
              <span
                className="material-symbols-outlined shrink-0 text-[15px] text-[color:var(--dp-accent-hover)]"
                aria-hidden="true"
              >
                lightbulb
              </span>
              <span key={tipIndex} className="lb-tips__text">
                {LOBBY_TIPS[tipIndex]}
              </span>
            </div>
          </div>
        )}

        {isPending && !isOpenRoom && !isIncomingInvite && (
          <div className="lb-lobby-note relative z-10 flex min-w-0 flex-col items-center gap-3 rounded-2xl px-4 py-6 text-center">
            <span className="lb-lobby-orbit" aria-hidden="true">
              <span className="lb-lobby-orbit__ring" />
              <span className="material-symbols-outlined relative text-[22px] text-[color:var(--dp-accent-hover)]">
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
          <div className="lb-lobby-note lb-lobby-challenge relative z-10 flex min-w-0 flex-col items-center gap-3 rounded-2xl px-4 py-6 text-center">
            <span className="font-label-sm uppercase tracking-[0.2em] text-mint">
              Direct challenge
            </span>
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
                disabled={busy}
                onClick={() => onRespond(true)}
                aria-busy={busy}
                className="lb-accept-btn relative overflow-hidden"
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
          <div
            className="lb-ready-zone relative z-10 flex min-w-0 flex-col gap-4 rounded-2xl px-4 py-4"
            data-both-ready={bothReady ? 'true' : 'false'}
          >
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="lb-ready-zone__title font-title-md text-white">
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
                  className="lb-ready-btn relative overflow-hidden"
                >
                  <span className="lb-ready-btn__pulse" aria-hidden="true" />
                  <span
                    className="material-symbols-outlined relative text-[16px]"
                    aria-hidden="true"
                  >
                    {myReady ? 'check_circle' : 'radio_button_unchecked'}
                  </span>
                  <span className="relative">
                    {myReady ? "You're Ready!" : 'Ready Up'}
                  </span>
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
            <div className="lb-ready-track" aria-hidden="true">
              <span
                className="lb-ready-track__node"
                data-on={myReady ? 'true' : 'false'}
              />
              <span className="lb-ready-track__rail">
                <span
                  className="lb-ready-track__fill"
                  style={{
                    transform: `scaleX(${(Number(myReady) + Number(opponentReady)) / 2})`,
                  }}
                />
              </span>
              <span
                className="lb-ready-track__node"
                data-on={opponentReady ? 'true' : 'false'}
              />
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

        {introActive && (
          <div
            className="lb-intro fixed inset-0 z-40 flex items-center justify-center p-4"
            role="status"
            aria-live="assertive"
            aria-atomic="true"
          >
            <div className="lb-intro__backdrop" aria-hidden="true" />
            <div className="lb-intro__flare" aria-hidden="true" />
            <div
              className="lb-intro__card relative flex w-full max-w-2xl flex-col items-center gap-3 text-center text-white"
              style={{ '--lb-intro-ms': introDuration } as React.CSSProperties}
            >
              <span className="lb-intro__eyebrow font-label-sm uppercase tracking-[0.26em]">
                Prepare for battle
              </span>
              <div className="lb-intro__faceoff">
                <div className="lb-intro__side lb-intro__side--left">
                  <PlayerAvatar
                    name={me.name}
                    initials={initialsForName(me.name)}
                    seed={me.id}
                    size="md"
                    className="lb-intro__avatar"
                  />
                  <p className="lb-intro__role font-label-sm uppercase tracking-[0.16em]">
                    You
                  </p>
                  <p className="lb-intro__name font-display" title={me.name}>
                    {me.name}
                  </p>
                  <div className="lb-intro__meta">
                    <span className="lb-intro__rank">{myStanding.rank}</span>
                    <span className="lb-intro__xp font-code">{myStanding.xp}</span>
                  </div>
                </div>

                <span className="lb-intro__vs font-display" aria-hidden="true">
                  VS
                </span>

                <div className="lb-intro__side lb-intro__side--right">
                  <PlayerAvatar
                    name={introOther.name}
                    initials={initialsForName(introOther.name)}
                    seed={introOther.id}
                    size="md"
                    className="lb-intro__avatar"
                  />
                  <p className="lb-intro__role font-label-sm uppercase tracking-[0.16em]">
                    Opponent
                  </p>
                  <p className="lb-intro__name font-display" title={introOther.name}>
                    {introOther.name}
                  </p>
                  <div className="lb-intro__meta">
                    <span className="lb-intro__rank">{otherStanding.rank}</span>
                    <span className="lb-intro__xp font-code">{otherStanding.xp}</span>
                  </div>
                </div>
              </div>
              <p className="lb-intro__tagline font-body-sm">
                Duelists entering the arena…
              </p>
            </div>
          </div>
        )}

        {countdown && !introActive && (
          <div
            className="lb-countdown fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm motion-reduce:backdrop-blur-none"
            role="status"
            aria-live="assertive"
            aria-atomic="true"
          >
            <div className="lb-countdown__backdrop" aria-hidden="true" />
            <div
              className="lb-countdown__card relative flex w-full max-w-sm flex-col items-center gap-3 rounded-3xl px-6 py-8 text-center text-white shadow-2xl"
              data-final={countdown === 'BATTLE!' ? 'true' : 'false'}
            >
              <span className="font-label-sm uppercase tracking-[0.24em] text-[color:var(--dp-accent-hover)]">
                Battle starting
              </span>
              <div className="lb-countdown__dial relative flex items-center justify-center">
                <span
                  key={`shock-a-${countdown}`}
                  className="lb-countdown__shock"
                  aria-hidden="true"
                />
                <span
                  key={`shock-b-${countdown}`}
                  className="lb-countdown__shock lb-countdown__shock--delay"
                  aria-hidden="true"
                />
                <span
                  key={`ring-${countdown}`}
                  className="lb-countdown__ring"
                  aria-hidden="true"
                />
                {countdown === 'BATTLE!' && (
                  <span
                    key={`shatter-${countdown}`}
                    className="lb-countdown__shatter"
                    aria-hidden="true"
                  >
                    {COUNTDOWN_SHARDS.map((shard, index) => (
                      <span
                        key={index}
                        className="lb-countdown__shard"
                        style={
                          {
                            '--lb-shard-x': shard.x,
                            '--lb-shard-y': shard.y,
                            '--lb-shard-rot': shard.rotate,
                            '--lb-shard-size': shard.size,
                            '--lb-shard-delay': shard.delay,
                          } as React.CSSProperties
                        }
                      />
                    ))}
                  </span>
                )}
                <span
                  key={countdown}
                  className={`lb-countdown__number relative font-display text-7xl font-extrabold leading-none tracking-tight sm:text-8xl ${
                    countdown === 'BATTLE!' ? 'text-mint' : 'text-white'
                  }`}
                >
                  {countdown}
                </span>
              </div>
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
  side: 'left' | 'right';
  empty?: boolean;
  arrival?: boolean;
  typeOut?: boolean;
}> = ({
  userId,
  name,
  seed,
  roleLabel,
  ready,
  online,
  waitingLabel,
  statusText,
  side,
  empty = false,
  arrival = false,
  typeOut = false,
}) => {
  const active = ready && online;
  return (
    <div
      className="lb-duelist-card relative flex min-w-0 flex-col items-center gap-2 overflow-hidden rounded-2xl px-2 py-4 text-center sm:px-4 sm:py-5"
      data-side={side}
      data-ready={active ? 'true' : 'false'}
      data-online={online ? 'true' : 'false'}
      data-empty={empty ? 'true' : 'false'}
      data-arriving={arrival ? 'true' : 'false'}
    >
      <span className="lb-duelist-card__beam" aria-hidden="true" />
      {active && (
        <span className="lb-duelist-card__stamp" aria-hidden="true">
          <span className="material-symbols-outlined text-[14px]">check</span>
        </span>
      )}
      <div className="lb-duelist-avatar relative">
        {(empty || arrival) && (
          <span
            className="lb-sonar"
            data-collapse={arrival ? 'true' : 'false'}
            aria-hidden="true"
          >
            <span className="lb-sonar__ring" />
            <span className="lb-sonar__ring" />
            <span className="lb-sonar__ring" />
          </span>
        )}
        {empty ? (
          <>
            <span
              className="lb-duelist-avatar__ring lb-duelist-avatar__ring--ghost"
              aria-hidden="true"
            />
            <span
              className="lb-duelist-avatar__ghost lb-duelist-avatar__face"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-[24px]">person</span>
            </span>
          </>
        ) : (
          <>
            <span className="lb-duelist-avatar__ring" aria-hidden="true" />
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
                  className="lb-duelist-avatar__face relative"
                />
              }
            />
            <span
              className="lb-duelist-online"
              data-online={online ? 'true' : 'false'}
              aria-hidden="true"
            />
          </>
        )}
      </div>
      <div className="min-w-0 max-w-full">
        <p className="truncate font-title-md text-white" title={name}>
          {typeOut ? (
            <UserProfileLink
              userId={userId}
              ariaLabel={`View ${name}'s profile`}
              className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              content={
                <>
                  {name.split('').map((char, index) => (
                    <span
                      key={index}
                      className="lb-type-char"
                      style={{ animationDelay: `${index * 42}ms` }}
                    >
                      {char}
                    </span>
                  ))}
                  <span className="lb-type-caret" aria-hidden="true" />
                </>
              }
            />
          ) : (
            <UserProfileLink
              userId={userId}
              content={
                <span className="transition-colors hover:text-white/80">
                  {name}
                </span>
              }
              className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            />
          )}
        </p>
        <p className="font-label-sm uppercase tracking-[0.14em] text-white/45">
          {roleLabel}
        </p>
      </div>
      <div className="flex min-w-0 flex-wrap items-center justify-center gap-1.5">
        <Pill tone={active ? 'mint' : 'neutral'}>
          {active ? 'Ready' : waitingLabel}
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
};
