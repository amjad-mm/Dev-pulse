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
  ArenaSnapshot,
  ChallengeSubmissionInput,
  ReasoningSubmissionInput,
  SubmissionOutcome,
  TypingAttemptInput,
  TypingAttemptOutcome,
} from '../types/arena';
import { arenaRepository } from '../data/create-arena-repository';

interface ArenaContextValue {
  snapshot: ArenaSnapshot | null;
  loading: boolean;
  loadError: string | null;
  saveError: string | null;
  reload: () => Promise<void>;
  finishTyping: (input: TypingAttemptInput) => Promise<TypingAttemptOutcome>;
  submitChallenge: (input: ChallengeSubmissionInput) => Promise<SubmissionOutcome>;
  submitReasoning: (input: ReasoningSubmissionInput) => Promise<SubmissionOutcome>;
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
      if (mounted.current) {
        setSnapshot(next);
        setLoadError(null);
      }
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

  const handleSave = useCallback((error: unknown): never => {
    const message =
      error instanceof Error ? error.message : 'Arena progress could not be saved.';
    setSaveError(message);
    throw error;
  }, []);

  const finishTyping = useCallback(
    async (input: TypingAttemptInput) => {
      try {
        const outcome = await arenaRepository.recordTypingAttempt(input);
        if (mounted.current) {
          setSnapshot(outcome.snapshot);
          setSaveError(null);
        }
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
        if (mounted.current) {
          setSnapshot(outcome.snapshot);
          setSaveError(null);
        }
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
        if (mounted.current) {
          setSnapshot(outcome.snapshot);
          setSaveError(null);
        }
        return outcome;
      } catch (error) {
        return handleSave(error);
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
      submitReasoning,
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
      submitReasoning,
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
