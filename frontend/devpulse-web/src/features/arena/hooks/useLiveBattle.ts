import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSupabaseClient } from '@/shared/lib/supabase';
import type {
  LiveBattleCreateInput,
  LiveBattleCreateRoomInput,
  LiveBattleJoinInput,
  LiveBattleLiveStatus,
  LiveBattleSnapshot,
  LiveBattleSubmitOutcome,
} from '../types/live-battle';
import { getLiveBattleRepository } from '../data/create-live-battle-repository';
import {
  BATTLE_COUNTDOWN_SECONDS,
  BATTLE_FALLBACK_POLL_MS,
  BATTLE_INTRO_MS,
  BATTLE_OPPONENT_GRACE_MS,
} from '../lib/live-battle/engine';
import {
  isBattleReactionEmoji,
  subscribeToBattleChannel,
  type BattleChannelConnection,
  type BattleConnectionState,
  type BattlePresence,
  type BattlePresenceState,
  type BattleReaction,
  type BattleReactionEmoji,
  type BattleSignal,
} from '../lib/live-battle/realtime';

export interface BattleReactionEvent {
  id: number;
  emoji: BattleReactionEmoji;
}

export interface LiveBattleHook {
  snapshot: LiveBattleSnapshot | null;
  loading: boolean;
  loadError: string | null;
  busy: boolean;
  error: string | null;
  notice: string | null;
  now: number;
  activeBattleId: string | null;
  connection: BattleConnectionState;
  presence: BattlePresenceState;
  myPresence: BattlePresence | null;
  opponentPresence: BattlePresence | null;
  myReady: boolean;
  opponentReady: boolean;
  bothReady: boolean;
  countdownEndsAt: number | null;
  opponentOfflineSince: number | null;
  canClaimForfeit: boolean;
  opponentReaction: BattleReactionEvent | null;
  setActiveBattleId: (battleId: string | null) => void;
  setReady: (ready: boolean) => void;
  setLiveStatus: (status: LiveBattleLiveStatus, questionIndex?: number) => void;
  setQuestionIndex: (index: number) => void;
  setTestProgress: (testsPassed: number, testsTotal: number) => void;
  sendReaction: (emoji: BattleReactionEmoji) => void;
  reload: () => Promise<void>;
  clearError: () => void;
  clearNotice: () => void;
  createRoom: (input: LiveBattleCreateRoomInput) => Promise<LiveBattleSnapshot | null>;
  joinRoom: (input: LiveBattleJoinInput) => Promise<LiveBattleSnapshot | null>;
  createBattle: (input: LiveBattleCreateInput) => Promise<LiveBattleSnapshot | null>;
  respondBattle: (battleId: string, accept: boolean) => Promise<LiveBattleSnapshot | null>;
  cancelBattle: (battleId: string) => Promise<LiveBattleSnapshot | null>;
  startBattle: (battleId: string) => Promise<LiveBattleSnapshot | null>;
  forfeitBattle: (battleId: string) => Promise<LiveBattleSnapshot | null>;
  claimForfeit: (battleId: string) => Promise<LiveBattleSnapshot | null>;
  rematchBattle: (battleId: string) => Promise<LiveBattleSnapshot | null>;
  submitCode: (
    battleId: string,
    code: string,
    questionIndex?: number,
  ) => Promise<LiveBattleSubmitOutcome | null>;
}

interface LocalPresenceState {
  ready: boolean;
  status: LiveBattleLiveStatus;
  questionIndex: number;
  solvedCount: number;
  testsPassed: number;
  testsTotal: number;
}

const EMPTY_PRESENCE: BattlePresenceState = {
  self: null,
  opponent: null,
  members: [],
};

const FRESH_LOCAL_PRESENCE: LocalPresenceState = {
  ready: false,
  status: 'idle',
  questionIndex: 0,
  solvedCount: 0,
  testsPassed: 0,
  testsTotal: 0,
};

/**
 * Connects the Live Battle screens to the Supabase-backed `arena_battles`
 * repository and a room-scoped Realtime channel.
 *
 * - `arena-battle:<battleId>` receives `postgres_changes` for status changes,
 *   presence for Ready/online/live status, and broadcast signals for countdown
 *   / forfait / rematch.
 * - Polling stays as a low-frequency fallback when the socket cannot connect.
 * - The channel is always torn down when the active battle changes or the hook
 *   unmounts.
 */
export function useLiveBattle(): LiveBattleHook {
  const repositoryRef = useRef(getLiveBattleRepository());
  const repository = repositoryRef.current;

  const [snapshot, setSnapshot] = useState<LiveBattleSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [activeBattleId, setActiveBattleIdState] = useState<string | null>(null);
  const [connection, setConnection] = useState<BattleConnectionState>('disconnected');
  const [presence, setPresence] = useState<BattlePresenceState>(EMPTY_PRESENCE);
  const [localPresence, setLocalPresence] =
    useState<LocalPresenceState>(FRESH_LOCAL_PRESENCE);
  const [countdownEndsAt, setCountdownEndsAt] = useState<number | null>(null);
  const [opponentOfflineSince, setOpponentOfflineSince] = useState<number | null>(null);
  const [opponentReaction, setOpponentReaction] = useState<BattleReactionEvent | null>(
    null,
  );

  const mountedRef = useRef(true);
  const busyRef = useRef(false);
  const snapshotRef = useRef<LiveBattleSnapshot | null>(null);
  const activeBattleIdRef = useRef<string | null>(null);
  const localPresenceRef = useRef<LocalPresenceState>(FRESH_LOCAL_PRESENCE);
  const joinedAtRef = useRef(Date.now());
  const connectionRef = useRef<BattleChannelConnection | null>(null);
  const seenOpponentRef = useRef(false);
  const startTriggeredRef = useRef<string | null>(null);
  const timeoutHandledRef = useRef<string | null>(null);
  const reloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reloadInFlightRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (reloadTimerRef.current !== null) {
        clearTimeout(reloadTimerRef.current);
        reloadTimerRef.current = null;
      }
    };
  }, []);

  const applySnapshot = useCallback((next: LiveBattleSnapshot) => {
    snapshotRef.current = next;
    if (mountedRef.current) setSnapshot(next);
  }, []);

  const reload = useCallback(async () => {
    if (mountedRef.current) {
      setLoading(true);
      setLoadError(null);
    }
    try {
      const next = await repository.load();
      applySnapshot(next);
    } catch (err) {
      if (mountedRef.current) {
        setLoadError(
          err instanceof Error ? err.message : 'Live Battle data is unavailable.',
        );
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [applySnapshot, repository]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const scheduleReload = useCallback(
    (delayMs = 120) => {
      if (!mountedRef.current) return;
      if (reloadTimerRef.current !== null) clearTimeout(reloadTimerRef.current);
      reloadTimerRef.current = setTimeout(() => {
        reloadTimerRef.current = null;
        if (!mountedRef.current || busyRef.current || reloadInFlightRef.current) return;
        reloadInFlightRef.current = true;
        void repository
          .load()
          .then((next) => {
            applySnapshot(next);
            if (mountedRef.current) setLoadError(null);
          })
          .catch(() => {
            // Keep the last good snapshot while Realtime/polling retries.
          })
          .finally(() => {
            reloadInFlightRef.current = false;
          });
      }, delayMs);
    },
    [applySnapshot, repository],
  );

  // Low-frequency fallback polling; Realtime drives the instant updates.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const poll = window.setInterval(() => {
      if (!mountedRef.current || busyRef.current || reloadInFlightRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      reloadInFlightRef.current = true;
      void repository
        .load()
        .then((next) => {
          applySnapshot(next);
          if (mountedRef.current) setLoadError(null);
        })
        .catch(() => {
          // Keep the last good snapshot while polling; explicit reload surfaces errors.
        })
        .finally(() => {
          reloadInFlightRef.current = false;
        });
    }, BATTLE_FALLBACK_POLL_MS);
    return () => window.clearInterval(poll);
  }, [applySnapshot, repository]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const clock = window.setInterval(() => {
      if (mountedRef.current) setNow(Date.now());
    }, 500);
    return () => window.clearInterval(clock);
  }, []);

  const viewerId = snapshot?.viewer.id ?? null;
  const activeBattle = useMemo(
    () => snapshot?.battles.find((entry) => entry.id === activeBattleId) ?? null,
    [snapshot, activeBattleId],
  );

  const buildLocalPresence = useCallback((): BattlePresence => {
    const viewer = snapshotRef.current?.viewer;
    const local = localPresenceRef.current;
    return {
      userId: viewer?.id ?? 'anonymous',
      ...(viewer?.name ? { name: viewer.name } : {}),
      ready: local.ready,
      status: local.status,
      questionIndex: local.questionIndex,
      solvedCount: local.solvedCount,
      testsPassed: local.testsPassed,
      testsTotal: local.testsTotal,
      online: true,
      joinedAt: joinedAtRef.current,
    };
  }, []);

  const pushPresence = useCallback(() => {
    connectionRef.current?.setPresence(buildLocalPresence());
  }, [buildLocalPresence]);

  const updateLocalPresence = useCallback(
    (patch: Partial<LocalPresenceState>) => {
      const current = localPresenceRef.current;
      const next = { ...current, ...patch };
      if (
        next.ready === current.ready &&
        next.status === current.status &&
        next.questionIndex === current.questionIndex &&
        next.solvedCount === current.solvedCount &&
        next.testsPassed === current.testsPassed &&
        next.testsTotal === current.testsTotal
      ) {
        return;
      }
      localPresenceRef.current = next;
      if (mountedRef.current) setLocalPresence(next);
      pushPresence();
    },
    [pushPresence],
  );

  const handlePresenceState = useCallback((state: BattlePresenceState) => {
    if (!mountedRef.current) return;
    setPresence(state);
    if (state.opponent) {
      seenOpponentRef.current = true;
      setOpponentOfflineSince(null);
      return;
    }
    if (!seenOpponentRef.current) return;
    const currentId = activeBattleIdRef.current;
    const battle = snapshotRef.current?.battles.find(
      (entry) => entry.id === currentId,
    );
    if (battle?.status === 'active') {
      setOpponentOfflineSince((previous) => previous ?? Date.now());
    }
  }, []);

  const handleSignal = useCallback(
    (signal: BattleSignal) => {
      const currentViewerId = snapshotRef.current?.viewer.id;
      if (!currentViewerId || signal.userId === currentViewerId) return;

      if (signal.type === 'ready') {
        setPresence((previous) =>
          previous.opponent && previous.opponent.userId === signal.userId
            ? { ...previous, opponent: { ...previous.opponent, ready: signal.ready } }
            : previous,
        );
        return;
      }
      if (signal.type === 'status') {
        setPresence((previous) =>
          previous.opponent && previous.opponent.userId === signal.userId
            ? {
                ...previous,
                opponent: {
                  ...previous.opponent,
                  status: signal.status,
                  ...(typeof signal.questionIndex === 'number'
                    ? { questionIndex: signal.questionIndex }
                    : {}),
                  ...(typeof signal.solvedCount === 'number'
                    ? { solvedCount: signal.solvedCount }
                    : {}),
                  ...(typeof signal.testsTotal === 'number'
                    ? { testsTotal: signal.testsTotal }
                    : {}),
                  ...(typeof signal.testsPassed === 'number'
                    ? { testsPassed: signal.testsPassed }
                    : {}),
                },
              }
            : previous,
        );
        return;
      }
      if (signal.type === 'countdown') {
        if (activeBattleIdRef.current) setCountdownEndsAt(signal.endsAt);
        return;
      }
      if (signal.type === 'forfeit') {
        if (mountedRef.current) setNotice('Your opponent forfeited the battle.');
        scheduleReload(60);
        return;
      }
      if (signal.type === 'rematch') {
        if (mountedRef.current) setNotice('Your opponent started a rematch.');
        scheduleReload(60);
        return;
      }
      scheduleReload(60);
    },
    [scheduleReload],
  );

  const handleReaction = useCallback(
    (reaction: BattleReaction) => {
      if (!mountedRef.current) return;
      const currentViewerId = snapshotRef.current?.viewer.id;
      if (!currentViewerId || reaction.userId === currentViewerId) return;
      if (!isBattleReactionEmoji(reaction.emoji)) return;
      setOpponentReaction((previous) => ({
        id: (previous?.id ?? 0) + 1,
        emoji: reaction.emoji,
      }));
    },
    [],
  );

  // Room-scoped Realtime subscription lifecycle.
  useEffect(() => {
    if (!activeBattleId || !viewerId) {
      setConnection('disconnected');
      if (!activeBattleId) setPresence(EMPTY_PRESENCE);
      return;
    }
    const client =
      typeof getSupabaseClient === 'function' ? getSupabaseClient() : null;
    if (!client || typeof client.channel !== 'function') {
      setConnection('disconnected');
      return;
    }

    joinedAtRef.current = Date.now();
    seenOpponentRef.current = false;
    setConnection('connecting');

    const connectionHandle = subscribeToBattleChannel(client, {
      battleId: activeBattleId,
      userId: viewerId,
      initialPresence: buildLocalPresence(),
      onBattleChange: () => scheduleReload(120),
      onPresence: handlePresenceState,
      onSignal: handleSignal,
      onReaction: handleReaction,
      onStatus: (status) => {
        if (mountedRef.current) setConnection(status);
      },
      onError: () => {
        // Transient socket errors surface through the connection pill and
        // reconnect automatically; the fallback poll keeps data fresh.
      },
    });
    connectionRef.current = connectionHandle;

    return () => {
      if (connectionRef.current === connectionHandle) {
        connectionRef.current = null;
      }
      connectionHandle.unsubscribe();
      if (mountedRef.current) {
        setPresence(EMPTY_PRESENCE);
        setConnection('disconnected');
      }
    };
  }, [
    activeBattleId,
    viewerId,
    buildLocalPresence,
    handlePresenceState,
    handleSignal,
    handleReaction,
    scheduleReload,
  ]);

  const myReady = localPresence.ready;
  const opponentPresence =
    presence.opponent && presence.opponent.userId !== viewerId
      ? presence.opponent
      : null;
  const opponentReady = Boolean(opponentPresence?.ready);
  const bothReady = Boolean(
    activeBattle &&
      activeBattle.status === 'accepted' &&
      activeBattle.opponentId &&
      myReady &&
      opponentReady,
  );

  // Both ready in the lobby → start the shared 3-2-1 countdown.
  useEffect(() => {
    if (!activeBattleId || !viewerId || !bothReady) return;
    if (activeBattle?.status !== 'accepted' || countdownEndsAt !== null) return;
    const endsAt = Date.now() + BATTLE_INTRO_MS + BATTLE_COUNTDOWN_SECONDS * 1000;
    setCountdownEndsAt(endsAt);
    connectionRef.current?.send({
      type: 'countdown',
      userId: viewerId,
      endsAt,
    });
  }, [activeBattleId, viewerId, bothReady, activeBattle?.status, countdownEndsAt]);

  // Countdown finished → persist the active status on the shared battle row.
  useEffect(() => {
    if (countdownEndsAt === null || !activeBattleId) return;
    if (activeBattle?.status !== 'accepted') return;
    // Leave a short beat after the countdown so "BATTLE!" is visible before
    // the lobby hands off to the active coding room.
    const delay = Math.max(0, countdownEndsAt - Date.now()) + 450;
    const timer = window.setTimeout(() => {
      if (startTriggeredRef.current === activeBattleId) return;
      startTriggeredRef.current = activeBattleId;
      void (async () => {
        try {
          const next = await repository.startBattle(activeBattleId);
          applySnapshot(next);
        } catch (err) {
          startTriggeredRef.current = null;
          if (mountedRef.current) {
            setCountdownEndsAt(null);
            setError(
              err instanceof Error
                ? err.message
                : 'The battle could not be started.',
            );
          }
          scheduleReload(120);
        }
      })();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [
    countdownEndsAt,
    activeBattleId,
    activeBattle?.status,
    applySnapshot,
    repository,
    scheduleReload,
  ]);

  useEffect(() => {
    if (activeBattle?.status !== 'accepted' && countdownEndsAt !== null) {
      setCountdownEndsAt(null);
    }
  }, [activeBattle?.status, countdownEndsAt]);

  // Keep presence solved count aligned with the authoritative answers.
  const activeSolvedCount = activeBattle?.mySolvedCount ?? null;
  useEffect(() => {
    if (activeSolvedCount === null) return;
    if (localPresenceRef.current.solvedCount === activeSolvedCount) return;
    const next = { ...localPresenceRef.current, solvedCount: activeSolvedCount };
    localPresenceRef.current = next;
    if (mountedRef.current) setLocalPresence(next);
    pushPresence();
  }, [activeSolvedCount, pushPresence]);

  // When the shared timer expires, refresh once so the repository resolves it.
  useEffect(() => {
    if (!activeBattle || activeBattle.status !== 'active' || !activeBattle.endsAt) {
      return;
    }
    const endsMs = Date.parse(activeBattle.endsAt);
    if (!Number.isFinite(endsMs) || now < endsMs) return;
    if (timeoutHandledRef.current === activeBattle.id) return;
    timeoutHandledRef.current = activeBattle.id;
    scheduleReload(60);
  }, [activeBattle, now, scheduleReload]);

  const setActiveBattleId = useCallback((battleId: string | null) => {
    if (activeBattleIdRef.current === battleId) {
      setActiveBattleIdState(battleId);
      return;
    }
    activeBattleIdRef.current = battleId;
    setActiveBattleIdState(battleId);
    localPresenceRef.current = FRESH_LOCAL_PRESENCE;
    setLocalPresence(FRESH_LOCAL_PRESENCE);
    setPresence(EMPTY_PRESENCE);
    setCountdownEndsAt(null);
    setOpponentOfflineSince(null);
    setOpponentReaction(null);
    seenOpponentRef.current = false;
    startTriggeredRef.current = null;
    timeoutHandledRef.current = null;
    joinedAtRef.current = Date.now();
  }, []);

  const setReady = useCallback(
    (ready: boolean) => {
      const battle = snapshotRef.current?.battles.find(
        (entry) => entry.id === activeBattleIdRef.current,
      );
      if (!battle || battle.status !== 'accepted') return;
      updateLocalPresence({ ready });
      const currentViewerId = snapshotRef.current?.viewer.id;
      if (currentViewerId) {
        connectionRef.current?.send({
          type: 'ready',
          userId: currentViewerId,
          ready,
        });
      }
    },
    [updateLocalPresence],
  );

  const setLiveStatus = useCallback(
    (status: LiveBattleLiveStatus, questionIndex?: number) => {
      const safeIndex =
        typeof questionIndex === 'number' && Number.isFinite(questionIndex)
          ? Math.max(0, Math.round(questionIndex))
          : undefined;
      updateLocalPresence({
        status,
        ...(safeIndex !== undefined ? { questionIndex: safeIndex } : {}),
      });
      const currentViewerId = snapshotRef.current?.viewer.id;
      if (currentViewerId) {
        connectionRef.current?.send({
          type: 'status',
          userId: currentViewerId,
          status,
          ...(safeIndex !== undefined ? { questionIndex: safeIndex } : {}),
          solvedCount: localPresenceRef.current.solvedCount,
          testsPassed: localPresenceRef.current.testsPassed,
          testsTotal: localPresenceRef.current.testsTotal,
        });
      }
    },
    [updateLocalPresence],
  );

  const setQuestionIndex = useCallback(
    (index: number) => {
      const safeIndex = Number.isFinite(index) ? Math.max(0, Math.round(index)) : 0;
      updateLocalPresence({ questionIndex: safeIndex });
      const currentViewerId = snapshotRef.current?.viewer.id;
      if (currentViewerId) {
        connectionRef.current?.send({
          type: 'status',
          userId: currentViewerId,
          status: localPresenceRef.current.status,
          questionIndex: safeIndex,
          solvedCount: localPresenceRef.current.solvedCount,
          testsPassed: localPresenceRef.current.testsPassed,
          testsTotal: localPresenceRef.current.testsTotal,
        });
      }
    },
    [updateLocalPresence],
  );

  const setTestProgress = useCallback(
    (testsPassed: number, testsTotal: number) => {
      const total = Math.max(
        0,
        Math.round(Number.isFinite(testsTotal) ? testsTotal : 0),
      );
      const passedRaw = Math.max(
        0,
        Math.round(Number.isFinite(testsPassed) ? testsPassed : 0),
      );
      const passed = total > 0 ? Math.min(total, passedRaw) : 0;
      updateLocalPresence({ testsPassed: passed, testsTotal: total });
    },
    [updateLocalPresence],
  );

  const sendReaction = useCallback((emoji: BattleReactionEmoji) => {
    if (!isBattleReactionEmoji(emoji)) return;
    connectionRef.current?.sendReaction(emoji);
  }, []);

  const run = useCallback(
    async (
      action: () => Promise<LiveBattleSnapshot>,
      options?: { notice?: string; onSuccess?: () => void },
    ): Promise<LiveBattleSnapshot | null> => {
      if (busyRef.current) return null;
      busyRef.current = true;
      if (mountedRef.current) {
        setBusy(true);
        setError(null);
        setNotice(null);
      }
      try {
        const next = await action();
        applySnapshot(next);
        options?.onSuccess?.();
        if (options?.notice && mountedRef.current) setNotice(options.notice);
        return next;
      } catch (err) {
        if (mountedRef.current) {
          setError(
            err instanceof Error ? err.message : 'Live Battle could not be updated.',
          );
        }
        return null;
      } finally {
        busyRef.current = false;
        if (mountedRef.current) setBusy(false);
      }
    },
    [applySnapshot],
  );

  const createRoom = useCallback(
    (input: LiveBattleCreateRoomInput) =>
      run(() => repository.createRoom(input), {
        notice: 'Battle room created. Share the 6-digit code with your opponent.',
      }),
    [repository, run],
  );

  const joinRoom = useCallback(
    (input: LiveBattleJoinInput) =>
      run(() => repository.joinRoom(input), {
        notice: 'Joined the battle room. Ready up when your opponent joins.',
      }),
    [repository, run],
  );

  const createBattle = useCallback(
    (input: LiveBattleCreateInput) =>
      run(() => repository.createBattle(input), {
        notice: 'Challenge sent to your opponent.',
      }),
    [repository, run],
  );

  const respondBattle = useCallback(
    (battleId: string, accept: boolean) =>
      run(() => repository.respondBattle(battleId, accept), {
        notice: accept
          ? 'Challenge accepted. Ready up for the countdown.'
          : 'Challenge declined.',
        onSuccess: () => {
          if (activeBattleIdRef.current !== battleId) return;
          const currentViewerId = snapshotRef.current?.viewer.id;
          if (currentViewerId) {
            connectionRef.current?.send({ type: 'ping', userId: currentViewerId });
          }
        },
      }),
    [repository, run],
  );

  const cancelBattle = useCallback(
    (battleId: string) =>
      run(() => repository.cancelBattle(battleId), {
        notice: 'Battle cancelled.',
        onSuccess: () => {
          if (activeBattleIdRef.current !== battleId) return;
          const currentViewerId = snapshotRef.current?.viewer.id;
          if (currentViewerId) {
            connectionRef.current?.send({ type: 'ping', userId: currentViewerId });
          }
        },
      }),
    [repository, run],
  );

  const startBattle = useCallback(
    (battleId: string) => run(() => repository.startBattle(battleId)),
    [repository, run],
  );

  const forfeitBattle = useCallback(
    (battleId: string) =>
      run(() => repository.forfeitBattle(battleId), {
        notice: 'You forfeited the battle.',
        onSuccess: () => {
          const currentViewerId = snapshotRef.current?.viewer.id;
          if (currentViewerId) {
            connectionRef.current?.send({
              type: 'forfeit',
              userId: currentViewerId,
            });
          }
        },
      }),
    [repository, run],
  );

  const claimForfeit = useCallback(
    (battleId: string) =>
      run(() => repository.claimForfeit(battleId), {
        notice: 'Victory claimed — your opponent disconnected.',
        onSuccess: () => {
          const currentViewerId = snapshotRef.current?.viewer.id;
          if (currentViewerId) {
            connectionRef.current?.send({ type: 'ping', userId: currentViewerId });
          }
        },
      }),
    [repository, run],
  );

  const rematchBattle = useCallback(
    (battleId: string) =>
      run(() => repository.rematchBattle(battleId), {
        notice: 'Rematch invite sent.',
        onSuccess: () => {
          const currentViewerId = snapshotRef.current?.viewer.id;
          if (currentViewerId) {
            connectionRef.current?.send({
              type: 'rematch',
              userId: currentViewerId,
            });
          }
        },
      }),
    [repository, run],
  );

  const submitCode = useCallback(
    async (
      battleId: string,
      code: string,
      questionIndex?: number,
    ): Promise<LiveBattleSubmitOutcome | null> => {
      if (busyRef.current) return null;
      busyRef.current = true;
      if (mountedRef.current) {
        setBusy(true);
        setError(null);
        setNotice(null);
      }
      try {
        const result = await repository.submitCode(battleId, code, questionIndex);
        applySnapshot(result.snapshot);
        if (result.outcome.passed) {
          // Nudge the opponent to refresh even if postgres_changes is delayed.
          const currentViewerId = snapshotRef.current?.viewer.id;
          if (currentViewerId) {
            connectionRef.current?.send({ type: 'ping', userId: currentViewerId });
          }
        }
        if (mountedRef.current) {
          if (!result.outcome.completed && result.outcome.passed) {
            setNotice(
              result.outcome.solvedCount < result.outcome.totalQuestions
                ? `Question solved! ${result.outcome.solvedCount}/${result.outcome.totalQuestions} complete.`
                : 'Solution verified.',
            );
          } else if (!result.outcome.completed && !result.outcome.passed) {
            setError('The solution did not pass all checks yet. Keep trying.');
          }
        }
        return result.outcome;
      } catch (err) {
        if (mountedRef.current) {
          setError(
            err instanceof Error
              ? err.message
              : 'The solution could not be submitted.',
          );
        }
        return null;
      } finally {
        busyRef.current = false;
        if (mountedRef.current) setBusy(false);
      }
    },
    [applySnapshot, repository],
  );

  const clearError = useCallback(() => setError(null), []);
  const clearNotice = useCallback(() => setNotice(null), []);

  const myPresence = useMemo<BattlePresence | null>(() => {
    if (!snapshot) return null;
    return {
      userId: snapshot.viewer.id,
      ...(snapshot.viewer.name ? { name: snapshot.viewer.name } : {}),
      ready: localPresence.ready,
      status: localPresence.status,
      questionIndex: localPresence.questionIndex,
      solvedCount: localPresence.solvedCount,
      testsPassed: localPresence.testsPassed,
      testsTotal: localPresence.testsTotal,
      online: true,
      joinedAt: joinedAtRef.current,
    };
  }, [snapshot, localPresence]);

  const canClaimForfeit = Boolean(
    activeBattle?.status === 'active' &&
      opponentOfflineSince !== null &&
      now - opponentOfflineSince >= BATTLE_OPPONENT_GRACE_MS,
  );

  return {
    snapshot,
    loading,
    loadError,
    busy,
    error,
    notice,
    now,
    activeBattleId,
    connection,
    presence,
    myPresence,
    opponentPresence,
    myReady,
    opponentReady,
    bothReady,
    countdownEndsAt,
    opponentOfflineSince,
    canClaimForfeit,
    opponentReaction,
    setActiveBattleId,
    setReady,
    setLiveStatus,
    setQuestionIndex,
    setTestProgress,
    sendReaction,
    reload,
    clearError,
    clearNotice,
    createRoom,
    joinRoom,
    createBattle,
    respondBattle,
    cancelBattle,
    startBattle,
    forfeitBattle,
    claimForfeit,
    rematchBattle,
    submitCode,
  };
}
