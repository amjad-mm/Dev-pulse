import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  LiveBattleCreateInput,
  LiveBattleSnapshot,
  LiveBattleSubmitOutcome,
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
  createBattle: (input: LiveBattleCreateInput) => Promise<boolean>;
  respondBattle: (battleId: string, accept: boolean) => Promise<boolean>;
  cancelBattle: (battleId: string) => Promise<boolean>;
  startBattle: (battleId: string) => Promise<boolean>;
  submitCode: (battleId: string, code: string) => Promise<LiveBattleSubmitOutcome | null>;
}

const CLOCK_INTERVAL_MS = 1_000;
const POLL_INTERVAL_MS = 4_000;

/**
 * Connects the Live Battle screens to the Supabase-backed `arena_battles`
 * repository. Battles refresh on a polling interval so both participants see
 * status changes without a realtime socket.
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

  useEffect(() => {
    const clock = window.setInterval(() => {
      if (mountedRef.current) setNow(Date.now());
    }, CLOCK_INTERVAL_MS);
    const poll = window.setInterval(() => {
      if (busyRef.current || !mountedRef.current) return;
      if (document.visibilityState === 'hidden') return;
      void repository
        .load()
        .then((next) => {
          applySnapshot(next);
          if (mountedRef.current) setLoadError(null);
        })
        .catch(() => {
          // Keep the last good snapshot while polling; explicit reload surfaces errors.
        });
    }, POLL_INTERVAL_MS);
    return () => {
      window.clearInterval(clock);
      window.clearInterval(poll);
    };
  }, [applySnapshot, repository]);

  const run = useCallback(
    async (
      action: () => Promise<LiveBattleSnapshot>,
      successNotice?: string,
    ): Promise<boolean> => {
      if (busyRef.current) return false;
      busyRef.current = true;
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const next = await action();
        applySnapshot(next);
        if (successNotice && mountedRef.current) setNotice(successNotice);
        return true;
      } catch (err) {
        if (mountedRef.current) {
          setError(
            err instanceof Error ? err.message : 'Live Battle could not be updated.',
          );
        }
        return false;
      } finally {
        busyRef.current = false;
        if (mountedRef.current) setBusy(false);
      }
    },
    [applySnapshot],
  );

  const createBattle = useCallback(
    (input: LiveBattleCreateInput) =>
      run(() => repository.createBattle(input), 'Challenge sent to your opponent.'),
    [repository, run],
  );

  const respondBattle = useCallback(
    (battleId: string, accept: boolean) =>
      run(
        () => repository.respondBattle(battleId, accept),
        accept ? 'Challenge accepted. Start the battle when ready.' : 'Challenge declined.',
      ),
    [repository, run],
  );

  const cancelBattle = useCallback(
    (battleId: string) =>
      run(() => repository.cancelBattle(battleId), 'Challenge cancelled.'),
    [repository, run],
  );

  const startBattle = useCallback(
    (battleId: string) => run(() => repository.startBattle(battleId)),
    [repository, run],
  );

  const submitCode = useCallback(
    async (battleId: string, code: string): Promise<LiveBattleSubmitOutcome | null> => {
      if (busyRef.current) return null;
      busyRef.current = true;
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const result = await repository.submitCode(battleId, code);
        applySnapshot(result.snapshot);
        if (mountedRef.current) {
          if (result.outcome.passed) {
            setNotice(
              result.outcome.xpAwarded > 0
                ? `Solution verified. +${result.outcome.xpAwarded} XP awarded.`
                : 'Solution verified. Battle completed.',
            );
          } else if (!result.outcome.completed) {
            setError('The solution did not pass all checks yet. Keep trying.');
          }
        }
        return result.outcome;
      } catch (err) {
        if (mountedRef.current) {
          setError(err instanceof Error ? err.message : 'The solution could not be submitted.');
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
    createBattle,
    respondBattle,
    cancelBattle,
    startBattle,
    submitCode,
  };
}
