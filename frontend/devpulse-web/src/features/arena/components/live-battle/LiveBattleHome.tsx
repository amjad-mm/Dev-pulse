import React, { useEffect, useMemo, useRef, useState } from 'react';
import '../../styles/live-battle.css';
import type {
  LiveBattleCreateInput,
  LiveBattleCreateRoomInput,
  LiveBattleDifficulty,
  LiveBattleEntry,
  LiveBattleQuestionCount,
  LiveBattleSnapshot,
} from '../../types/live-battle';
import { CODING_CHALLENGE_CATALOG } from '../../lib/coding/catalog';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import { FOCUS_RING_DARK, Panel, Pill, PrimaryButton, SecondaryButton } from '../ui';
import {
  BattleHistoryPip,
  CopyCodeButton,
  PlayerAvatar,
  StatusPill,
  battleHistoryOutcome,
  currentWinStreak,
  describeBattleResult,
  formatLocalTime,
  initialsForName,
  matchConfigLabel,
  otherParticipant,
} from './battle-ui';

const FIELD_CLASS = `h-10 w-full min-w-0 rounded-xl border border-white/15 bg-white/5 px-3 font-body-sm text-white placeholder:text-white/40 transition-colors focus:border-[color:var(--dp-accent)] focus:outline-none focus:ring-2 focus:ring-[color:var(--dp-accent)] disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING_DARK}`;

const DIFFICULTIES: LiveBattleDifficulty[] = ['Easy', 'Medium', 'Hard'];
const QUESTION_COUNTS: LiveBattleQuestionCount[] = [1, 2];
const ROOM_DURATION_MINS = 10;
const MAX_ROOM_CODE_LENGTH = 6;
const CODE_TILE_INDICES = Array.from(
  { length: MAX_ROOM_CODE_LENGTH },
  (_, index) => index,
);
const REEL_ROLL_MS = 460;
const CODE_POP_MS = 520;
const CODE_POP_STAGGER_MS = 55;
const MAX_MAGNET_TILT_DEG = 5;

function sanitizeRoomCode(value: string): string {
  return value.replace(/\D/g, '').slice(0, MAX_ROOM_CODE_LENGTH);
}

function shouldReduceMotion(): boolean {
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

const HARD_EMBERS = [
  { left: '9%', size: '3px', duration: '4.9s', delay: '0s', drift: '18px', opacity: 0.5 },
  { left: '21%', size: '2px', duration: '6.1s', delay: '0.8s', drift: '-14px', opacity: 0.42 },
  { left: '33%', size: '4px', duration: '5.4s', delay: '1.6s', drift: '22px', opacity: 0.5 },
  { left: '44%', size: '2px', duration: '6.6s', delay: '0.4s', drift: '-18px', opacity: 0.4 },
  { left: '55%', size: '3px', duration: '5.1s', delay: '2.1s', drift: '14px', opacity: 0.52 },
  { left: '64%', size: '2px', duration: '6.4s', delay: '1.1s', drift: '-12px', opacity: 0.45 },
  { left: '73%', size: '4px', duration: '4.7s', delay: '0.3s', drift: '20px', opacity: 0.55 },
  { left: '81%', size: '3px', duration: '5.8s', delay: '1.9s', drift: '-16px', opacity: 0.48 },
  { left: '89%', size: '2px', duration: '6.9s', delay: '0.6s', drift: '12px', opacity: 0.42 },
  { left: '95%', size: '3px', duration: '5.2s', delay: '2.6s', drift: '-20px', opacity: 0.5 },
] as const;

const PoolReel: React.FC<{ reelKey: string; text: string }> = ({ reelKey, text }) => {
  const [outgoing, setOutgoing] = useState<{ key: string; text: string } | null>(null);
  const lastRef = useRef({ key: reelKey, text });
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const previous = lastRef.current;
    lastRef.current = { key: reelKey, text };
    if (previous.key === reelKey) return;
    setOutgoing(previous);
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = window.setTimeout(() => {
      setOutgoing(null);
      timeoutRef.current = null;
    }, REEL_ROLL_MS);
  }, [reelKey, text]);

  useEffect(
    () => () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    },
    [],
  );

  return (
    <div className="lb-reel">
      {outgoing && (
        <p
          key={outgoing.key}
          aria-hidden="true"
          className="lb-reel-row lb-reel-row--out break-words font-body-sm text-white/75"
        >
          {outgoing.text}
        </p>
      )}
      <p
        key={reelKey}
        className="lb-reel-row lb-reel-row--in break-words font-body-sm text-white/75"
      >
        {text}
      </p>
    </div>
  );
};

export interface LiveBattleHomeProps {
  snapshot: LiveBattleSnapshot;
  busy: boolean;
  onCreateRoom: (input: LiveBattleCreateRoomInput) => void | Promise<void>;
  onDirectInvite: (input: LiveBattleCreateInput & { opponentId: string }) => void | Promise<void>;
  onJoinRoom: (roomCode: string) => void | Promise<void>;
  onOpenBattle: (battleId: string) => void;
  onRespond: (battleId: string, accept: boolean) => void | Promise<void>;
  onCancel: (battleId: string) => void | Promise<void>;
}

export const LiveBattleHome: React.FC<LiveBattleHomeProps> = ({
  snapshot,
  busy,
  onCreateRoom,
  onDirectInvite,
  onJoinRoom,
  onOpenBattle,
  onRespond,
  onCancel,
}) => {
  const [difficulty, setDifficulty] = useState<LiveBattleDifficulty>('Medium');
  const [questionCount, setQuestionCount] = useState<LiveBattleQuestionCount>(1);
  const [opponentId, setOpponentId] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [codePop, setCodePop] = useState<{ indices: number[]; start: number } | null>(
    null,
  );
  const createButtonRef = useRef<HTMLButtonElement | null>(null);
  const codePopTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (codePopTimerRef.current !== null) {
        window.clearTimeout(codePopTimerRef.current);
        codePopTimerRef.current = null;
      }
    },
    [],
  );

  const opponents = snapshot.opponents;
  const selectedOpponentId = opponents.some((entry) => entry.id === opponentId)
    ? opponentId
    : '';

  const dbPoolTitles = snapshot.challenges
    .filter((challenge) => challenge.difficulty === difficulty)
    .map((challenge) => challenge.title);
  const usingStaticPoolFallback = dbPoolTitles.length === 0;
  const staticFallbackTitles = usingStaticPoolFallback
    ? CODING_CHALLENGE_CATALOG.filter(
        (challenge) => challenge.difficulty === difficulty,
      ).map((challenge) => challenge.title)
    : [];
  const poolTitles = dbPoolTitles.length > 0 ? dbPoolTitles : staticFallbackTitles;
  const poolDisplayText =
    poolTitles.length > 0
      ? `${questionCount === 1 ? '1 question' : '2 questions'} · ${poolTitles.join(' · ')}`
      : snapshot.challenges.length > 0
        ? 'No live challenges loaded for this difficulty yet.'
        : 'Questions are drawn from the live challenge catalog.';
  const poolReelKey = `${difficulty}-${questionCount}-${usingStaticPoolFallback ? 'static' : 'db'}`;

  const sortedBattles = useMemo(
    () =>
      [...snapshot.battles].sort(
        (left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt),
      ),
    [snapshot.battles],
  );
  const liveBattles = sortedBattles.filter(
    (entry) =>
      entry.status === 'pending' ||
      entry.status === 'accepted' ||
      entry.status === 'active',
  );
  const historyBattles = sortedBattles.filter(
    (entry) =>
      entry.status === 'completed' ||
      entry.status === 'declined' ||
      entry.status === 'cancelled',
  );

  const winStreak = currentWinStreak(historyBattles);

  const completedCount = snapshot.battles.filter(
    (entry) => entry.status === 'completed',
  ).length;
  const winCount = snapshot.battles.filter(
    (entry) => entry.status === 'completed' && entry.viewerWon,
  ).length;
  const battleXp = snapshot.battles
    .filter((entry) => entry.status === 'completed')
    .reduce((total, entry) => total + entry.xpAwarded, 0);

  const canCreate = !busy;
  const codeComplete = roomCodeInput.length === MAX_ROOM_CODE_LENGTH;
  const canJoin = !busy && codeComplete;

  const triggerCodePop = (indices: number[]) => {
    if (indices.length === 0) return;
    if (codePopTimerRef.current !== null) {
      window.clearTimeout(codePopTimerRef.current);
    }
    setCodePop({ indices, start: Math.min(...indices) });
    codePopTimerRef.current = window.setTimeout(() => {
      setCodePop(null);
      codePopTimerRef.current = null;
    }, CODE_POP_MS + (indices.length - 1) * CODE_POP_STAGGER_MS);
  };

  const handleCodeChange = (raw: string) => {
    const next = sanitizeRoomCode(raw);
    const previous = roomCodeInput;
    if (next === previous) return;
    const changedIndices: number[] = [];
    for (let index = 0; index < next.length; index += 1) {
      if (next[index] !== previous[index]) changedIndices.push(index);
    }
    setRoomCodeInput(next);
    triggerCodePop(changedIndices);
  };

  const resetCreateMagnet = () => {
    const node = createButtonRef.current;
    if (!node) return;
    node.style.setProperty('--lb-mag-rx', '0deg');
    node.style.setProperty('--lb-mag-ry', '0deg');
    node.style.setProperty('--lb-mag-x', '0px');
    node.style.setProperty('--lb-mag-y', '0px');
    node.style.setProperty('--lb-mag-active', '0');
  };

  const handleCreatePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType !== 'mouse' || event.buttons !== 0) return;
    if (shouldReduceMotion()) return;
    if (
      typeof window.matchMedia === 'function' &&
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return;
    }
    const node = event.currentTarget;
    const rect = node.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const px = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    const rotateY = (px - 0.5) * 2 * MAX_MAGNET_TILT_DEG;
    const rotateX = (0.5 - py) * 2 * (MAX_MAGNET_TILT_DEG - 1);
    node.style.setProperty('--lb-mag-rx', `${rotateX.toFixed(2)}deg`);
    node.style.setProperty('--lb-mag-ry', `${rotateY.toFixed(2)}deg`);
    node.style.setProperty('--lb-mag-x', `${((px - 0.5) * 8).toFixed(2)}px`);
    node.style.setProperty('--lb-mag-y', `${((py - 0.5) * 6).toFixed(2)}px`);
    node.style.setProperty('--lb-glare-x', `${(px * 100).toFixed(1)}%`);
    node.style.setProperty('--lb-glare-y', `${(py * 100).toFixed(1)}%`);
    node.style.setProperty('--lb-mag-active', '1');
  };

  const handleCreate = () => {
    if (!canCreate) return;
    if (selectedOpponentId) {
      void onDirectInvite({
        opponentId: selectedOpponentId,
        difficulty,
        questionCount,
        durationMins: ROOM_DURATION_MINS,
      });
      return;
    }
    void onCreateRoom({
      difficulty,
      questionCount,
      durationMins: ROOM_DURATION_MINS,
    });
  };

  const handleJoin = () => {
    if (!canJoin) return;
    void onJoinRoom(roomCodeInput);
  };

  const difficultyKey = difficulty.toLowerCase();

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-label-sm uppercase tracking-[0.16em] text-secondary-text">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-light-surface px-2.5 py-0.5 normal-case tracking-normal">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              Realtime 1v1
            </span>
            Live Battle Arena
          </p>
          <h1 className="mt-2 font-headline-lg text-primary-text">Live Battle</h1>
          <p className="mt-1 max-w-3xl font-body-sm text-secondary-text">
            Spin up a 6-digit room, face another developer in real time, and race a shared
            timer across one or two curated coding questions. Both duelists see live
            progress, ready states, and the countdown before the clock starts.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <span className="dp-pill-xp inline-flex shrink-0 items-center gap-1 px-2.5 py-0.5 font-label-sm tabular-nums">
            {winCount}W · {completedCount} played
          </span>
          <span className="dp-pill-xp inline-flex shrink-0 items-center gap-1 px-2.5 py-0.5 font-label-sm tabular-nums">
            +{battleXp} battle XP
          </span>
        </div>
      </div>

      <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <Panel
          className={`lb-create-card lb-diff-${difficultyKey} flex min-w-0 flex-col gap-4 bg-dark-card text-white`}
        >
          <div className="lb-create-ambient" aria-hidden="true">
            {DIFFICULTIES.map((option) => (
              <div
                key={option}
                className="lb-create-ambient__layer"
                data-tone={option.toLowerCase()}
                data-active={option === difficulty ? 'true' : 'false'}
              />
            ))}
            <div
              className="lb-hard-pulse"
              data-active={difficulty === 'Hard' ? 'true' : 'false'}
            />
            {difficulty === 'Hard' && (
              <div className="lb-embers">
                {HARD_EMBERS.map((ember, index) => (
                  <span
                    key={index}
                    className="lb-ember"
                    style={
                      {
                        '--lb-ember-left': ember.left,
                        '--lb-ember-size': ember.size,
                        '--lb-ember-duration': ember.duration,
                        '--lb-ember-delay': ember.delay,
                        '--lb-ember-drift': ember.drift,
                        '--lb-ember-opacity': String(ember.opacity),
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>
            )}
            <div className="lb-create-rim" />
          </div>

          <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-label-sm uppercase tracking-[0.16em] text-[color:var(--dp-accent-hover)]">
                Host a duel
              </p>
              <h2 className="mt-1 font-headline-md text-white">Create a Battle Room</h2>
              <p className="mt-1 max-w-xl font-body-sm text-white/65">
                Pick the difficulty and question count. We&apos;ll mint a unique 6-digit
                room code you can share, or send a direct invite to a member.
              </p>
            </div>
            <span className="lb-create-orb" aria-hidden="true">
              <span className="material-symbols-outlined text-[20px]">
                {difficultyKey === 'hard'
                  ? 'local_fire_department'
                  : difficultyKey === 'easy'
                    ? 'bolt'
                    : 'swords'}
              </span>
            </span>
          </div>

          <div className="relative z-10 flex min-w-0 flex-col gap-3">
            <div className="min-w-0">
              <span className="font-label-sm text-white/60" id="lb-difficulty-label">
                Difficulty
              </span>
              <div
                className="mt-1.5 grid min-w-0 grid-cols-3 gap-2"
                role="group"
                aria-labelledby="lb-difficulty-label"
              >
                {DIFFICULTIES.map((option) => {
                  const active = option === difficulty;
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={active}
                      disabled={busy}
                      data-tone={option.toLowerCase()}
                      onClick={() => setDifficulty(option)}
                      className={`lb-diff-btn inline-flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-xl border px-2 font-label-sm disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING_DARK}`}
                    >
                      <span className="lb-diff-dot" aria-hidden="true" />
                      <span className="truncate">{option}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <span className="font-label-sm text-white/60" id="lb-count-label">
                  Questions
                </span>
                <div
                  className="mt-1.5 grid min-w-0 grid-cols-2 gap-2"
                  role="group"
                  aria-labelledby="lb-count-label"
                >
                  {QUESTION_COUNTS.map((count) => {
                    const active = count === questionCount;
                    return (
                      <button
                        key={count}
                        type="button"
                        aria-pressed={active}
                        disabled={busy}
                        onClick={() => setQuestionCount(count)}
                        className={`h-10 min-w-0 rounded-xl border px-2 font-label-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING_DARK} ${
                          active
                            ? 'border-[color:var(--dp-accent)] bg-[var(--dp-accent)] text-white'
                            : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10'
                        }`}
                      >
                        {count} {count === 1 ? 'question' : 'questions'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex min-w-0 flex-col gap-1.5">
                <span className="font-label-sm text-white/60">Shared timer</span>
                <div className="lb-timer-ring relative flex min-w-0 items-center gap-2 rounded-xl px-3 py-2">
                  <span
                    className="material-symbols-outlined shrink-0 text-[18px] text-[color:var(--dp-accent-hover)]"
                    aria-hidden="true"
                  >
                    timer
                  </span>
                  <div className="relative z-10 min-w-0">
                    <p className="font-code text-base leading-tight text-white tabular-nums">
                      10:00
                    </p>
                    <p className="font-label-sm text-white/50">Fixed 10-minute battle</p>
                  </div>
                  <span className="lb-timer-ring__pulse" aria-hidden="true" />
                </div>
              </div>
            </div>

            <label className="flex min-w-0 flex-col gap-1.5 font-label-sm text-white/60">
              Opponent
              <select
                className={FIELD_CLASS}
                value={selectedOpponentId}
                disabled={busy}
                onChange={(event) => setOpponentId(event.target.value)}
              >
                <option value="" className="bg-[#18191e] text-white">Open room — share the 6-digit code</option>
                {opponents.map((opponent) => (
                  <option key={opponent.id} value={opponent.id} className="bg-[#18191e] text-white">
                    {opponent.name}
                    {opponent.batch ? ` · ${opponent.batch}` : ''}
                  </option>
                ))}
              </select>
            </label>

            <div className="lb-pool-panel flex min-w-0 flex-col gap-1 rounded-xl border border-white/10 px-3.5 py-2.5">
              <div className="flex min-w-0 items-center justify-between gap-2">
                <span className="font-label-sm uppercase tracking-wide text-white/50">
                  {difficulty} question pool
                </span>
                <span className="shrink-0 font-label-sm text-white/40 tabular-nums">
                  {questionCount} {questionCount === 1 ? 'draw' : 'draws'}
                </span>
              </div>
              <PoolReel reelKey={poolReelKey} text={poolDisplayText} />
              <p
                data-live-fallback={usingStaticPoolFallback ? 'true' : 'false'}
                className="font-label-sm text-white/50"
              >
                {usingStaticPoolFallback
                  ? 'Static fallback pool · Supabase returned no active coding challenges yet.'
                  : questionCount === 2
                    ? 'Question 2 is drawn from the same difficulty pool.'
                    : 'Question 2 unlocks when you pick 2 questions.'}
              </p>
            </div>
          </div>

          <div className="relative z-10 flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <button
              ref={createButtonRef}
              type="button"
              onClick={handleCreate}
              disabled={!canCreate}
              aria-busy={busy}
              onPointerMove={handleCreatePointerMove}
              onPointerLeave={resetCreateMagnet}
              onPointerCancel={resetCreateMagnet}
              onBlur={resetCreateMagnet}
              className={`lb-create-btn w-full sm:w-auto ${FOCUS_RING_DARK}`}
            >
              <span className="lb-create-btn__glow" aria-hidden="true" />
              <span className="lb-create-btn__inner font-body-sm font-semibold">
                <span
                  className="material-symbols-outlined lb-create-plus text-[16px]"
                  aria-hidden="true"
                >
                  {selectedOpponentId ? 'send' : 'add_circle'}
                </span>
                <span className="whitespace-nowrap">
                  {selectedOpponentId ? 'Send direct invite' : 'Create Room & Get Code'}
                </span>
              </span>
            </button>
            <p className="font-label-sm text-white/50">
              {selectedOpponentId
                ? 'Your opponent gets an invite in their Rooms list.'
                : 'A unique 6-digit room code is generated for every room.'}
            </p>
          </div>
        </Panel>

        <div className="flex min-w-0 flex-col gap-4">
          <Panel className="flex min-w-0 flex-col gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="font-label-sm uppercase tracking-[0.16em] text-secondary-text">
                Have a code?
              </p>
              <h2 className="font-headline-md text-primary-text">Join a Battle Room</h2>
              <p className="font-body-sm text-secondary-text">
                Enter the 6-digit code from your opponent to jump straight into their VS
                lobby.
              </p>
            </div>

            <div className="flex min-w-0 flex-col gap-1.5">
              <label
                htmlFor="lb-room-code"
                className="font-label-sm text-secondary-text"
              >
                6-digit room code
              </label>
              <div className="lb-otp">
                <div
                  className="lb-otp__tray"
                  data-complete={codeComplete ? 'true' : 'false'}
                >
                  {CODE_TILE_INDICES.map((index) => {
                    const digit = roomCodeInput[index] ?? '';
                    const filled = digit !== '';
                    const active = !codeComplete && index === roomCodeInput.length;
                    const popping =
                      codePop !== null && codePop.indices.includes(index);
                    return (
                      <span
                        key={index}
                        aria-hidden="true"
                        className={`lb-otp__tile${popping ? ' lb-otp__tile--pop' : ''}`}
                        data-filled={filled ? 'true' : 'false'}
                        data-active={active ? 'true' : 'false'}
                        style={
                          popping && codePop
                            ? {
                                animationDelay: `${(index - codePop.start) * CODE_POP_STAGGER_MS}ms`,
                              }
                            : undefined
                        }
                      >
                        {digit}
                      </span>
                    );
                  })}
                  <input
                    id="lb-room-code"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    maxLength={MAX_ROOM_CODE_LENGTH}
                    value={roomCodeInput}
                    onChange={(event) => handleCodeChange(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') handleJoin();
                    }}
                    placeholder="000000"
                    aria-label="6-digit room code"
                    className="lb-otp__input"
                  />
                </div>
              </div>
            </div>

            <div className="lb-join-wrap">
              {canJoin && (
                <span
                  className="lb-join-glow lb-join-glow--on"
                  aria-hidden="true"
                />
              )}
              <PrimaryButton
                onClick={handleJoin}
                disabled={!canJoin}
                aria-busy={busy}
                className={`lb-join-btn relative w-full overflow-hidden ${canJoin ? 'lb-join-btn--ready' : ''}`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  login
                </span>
                Join Battle Room
              </PrimaryButton>
            </div>

            <p className="font-label-sm text-secondary-text">
              Room codes are 6 digits. You can also accept direct invites from the Rooms
              list below.
            </p>
          </Panel>

          <Panel className="flex min-w-0 flex-col gap-3 bg-light-surface-subtle">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-title-md text-primary-text">Battle XP split</h2>
              <Pill tone="mint">Fair-play scoring</Pill>
            </div>
            <ul className="flex min-w-0 flex-col gap-2 font-body-sm text-secondary-text">
              <li className="flex items-center justify-between gap-2 rounded-xl border border-border bg-light-surface px-3 py-2">
                <span>Winner</span>
                <strong className="dp-pill-xp shrink-0 px-2 py-0.5 font-label-sm tabular-nums">+5 XP</strong>
              </li>
              <li className="flex items-center justify-between gap-2 rounded-xl border border-border bg-light-surface px-3 py-2">
                <span>Runner-up</span>
                <strong className="dp-pill-xp shrink-0 px-2 py-0.5 font-label-sm tabular-nums">+2 XP</strong>
              </li>
              <li className="flex items-center justify-between gap-2 rounded-xl border border-border bg-light-surface px-3 py-2">
                <span>Runner-up who finishes every question before timeout</span>
                <strong className="dp-pill-xp shrink-0 px-2 py-0.5 font-label-sm tabular-nums">+3 XP</strong>
              </li>
              <li className="flex items-center justify-between gap-2 rounded-xl border border-border bg-light-surface px-3 py-2">
                <span>Cancel before start / forfeit</span>
                <strong className="shrink-0 rounded-full border border-border bg-light-surface-subtle px-2 py-0.5 font-label-sm text-secondary-text tabular-nums">0 XP</strong>
              </li>
            </ul>
          </Panel>
        </div>
      </div>

      <Panel className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-headline-md text-primary-text">Rooms &amp; Challenges</h2>
            <p className="font-body-sm text-secondary-text">
              Open rooms, incoming direct invites, ready lobbies, and live battles.
            </p>
          </div>
          <Pill tone="neutral" className="tabular-nums">
            {liveBattles.length} active
          </Pill>
        </div>

        {liveBattles.length === 0 ? (
          <div className="lb-empty-rooms flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-8 text-center">
            <span className="lb-empty-door" aria-hidden="true">
              <span className="lb-empty-door__frame" />
              <span className="lb-empty-door__leaf">
                <span className="material-symbols-outlined text-[22px]">
                  door_front
                </span>
              </span>
              <span className="lb-empty-door__shadow" />
            </span>
            <p className="font-title-md text-primary-text">No live rooms yet</p>
            <p className="max-w-md font-body-sm text-secondary-text">
              Create a room above to generate a 6-digit code, or join a friend&apos;s room
              to start a duel.
            </p>
          </div>
        ) : (
          <ul className="flex min-w-0 flex-col gap-3">
            {liveBattles.map((entry) => (
              <li key={entry.id} className="min-w-0">
                <LiveRoomRow
                  entry={entry}
                  busy={busy}
                  onOpen={() => onOpenBattle(entry.id)}
                  onRespond={(accept) => void onRespond(entry.id, accept)}
                  onCancel={() => void onCancel(entry.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-headline-md text-primary-text">Battle History</h2>
            <p className="font-body-sm text-secondary-text">
              Completed battles, declined invites, and cancelled rooms.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {winStreak > 0 && (
              <span
                className="lb-streak-badge"
                data-hot={winStreak >= 3 ? 'true' : 'false'}
                title={`${winStreak}-win streak`}
              >
                <span className="lb-streak-badge__flame" aria-hidden="true">
                  <span className="material-symbols-outlined text-[14px]">
                    local_fire_department
                  </span>
                </span>
                <span className="tabular-nums">
                  {winStreak === 1 ? '1-win streak' : `${winStreak}-win streak`}
                </span>
              </span>
            )}
            <Pill tone="neutral" className="tabular-nums">
              {historyBattles.length} recorded
            </Pill>
          </div>
        </div>

        {historyBattles.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center font-body-sm text-secondary-text">
            Finished battles will land here with their XP outcome.
          </p>
        ) : (
          <ul className="flex min-w-0 flex-col gap-3">
            {historyBattles.map((entry) => (
              <li key={entry.id} className="min-w-0">
                <HistoryRow entry={entry} onOpen={() => onOpenBattle(entry.id)} />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
};

const InlineProfileName: React.FC<{
  userId?: string | null;
  name: string;
}> = ({ userId, name }) => (
  <UserProfileLink
    userId={userId}
    content={
      <span className="transition-colors hover:text-primary-text">{name}</span>
    }
    className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
  />
);

const LiveRoomRow: React.FC<{
  entry: LiveBattleEntry;
  busy: boolean;
  onOpen: () => void;
  onRespond: (accept: boolean) => void;
  onCancel: () => void;
}> = ({ entry, busy, onOpen, onRespond, onCancel }) => {
  const other = otherParticipant(entry);
  const isOpenRoom = entry.status === 'pending' && !entry.opponentId;
  const otherName = other?.name ?? (isOpenRoom ? 'Open room' : 'Opponent');
  const title = (() => {
    if (entry.status === 'active') {
      return (
        <>
          Live battle vs{' '}
          <InlineProfileName userId={other?.id} name={otherName} />
        </>
      );
    }
    if (entry.status === 'accepted') {
      return (
        <>
          VS lobby with{' '}
          <InlineProfileName userId={other?.id} name={otherName} />
        </>
      );
    }
    if (entry.isOpponent) {
      return (
        <>
          <InlineProfileName
            userId={entry.challenger.id}
            name={entry.challenger.name}
          />{' '}
          challenged you
        </>
      );
    }
    if (isOpenRoom) return `Open room · code ${entry.roomCode}`;
    return (
      <>
        Challenge sent to{' '}
        <InlineProfileName userId={other?.id} name={otherName} />
      </>
    );
  })();

  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-light-surface p-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        {other ? (
          <UserProfileLink
            userId={other.id}
            ariaLabel={`View ${other.name}'s profile`}
            className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
            content={
              <PlayerAvatar
                name={other.name}
                initials={initialsForName(other.name)}
                seed={other.id}
              />
            }
          />
        ) : (
          <span
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-dashed border-border bg-light-surface-subtle text-secondary-text"
            aria-hidden="true"
          >
            <span className="material-symbols-outlined text-[18px]">group_add</span>
          </span>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="break-words font-title-md text-primary-text">{title}</p>
            <StatusPill status={entry.status} />
          </div>
          <p className="mt-0.5 break-words font-body-sm text-secondary-text">
            {matchConfigLabel(entry)} · {entry.challenge.title}
            {entry.questionCount > 1 ? ` + ${entry.questionCount - 1} more` : ''}
          </p>
          <p className="mt-0.5 break-words font-label-sm text-secondary-text">
            {isOpenRoom && entry.roomCode
              ? `Room code ${entry.roomCode}`
              : entry.opponentId
                ? 'Direct invite'
                : 'Open room'}{' '}
            · Updated {formatLocalTime(entry.updatedAt)}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap gap-2">
        {entry.status === 'pending' && entry.isOpponent && (
          <>
            <PrimaryButton disabled={busy} onClick={() => onRespond(true)}>
              Accept
            </PrimaryButton>
            <SecondaryButton disabled={busy} onClick={() => onRespond(false)}>
              Decline
            </SecondaryButton>
          </>
        )}
        {(entry.status === 'pending' || entry.status === 'accepted') && (
          <SecondaryButton onClick={onOpen}>
            {entry.status === 'pending' && entry.isOpponent ? 'Open invite' : 'Enter Lobby'}
          </SecondaryButton>
        )}
        {isOpenRoom && entry.isChallenger && entry.roomCode && (
          <CopyCodeButton code={entry.roomCode} />
        )}
        {entry.status === 'pending' && entry.isChallenger && (
          <SecondaryButton disabled={busy} onClick={onCancel}>
            Cancel
          </SecondaryButton>
        )}
        {entry.status === 'active' && (
          <PrimaryButton onClick={onOpen}>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              sword
            </span>
            Enter Battle
          </PrimaryButton>
        )}
      </div>
    </article>
  );
};

const HistoryRow: React.FC<{
  entry: LiveBattleEntry;
  onOpen: () => void;
}> = ({ entry, onOpen }) => {
  const other = otherParticipant(entry);
  const otherName = other?.name ?? 'Opponent';
  const result = describeBattleResult(entry);

  return (
    <article
      className="lb-history-row flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-light-surface p-3.5 sm:flex-row sm:items-center sm:justify-between"
      data-outcome={battleHistoryOutcome(entry).outcome}
    >
      <div className="flex min-w-0 items-start gap-2.5 sm:gap-3">
        <BattleHistoryPip entry={entry} className="mt-0.5" />
        <UserProfileLink
          userId={other?.id}
          ariaLabel={other ? `View ${other.name}'s profile` : undefined}
          className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
          content={
            <PlayerAvatar
              name={otherName}
              initials={initialsForName(otherName)}
              seed={other?.id ?? entry.id}
            />
          }
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="break-words font-title-md text-primary-text">
              {result.headline}
            </p>
            <StatusPill status={entry.status} />
            {entry.status === 'completed' && (
              <span className="dp-pill-xp inline-flex items-center whitespace-nowrap px-2.5 py-0.5 font-label-sm tabular-nums">
                +{entry.xpAwarded} XP
              </span>
            )}
          </div>
          <p className="mt-0.5 break-words font-body-sm text-secondary-text">
            {result.detail} · {matchConfigLabel(entry)} · vs{' '}
            <InlineProfileName userId={other?.id} name={otherName} />
          </p>
          <p className="mt-0.5 font-label-sm text-secondary-text">
            {entry.questionCount > 1
              ? `${entry.mySolvedCount}/${entry.questionCount} solved · `
              : ''}
            Updated {formatLocalTime(entry.updatedAt)}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <SecondaryButton onClick={onOpen}>
          {entry.status === 'completed' ? 'View Results' : 'View Details'}
        </SecondaryButton>
      </div>
    </article>
  );
};
