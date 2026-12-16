import React, { useCallback, useState } from 'react';
import { useLiveBattle } from '../hooks/useLiveBattle';
import {
  BackButton,
  Banner,
  ConfirmDialog,
  Panel,
  Pill,
  SecondaryButton,
} from './ui';
import { BattleDashboard } from './live-battle/BattleDashboard';
import { WaitingRoom } from './live-battle/WaitingRoom';
import { BattleCountdown } from './live-battle/BattleCountdown';
import { BattleGameplay } from './live-battle/BattleGameplay';
import { BattleResults } from './live-battle/BattleResults';
import { SimulationNotice } from './live-battle/battle-ui';

/**
 * P8 local Live Battle experience.
 *
 * Everything runs through `useLiveBattle` and the repository seam, which is
 * currently an in-memory browser-session adapter. No WebSocket, HTTP, Supabase,
 * SSE, polling, XP receipt, or leaderboard code is involved.
 */
export const LiveBattleArena: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const battle = useLiveBattle();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [showRoom, setShowRoom] = useState(false);

  const room = battle.snapshot?.activeRoom ?? null;

  const createRoom = useCallback(
    async (config: Parameters<typeof battle.createRoom>[0]) => {
      const created = await battle.createRoom(config);
      if (created) setShowRoom(true);
      return created;
    },
    [battle],
  );

  const joinRoom = useCallback(
    async (code: string) => {
      const joined = await battle.joinRoom(code);
      if (joined) setShowRoom(true);
      return joined;
    },
    [battle],
  );

  const leaveRoom = useCallback(async () => {
    const left = await battle.leaveRoom();
    if (left) setShowRoom(false);
    return left;
  }, [battle]);

  const leaveAndReturn = useCallback(async () => {
    const left = await leaveRoom();
    if (left) onBack();
  }, [leaveRoom, onBack]);

  const requestLeave = useCallback(() => {
    if (!room) {
      onBack();
      return;
    }
    if (room.phase === 'active' || room.phase === 'countdown') {
      setConfirmLeave(true);
      return;
    }
    void leaveRoom();
  }, [leaveRoom, onBack, room]);

  const confirmLeaveNow = useCallback(() => {
    setConfirmLeave(false);
    void leaveRoom();
  }, [leaveRoom]);

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <BackButton onClick={onBack} />
        </div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-headline-lg text-primary-text">Live Battle</h1>
              <Pill tone="mint">Local demo</Pill>
              <Pill tone="yellow">Mock opponents</Pill>
              <Pill tone="soft-blue">No XP</Pill>
            </div>
            <p className="mt-1 max-w-3xl font-body-sm text-secondary-text">
              Create or join a mock room, ready up, and answer trusted Arena questions against
              deterministic simulated opponents. Everything runs in this browser, with no real
              XP, reward receipt, or leaderboard changes.
            </p>
          </div>
        </div>
      </div>

      <SimulationNotice />

      {battle.error && (
        <Banner
          tone="error"
          role="alert"
          ariaLive="assertive"
          onDismiss={battle.clearError}
        >
          {battle.error}
        </Banner>
      )}

      {battle.notice && (
        <Banner
          tone="info"
          role="status"
          ariaLive="polite"
          onDismiss={battle.clearNotice}
        >
          {battle.notice}
        </Banner>
      )}

      {battle.loading && !battle.snapshot && <LiveBattleLoading />}

      {!battle.loading && !battle.snapshot && (
        <Panel className="flex min-w-0 flex-col items-start gap-3">
          <span
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-pink text-on-pink"
            aria-hidden="true"
          >
            <span className="material-symbols-outlined text-[22px]">error</span>
          </span>
          <div className="min-w-0">
            <h2 className="font-headline-md text-primary-text">Live Battle could not load</h2>
            <p role="alert" className="mt-1 break-words font-body-sm text-secondary-text">
              {battle.loadError ?? 'The local battle data is unavailable.'}
            </p>
          </div>
          <SecondaryButton onClick={() => void battle.reload()}>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              refresh
            </span>
            Try again
          </SecondaryButton>
        </Panel>
      )}

      {battle.snapshot && (!room || !showRoom) && (
        <BattleDashboard
          snapshot={battle.snapshot}
          now={battle.now}
          busy={battle.busy}
          onCreate={createRoom}
          onJoin={joinRoom}
          onOpenRoom={() => setShowRoom(true)}
          onLeaveRoom={requestLeave}
        />
      )}

      {battle.snapshot && room && showRoom && room.phase === 'waiting' && (
        <WaitingRoom
          room={room}
          now={battle.now}
          busy={battle.busy}
          onReady={(ready) => void battle.setReady(ready)}
          onStart={() => void battle.startBattle()}
          onLeave={requestLeave}
        />
      )}

      {battle.snapshot && room && showRoom && room.phase === 'countdown' && (
        <BattleCountdown
          room={room}
          now={battle.now}
          busy={battle.busy}
          onLeave={requestLeave}
        />
      )}

      {battle.snapshot && room && showRoom && room.phase === 'active' && (
        <BattleGameplay
          room={room}
          now={battle.now}
          busy={battle.busy}
          onAnswer={(questionIndex, optionId) =>
            void battle.submitAnswer(questionIndex, optionId)
          }
          onNext={() => void battle.nextQuestion()}
          onLeave={requestLeave}
        />
      )}

      {battle.snapshot && room && showRoom && room.phase === 'completed' && (
        <BattleResults
          room={room}
          busy={battle.busy}
          onReplay={() => void battle.replay()}
          onReturn={() => void leaveAndReturn()}
        />
      )}

      <ConfirmDialog
        open={confirmLeave}
        title="Leave this battle?"
        description={
          room?.phase === 'countdown'
            ? 'The countdown is already running. Leaving now discards this local room and no score is recorded. No real XP or leaderboard data is affected.'
            : 'The battle is in progress. Leaving now discards this local room and no score is recorded. No real XP or leaderboard data is affected.'
        }
        confirmLabel="Leave battle"
        cancelLabel="Keep playing"
        tone="danger"
        busy={battle.busy}
        onConfirm={confirmLeaveNow}
        onCancel={() => setConfirmLeave(false)}
      />
    </div>
  );
};

const LiveBattleLoading: React.FC = () => (
  <div
    className="flex min-w-0 flex-col gap-4"
    aria-busy="true"
    aria-label="Loading local Live Battle"
  >
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {[0, 1].map((index) => (
        <div
          key={index}
          className="h-72 animate-pulse rounded-2xl border border-border bg-light-surface motion-reduce:animate-none"
        />
      ))}
    </div>
    <div className="h-56 animate-pulse rounded-2xl border border-border bg-light-surface motion-reduce:animate-none" />
    <p role="status" aria-live="polite" className="flex items-center gap-2 font-body-sm text-secondary-text">
      <span
        className="material-symbols-outlined animate-spin text-[16px] motion-reduce:animate-none"
        aria-hidden="true"
      >
        progress_activity
      </span>
      Loading local Live Battle rooms…
    </p>
  </div>
);
