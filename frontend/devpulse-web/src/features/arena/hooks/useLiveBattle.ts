import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  LiveBattleActionResult,
  LiveBattleConfig,
  LiveBattleSnapshot,
} from '../types/live-battle';
import { getLiveBattleRepository } from '../data/create-live-battle-repository';

export interface LiveBattleHook {
  snapshot: LiveBattleSnapshot | null;
  loading: boolean;
  loadError: string | null;
  busy: boolean;
  error: string | null;
  notice: string | null;
  now: number;
  reload: () => Promise<void>;
  clearError: () => void;
  clearNotice: () => void;
  createRoom: (config: LiveBattleConfig) => Promise<boolean>;
  joinRoom: (code: string) => Promise<boolean>;
  leaveRoom: () => Promise<boolean>;
  setReady: (ready: boolean) => Promise<boolean>;
  startBattle: () => Promise<boolean>;
  submitAnswer: (questionIndex: number, optionId: string) => Promise<boolean>;
  nextQuestion: () => Promise<boolean>;
  replay: () => Promise<boolean>;
}

const TICK_INTERVAL_MS = 500;

/**
 * Connects the Live Battle screens to the local repository. The screens never
 * touch mock plans or answer keys directly, so P9 can swap the repository for a
 * realtime backend adapter without rewriting the UI.
 */
export function useLiveBattle(): LiveBattleHook {
  const repository = getLiveBattleRepository();
  const [snapshot, setSnapshot] = useState<LiveBattleSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const snapshotRef = useRef<LiveBattleSnapshot | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const applySnapshot = useCallback((next: LiveBattleSnapshot) => {
    snapshotRef.current = next;
    if (mountedRef.current) setSnapshot(next);
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const next = await repository.load();
      applySnapshot(next);
    } catch {
      if (mountedRef.current) {
        setLoadError('The local Live Battle data could not be loaded.');
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [applySnapshot, repository]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const unsubscribe = repository.subscribe(() => {
      applySnapshot(repository.getSnapshot());
    });
    const interval = window.setInterval(() => {
      repository.tick?.();
      if (mountedRef.current) setNow(Date.now());
    }, TICK_INTERVAL_MS);
    return () => {
      unsubscribe();
      window.clearInterval(interval);
    };
  }, [applySnapshot, repository]);

  const run = useCallback(
    async (
      action: () => Promise<LiveBattleActionResult>,
      successNotice?: string,
    ): Promise<boolean> => {
      if (busyRef.current) return false;
      busyRef.current = true;
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const result = await action();
        applySnapshot(result.snapshot);
        if (!result.ok) {
          if (mountedRef.current) setError(result.error.message);
          return false;
        }
        if (successNotice && mountedRef.current) setNotice(successNotice);
        return true;
      } catch {
        if (mountedRef.current) {
          setError('The local battle state could not be updated.');
        }
        return false;
      } finally {
        busyRef.current = false;
        if (mountedRef.current) setBusy(false);
      }
    },
    [applySnapshot],
  );

  const createRoom = useCallback(
    (config: LiveBattleConfig) => run(() => repository.createRoom(config)),
    [repository, run],
  );

  const joinRoom = useCallback(
    (code: string) => run(() => repository.joinRoom(code)),
    [repository, run],
  );

  const leaveRoom = useCallback(() => {
    const phase = snapshotRef.current?.activeRoom?.phase;
    const message =
      phase === 'active' || phase === 'countdown'
        ? 'You left the battle. This local battle was discarded and no score was recorded.'
        : 'You left the battle room.';
    return run(() => repository.leaveRoom(), message);
  }, [repository, run]);

  const setReady = useCallback(
    (ready: boolean) => run(() => repository.setReady(ready)),
    [repository, run],
  );

  const startBattle = useCallback(
    () => run(() => repository.startBattle()),
    [repository, run],
  );

  const submitAnswer = useCallback(
    (questionIndex: number, optionId: string) =>
      run(() => repository.submitAnswer(questionIndex, optionId)),
    [repository, run],
  );

  const nextQuestion = useCallback(
    () => run(() => repository.nextQuestion()),
    [repository, run],
  );

  const replay = useCallback(
    () => run(() => repository.replay()),
    [repository, run],
  );

  const clearError = useCallback(() => setError(null), []);
  const clearNotice = useCallback(() => setNotice(null), []);

  return {
    snapshot,
    loading,
    loadError,
    busy,
    error,
    notice,
    now,
    reload,
    clearError,
    clearNotice,
    createRoom,
    joinRoom,
    leaveRoom,
    setReady,
    startBattle,
    submitAnswer,
    nextQuestion,
    replay,
  };
}
