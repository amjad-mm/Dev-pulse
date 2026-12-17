import React, { useMemo } from 'react';
import { useLiveBattle } from '../hooks/useLiveBattle';
import type {
  LiveBattleCreateInput,
  LiveBattleCreateRoomInput,
  LiveBattleStatus,
} from '../types/live-battle';
import { BackButton, Banner, Panel, SecondaryButton } from './ui';
import { LiveBattleHome } from './live-battle/LiveBattleHome';
import { LiveBattleLobby } from './live-battle/LiveBattleLobby';
import { LiveBattleRoom } from './live-battle/LiveBattleRoom';
import { LiveBattleResultsModal } from './live-battle/LiveBattleResultsModal';

function isTerminalStatus(status: LiveBattleStatus): boolean {
  return status === 'completed' || status === 'declined' || status === 'cancelled';
}

export const LiveBattleArena: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const battle = useLiveBattle();

  const activeBattle = useMemo(
    () =>
      battle.snapshot?.battles.find((entry) => entry.id === battle.activeBattleId) ??
      null,
    [battle.snapshot, battle.activeBattleId],
  );

  const showBackButton = !activeBattle || activeBattle.status !== 'active';

  const handleBack = () => {
    if (battle.activeBattleId) {
      battle.setActiveBattleId(null);
      return;
    }
    onBack();
  };

  const handleCreateRoom = async (input: LiveBattleCreateRoomInput) => {
    const existingIds = new Set(
      (battle.snapshot?.battles ?? []).map((entry) => entry.id),
    );
    const next = await battle.createRoom(input);
    const created = next?.battles.find(
      (entry) =>
        !existingIds.has(entry.id) && entry.status === 'pending' && entry.isChallenger,
    );
    if (created) battle.setActiveBattleId(created.id);
  };

  const handleDirectInvite = async (
    input: LiveBattleCreateInput & { opponentId: string },
  ) => {
    await battle.createBattle(input);
  };

  const handleJoinRoom = async (roomCode: string) => {
    const previousStatuses = new Map(
      (battle.snapshot?.battles ?? []).map((entry) => [entry.id, entry.status]),
    );
    const next = await battle.joinRoom({ roomCode });
    const joined = next?.battles.find(
      (entry) =>
        entry.isOpponent &&
        entry.status === 'accepted' &&
        previousStatuses.get(entry.id) !== 'accepted',
    );
    if (joined) battle.setActiveBattleId(joined.id);
  };

  const handleRespond = async (battleId: string, accept: boolean) => {
    const next = await battle.respondBattle(battleId, accept);
    if (accept && next) battle.setActiveBattleId(battleId);
  };

  const handleRematch = async () => {
    if (!activeBattle) return;
    const existingIds = new Set(
      (battle.snapshot?.battles ?? []).map((entry) => entry.id),
    );
    const next = await battle.rematchBattle(activeBattle.id);
    const created = next?.battles.find(
      (entry) => !existingIds.has(entry.id) && entry.status === 'pending',
    );
    if (created) battle.setActiveBattleId(created.id);
  };

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      {showBackButton && (
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <BackButton
            label={activeBattle ? 'Battles' : 'Arena'}
            onClick={handleBack}
          />
        </div>
      )}

      {battle.error && (
        <Banner tone="error" role="alert" onDismiss={battle.clearError}>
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

      {battle.loadError && battle.snapshot && (
        <Banner
          tone="warning"
          role="status"
          icon="cloud_off"
          onDismiss={() => void battle.reload()}
          dismissLabel="Retry"
        >
          {battle.loadError}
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
            <h2 className="font-headline-md text-primary-text">
              Live Battle could not load
            </h2>
            <p role="alert" className="mt-1 break-words font-body-sm text-secondary-text">
              {battle.loadError ?? 'Live Battle data is unavailable.'}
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

      {battle.snapshot && !activeBattle && (
        <LiveBattleHome
          snapshot={battle.snapshot}
          busy={battle.busy}
          onCreateRoom={handleCreateRoom}
          onDirectInvite={handleDirectInvite}
          onJoinRoom={handleJoinRoom}
          onOpenBattle={(battleId) => battle.setActiveBattleId(battleId)}
          onRespond={handleRespond}
          onCancel={async (battleId) => {
            await battle.cancelBattle(battleId);
          }}
        />
      )}

      {battle.snapshot &&
        activeBattle &&
        (activeBattle.status === 'pending' ||
          activeBattle.status === 'accepted') && (
          <LiveBattleLobby
            key={`lobby-${activeBattle.id}`}
            entry={activeBattle}
            now={battle.now}
            busy={battle.busy}
            connection={battle.connection}
            opponentPresence={battle.opponentPresence}
            myReady={battle.myReady}
            opponentReady={battle.opponentReady}
            countdownEndsAt={battle.countdownEndsAt}
            onRespond={(accept) => {
              void battle.respondBattle(activeBattle.id, accept);
            }}
            onCancel={() => {
              void battle.cancelBattle(activeBattle.id);
            }}
            onReadyChange={battle.setReady}
          />
        )}

      {battle.snapshot && activeBattle && activeBattle.status === 'active' && (
        <LiveBattleRoom
          key={`room-${activeBattle.id}`}
          entry={activeBattle}
          now={battle.now}
          busy={battle.busy}
          connection={battle.connection}
          myPresence={battle.myPresence}
          opponentPresence={battle.opponentPresence}
          canClaimForfeit={battle.canClaimForfeit}
          opponentOfflineSince={battle.opponentOfflineSince}
          opponentReaction={battle.opponentReaction}
          onForfeit={() => battle.forfeitBattle(activeBattle.id)}
          onClaimForfeit={() => {
            void battle.claimForfeit(activeBattle.id);
          }}
          onSubmit={(code, questionIndex) =>
            battle.submitCode(activeBattle.id, code, questionIndex)
          }
          onLiveStatus={battle.setLiveStatus}
          onQuestionIndexChange={battle.setQuestionIndex}
          onTestProgress={battle.setTestProgress}
          onReaction={battle.sendReaction}
        />
      )}

      {battle.snapshot &&
        activeBattle &&
        isTerminalStatus(activeBattle.status) && (
          <LiveBattleResultsModal
            key={`results-${activeBattle.id}`}
            entry={activeBattle}
            busy={battle.busy}
            onRematch={() => void handleRematch()}
            onBackToLobby={() => battle.setActiveBattleId(null)}
          />
        )}
    </div>
  );
};

const LiveBattleLoading: React.FC = () => (
  <div
    className="flex min-w-0 flex-col gap-4"
    aria-busy="true"
    aria-label="Loading Live Battle"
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
    <p
      role="status"
      aria-live="polite"
      className="flex items-center gap-2 font-body-sm text-secondary-text"
    >
      <span
        className="material-symbols-outlined animate-spin text-[16px] motion-reduce:animate-none"
        aria-hidden="true"
      >
        progress_activity
      </span>
      Loading Live Battle…
    </p>
  </div>
);
