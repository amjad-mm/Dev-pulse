import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { AskQuestionModal } from '../components/AskQuestionModal';
import { DeleteQuestionDialog } from '../components/DeleteQuestionDialog';
import {
  DiscoveryToolbar,
  type ActiveFilterToken,
} from '../components/DiscoveryToolbar';
import { EmptyFeedState } from '../components/EmptyFeedState';
import { HeroBanner } from '../components/HeroBanner';
import {
  InitialErrorPanel,
  RefreshErrorNotice,
} from '../components/NoticeBanners';
import {
  QuestionDetail,
  type CopyLinkState,
} from '../components/QuestionDetail';
import { QuestionRow } from '../components/QuestionRow';
import { RightRail } from '../components/RightRail';
import { DetailSkeleton, FeedSkeleton } from '../components/Skeletons';
import { UnavailableQuestionPanel } from '../components/UnavailableQuestionPanel';
import {
  DIFFICULTY_FILTER_OPTIONS,
  QUESTION_CATEGORIES,
  TECH_STACK_GROUPS,
  TOPIC_FILTER_OPTIONS,
} from '../config/learningHubTaxonomy';
import { InlinePulseDots } from '@/shared/ui/LoadingState';
import { useOptionalUserSettings } from '@/features/settings/context/SettingsContext';
import {
  DEFAULT_LEARNING_HUB_SETTINGS,
  type LearningHubSort,
  type LearningHubTrack,
} from '@/features/settings/lib/settings-service';
import { useLearningHub } from '../hooks/useLearningHub';
import type {
  CreateLearningQuestionInput,
  LearningDifficulty,
  LearningHubMutationResult,
  LearningQuestion,
  LearningTopic,
} from '../types';
import { copyTextToClipboard } from '../utils/clipboard';
import {
  STATUS_FILTER_OPTIONS,
  type DiscoveryTab,
  type QuestionStatusFilter,
} from '../utils/discovery';
import { FOCUS_RING_WORKSPACE } from '../utils/focus';
import { getQuestionShareUrl } from '../utils/links';
import '../styles/learningHub.css';

type CopyStatus = Exclude<CopyLinkState, 'idle'>;

function getUnexpectedMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim()
    ? error.message.trim()
    : fallback;
}

interface DiscoverySeed {
  stacks: string[];
  status: QuestionStatusFilter;
  tab: DiscoveryTab;
}

function groupStacks(groupId: string): string[] {
  return TECH_STACK_GROUPS.find((group) => group.id === groupId)?.stacks ?? [];
}

function stacksForTrack(track: LearningHubTrack): string[] {
  switch (track) {
    case 'frontend':
      return [...groupStacks('frontend')];
    case 'backend':
      return [...groupStacks('backend')];
    case 'fullstack':
      return Array.from(
        new Set([
          ...groupStacks('frontend'),
          ...groupStacks('backend'),
          ...groupStacks('database'),
        ]),
      );
    case 'dsa':
      return ['JavaScript', 'Python', 'SQL'];
    case 'all':
    default:
      return [];
  }
}

function discoverySeedFor(
  track: LearningHubTrack,
  sort: LearningHubSort,
): DiscoverySeed {
  return {
    stacks: stacksForTrack(track),
    status: sort === 'unanswered' ? 'open' : 'all',
    tab: sort === 'popular' ? 'popular' : sort === 'recent' ? 'recent' : 'all',
  };
}

function sameStacks(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

export const LearningHubView = () => {
  const { pushToast } = useDevPulse();
  const settingsContext = useOptionalUserSettings();
  const learningHub =
    settingsContext?.settings.learningHub ?? DEFAULT_LEARNING_HUB_SETTINGS;
  const initialSeedRef = useRef<DiscoverySeed>(
    discoverySeedFor(learningHub.defaultTrack, learningHub.defaultSort),
  );
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedQuestionId = searchParams.get('question')?.trim() || null;

  // Discovery state drives server-side queries, filters, counts, and pagination.
  const [search, setSearch] = useState('');
  const [selectedStacks, setSelectedStacks] = useState<string[]>(
    () => initialSeedRef.current.stacks,
  );
  const [topicFilter, setTopicFilter] = useState<'all' | LearningTopic>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<
    'all' | LearningDifficulty
  >('all');
  const [statusFilter, setStatusFilter] = useState<QuestionStatusFilter>(
    () => initialSeedRef.current.status,
  );
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [activeTab, setActiveTab] = useState<DiscoveryTab>(
    () => initialSeedRef.current.tab,
  );

  // Cloud settings may arrive after first paint. Apply them once only while the
  // discovery controls still match the seeded defaults, never over user edits.
  const appliedLearningHubRef = useRef(learningHub);
  const seededDiscoveryRef = useRef<DiscoverySeed>(initialSeedRef.current);
  useEffect(() => {
    if (!settingsContext || settingsContext.loading) return;
    const latest = settingsContext.settings.learningHub;
    if (latest === appliedLearningHubRef.current) return;
    appliedLearningHubRef.current = latest;
    const nextSeed = discoverySeedFor(latest.defaultTrack, latest.defaultSort);
    const previousSeed = seededDiscoveryRef.current;
    seededDiscoveryRef.current = nextSeed;
    setSelectedStacks((prev) =>
      sameStacks(prev, previousSeed.stacks) ? nextSeed.stacks : prev,
    );
    setStatusFilter((prev) =>
      prev === previousSeed.status ? nextSeed.status : prev,
    );
    setActiveTab((prev) => (prev === previousSeed.tab ? nextSeed.tab : prev));
  }, [settingsContext]);

  const {
    questions,
    focusedQuestion,
    savedQuestionIds,
    popularThisWeek,
    currentUserId,
    totalCount,
    hasMore,
    stats,
    categoryCounts,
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
  } = useLearningHub({
    search,
    stacks: selectedStacks,
    topic: topicFilter,
    difficulty: difficultyFilter,
    status: statusFilter,
    category: categoryFilter,
    tab: activeTab,
    focusQuestionId: selectedQuestionId,
  });

  const [askModalOpen, setAskModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<LearningQuestion | null>(
    null,
  );
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Per-item pending mutation state
  const [votingIds, setVotingIds] = useState<Set<string>>(() => new Set());
  const [votingAnswerIds, setVotingAnswerIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [savingIds, setSavingIds] = useState<Set<string>>(() => new Set());
  const [acceptingIds, setAcceptingIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [deletingIds, setDeletingIds] = useState<Set<string>>(
    () => new Set(),
  );
  const votingRef = useRef<Set<string>>(new Set());
  const votingAnswerRef = useRef<Set<string>>(new Set());
  const savingRef = useRef<Set<string>>(new Set());
  const acceptingRef = useRef<Set<string>>(new Set());
  const deletingRef = useRef<Set<string>>(new Set());
  const deleteReturnFocusRef = useRef<HTMLElement | null>(null);

  // Feedback state
  const [liveMessage, setLiveMessage] = useState('');
  const [copyFeedback, setCopyFeedback] = useState<{
    questionId: string;
    status: CopyStatus;
  } | null>(null);
  const liveTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  // Restore feed scroll position when returning from a question.
  const listScrollRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (liveTimerRef.current !== null) {
        window.clearTimeout(liveTimerRef.current);
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const announce = useCallback(
    (message: string) => {
      pushToast(message);
      setLiveMessage('');
      if (liveTimerRef.current !== null) {
        window.clearTimeout(liveTimerRef.current);
      }
      liveTimerRef.current = window.setTimeout(() => {
        setLiveMessage(message);
        liveTimerRef.current = null;
      }, 40);
    },
    [pushToast],
  );

  const updateQuestionParam = useCallback(
    (questionId: string | null, replace: boolean) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (questionId) {
            next.set('question', questionId);
          } else {
            next.delete('question');
          }
          return next;
        },
        { replace },
      );
    },
    [setSearchParams],
  );

  const openQuestion = useCallback(
    (questionId: string) => {
      updateQuestionParam(questionId, false);
    },
    [updateQuestionParam],
  );

  const closeQuestion = useCallback(() => {
    updateQuestionParam(null, true);
  }, [updateQuestionParam]);

  useEffect(() => {
    if (selectedQuestionId) return;
    const main = document.querySelector('main');
    if (!(main instanceof HTMLElement)) return;
    const saveScrollPosition = () => {
      listScrollRef.current = main.scrollTop;
    };
    main.addEventListener('scroll', saveScrollPosition, { passive: true });
    return () => main.removeEventListener('scroll', saveScrollPosition);
  }, [selectedQuestionId]);

  useEffect(() => {
    const main = document.querySelector('main');
    if (!(main instanceof HTMLElement)) return;
    if (selectedQuestionId) {
      main.scrollTo({ top: 0 });
      return;
    }
    const targetTop = listScrollRef.current;
    if (targetTop > 0) {
      const frame = window.requestAnimationFrame(() => {
        main.scrollTo({ top: targetTop });
      });
      return () => window.cancelAnimationFrame(frame);
    }
  }, [selectedQuestionId]);

  useEffect(() => {
    setCopyFeedback(null);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, [selectedQuestionId]);

  const savedIds = useMemo(
    () => new Set(savedQuestionIds),
    [savedQuestionIds],
  );

  const selectedQuestion = useMemo(() => {
    if (!selectedQuestionId) return null;
    return (
      questions.find((question) => question.id === selectedQuestionId) ??
      (focusedQuestion && focusedQuestion.id === selectedQuestionId
        ? focusedQuestion
        : null)
    );
  }, [questions, focusedQuestion, selectedQuestionId]);

  const toggleStackSelection = useCallback((stackValue: string) => {
    setSelectedStacks((prev) =>
      prev.includes(stackValue)
        ? prev.filter((item) => item !== stackValue)
        : [...prev, stackValue],
    );
  }, []);

  const activeFilters = useMemo<ActiveFilterToken[]>(() => {
    const filters: ActiveFilterToken[] = [];
    const trimmedSearch = search.trim();
    if (trimmedSearch) {
      filters.push({
        key: 'search',
        label: `Search: "${trimmedSearch}"`,
        removeLabel: 'Clear search filter',
        onRemove: () => setSearch(''),
      });
    }
    if (topicFilter !== 'all') {
      const label =
        TOPIC_FILTER_OPTIONS.find((option) => option.value === topicFilter)
          ?.label ?? topicFilter;
      filters.push({
        key: 'topic',
        label: `Topic: ${label}`,
        removeLabel: `Clear ${label} topic filter`,
        onRemove: () => setTopicFilter('all'),
      });
    }
    if (difficultyFilter !== 'all') {
      const label =
        DIFFICULTY_FILTER_OPTIONS.find(
          (option) => option.value === difficultyFilter,
        )?.label ?? difficultyFilter;
      filters.push({
        key: 'difficulty',
        label: `Difficulty: ${label}`,
        removeLabel: `Clear ${label} difficulty filter`,
        onRemove: () => setDifficultyFilter('all'),
      });
    }
    if (statusFilter !== 'all') {
      const label =
        STATUS_FILTER_OPTIONS.find((option) => option.value === statusFilter)
          ?.label ?? statusFilter;
      filters.push({
        key: 'status',
        label: `Status: ${label}`,
        removeLabel: `Clear ${label} status filter`,
        onRemove: () => setStatusFilter('all'),
      });
    }
    if (categoryFilter !== 'all') {
      const category = QUESTION_CATEGORIES.find(
        (entry) => entry.id === categoryFilter,
      );
      if (category) {
        filters.push({
          key: 'category',
          label: `Category: ${category.label}`,
          removeLabel: `Clear ${category.label} category filter`,
          onRemove: () => setCategoryFilter('all'),
        });
      }
    }
    return filters;
  }, [
    search,
    topicFilter,
    difficultyFilter,
    statusFilter,
    categoryFilter,
  ]);

  const clearAllFilters = useCallback(() => {
    setSearch('');
    setSelectedStacks([]);
    setTopicFilter('all');
    setDifficultyFilter('all');
    setStatusFilter('all');
    setCategoryFilter('all');
  }, []);

  const handleBrowseAll = useCallback(() => {
    clearAllFilters();
    setActiveTab('all');
  }, [clearAllFilters]);

  const handleCategoryToggle = useCallback((categoryId: string) => {
    setCategoryFilter((prev) => (prev === categoryId ? 'all' : categoryId));
  }, []);

  const handleResetCategory = useCallback(() => {
    setCategoryFilter('all');
  }, []);

  const handleViewPopular = useCallback(() => {
    setActiveTab('popular');
  }, []);

  const openAskModal = useCallback(() => setAskModalOpen(true), []);
  const closeAskModal = useCallback(() => setAskModalOpen(false), []);

  const requestDeleteQuestion = useCallback(
    (question: LearningQuestion, trigger?: HTMLElement | null) => {
      if (deletingRef.current.size > 0) return;
      deleteReturnFocusRef.current = trigger ?? null;
      setDeleteError(null);
      setDeleteTarget(question);
    },
    [],
  );

  const cancelDeleteQuestion = useCallback(() => {
    if (deletingRef.current.size > 0) return;
    setDeleteError(null);
    setDeleteTarget(null);
  }, []);

  const confirmDeleteQuestion = useCallback(async () => {
    const target = deleteTarget;
    if (!target || deletingRef.current.has(target.id)) return;
    deletingRef.current.add(target.id);
    setDeleteError(null);
    setDeletingIds((prev) => {
      const next = new Set(prev);
      next.add(target.id);
      return next;
    });

    try {
      const result = await deleteQuestion(target.id);
      if (result.ok) {
        announce('Question deleted.');
        setDeleteError(null);
        setDeleteTarget(null);
        if (selectedQuestionId === target.id) {
          closeQuestion();
        }
      } else {
        setDeleteError(result.message);
        announce(result.message);
      }
    } catch (err: unknown) {
      const message = getUnexpectedMessage(
        err,
        'Question could not be deleted. Please try again.',
      );
      setDeleteError(message);
      announce(message);
    } finally {
      deletingRef.current.delete(target.id);
      setDeletingIds((prev) => {
        if (!prev.has(target.id)) return prev;
        const next = new Set(prev);
        next.delete(target.id);
        return next;
      });
    }
  }, [
    announce,
    closeQuestion,
    deleteQuestion,
    deleteTarget,
    selectedQuestionId,
  ]);

  const handleToggleVote = useCallback(
    async (questionId: string) => {
      if (votingRef.current.has(questionId)) return;
      votingRef.current.add(questionId);
      setVotingIds((prev) => new Set(prev).add(questionId));

      try {
        const result = await toggleQuestionVote(questionId);
        if (!result.ok) {
          announce(result.message);
          return;
        }
        announce(result.data.upvoted ? 'Upvote added.' : 'Upvote removed.');
      } catch (err: unknown) {
        announce(
          getUnexpectedMessage(
            err,
            'Vote could not be updated. Please try again.',
          ),
        );
      } finally {
        votingRef.current.delete(questionId);
        setVotingIds((prev) => {
          if (!prev.has(questionId)) return prev;
          const next = new Set(prev);
          next.delete(questionId);
          return next;
        });
      }
    },
    [announce, toggleQuestionVote],
  );

  const handleToggleAnswerVote = useCallback(
    async (answerId: string) => {
      if (votingAnswerRef.current.has(answerId)) return;
      votingAnswerRef.current.add(answerId);
      setVotingAnswerIds((prev) => new Set(prev).add(answerId));

      try {
        const result = await toggleAnswerVote(answerId);
        if (!result.ok) {
          announce(result.message);
          return;
        }
        announce(
          result.data.upvoted ? 'Answer upvote added.' : 'Answer upvote removed.',
        );
      } catch (err: unknown) {
        announce(
          getUnexpectedMessage(
            err,
            'Vote could not be updated. Please try again.',
          ),
        );
      } finally {
        votingAnswerRef.current.delete(answerId);
        setVotingAnswerIds((prev) => {
          if (!prev.has(answerId)) return prev;
          const next = new Set(prev);
          next.delete(answerId);
          return next;
        });
      }
    },
    [announce, toggleAnswerVote],
  );

  const handleToggleSave = useCallback(
    async (questionId: string) => {
      if (savingRef.current.has(questionId)) return;
      savingRef.current.add(questionId);
      setSavingIds((prev) => new Set(prev).add(questionId));

      try {
        const result = await toggleQuestionSaved(questionId);
        if (!result.ok) {
          announce(result.message);
          return;
        }
        announce(
          result.data.saved
            ? 'Question saved for later.'
            : 'Removed from saved questions.',
        );
        if (!result.data.saved && activeTab === 'saved') {
          window.requestAnimationFrame(() => {
            document.getElementById('learning-hub-feed')?.focus();
          });
        }
      } catch (err: unknown) {
        announce(
          getUnexpectedMessage(
            err,
            'Saved questions could not be updated. Please try again.',
          ),
        );
      } finally {
        savingRef.current.delete(questionId);
        setSavingIds((prev) => {
          if (!prev.has(questionId)) return prev;
          const next = new Set(prev);
          next.delete(questionId);
          return next;
        });
      }
    },
    [activeTab, announce, toggleQuestionSaved],
  );

  const handleAcceptAnswer = useCallback(
    async (questionId: string, answerId: string, wasAccepted: boolean) => {
      if (acceptingRef.current.has(answerId)) return;
      acceptingRef.current.add(answerId);
      setAcceptingIds((prev) => new Set(prev).add(answerId));

      try {
        const result = await setAnswerAccepted({
          questionId,
          answerId,
          accepted: !wasAccepted,
        });
        if (!result.ok) {
          announce(result.message);
          return;
        }
        announce(
          result.data.accepted
            ? 'Answer accepted.'
            : 'Accepted answer unmarked.',
        );
      } catch (err: unknown) {
        announce(
          getUnexpectedMessage(
            err,
            'Answer acceptance could not be updated. Please try again.',
          ),
        );
      } finally {
        acceptingRef.current.delete(answerId);
        setAcceptingIds((prev) => {
          if (!prev.has(answerId)) return prev;
          const next = new Set(prev);
          next.delete(answerId);
          return next;
        });
      }
    },
    [announce, setAnswerAccepted],
  );

  const handleSubmitAnswer = useCallback(
    async (
      questionId: string,
      body: string,
      codeSnippet: string,
    ): Promise<LearningHubMutationResult<{ id: string }>> => {
      try {
        const result = await submitAnswer({
          questionId,
          body,
          codeSnippet: codeSnippet || undefined,
        });
        if (result.ok) {
          announce('Answer posted to Learning Hub.');
        }
        return result;
      } catch (err: unknown) {
        return {
          ok: false,
          code: 'unexpected-error',
          message: getUnexpectedMessage(
            err,
            'Answer could not be posted. Please try again.',
          ),
        };
      }
    },
    [announce, submitAnswer],
  );

  const handlePublishQuestion = useCallback(
    async (
      input: CreateLearningQuestionInput,
    ): Promise<LearningHubMutationResult<{ id: string }>> => {
      try {
        const result = await createQuestion(input);
        if (result.ok) {
          setAskModalOpen(false);
          openQuestion(result.data.id);
          announce('Question posted to Learning Hub.');
        }
        return result;
      } catch (err: unknown) {
        return {
          ok: false,
          code: 'unexpected-error',
          message: getUnexpectedMessage(
            err,
            'Question could not be posted. Please try again.',
          ),
        };
      }
    },
    [announce, createQuestion, openQuestion],
  );

  const handleCopyLink = useCallback(
    async (questionId: string) => {
      const url = getQuestionShareUrl(questionId);
      const copied = await copyTextToClipboard(url);
      if (!mountedRef.current) return;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      setCopyFeedback({
        questionId,
        status: copied ? 'copied' : 'error',
      });
      announce(
        copied
          ? 'Link copied to clipboard.'
          : 'Could not copy the link. Copy the question URL from the address bar instead.',
      );
      copyTimerRef.current = window.setTimeout(
        () => {
          setCopyFeedback(null);
          copyTimerRef.current = null;
        },
        copied ? 2600 : 4500,
      );
    },
    [announce],
  );

  // Stable wrappers keep React.memo QuestionRow props referentially equal
  // unless the handlers themselves change.
  const handleRowToggleVote = useCallback(
    (questionId: string) => {
      void handleToggleVote(questionId);
    },
    [handleToggleVote],
  );

  const handleRowToggleSave = useCallback(
    (questionId: string) => {
      void handleToggleSave(questionId);
    },
    [handleToggleSave],
  );

  const handleRowToggleAnswerVote = useCallback(
    (answerId: string) => {
      void handleToggleAnswerVote(answerId);
    },
    [handleToggleAnswerVote],
  );

  const handleRowAcceptAnswer = useCallback(
    (questionId: string, answerId: string, wasAccepted: boolean) => {
      void handleAcceptAnswer(questionId, answerId, wasAccepted);
    },
    [handleAcceptAnswer],
  );

  const handleCopySelectedLink = useCallback(() => {
    if (selectedQuestionId) {
      void handleCopyLink(selectedQuestionId);
    }
  }, [handleCopyLink, selectedQuestionId]);

  const showInitialLoading = loading && questions.length === 0;
  const showInitialError =
    Boolean(error) && questions.length === 0 && !loading;
  const showRefreshError = Boolean(error) && questions.length > 0;
  const savedCount = savedQuestionIds.length;
  const remainingCount = Math.max(0, totalCount - questions.length);

  const liveRegion = (
    <div
      className="sr-only"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {liveMessage}
    </div>
  );

  let content: ReactNode;

  if (selectedQuestionId) {
    if (selectedQuestion) {
      const copyState: CopyLinkState =
        copyFeedback && copyFeedback.questionId === selectedQuestion.id
          ? copyFeedback.status
          : 'idle';

      content = (
        <QuestionDetail
          question={selectedQuestion}
          saved={savedIds.has(selectedQuestion.id)}
          votePending={votingIds.has(selectedQuestion.id)}
          savePending={savingIds.has(selectedQuestion.id)}
          pendingAcceptIds={acceptingIds}
          pendingAnswerVoteIds={votingAnswerIds}
          currentUserId={currentUserId}
          copyState={copyState}
          onBack={closeQuestion}
          onCopyLink={handleCopySelectedLink}
          onDelete={requestDeleteQuestion}
          onToggleVote={handleRowToggleVote}
          onToggleAnswerVote={handleRowToggleAnswerVote}
          onToggleSave={handleRowToggleSave}
          onAcceptAnswer={handleRowAcceptAnswer}
          onSubmitAnswer={handleSubmitAnswer}
        />
      );
    } else if (loading || focusLoading) {
      content = <DetailSkeleton />;
    } else if (error) {
      content = (
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
          <div>
            <button
              type="button"
              onClick={closeQuestion}
              className={`dp-inset inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium text-[var(--dp-text)] transition-colors hover:border-[var(--dp-accent-border)] ${FOCUS_RING_WORKSPACE}`}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to questions
            </button>
          </div>
          <InitialErrorPanel
            message={error}
            onRetry={refetch}
            refreshing={loading || focusLoading}
          />
        </div>
      );
    } else {
      content = <UnavailableQuestionPanel onBack={closeQuestion} />;
    }
  } else {
    content = (
      <>
        <HeroBanner />

        {showInitialError ? (
          <InitialErrorPanel
            message={error ?? 'Unable to load Learning Hub questions.'}
            onRetry={refetch}
            refreshing={loading}
          />
        ) : (
          <>
            <DiscoveryToolbar
              search={search}
              onSearchChange={setSearch}
              topic={topicFilter}
              onTopicChange={setTopicFilter}
              difficulty={difficultyFilter}
              onDifficultyChange={setDifficultyFilter}
              status={statusFilter}
              onStatusChange={setStatusFilter}
              selectedStacks={selectedStacks}
              onToggleStack={toggleStackSelection}
              onClearStacks={() => setSelectedStacks([])}
              tab={activeTab}
              onTabChange={setActiveTab}
              activeFilters={activeFilters}
              onClearAllFilters={clearAllFilters}
              shownCount={questions.length}
              totalCount={totalCount}
              loading={loading}
              savedCount={savedCount}
              onAskQuestion={openAskModal}
            />

            {showInitialLoading ? (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_312px]">
                <div className="min-w-0">
                  <FeedSkeleton />
                </div>
                <RightRail
                  loading
                  stats={stats}
                  categoryCounts={categoryCounts}
                  popularQuestions={popularThisWeek}
                  activeCategory={categoryFilter}
                  onToggleCategory={handleCategoryToggle}
                  onResetCategory={handleResetCategory}
                  onViewPopular={handleViewPopular}
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_312px]">
                <section
                  id="learning-hub-feed"
                  tabIndex={-1}
                  aria-label="Question feed"
                  className="min-w-0 outline-none"
                >
                  {questions.length > 0 ? (
                    <div
                      className={`flex flex-col ${
                        learningHub.compactFeed ? 'gap-2.5' : 'gap-3.5'
                      }`}
                    >
                      {questions.map((question) => (
                        <QuestionRow
                          key={question.id}
                          question={question}
                          currentUserId={currentUserId}
                          saved={savedIds.has(question.id)}
                          votePending={votingIds.has(question.id)}
                          savePending={savingIds.has(question.id)}
                          onToggleVote={handleRowToggleVote}
                          onToggleSave={handleRowToggleSave}
                          onDelete={requestDeleteQuestion}
                          showGuidedHint={learningHub.showGuidedHints}
                          compact={learningHub.compactFeed}
                        />
                      ))}

                      {hasMore && (
                        <div className="mt-1 flex justify-center">
                          <button
                            type="button"
                            onClick={loadMore}
                            disabled={loadingMore}
                            aria-busy={loadingMore}
                            aria-label={
                              remainingCount > 0
                                ? `Load more questions (${remainingCount} remaining)`
                                : 'Load more questions'
                            }
                            className={`dp-inset inline-flex h-10 items-center justify-center gap-2 rounded-full px-5 text-[12.5px] font-semibold text-[var(--dp-text)] transition-colors hover:border-[var(--dp-accent-border)] disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING_WORKSPACE}`}
                          >
                            {loadingMore && (
                              <InlinePulseDots className="h-4 w-4" />
                            )}
                            {loadingMore
                              ? 'Loading more...'
                              : 'Load more questions'}
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <EmptyFeedState
                      totalQuestions={stats.totalQuestions}
                      savedCount={savedCount}
                      tab={activeTab}
                      onClearFilters={clearAllFilters}
                      onBrowseAll={handleBrowseAll}
                      onAskQuestion={openAskModal}
                    />
                  )}
                </section>

                <RightRail
                  loading={false}
                  stats={stats}
                  categoryCounts={categoryCounts}
                  popularQuestions={popularThisWeek}
                  activeCategory={categoryFilter}
                  onToggleCategory={handleCategoryToggle}
                  onResetCategory={handleResetCategory}
                  onViewPopular={handleViewPopular}
                />
              </div>
            )}
          </>
        )}
      </>
    );
  }

  return (
    <div className="lh-page mx-auto flex w-full min-w-0 max-w-[1360px] flex-col gap-4 sm:gap-5">
      {liveRegion}
      {showRefreshError && (
        <RefreshErrorNotice
          message={error ?? 'Unable to load the latest Learning Hub data.'}
          onRetry={refetch}
          refreshing={loading}
        />
      )}
      {content}
      {askModalOpen && (
        <AskQuestionModal
          onClose={closeAskModal}
          onPublish={handlePublishQuestion}
        />
      )}
      {deleteTarget && (
        <DeleteQuestionDialog
          error={deleteError}
          pending={deletingIds.has(deleteTarget.id)}
          returnFocusTo={deleteReturnFocusRef.current}
          onCancel={cancelDeleteQuestion}
          onConfirm={() => {
            void confirmDeleteQuestion();
          }}
        />
      )}
    </div>
  );
};
