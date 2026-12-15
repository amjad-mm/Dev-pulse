import { useCallback, useEffect, useRef, useState } from 'react';
import { getLearningHubActor } from '../config/demoIdentity';
import { LEARNING_HUB_STORAGE_KEY } from '../data/localStorageStore';
import { learningHubService } from '../services';
import type {
  CreateLearningAnswerInput,
  CreateLearningQuestionInput,
  LearningHubMutationFailure,
  LearningHubMutationResult,
  LearningHubSnapshot,
  LearningHubStorageNotice,
  LearningQuestion,
  SetLearningAnswerAcceptedInput,
} from '../types';

export interface UseLearningHubResult {
  questions: LearningQuestion[];
  savedQuestionIds: string[];
  currentUserId: string;
  notice: LearningHubStorageNotice | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
  createQuestion: (
    input: CreateLearningQuestionInput,
  ) => Promise<LearningHubMutationResult<{ id: string }>>;
  submitAnswer: (
    input: CreateLearningAnswerInput,
  ) => Promise<LearningHubMutationResult<{ id: string }>>;
  toggleQuestionVote: (
    questionId: string,
  ) => Promise<LearningHubMutationResult<{ upvoted: boolean }>>;
  toggleQuestionSaved: (
    questionId: string,
  ) => Promise<LearningHubMutationResult<{ saved: boolean }>>;
  setAnswerAccepted: (
    input: SetLearningAnswerAcceptedInput,
  ) => Promise<LearningHubMutationResult<{ accepted: boolean }>>;
}

type RefreshOutcome = { ok: true } | { ok: false; error: string };

function createEmptySnapshot(): LearningHubSnapshot {
  return {
    questions: [],
    currentUserId: getLearningHubActor().userId,
    notice: null,
    savedQuestionIds: [],
  };
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  return fallback;
}

function toUnexpectedFailure(
  error: unknown,
  action: string,
): LearningHubMutationFailure {
  const detail =
    error instanceof Error && error.message.trim()
      ? error.message.trim()
      : null;
  return {
    ok: false,
    code: 'unexpected-error',
    message: detail
      ? `${action}: ${detail}`
      : `${action}. Please try again.`,
  };
}

export function useLearningHub(): UseLearningHubResult {
  const [snapshot, setSnapshot] = useState<LearningHubSnapshot>(
    createEmptySnapshot,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const requestSequenceRef = useRef(0);
  const refreshQueueRef = useRef<Promise<void>>(Promise.resolve());
  const loadingRequestRef = useRef(0);

  /**
   * Refreshes are serialized so an older request can never resolve after a
   * newer one and overwrite the latest snapshot. The sequence check remains as
   * a second guard if the queue is ever bypassed.
   */
  const enqueueRefresh = useCallback((): Promise<RefreshOutcome> => {
    const run = async (): Promise<RefreshOutcome> => {
      const requestId = ++requestSequenceRef.current;
      try {
        const nextSnapshot = await learningHubService.getSnapshot();
        if (requestId !== requestSequenceRef.current) {
          return {
            ok: false,
            error: 'A newer refresh replaced this request.',
          };
        }
        if (isMountedRef.current) {
          setSnapshot(nextSnapshot);
          setError(null);
        }
        return { ok: true };
      } catch (err: unknown) {
        const message = getErrorMessage(
          err,
          'Unable to load Learning Hub questions.',
        );
        if (
          requestId === requestSequenceRef.current &&
          isMountedRef.current
        ) {
          // Preserve the last valid snapshot; only report the failure.
          setError(message);
        }
        return { ok: false, error: message };
      }
    };

    const queued = refreshQueueRef.current.then(run, run);
    refreshQueueRef.current = queued.then(
      () => undefined,
      () => undefined,
    );
    return queued;
  }, []);

  const refreshWithLoading = useCallback(async () => {
    const loadingRequestId = ++loadingRequestRef.current;
    if (isMountedRef.current) {
      setLoading(true);
      setError(null);
    }
    try {
      await enqueueRefresh();
    } finally {
      if (
        isMountedRef.current &&
        loadingRequestId === loadingRequestRef.current
      ) {
        setLoading(false);
      }
    }
  }, [enqueueRefresh]);

  useEffect(() => {
    isMountedRef.current = true;
    void refreshWithLoading();
    return () => {
      isMountedRef.current = false;
    };
  }, [refreshWithLoading]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === LEARNING_HUB_STORAGE_KEY || event.key === null) {
        void enqueueRefresh();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }, [enqueueRefresh]);

  const refetch = useCallback(() => {
    void refreshWithLoading();
  }, [refreshWithLoading]);

  const refreshAfterMutation = useCallback(
    async (savedDescription: string): Promise<LearningHubMutationFailure | null> => {
      let outcome: RefreshOutcome;
      try {
        outcome = await enqueueRefresh();
      } catch (err: unknown) {
        outcome = {
          ok: false,
          error: getErrorMessage(
            err,
            'Unable to load the updated Learning Hub data.',
          ),
        };
      }
      if (outcome.ok) return null;
      return {
        ok: false,
        code: 'refresh-failed',
        message: `${savedDescription}, but the updated Learning Hub data could not be loaded: ${outcome.error} Use Try Again to refresh before resubmitting.`,
      };
    },
    [enqueueRefresh],
  );

  const createQuestion = useCallback(
    async (input: CreateLearningQuestionInput) => {
      let result: LearningHubMutationResult<{ id: string }>;
      try {
        result = await learningHubService.createQuestion(input);
      } catch (err: unknown) {
        return toUnexpectedFailure(err, 'Question could not be posted');
      }
      if (!result.ok) return result;

      const refreshFailure = await refreshAfterMutation('Question was saved');
      if (refreshFailure) return refreshFailure;
      return result;
    },
    [refreshAfterMutation],
  );

  const submitAnswer = useCallback(
    async (input: CreateLearningAnswerInput) => {
      let result: LearningHubMutationResult<{ id: string }>;
      try {
        result = await learningHubService.createAnswer(input);
      } catch (err: unknown) {
        return toUnexpectedFailure(err, 'Answer could not be posted');
      }
      if (!result.ok) return result;

      const refreshFailure = await refreshAfterMutation('Answer was saved');
      if (refreshFailure) return refreshFailure;
      return result;
    },
    [refreshAfterMutation],
  );

  const toggleQuestionVote = useCallback(
    async (questionId: string) => {
      let result: LearningHubMutationResult<{ upvoted: boolean }>;
      try {
        result = await learningHubService.toggleQuestionVote(questionId);
      } catch (err: unknown) {
        return toUnexpectedFailure(err, 'Vote could not be updated');
      }
      if (!result.ok) return result;

      const refreshFailure = await refreshAfterMutation('Vote was updated');
      if (refreshFailure) return refreshFailure;
      return result;
    },
    [refreshAfterMutation],
  );

  const toggleQuestionSaved = useCallback(
    async (questionId: string) => {
      let result: LearningHubMutationResult<{ saved: boolean }>;
      try {
        result = await learningHubService.toggleQuestionSaved(questionId);
      } catch (err: unknown) {
        return toUnexpectedFailure(err, 'Saved questions could not be updated');
      }
      if (!result.ok) return result;

      const refreshFailure = await refreshAfterMutation(
        'Saved questions were updated',
      );
      if (refreshFailure) return refreshFailure;
      return result;
    },
    [refreshAfterMutation],
  );

  const setAnswerAccepted = useCallback(
    async (input: SetLearningAnswerAcceptedInput) => {
      let result: LearningHubMutationResult<{ accepted: boolean }>;
      try {
        result = await learningHubService.setAnswerAccepted(input);
      } catch (err: unknown) {
        return toUnexpectedFailure(
          err,
          'Answer acceptance could not be updated',
        );
      }
      if (!result.ok) return result;

      const refreshFailure = await refreshAfterMutation(
        'Answer acceptance was updated',
      );
      if (refreshFailure) return refreshFailure;
      return result;
    },
    [refreshAfterMutation],
  );

  return {
    questions: snapshot.questions,
    savedQuestionIds: snapshot.savedQuestionIds,
    currentUserId: snapshot.currentUserId,
    notice: snapshot.notice,
    loading,
    error,
    refetch,
    createQuestion,
    submitAnswer,
    toggleQuestionVote,
    toggleQuestionSaved,
    setAnswerAccepted,
  };
}
