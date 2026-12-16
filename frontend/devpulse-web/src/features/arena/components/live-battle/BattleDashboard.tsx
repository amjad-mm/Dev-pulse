import React, { useMemo, useState } from 'react';
import type {
  LiveBattleCategory,
  LiveBattleConfig,
  LiveBattleDifficulty,
  LiveBattleDurationSec,
  LiveBattleQuestionCount,
  LiveBattleSnapshot,
} from '../../types/live-battle';
import { getBattleQuestionPool } from '../../data/live-battle/question-bank';
import {
  LIVE_BATTLE_CATEGORIES,
  LIVE_BATTLE_DURATIONS,
  LIVE_BATTLE_QUESTION_COUNTS,
  countAvailableQuestions,
  difficultyOptionsForCategory,
  formatCategoryLabel,
  formatDifficultyLabel,
  formatDurationLabel,
  questionCountsForConfig,
  validateBattleConfig,
} from '../../lib/live-battle/config';
import { initialsForName } from '../../lib/live-battle/simulation';
import { FOCUS_RING, Panel, Pill, PrimaryButton, SecondaryButton } from '../ui';
import {
  MockBadge,
  PlayerAvatar,
  formatClock,
  phaseLabel,
  phaseTone,
} from './battle-ui';

const SELECT_CLASS = `h-10 w-full rounded-xl border border-border bg-light-surface px-3 font-body-sm text-primary-text focus:border-lavender focus:outline-none focus:ring-2 focus:ring-lavender disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`;

const CATEGORY_COPY: Record<LiveBattleCategory, string> = {
  logic: 'Reasoning puzzles with one correct option and a local answer key.',
};

export interface BattleDashboardProps {
  snapshot: LiveBattleSnapshot;
  now: number;
  busy: boolean;
  onCreate: (config: LiveBattleConfig) => Promise<boolean>;
  onJoin: (code: string) => Promise<boolean>;
  onOpenRoom: () => void;
  onLeaveRoom: () => void;
}

export const BattleDashboard: React.FC<BattleDashboardProps> = ({
  snapshot,
  now,
  busy,
  onCreate,
  onJoin,
  onOpenRoom,
  onLeaveRoom,
}) => {
  const pool = useMemo(() => getBattleQuestionPool(), []);
  const activeRoom = snapshot.activeRoom;
  const hasActiveRoom = activeRoom !== null;

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      {activeRoom && (
        <ActiveBattleCard
          room={activeRoom}
          now={now}
          busy={busy}
          onOpenRoom={onOpenRoom}
          onLeaveRoom={onLeaveRoom}
        />
      )}

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <CreateBattlePanel
          pool={pool}
          busy={busy}
          disabled={hasActiveRoom}
          onCreate={onCreate}
        />
        <JoinBattlePanel
          busy={busy}
          disabled={hasActiveRoom}
          onJoin={onJoin}
        />
      </div>

      <AvailableRoomsPanel
        snapshot={snapshot}
        busy={busy}
        disabled={hasActiveRoom}
        onJoin={onJoin}
      />

      <HowItWorksPanel />
    </div>
  );
};

const ActiveBattleCard: React.FC<{
  room: NonNullable<LiveBattleSnapshot['activeRoom']>;
  now: number;
  busy: boolean;
  onOpenRoom: () => void;
  onLeaveRoom: () => void;
}> = ({ room, now, busy, onOpenRoom, onLeaveRoom }) => {
  const viewer = room.players.find((player) => player.isViewer);
  const remainingSec =
    room.phase === 'active' && room.endsAt
      ? Math.max(0, Math.ceil((room.endsAt - now) / 1_000))
      : null;
  const countdownSec =
    room.phase === 'countdown' && room.countdownEndsAt
      ? Math.max(0, Math.ceil((room.countdownEndsAt - now) / 1_000))
      : null;
  const results = room.results;

  return (
    <Panel className="flex min-w-0 flex-col gap-4 bg-dark-card text-white">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-label-sm uppercase tracking-wide text-lavender">
            Your active battle
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="font-headline-md text-white">{room.code}</h2>
            <Pill tone={phaseTone(room.phase)}>{phaseLabel(room.phase)}</Pill>
            <Pill tone="neutral" className="bg-white/10 text-white/80">
              Mock rooms only
            </Pill>
          </div>
          <p className="mt-1 break-words font-body-sm text-white/70">
            {formatCategoryLabel(room.config.category)} •{' '}
            {formatDifficultyLabel(room.config.difficulty)} • {room.config.questionCount}{' '}
            questions • {formatDurationLabel(room.config.durationSec)}
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <PrimaryButton tone="inverse" onClick={onOpenRoom} disabled={busy} className="w-full sm:w-auto">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              login
            </span>
            {room.phase === 'completed' ? 'View results' : 'Return to room'}
          </PrimaryButton>
          <SecondaryButton onClick={onLeaveRoom} disabled={busy} className="w-full sm:w-auto">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              logout
            </span>
            Leave
          </SecondaryButton>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <DarkStat label="Players" value={`${room.players.length}/4`} />
        <DarkStat
          label={room.phase === 'active' ? 'Time left' : 'Score'}
          value={
            remainingSec !== null
              ? formatClock(remainingSec)
              : `${viewer?.score ?? 0} pts`
          }
        />
        <DarkStat
          label="Question"
          value={
            room.phase === 'waiting'
              ? 'Not started'
              : `${Math.min(room.viewerQuestionIndex + 1, room.questions.length)}/${room.questions.length}`
          }
        />
        <DarkStat
          label="Mock opponents"
          value={`${room.players.filter((player) => player.kind === 'mock').length}`}
        />
      </div>

      {countdownSec !== null && (
        <p role="status" aria-live="polite" className="font-body-sm text-white/85">
          Battle starts in {Math.max(1, countdownSec)} second
          {countdownSec === 1 ? '' : 's'}. Return to the room now.
        </p>
      )}
      {room.phase === 'waiting' && room.pendingMockCount > 0 && (
        <p role="status" aria-live="polite" className="font-body-sm text-white/85">
          {room.pendingMockCount} mock opponent
          {room.pendingMockCount === 1 ? '' : 's'} joining and getting ready.
        </p>
      )}
      {results && (
        <p className="font-body-sm text-white/85">
          {results.isDraw
            ? 'The battle ended in a draw.'
            : results.winnerIds.includes(room.viewerId)
              ? 'You won this local battle.'
              : 'A mock opponent won this local battle.'}
        </p>
      )}
      {room.phase === 'waiting' && (
        <p className="font-label-sm text-white/60">
          Leaving the room discards your local ready state. The seated mock opponents are
          simulated.
        </p>
      )}
    </Panel>
  );
};

const DarkStat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="min-w-0 rounded-xl border border-white/10 bg-white/10 p-3">
    <span className="block font-label-sm text-white/60">{label}</span>
    <p className="mt-0.5 break-words font-title-md text-white tabular-nums">{value}</p>
  </div>
);

const CreateBattlePanel: React.FC<{
  pool: ReturnType<typeof getBattleQuestionPool>;
  busy: boolean;
  disabled: boolean;
  onCreate: (config: LiveBattleConfig) => Promise<boolean>;
}> = ({ pool, busy, disabled, onCreate }) => {
  const [category, setCategory] = useState<LiveBattleCategory>('logic');
  const [difficulty, setDifficulty] = useState<LiveBattleDifficulty>('Mixed');
  const [questionCount, setQuestionCount] = useState<LiveBattleQuestionCount>(3);
  const [durationSec, setDurationSec] = useState<LiveBattleDurationSec>(120);
  const [localError, setLocalError] = useState<string | null>(null);

  const difficulties = useMemo(
    () => difficultyOptionsForCategory(pool, category),
    [category, pool],
  );
  const effectiveDifficulty = difficulties.includes(difficulty)
    ? difficulty
    : difficulties[0] ?? 'Mixed';
  const counts = useMemo(
    () => questionCountsForConfig(pool, { category, difficulty: effectiveDifficulty }),
    [category, effectiveDifficulty, pool],
  );
  const effectiveCount = counts.includes(questionCount)
    ? questionCount
    : counts[0] ?? 3;
  const config: LiveBattleConfig = {
    category,
    difficulty: effectiveDifficulty,
    questionCount: effectiveCount,
    durationSec,
  };
  const validation = validateBattleConfig(config, pool);
  const available = countAvailableQuestions(pool, {
    category,
    difficulty: effectiveDifficulty,
  });
  const formDisabled = disabled || busy;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validation.ok) {
      setLocalError(validation.message);
      return;
    }
    setLocalError(null);
    await onCreate(config);
  };

  return (
    <Panel
      as="section"
      aria-labelledby="create-battle-heading"
      className="flex min-w-0 flex-col gap-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-dark-card text-white"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
            </span>
            <h2 id="create-battle-heading" className="font-headline-md text-primary-text">
              Create Battle
            </h2>
          </div>
          <p className="mt-1 max-w-xl font-body-sm text-secondary-text">
            Host a local room. Two mock opponents join, ready up, and duel you.
          </p>
        </div>
        <Pill tone="lavender">Host controls</Pill>
      </div>

      {disabled && (
        <p className="rounded-xl bg-yellow/60 p-3 font-body-sm text-on-yellow">
          Leave your current battle room before creating another one.
        </p>
      )}

      <form onSubmit={(event) => void submit(event)} className="flex min-w-0 flex-col gap-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex min-w-0 flex-col gap-1.5 font-body-sm text-secondary-text">
            <span className="font-title-md text-primary-text">Category</span>
            <select
              value={category}
              onChange={(event) => {
                setCategory(event.target.value as LiveBattleCategory);
                setLocalError(null);
              }}
              disabled={formDisabled}
              className={SELECT_CLASS}
            >
              {LIVE_BATTLE_CATEGORIES.map((value) => (
                <option key={value} value={value}>
                  {formatCategoryLabel(value)}
                </option>
              ))}
            </select>
            <span className="font-label-sm">{CATEGORY_COPY[category]}</span>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5 font-body-sm text-secondary-text">
            <span className="font-title-md text-primary-text">Difficulty</span>
            <select
              value={effectiveDifficulty}
              onChange={(event) => {
                setDifficulty(event.target.value as LiveBattleDifficulty);
                setLocalError(null);
              }}
              disabled={formDisabled || difficulties.length === 0}
              className={SELECT_CLASS}
            >
              {difficulties.length === 0 && <option value="Mixed">No supported difficulty</option>}
              {difficulties.map((value) => (
                <option key={value} value={value}>
                  {formatDifficultyLabel(value)}
                </option>
              ))}
            </select>
            <span className="font-label-sm">{available} trusted question(s) available</span>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5 font-body-sm text-secondary-text">
            <span className="font-title-md text-primary-text">Questions</span>
            <select
              value={effectiveCount}
              onChange={(event) => {
                setQuestionCount(Number(event.target.value) as LiveBattleQuestionCount);
                setLocalError(null);
              }}
              disabled={formDisabled || counts.length === 0}
              className={SELECT_CLASS}
            >
              {LIVE_BATTLE_QUESTION_COUNTS.map((value) => (
                <option key={value} value={value} disabled={value > available}>
                  {value} questions
                  {value > available ? ' (not enough trusted questions)' : ''}
                </option>
              ))}
            </select>
            <span className="font-label-sm">Question counts depend on the trusted fixtures.</span>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5 font-body-sm text-secondary-text">
            <span className="font-title-md text-primary-text">Battle duration</span>
            <select
              value={durationSec}
              onChange={(event) => {
                setDurationSec(Number(event.target.value) as LiveBattleDurationSec);
                setLocalError(null);
              }}
              disabled={formDisabled}
              className={SELECT_CLASS}
            >
              {LIVE_BATTLE_DURATIONS.map((value) => (
                <option key={value} value={value}>
                  {formatDurationLabel(value)}
                </option>
              ))}
            </select>
            <span className="font-label-sm">The timer covers the whole battle.</span>
          </label>
        </div>

        {!validation.ok && (
          <p role="alert" className="rounded-xl bg-yellow/70 p-3 font-body-sm text-on-yellow">
            {validation.message}
          </p>
        )}
        {localError && (
          <p role="alert" className="rounded-xl bg-pink p-3 font-body-sm text-on-pink">
            {localError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <span className="font-label-sm text-secondary-text">
            A unique local room code is generated on creation.
          </span>
          <PrimaryButton
            type="submit"
            disabled={formDisabled || !validation.ok}
            aria-busy={busy}
            className="w-full sm:w-auto"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              add
            </span>
            {busy ? 'Creating…' : 'Create local battle'}
          </PrimaryButton>
        </div>
      </form>
    </Panel>
  );
};

const JoinBattlePanel: React.FC<{
  busy: boolean;
  disabled: boolean;
  onJoin: (code: string) => Promise<boolean>;
}> = ({ busy, disabled, onJoin }) => {
  const [code, setCode] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const formDisabled = disabled || busy;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (code.length !== 6) {
      setLocalError('Enter the full 6-character room code.');
      return;
    }
    setLocalError(null);
    await onJoin(code);
  };

  return (
    <Panel
      as="section"
      aria-labelledby="join-battle-heading"
      className="flex min-w-0 flex-col gap-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-lavender text-on-lavender"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-[18px]">login</span>
            </span>
            <h2 id="join-battle-heading" className="font-headline-md text-primary-text">
              Join Battle
            </h2>
          </div>
          <p className="mt-1 max-w-xl font-body-sm text-secondary-text">
            Enter a code from the mock rooms below. The mock host starts once everyone is
            ready.
          </p>
        </div>
        <Pill tone="mint">Mock rooms</Pill>
      </div>

      {disabled && (
        <p className="rounded-xl bg-yellow/60 p-3 font-body-sm text-on-yellow">
          Leave your current battle room before joining another one.
        </p>
      )}

      <form onSubmit={(event) => void submit(event)} className="flex min-w-0 flex-col gap-3">
        <label className="flex min-w-0 flex-col gap-1.5 font-body-sm text-secondary-text">
          <span className="font-title-md text-primary-text">Room code</span>
          <input
            type="text"
            inputMode="text"
            autoComplete="off"
            spellCheck={false}
            maxLength={6}
            value={code}
            onChange={(event) => {
              setCode(
                event.target.value
                  .toUpperCase()
                  .replace(/[^A-Z0-9]/g, '')
                  .slice(0, 6),
              );
              setLocalError(null);
            }}
            disabled={formDisabled}
            placeholder="PULSE7"
            aria-describedby="join-code-help"
            className="h-11 w-full rounded-xl border border-border bg-light-surface px-3 font-code text-lg tracking-[0.25em] text-primary-text uppercase focus:border-lavender focus:outline-none focus:ring-2 focus:ring-lavender disabled:cursor-not-allowed disabled:opacity-60"
          />
          <span id="join-code-help" className="font-label-sm">
            Six letters or numbers. Codes are unique within this local session.
          </span>
        </label>

        {localError && (
          <p role="alert" className="rounded-xl bg-pink p-3 font-body-sm text-on-pink">
            {localError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <span className="font-label-sm text-secondary-text">
            Invalid, full, and in-progress rooms are rejected safely.
          </span>
          <PrimaryButton
            type="submit"
            disabled={formDisabled || code.length !== 6}
            aria-busy={busy}
            className="w-full sm:w-auto"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              login
            </span>
            {busy ? 'Joining…' : 'Join local battle'}
          </PrimaryButton>
        </div>
      </form>
    </Panel>
  );
};

const AvailableRoomsPanel: React.FC<{
  snapshot: LiveBattleSnapshot;
  busy: boolean;
  disabled: boolean;
  onJoin: (code: string) => Promise<boolean>;
}> = ({ snapshot, busy, disabled, onJoin }) => (
  <Panel
    as="section"
    aria-labelledby="available-rooms-heading"
    className="flex min-w-0 flex-col gap-4"
  >
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h2 id="available-rooms-heading" className="font-headline-md text-primary-text">
          Available mock battle rooms
        </h2>
        <p className="mt-1 max-w-2xl font-body-sm text-secondary-text">
          Every seated player is simulated. Full rooms stay visible so capacity handling is
          honest.
        </p>
      </div>
      <Pill tone="neutral">
        {snapshot.availableRooms.length} room
        {snapshot.availableRooms.length === 1 ? '' : 's'}
      </Pill>
    </div>

    {snapshot.availableRooms.length === 0 ? (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-light-surface-subtle px-4 py-8 text-center">
        <span
          className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-light-surface text-secondary-text"
          aria-hidden="true"
        >
          <span className="material-symbols-outlined text-[24px]">meeting_room</span>
        </span>
        <p className="font-title-md text-primary-text">No mock rooms are waiting</p>
        <p className="max-w-sm font-body-sm text-secondary-text">
          Create your own battle or leave an active room and try again.
        </p>
      </div>
    ) : (
      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
        {snapshot.availableRooms.map((room) => {
          const cannotJoinReason = disabled
            ? 'Leave your current room first'
            : room.isFull
              ? 'Room full'
              : !room.canJoin
                ? 'In progress'
                : null;
          return (
            <li key={room.code} className="min-w-0">
              <div className="flex h-full min-w-0 flex-col gap-3 rounded-xl border border-border bg-light-surface p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-code text-lg tracking-[0.18em] text-primary-text">
                      {room.code}
                    </p>
                    <p className="font-label-sm text-secondary-text">
                      {formatCategoryLabel(room.config.category)} •{' '}
                      {formatDifficultyLabel(room.config.difficulty)}
                    </p>
                  </div>
                  {room.isFull ? (
                    <Pill tone="pink">Full</Pill>
                  ) : (
                    <Pill tone="mint">Waiting</Pill>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone="lavender">{room.config.questionCount} questions</Pill>
                  <Pill tone="soft-blue">
                    {formatDurationLabel(room.config.durationSec)}
                  </Pill>
                </div>

                <div className="flex items-center gap-2 rounded-xl bg-light-surface-subtle p-2.5">
                  <PlayerAvatar
                    name={room.hostName}
                    initials={initialsForName(room.hostName)}
                    seed={room.hostName}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-label-sm text-primary-text">
                      {room.hostName} is host
                    </p>
                    <p className="font-label-sm text-secondary-text">
                      {room.playerCount}/{room.capacity} players • {room.mockCount} mock
                    </p>
                  </div>
                  <MockBadge />
                </div>

                <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                  <span className="font-label-sm text-secondary-text">
                    {room.isFull
                      ? 'Capacity reached'
                      : `${Math.max(0, room.capacity - room.playerCount)} seat(s) open`}
                  </span>
                  <SecondaryButton
                    onClick={() => void onJoin(room.code)}
                    disabled={disabled || busy || !room.canJoin}
                    aria-label={
                      cannotJoinReason
                        ? `${room.code}: ${cannotJoinReason}`
                        : `Join mock room ${room.code}`
                    }
                    className="w-full sm:w-auto"
                  >
                    {cannotJoinReason ?? 'Join room'}
                  </SecondaryButton>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    )}
  </Panel>
);

const HowItWorksPanel: React.FC = () => (
  <Panel
    as="section"
    aria-labelledby="live-battle-rules-heading"
    className="flex min-w-0 flex-col gap-3"
  >
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h2 id="live-battle-rules-heading" className="font-headline-md text-primary-text">
          How local battles work
        </h2>
        <p className="mt-1 max-w-2xl font-body-sm text-secondary-text">
          The full battle loop runs in this browser. Nothing here is server-confirmed.
        </p>
      </div>
      <Pill tone="yellow">No XP</Pill>
    </div>
    <ol className="grid grid-cols-1 gap-2 md:grid-cols-2">
      {[
        'Create a room or join a waiting mock room. Mock opponents join and ready up on a fixed local schedule.',
        'The host starts when at least two players are ready. In joined mock rooms the mock host starts automatically after you ready up.',
        'A 3-second countdown opens the first question. The battle timer covers every question.',
        'Correct answers score 100 base points plus up to 50 speed points. Wrong answers score zero.',
        'Higher score wins. Ties break by correct answers, then lower total answer time. Exact ties are draws.',
        'Replay creates a fresh local room. No XP, reward receipts, profiles.total_xp, or leaderboard rows change.',
      ].map((item, index) => (
        <li
          key={item}
          className="flex min-w-0 items-start gap-2.5 rounded-xl bg-light-surface-subtle p-3 font-body-sm text-secondary-text"
        >
          <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-white font-label-sm text-primary-text tabular-nums">
            {index + 1}
          </span>
          <span className="min-w-0 break-words">{item}</span>
        </li>
      ))}
    </ol>
  </Panel>
);
