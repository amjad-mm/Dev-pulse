import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  ArenaExportBundle,
  ArenaSnapshot,
  ChallengeSubmissionInput,
  ReasoningSubmissionInput,
  SqlAttemptInput,
  SubmissionOutcome,
  SqlOutcome,
  TypingAttemptInput,
  TypingAttemptOutcome,
} from '../types/arena';
import { arenaRepository } from '../data/create-arena-repository';
import { ArenaPersistenceError } from '../data/local/local-arena-repository';
import { ARENA_STATE_KEY } from '../data/local/storage';

interface ArenaContextValue {
  snapshot: ArenaSnapshot | null;
  loading: boolean;
  loadError: string | null;
  saveError: string | null;
  reload: () => Promise<void>;
  finishTyping: (input: TypingAttemptInput) => Promise<TypingAttemptOutcome>;
  submitChallenge: (input: ChallengeSubmissionInput) => Promise<SubmissionOutcome>;
  submitSql: (input: SqlAttemptInput) => Promise<SqlOutcome>;
  submitReasoning: (input: ReasoningSubmissionInput) => Promise<SubmissionOutcome>;
  resetProgress: () => Promise<void>;
  startNewDemoSession: () => Promise<void>;
  exportState: () => Promise<ArenaExportBundle>;
  importState: (input: unknown) => Promise<void>;
  clearSaveError: () => void;
}

const ArenaContext = createContext<ArenaContextValue | null>(null);

export const ArenaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [snapshot, setSnapshot] = useState<ArenaSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const next = await arenaRepository.load();
      if (mounted.current) setSnapshot(next);
    } catch (error) {
      if (mounted.current) {
        setLoadError(
          error instanceof Error ? error.message : 'Arena data could not be loaded.',
        );
      }
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return;
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== ARENA_STATE_KEY) return;
      if (event.newValue === null) {
        void reload();
        return;
      }
      const next = arenaRepository.applyExternalRaw?.(event.newValue) ?? null;
      if (next && mounted.current) setSnapshot(next);
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [reload]);

  const handleSave = useCallback((error: unknown): never => {
    const message =
      error instanceof ArenaPersistenceError
        ? error.message
        : error instanceof Error
          ? error.message
          : 'Arena progress could not be saved.';
    setSaveError(message);
    throw error;
  }, []);

  const finishTyping = useCallback(
    async (input: TypingAttemptInput) => {
      try {
        const outcome = await arenaRepository.recordTypingAttempt(input);
        if (mounted.current) setSnapshot(outcome.snapshot);
        return outcome;
      } catch (error) {
        return handleSave(error);
      }
    },
    [handleSave],
  );

  const submitChallenge = useCallback(
    async (input: ChallengeSubmissionInput) => {
      try {
        const outcome = await arenaRepository.submitChallenge(input);
        if (mounted.current) setSnapshot(outcome.snapshot);
        return outcome;
      } catch (error) {
        return handleSave(error);
      }
    },
    [handleSave],
  );

  const submitSql = useCallback(
    async (input: SqlAttemptInput) => {
      try {
        const outcome = await arenaRepository.submitSqlAttempt(input);
        if (mounted.current) setSnapshot(outcome.snapshot);
        return outcome;
      } catch (error) {
        return handleSave(error);
      }
    },
    [handleSave],
  );

  const submitReasoning = useCallback(
    async (input: ReasoningSubmissionInput) => {
      try {
        const outcome = await arenaRepository.submitReasoningAnswer(input);
        if (mounted.current) setSnapshot(outcome.snapshot);
        return outcome;
      } catch (error) {
        return handleSave(error);
      }
    },
    [handleSave],
  );

  const resetProgress = useCallback(async () => {
    try {
      const next = await arenaRepository.resetProgress();
      if (mounted.current) {
        setSnapshot(next);
        setSaveError(null);
      }
    } catch (error) {
      handleSave(error);
    }
  }, [handleSave]);

  const startNewDemoSession = useCallback(async () => {
    try {
      const next = await arenaRepository.startNewDemoSession();
      if (mounted.current) {
        setSnapshot(next);
        setSaveError(null);
      }
    } catch (error) {
      handleSave(error);
    }
  }, [handleSave]);

  const exportState = useCallback(async () => {
    try {
      return await arenaRepository.exportState();
    } catch (error) {
      return handleSave(error);
    }
  }, [handleSave]);

  const importState = useCallback(
    async (input: unknown) => {
      try {
        const next = await arenaRepository.importState(input);
        if (mounted.current) {
          setSnapshot(next);
          setSaveError(null);
        }
      } catch (error) {
        handleSave(error);
      }
    },
    [handleSave],
  );

  const clearSaveError = useCallback(() => setSaveError(null), []);

  const value = useMemo<ArenaContextValue>(
    () => ({
      snapshot,
      loading,
      loadError,
      saveError,
      reload,
      finishTyping,
      submitChallenge,
      submitSql,
      submitReasoning,
      resetProgress,
      startNewDemoSession,
      exportState,
      importState,
      clearSaveError,
    }),
    [
      snapshot,
      loading,
      loadError,
      saveError,
      reload,
      finishTyping,
      submitChallenge,
      submitSql,
      submitReasoning,
      resetProgress,
      startNewDemoSession,
      exportState,
      importState,
      clearSaveError,
    ],
  );

  return <ArenaContext.Provider value={value}>{children}</ArenaContext.Provider>;
};

export function useArena(): ArenaContextValue {
  const ctx = useContext(ArenaContext);
  if (!ctx) throw new Error('useArena must be used within an ArenaProvider');
  return ctx;
}
