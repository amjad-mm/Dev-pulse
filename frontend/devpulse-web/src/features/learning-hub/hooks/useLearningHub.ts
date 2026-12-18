import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/features/auth';
import { getSupabaseClient } from '@/shared/lib/supabase';
import { learningHubService } from '../services';
import type { LearningHubSnapshotQuery } from '../services';
import type {
  CreateLearningAnswerInput,
  CreateLearningQuestionInput,
  LearningActor,
  LearningDifficulty,
  LearningHubCategoryCount,
  LearningHubMutationFailure,
  LearningHubMutationResult,
  LearningHubSnapshot,
  LearningHubStats,
  LearningQuestion,
  LearningStatusFilter,
  LearningTab,
  LearningTopic,
  SetLearningAnswerAcceptedInput,
} from '../types';
import { buildLearningActor } from '../utils/actor';

const PAGE_SIZE = 24;
const REALTIME_DEBOUNCE_MS = 350;
const REALTIME_MAX_WAIT_MS = 1200;

export interface UseLearningHubQuery {
  search?: string;
  stacks?: string[];
  topic?: 'all' | LearningTopic;
  difficulty?: 'all' | LearningDifficulty;
  status?: LearningStatusFilter;
  category?: string;
  tab?: LearningTab;
  focusQuestionId?: string | null;
}

export interface UseLearningHubResult {
  questions: LearningQuestion[];
  focusedQuestion: LearningQuestion | null;
  savedQuestionIds: string[];
  popularThisWeek: LearningQuestion[];
  currentUserId: string;
  isSuperAdmin: boolean;
  notice: LearningHubSnapshot['notice'];
  totalCount: number;
  hasMore: boolean;
  stats: LearningHubStats;
  categoryCounts: LearningHubCategoryCount[];
  loading: boolean;
  loadingMore: boolean;
  focusLoading: boolean;
  error: string | null;
  refetch: () => void;
  loadMore: () => void;
  createQuestion: (
    input: CreateLearningQuestionInput,
  ) => Promise<LearningHubMutationResult<{ id: string }>>;
  deleteQuestion: (
    questionId: string,
  ) => Promise<LearningHubMutationResult<{ id: string }>>;
  submitAnswer: (
    input: CreateLearningAnswerInput,
  ) => Promise<LearningHubMutationResult<{ id: string }>>;
  toggleQuestionVote: (
    questionId: string,
  ) => Promise<LearningHubMutationResult<{ upvoted: boolean }>>;
  toggleAnswerVote: (
    answerId: string,
  ) => Promise<LearningHubMutationResult<{ upvoted: boolean }>>;
  toggleQuestionSaved: (
    questionId: string,
  ) => Promise<LearningHubMutationResult<{ saved: boolean }>>;
  setAnswerAccepted: (
    input: SetLearningAnswerAcceptedInput,
  ) => Promise<LearningHubMutationResult<{ accepted: boolean }>>;
}

type RefreshOutcome =
  | { ok: true }
  | { ok: false; error: string; superseded?: boolean };

const SUPERSEDED_ERROR = 'A newer refresh replaced this request.';

interface RealtimeChangePayload {
  eventType?: string;
  table?: string;
  new?: Record<string, unknown> | null;
  old?: Record<string, unknown> | null;
}

interface PendingRealtimeChanges {
  rowIds: Set<string>;
  refreshActivePage: boolean;
}

function readRealtimeId(
  payload: Record<string, unknown> | null | undefined,
  key: string,
): string | null {
  if (!payload) return null;
  const value = payload[key];
  return typeof value === 'string' && value.trim() ? value : null;
}

function createEmptySnapshot(currentUserId = ''): LearningHubSnapshot {
  return {
    questions: [],
    focusedQuestion: null,
    currentUserId,
    notice: null,
    savedQuestionIds: [],
    popularThisWeek: [],
    totalCount: 0,
    hasMore: false,
    stats: {
      totalQuestions: 0,
      totalAnswers: 0,
      solvedQuestions: 0,
      openQuestions: 0,
    },
    categoryCounts: [],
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

export function useLearningHub(
  queryInput?: UseLearningHubQuery,
): UseLearningHubResult {
  const { user, profile } = useAuth();
  const actor = useMemo(
    () => buildLearningActor(user, profile),
    [user, profile],
  );
  const currentUserId = actor?.userId ?? '';
  const actorRef = useRef<LearningActor | null>(actor);
  actorRef.current = actor;

  const stacksInput = queryInput?.stacks ?? [];
  const stacksKey = stacksInput.join('\u0001');
  const searchInput = queryInput?.search ?? '';
  const topicInput = queryInput?.topic ?? 'all';
  const difficultyInput = queryInput?.difficulty ?? 'all';
  const statusInput = queryInput?.status ?? 'all';
  const categoryInput = queryInput?.category ?? 'all';
  const tabInput = queryInput?.tab ?? 'all';
  const focusInput = queryInput?.focusQuestionId?.trim() ?? '';

  const normalizedQuery = useMemo<LearningHubSnapshotQuery>(
    () => ({
      search: searchInput.trim(),
      stacks: stacksKey ? stacksKey.split('\u0001') : [],
      topic: topicInput,
      difficulty: difficultyInput,
      status: statusInput,
      category: categoryInput,
      tab: tabInput,
      focusQuestionId: focusInput || null,
    }),
    [
      searchInput,
      stacksKey,
      topicInput,
      difficultyInput,
      statusInput,
      categoryInput,
      tabInput,
      focusInput,
    ],
  );
  const queryRef = useRef(normalizedQuery);
  queryRef.current = normalizedQuery;

  const filtersKey = useMemo(
    () =>
      JSON.stringify([
        normalizedQuery.search,
        normalizedQuery.stacks,
        normalizedQuery.topic,
        normalizedQuery.difficulty,
        normalizedQuery.status,
        normalizedQuery.category,
        normalizedQuery.tab,
      ]),
    [normalizedQuery],
  );

  const [snapshot, setSnapshot] = useState<LearningHubSnapshot>(() =>
    createEmptySnapshot(currentUserId),
  );
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [focusLoading, setFocusLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const requestTicketRef = useRef(0);
  const refreshQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pagesLoadedRef = useRef(1);
  const loadingMoreRef = useRef(false);
  const listKeyRef = useRef<string | null>(null);
  const previousFocusRef = useRef(focusInput);
  const pendingRealtimeRef = useRef<PendingRealtimeChanges>({
    rowIds: new Set(),
    refreshActivePage: false,
  });
  const realtimeTimerRef = useRef<number | null>(null);
  const realtimeFirstEventAtRef = useRef<number | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (realtimeTimerRef.current !== null) {
        window.clearTimeout(realtimeTimerRef.current);
        realtimeTimerRef.current = null;
      }
    };
  }, []);

  /**
   * Refreshes are captured per invocation and serialized so a slower older
   * response can never overwrite the latest filter/view snapshot.
   */
  const runFetch = useCallback((pages: number): Promise<RefreshOutcome> => {
    const ticket = ++requestTicketRef.current;
    const pageCount = Math.max(1, Math.floor(pages));
    const requestQuery: LearningHubSnapshotQuery = {
      ...queryRef.current,
      offset: 0,
      pageSize: pageCount * PAGE_SIZE,
    };
    const requestActor = actorRef.current;

    const run = async (): Promise<RefreshOutcome> => {
      if (ticket !== requestTicketRef.current) {
        return { ok: false, error: SUPERSEDED_ERROR, superseded: true };
      }
      try {
        const nextSnapshot = await learningHubService.getSnapshot(
          requestActor,
          requestQuery,
        );
        if (ticket !== requestTicketRef.current) {
          return { ok: false, error: SUPERSEDED_ERROR, superseded: true };
        }
        if (isMountedRef.current) {
          snapshotRef.current = nextSnapshot;
          setSnapshot(nextSnapshot);
          setError(null);
          pagesLoadedRef.current = pageCount;
        }
        return { ok: true };
      } catch (err: unknown) {
        const message = getErrorMessage(
          err,
          'Unable to load Learning Hub questions.',
        );
        if (ticket === requestTicketRef.current && isMountedRef.current) {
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

  /**
   * Load-more fetches ONLY the next page (`offset = loadedRows`, one page
   * range) and appends it to the existing snapshot instead of re-reading every
   * previously loaded page.
   */
  const runFetchNextPage = useCallback((): Promise<RefreshOutcome> => {
    const ticket = ++requestTicketRef.current;
    const offset = pagesLoadedRef.current * PAGE_SIZE;
    const requestQuery: LearningHubSnapshotQuery = {
      ...queryRef.current,
      offset,
      pageSize: PAGE_SIZE,
    };
    const requestActor = actorRef.current;

    const run = async (): Promise<RefreshOutcome> => {
      if (ticket !== requestTicketRef.current) {
        return { ok: false, error: SUPERSEDED_ERROR, superseded: true };
      }
      try {
        const nextPage = await learningHubService.getSnapshot(
          requestActor,
          requestQuery,
        );
        if (ticket !== requestTicketRef.current) {
          return { ok: false, error: SUPERSEDED_ERROR, superseded: true };
        }
        if (isMountedRef.current) {
          const previous = snapshotRef.current;
          const seen = new Set(previous.questions.map((question) => question.id));
          const appended = nextPage.questions.filter(
            (question) => !seen.has(question.id),
          );
          const questions = [...previous.questions, ...appended];
          const focusId = (queryRef.current.focusQuestionId ?? '').trim();
          const focusedQuestion = focusId
            ? nextPage.focusedQuestion?.id === focusId
              ? nextPage.focusedQuestion
              : previous.focusedQuestion?.id === focusId
                ? previous.focusedQuestion
                : null
            : null;
          const merged: LearningHubSnapshot = {
            ...nextPage,
            questions,
            focusedQuestion,
            hasMore: questions.length < nextPage.totalCount,
          };
          snapshotRef.current = merged;
          setSnapshot(merged);
          setError(null);
          pagesLoadedRef.current += 1;
        }
        return { ok: true };
      } catch (err: unknown) {
        const message = getErrorMessage(
          err,
          'Unable to load more Learning Hub questions.',
        );
        if (ticket === requestTicketRef.current && isMountedRef.current) {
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

  /**
   * Realtime fallback for structural changes: refreshes only the active first
   * page and keeps already loaded rows further down the feed intact.
   */
  const runActivePageRefresh = useCallback((): Promise<RefreshOutcome> => {
    const ticket = ++requestTicketRef.current;
    const requestQuery: LearningHubSnapshotQuery = {
      ...queryRef.current,
      offset: 0,
      pageSize: PAGE_SIZE,
    };
    const requestActor = actorRef.current;

    const run = async (): Promise<RefreshOutcome> => {
      if (ticket !== requestTicketRef.current) {
        return { ok: false, error: SUPERSEDED_ERROR, superseded: true };
      }
      try {
        const nextPage = await learningHubService.getSnapshot(
          requestActor,
          requestQuery,
        );
        if (ticket !== requestTicketRef.current) {
          return { ok: false, error: SUPERSEDED_ERROR, superseded: true };
        }
        if (isMountedRef.current) {
          const previous = snapshotRef.current;
          const freshIds = new Set(nextPage.questions.map((question) => question.id));
          const retained = previous.questions.filter(
            (question) => !freshIds.has(question.id),
          );
          const maxRows = Math.max(
            PAGE_SIZE,
            pagesLoadedRef.current * PAGE_SIZE,
          );
          const questions = [...nextPage.questions, ...retained].slice(
            0,
            maxRows,
          );
          const focusId = (queryRef.current.focusQuestionId ?? '').trim();
          const focusedQuestion = focusId
            ? nextPage.focusedQuestion?.id === focusId
              ? nextPage.focusedQuestion
              : previous.focusedQuestion?.id === focusId
                ? previous.focusedQuestion
                : null
            : null;
          const merged: LearningHubSnapshot = {
            ...nextPage,
            questions,
            focusedQuestion,
            hasMore: questions.length < nextPage.totalCount,
          };
          snapshotRef.current = merged;
          setSnapshot(merged);
          setError(null);
        }
        return { ok: true };
      } catch (err: unknown) {
        const message = getErrorMessage(
          err,
          'Unable to refresh the active Learning Hub page.',
        );
        if (ticket === requestTicketRef.current && isMountedRef.current) {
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

  /**
   * Realtime row-level updates patch only the affected questions in place.
   * Falls back to an active-page refresh when the service does not expose a
   * targeted row reader.
   */
  const runTargetedRows = useCallback(
    (questionIds: string[]): Promise<RefreshOutcome> => {
      if (typeof learningHubService.refreshQuestionRows !== 'function') {
        return runActivePageRefresh();
      }
      const ticket = ++requestTicketRef.current;
      const ids = Array.from(new Set(questionIds.filter(Boolean)));
      const requestActor = actorRef.current;

      const run = async (): Promise<RefreshOutcome> => {
        if (ticket !== requestTicketRef.current) {
          return { ok: false, error: SUPERSEDED_ERROR, superseded: true };
        }
        if (ids.length === 0) return { ok: true };
        try {
          const refreshed = await learningHubService.refreshQuestionRows!(
            ids,
            requestActor,
          );
          if (ticket !== requestTicketRef.current) {
            return { ok: false, error: SUPERSEDED_ERROR, superseded: true };
          }
          if (isMountedRef.current) {
            const previous = snapshotRef.current;
            const byId = new Map(
              refreshed.map((question) => [question.id, question]),
            );
            const requested = new Set(ids);
            const removedIds = new Set<string>();
            const questions: LearningQuestion[] = [];
            for (const question of previous.questions) {
              const updated = byId.get(question.id);
              if (updated) {
                questions.push(updated);
              } else if (requested.has(question.id)) {
                removedIds.add(question.id);
              } else {
                questions.push(question);
              }
            }
            const prevFocused = previous.focusedQuestion;
            let focusedQuestion = prevFocused;
            if (prevFocused && requested.has(prevFocused.id)) {
              focusedQuestion = byId.get(prevFocused.id) ?? null;
            }
            const popularThisWeek = previous.popularThisWeek
              .map((question) => byId.get(question.id) ?? question)
              .filter((question) => !removedIds.has(question.id));
            const totalCount = Math.max(
              0,
              previous.totalCount - removedIds.size,
            );
            const next: LearningHubSnapshot = {
              ...previous,
              questions,
              focusedQuestion,
              popularThisWeek,
              totalCount,
              hasMore:
                questions.length < totalCount &&
                (previous.hasMore || removedIds.size > 0),
            };
            snapshotRef.current = next;
            setSnapshot(next);
          }
          return { ok: true };
        } catch (err: unknown) {
          const message = getErrorMessage(
            err,
            'Unable to update Learning Hub questions.',
          );
          return { ok: false, error: message };
        }
      };

      const queued = refreshQueueRef.current.then(run, run);
      refreshQueueRef.current = queued.then(
        () => undefined,
        () => undefined,
      );
      return queued;
    },
    [runActivePageRefresh],
  );

  const refreshWithLoading = useCallback((): Promise<RefreshOutcome> => {
    if (isMountedRef.current) {
      setLoading(true);
      setError(null);
    }
    return runFetch(pagesLoadedRef.current).finally(() => {
      if (isMountedRef.current) {
        setLoading(false);
      }
    });
  }, [runFetch]);

  // Filters, tab, focus on first load, or authenticated account changed:
  // reload from page one.
  useEffect(() => {
    listKeyRef.current = filtersKey;
    previousFocusRef.current = focusInput;
    pagesLoadedRef.current = 1;
    if (isMountedRef.current) {
      setLoading(true);
      setError(null);
      setFocusLoading(false);
    }
    let cancelled = false;
    void runFetch(1).finally(() => {
      if (!cancelled && isMountedRef.current) {
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
    // focusInput is intentionally read at effect time; changing focus alone is
    // handled by the effect below without resetting pagination.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId, filtersKey, runFetch]);

  // A detail question changed: load it if it is not already in the loaded page.
  useEffect(() => {
    if (previousFocusRef.current === focusInput) return;
    previousFocusRef.current = focusInput;
    if (!focusInput) {
      if (isMountedRef.current) setFocusLoading(false);
      return;
    }
    if (listKeyRef.current !== filtersKey) return;
    const alreadyLoaded =
      snapshotRef.current.questions.some(
        (question) => question.id === focusInput,
      ) || snapshotRef.current.focusedQuestion?.id === focusInput;
    if (alreadyLoaded) {
      if (isMountedRef.current) setFocusLoading(false);
      return;
    }

    if (isMountedRef.current) {
      setFocusLoading(true);
      setError(null);
    }
    let cancelled = false;
    void runFetch(pagesLoadedRef.current).finally(() => {
      if (!cancelled && isMountedRef.current) {
        setFocusLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [focusInput, filtersKey, runFetch]);

  // Lightweight realtime updates for public.questions and public.answers.
  // Bursts are debounced (max-wait throttled) and applied narrowly: row-level
  // updates patch only affected questions, structural changes refresh only the
  // active page instead of re-reading every loaded page.
  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) return undefined;

    let disposed = false;

    const flushRealtime = () => {
      if (realtimeTimerRef.current !== null) {
        window.clearTimeout(realtimeTimerRef.current);
        realtimeTimerRef.current = null;
      }
      realtimeFirstEventAtRef.current = null;
      if (disposed) return;
      const pending = pendingRealtimeRef.current;
      pendingRealtimeRef.current = {
        rowIds: new Set(),
        refreshActivePage: false,
      };
      if (pending.refreshActivePage) {
        void runActivePageRefresh();
      } else if (pending.rowIds.size > 0) {
        void runTargetedRows(Array.from(pending.rowIds));
      }
    };

    const scheduleRealtimeChange = (payload: RealtimeChangePayload) => {
      if (disposed) return;
      const table = payload.table;
      const eventType = (payload.eventType ?? '').toUpperCase();
      const loadedIds = new Set(
        snapshotRef.current.questions.map((question) => question.id),
      );
      const pending = pendingRealtimeRef.current;

      if (table === 'questions') {
        const rowId =
          readRealtimeId(payload.new, 'id') ??
          readRealtimeId(payload.old, 'id');
        if (
          eventType === 'UPDATE' &&
          rowId &&
          loadedIds.has(rowId) &&
          !pending.refreshActivePage
        ) {
          // In-place update for a visible row; no feed re-read needed.
          pending.rowIds.add(rowId);
        } else {
          // Inserts, deletes and updates to non-loaded rows may change
          // membership, ordering or counts, so refresh the active page once.
          pending.refreshActivePage = true;
        }
      } else if (table === 'answers') {
        const questionId =
          readRealtimeId(payload.new, 'question_id') ??
          readRealtimeId(payload.old, 'question_id');
        if (
          questionId &&
          loadedIds.has(questionId) &&
          !pending.refreshActivePage
        ) {
          pending.rowIds.add(questionId);
        }
      }

      if (!pending.refreshActivePage && pending.rowIds.size === 0) return;

      const now = Date.now();
      if (realtimeFirstEventAtRef.current === null) {
        realtimeFirstEventAtRef.current = now;
      }
      const elapsed = now - realtimeFirstEventAtRef.current;
      const remainingThrottleWindow = Math.max(
        0,
        REALTIME_MAX_WAIT_MS - elapsed,
      );
      const delay = Math.min(REALTIME_DEBOUNCE_MS, remainingThrottleWindow);
      if (realtimeTimerRef.current !== null) {
        window.clearTimeout(realtimeTimerRef.current);
      }
      realtimeTimerRef.current = window.setTimeout(flushRealtime, delay);
    };

    const channel = client
      .channel('learning-hub-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'questions' },
        (payload: RealtimeChangePayload) => scheduleRealtimeChange(payload),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'answers' },
        (payload: RealtimeChangePayload) => scheduleRealtimeChange(payload),
      )
      .subscribe();

    return () => {
      disposed = true;
      if (realtimeTimerRef.current !== null) {
        window.clearTimeout(realtimeTimerRef.current);
        realtimeTimerRef.current = null;
      }
      realtimeFirstEventAtRef.current = null;
      pendingRealtimeRef.current = {
        rowIds: new Set(),
        refreshActivePage: false,
      };
      void client.removeChannel(channel);
    };
  }, [runActivePageRefresh, runTargetedRows]);

  const refetch = useCallback(() => {
    void refreshWithLoading();
  }, [refreshWithLoading]);

  const loadMore = useCallback(() => {
    if (loadingMoreRef.current) return;
    const current = snapshotRef.current;
    if (!current.hasMore || current.questions.length >= current.totalCount) {
      return;
    }
    loadingMoreRef.current = true;
    if (isMountedRef.current) setLoadingMore(true);

    void runFetchNextPage()
      .then((outcome) => {
        if (!outcome.ok && !outcome.superseded && isMountedRef.current) {
          setError(outcome.error);
        }
      })
      .finally(() => {
        loadingMoreRef.current = false;
        if (isMountedRef.current) setLoadingMore(false);
      });
  }, [runFetchNextPage]);

  const refreshAfterMutation = useCallback(
    async (
      savedDescription: string,
    ): Promise<LearningHubMutationFailure | null> => {
      let outcome: RefreshOutcome;
      try {
        outcome = await runFetch(pagesLoadedRef.current);
      } catch (err: unknown) {
        outcome = {
          ok: false,
          error: getErrorMessage(
            err,
            'Unable to load the updated Learning Hub data.',
          ),
        };
      }
      if (outcome.ok || outcome.superseded) return null;
      return {
        ok: false,
        code: 'refresh-failed',
        message: `${savedDescription}, but the updated Learning Hub data could not be loaded: ${outcome.error} Use Try Again to refresh before resubmitting.`,
      };
    },
    [runFetch],
  );

  const createQuestion = useCallback(
    async (input: CreateLearningQuestionInput) => {
      let result: LearningHubMutationResult<{ id: string }>;
      try {
        result = await learningHubService.createQuestion(
          input,
          actorRef.current,
        );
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

  const deleteQuestion = useCallback(
    async (questionId: string) => {
      let result: LearningHubMutationResult<{ id: string }>;
      try {
        result = await learningHubService.deleteQuestion(
          questionId,
          actorRef.current,
        );
      } catch (err: unknown) {
        return toUnexpectedFailure(err, 'Question could not be deleted');
      }
      if (!result.ok) return result;

      const refreshFailure = await refreshAfterMutation('Question was deleted');
      if (refreshFailure) return refreshFailure;
      return result;
    },
    [refreshAfterMutation],
  );

  const submitAnswer = useCallback(
    async (input: CreateLearningAnswerInput) => {
      let result: LearningHubMutationResult<{ id: string }>;
      try {
        result = await learningHubService.createAnswer(
          input,
          actorRef.current,
        );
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
        result = await learningHubService.toggleQuestionVote(
          questionId,
          actorRef.current,
        );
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

  const toggleAnswerVote = useCallback(
    async (answerId: string) => {
      let result: LearningHubMutationResult<{ upvoted: boolean }>;
      try {
        result = await learningHubService.toggleAnswerVote(
          answerId,
          actorRef.current,
        );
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
        result = await learningHubService.toggleQuestionSaved(
          questionId,
          actorRef.current,
        );
      } catch (err: unknown) {
        return toUnexpectedFailure(
          err,
          'Saved questions could not be updated',
        );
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
        result = await learningHubService.setAnswerAccepted(
          input,
          actorRef.current,
        );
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
    focusedQuestion: snapshot.focusedQuestion,
    savedQuestionIds: snapshot.savedQuestionIds,
    popularThisWeek: snapshot.popularThisWeek,
    currentUserId: snapshot.currentUserId,
    isSuperAdmin: actor?.isSuperAdmin === true,
    notice: snapshot.notice,
    totalCount: snapshot.totalCount,
    hasMore: snapshot.hasMore,
    stats: snapshot.stats,
    categoryCounts: snapshot.categoryCounts,
    loading,
    loadingMore,
    focusLoading,
    error,
    refetch,
    loadMore,
    createQuestion,
    deleteQuestion,
    submitAnswer,
    toggleQuestionVote,
    toggleAnswerVote,
    toggleQuestionSaved,
    setAnswerAccepted,
  };
}
