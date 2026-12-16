import { loadStoredState, saveStoredState } from '../data/localStorageStore';
import { withLearningHubStorageLock } from '../data/storageLock';
import type {
  CreateLearningAnswerInput,
  CreateLearningQuestionInput,
  LearningActor,
  LearningAnswer,
  LearningAuthor,
  LearningDifficulty,
  LearningHubMutationFailure,
  LearningHubMutationFailureCode,
  LearningHubMutationResult,
  LearningHubSnapshot,
  LearningHubStorageNotice,
  LearningQuestion,
  LearningStackTone,
  LearningTopic,
  SetLearningAnswerAcceptedInput,
  StoredLearningAnswer,
  StoredLearningHubState,
  StoredLearningQuestion,
} from '../types';
import type { LearningHubService } from './learningHubService';

const STACK_TONES: Record<string, LearningStackTone> = {
  React: 'pink',
  Angular: 'pink',
  '.NET': 'lavender',
  'AI/ML': 'lavender',
  Python: 'soft-blue',
  Flutter: 'soft-blue',
  JavaScript: 'yellow',
  SQL: 'mint',
  'Data Science': 'mint',
};

const VALID_TOPICS: ReadonlySet<string> = new Set<LearningTopic>([
  'architecture',
  'debugging',
  'performance',
  'database',
]);

const VALID_DIFFICULTIES: ReadonlySet<string> = new Set<LearningDifficulty>([
  'Beginner',
  'Intermediate',
  'Advanced',
]);

function mutationFailure(
  code: LearningHubMutationFailureCode,
  message: string,
): LearningHubMutationFailure {
  return { ok: false, code, message };
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  return fallback;
}

function loadStateForMutation():
  | { ok: true; state: StoredLearningHubState }
  | { ok: false; failure: LearningHubMutationFailure } {
  try {
    return { ok: true, state: loadStoredState().state };
  } catch (error) {
    return {
      ok: false,
      failure: mutationFailure(
        'storage-error',
        getErrorMessage(
          error,
          'Could not read Learning Hub data from browser storage. Please try again.',
        ),
      ),
    };
  }
}

function generateLocalId(kind: 'question' | 'answer'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const randomBytes = crypto.getRandomValues(new Uint8Array(10));
    const randomPart = Array.from(randomBytes, (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
    return `local-${kind}-${Date.now().toString(36)}-${randomPart}`;
  }
  return `local-${kind}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 12)}`;
}

function normalizeText(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

function normalizeAvatarUrl(value: string | null | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeActor(
  actor: LearningActor | null | undefined,
): LearningActor | null {
  if (!actor) return null;
  const userId = normalizeText(actor.userId);
  if (!userId) return null;
  return {
    userId,
    displayName: normalizeText(actor.displayName) || 'User',
    role: normalizeText(actor.role) || 'Member',
    batch: normalizeText(actor.batch),
    avatarUrl: normalizeAvatarUrl(actor.avatarUrl),
  };
}

type ActorResolution =
  | { ok: true; actor: LearningActor }
  | { ok: false; failure: LearningHubMutationFailure };

function resolveActor(
  rawActor: LearningActor | null,
  failureMessage: string,
): ActorResolution {
  const actor = normalizeActor(rawActor);
  if (!actor) {
    return {
      ok: false,
      failure: mutationFailure('unauthenticated', failureMessage),
    };
  }
  return { ok: true, actor };
}

function snapshotAuthor(actor: LearningActor): LearningAuthor {
  return {
    displayName: actor.displayName,
    role: actor.role,
    batch: actor.batch,
    avatarUrl: actor.avatarUrl,
  };
}

function makeExcerpt(body: string): string {
  const text = normalizeText(body);
  if (text.length <= 140) return text;
  return `${text.slice(0, 137).trimEnd()}...`;
}

function getStackTone(stack: string | null): LearningStackTone {
  if (!stack) return 'subtle';
  return STACK_TONES[stack] ?? 'subtle';
}

function formatTimeAgo(isoTimestamp: string, nowMs: number): string {
  const timestamp = Date.parse(isoTimestamp);
  if (Number.isNaN(timestamp)) return 'Recently';

  const elapsedSeconds = Math.max(0, Math.floor((nowMs - timestamp) / 1000));
  if (elapsedSeconds < 60) return 'Just now';

  const elapsedMinutes = Math.floor(elapsedSeconds / 60);
  if (elapsedMinutes < 60) return `${elapsedMinutes}m ago`;

  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) return `${elapsedHours}h ago`;

  const elapsedDays = Math.floor(elapsedHours / 24);
  if (elapsedDays < 7) return `${elapsedDays}d ago`;

  const date = new Date(timestamp);
  return date.toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === new Date(nowMs).getFullYear()
      ? undefined
      : 'numeric',
  });
}

/**
 * Author details come from the snapshot stored with each record at creation
 * time. Records created before author snapshots existed use a neutral fallback
 * instead of any demo identity.
 */
function getAuthorPresentation(author: LearningAuthor | undefined): {
  author: string;
  authorMeta: string;
  authorAvatar: string;
} {
  const displayName = normalizeText(author?.displayName) || 'User';
  const role = normalizeText(author?.role) || 'Member';
  const batch = normalizeText(author?.batch);
  return {
    author: displayName,
    authorMeta: batch ? `${role} • ${batch}` : role,
    authorAvatar: normalizeAvatarUrl(author?.avatarUrl),
  };
}

function buildSnapshot(
  state: StoredLearningHubState,
  notice: LearningHubStorageNotice | null,
  rawActor: LearningActor | null,
): LearningHubSnapshot {
  const actor = normalizeActor(rawActor);
  const currentUserId = actor?.userId ?? '';
  const nowMs = Date.now();

  const answersByQuestion = new Map<string, StoredLearningAnswer[]>();
  for (const answer of state.answers) {
    const list = answersByQuestion.get(answer.questionId) ?? [];
    list.push(answer);
    answersByQuestion.set(answer.questionId, list);
  }

  const voterIdsByQuestion = new Map<string, Set<string>>();
  const latestVoteMsByQuestion = new Map<string, number>();
  for (const vote of state.votes) {
    const voters = voterIdsByQuestion.get(vote.questionId) ?? new Set<string>();
    voters.add(vote.userId);
    voterIdsByQuestion.set(vote.questionId, voters);

    const voteMs = Date.parse(vote.createdAt) || 0;
    const previousLatest = latestVoteMsByQuestion.get(vote.questionId) ?? 0;
    if (voteMs > previousLatest) {
      latestVoteMsByQuestion.set(vote.questionId, voteMs);
    }
  }

  const questions: LearningQuestion[] = [...state.questions]
    .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0))
    .map((question) => {
      const questionAnswers = [
        ...(answersByQuestion.get(question.id) ?? []),
      ].sort((a, b) => {
        const aAccepted = question.acceptedAnswerId === a.id;
        const bAccepted = question.acceptedAnswerId === b.id;
        if (aAccepted !== bAccepted) return aAccepted ? -1 : 1;
        return (
          (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0) ||
          a.id.localeCompare(b.id)
        );
      });

      const answers: LearningAnswer[] = questionAnswers.map((answer) => {
        const presentation = getAuthorPresentation(answer.author);
        return {
          id: answer.id,
          authorId: answer.authorId,
          author: presentation.author,
          authorRole: presentation.authorMeta,
          authorAvatar: presentation.authorAvatar,
          body: answer.body,
          code: answer.codeSnippet ?? undefined,
          codeSnippet: answer.codeSnippet ?? undefined,
          createdAt: formatTimeAgo(answer.createdAt, nowMs),
          accepted: question.acceptedAnswerId === answer.id,
        };
      });

      const voterIds = voterIdsByQuestion.get(question.id) ?? new Set<string>();
      const acceptedAnswerExists =
        question.acceptedAnswerId !== null &&
        questionAnswers.some((answer) => answer.id === question.acceptedAnswerId);
      const presentation = getAuthorPresentation(question.author);
      const stack = question.techStack || null;
      const timeAgo = formatTimeAgo(question.createdAt, nowMs);
      const upvotedByMe = currentUserId
        ? voterIds.has(currentUserId)
        : false;

      let lastActivityMs = Date.parse(question.createdAt) || 0;
      for (const answer of questionAnswers) {
        lastActivityMs = Math.max(
          lastActivityMs,
          Date.parse(answer.createdAt) || 0,
        );
      }
      lastActivityMs = Math.max(
        lastActivityMs,
        latestVoteMsByQuestion.get(question.id) ?? 0,
      );
      const lastActivityIso = new Date(lastActivityMs).toISOString();

      return {
        id: question.id,
        authorId: question.authorId,
        title: question.title,
        excerpt: makeExcerpt(question.body),
        stack,
        stackTone: getStackTone(stack),
        topic: question.topic,
        difficulty: question.difficulty,
        author: presentation.author,
        authorMeta: presentation.authorMeta,
        authorAvatar: presentation.authorAvatar,
        createdAt: timeAgo,
        createdAtIso: question.createdAt,
        lastActivityIso,
        timeAgo,
        body: question.body,
        codeSnippet: question.codeSnippet ?? undefined,
        solved: acceptedAnswerExists,
        upvotes: voterIds.size,
        upvoted: upvotedByMe,
        upvotedByMe,
        answers,
      };
    });

  const availableQuestionIds = new Set(
    state.questions.map((question) => question.id),
  );
  const seenSavedIds = new Set<string>();
  const savedQuestionIds: string[] = [];
  for (const savedId of state.savedQuestionIds ?? []) {
    if (availableQuestionIds.has(savedId) && !seenSavedIds.has(savedId)) {
      seenSavedIds.add(savedId);
      savedQuestionIds.push(savedId);
    }
  }

  return { questions, currentUserId, notice, savedQuestionIds };
}

function persistState(
  nextState: StoredLearningHubState,
): LearningHubMutationFailure | null {
  const result = saveStoredState(nextState);
  if (!result.ok) {
    return mutationFailure('storage-error', result.message);
  }
  return null;
}

export function createLocalLearningHubService(): LearningHubService {
  return {
    async getSnapshot(rawActor: LearningActor | null) {
      return withLearningHubStorageLock(() => {
        const { state, notice } = loadStoredState();
        return buildSnapshot(state, notice, rawActor);
      });
    },

    async createQuestion(
      input: CreateLearningQuestionInput,
      rawActor: LearningActor | null,
    ) {
      const resolvedActor = resolveActor(
        rawActor,
        'Sign in to post a question.',
      );
      if (!resolvedActor.ok) return resolvedActor.failure;
      const { actor } = resolvedActor;

      const title = input.title.trim();
      const body = input.body.trim();
      const techStack = input.techStack.trim();
      const topic = input.topic.trim();
      const difficulty = input.difficulty.trim();

      if (!title || !body) {
        return mutationFailure(
          'validation-failed',
          'Question title and description are required.',
        );
      }
      if (!techStack) {
        return mutationFailure(
          'validation-failed',
          'Please choose a technology stack.',
        );
      }
      if (!VALID_TOPICS.has(topic) || !VALID_DIFFICULTIES.has(difficulty)) {
        return mutationFailure(
          'validation-failed',
          'Please choose a valid topic and difficulty.',
        );
      }

      return withLearningHubStorageLock<LearningHubMutationResult<{ id: string }>>(
        () => {
          const loaded = loadStateForMutation();
          if (!loaded.ok) return loaded.failure;
          const { state } = loaded;

          const question: StoredLearningQuestion = {
            id: generateLocalId('question'),
            authorId: actor.userId,
            author: snapshotAuthor(actor),
            title,
            body,
            codeSnippet: input.codeSnippet?.trim() || null,
            difficulty: difficulty as LearningDifficulty,
            techStack,
            topic: topic as LearningTopic,
            createdAt: new Date().toISOString(),
            acceptedAnswerId: null,
          };

          const failure = persistState({
            ...state,
            questions: [question, ...state.questions],
          });
          if (failure) return failure;

          return { ok: true, data: { id: question.id } };
        },
      );
    },

    async deleteQuestion(
      questionId: string,
      rawActor: LearningActor | null,
    ) {
      const resolvedActor = resolveActor(
        rawActor,
        'Sign in to delete a question.',
      );
      if (!resolvedActor.ok) return resolvedActor.failure;
      const { actor } = resolvedActor;

      const id = questionId.trim();
      if (!id) {
        return mutationFailure(
          'validation-failed',
          'A question is required to delete it.',
        );
      }

      return withLearningHubStorageLock<LearningHubMutationResult<{ id: string }>>(
        () => {
          const loaded = loadStateForMutation();
          if (!loaded.ok) return loaded.failure;
          const { state } = loaded;

          const question = state.questions.find((entry) => entry.id === id);
          if (!question) {
            return mutationFailure(
              'not-found',
              'The selected question no longer exists.',
            );
          }

          if (question.authorId !== actor.userId) {
            return mutationFailure(
              'permission-denied',
              'You can only delete questions you created.',
            );
          }

          const failure = persistState({
            ...state,
            questions: state.questions.filter((entry) => entry.id !== id),
            answers: state.answers.filter((entry) => entry.questionId !== id),
            votes: state.votes.filter((entry) => entry.questionId !== id),
            savedQuestionIds: (state.savedQuestionIds ?? []).filter(
              (savedId) => savedId !== id,
            ),
          });
          if (failure) return failure;

          return { ok: true, data: { id } };
        },
      );
    },

    async createAnswer(
      input: CreateLearningAnswerInput,
      rawActor: LearningActor | null,
    ) {
      const resolvedActor = resolveActor(
        rawActor,
        'Sign in to post an answer.',
      );
      if (!resolvedActor.ok) return resolvedActor.failure;
      const { actor } = resolvedActor;

      const questionId = input.questionId.trim();
      const body = input.body.trim();

      if (!questionId) {
        return mutationFailure(
          'validation-failed',
          'A question is required before posting an answer.',
        );
      }
      if (!body) {
        return mutationFailure(
          'validation-failed',
          'Answer content cannot be empty.',
        );
      }

      return withLearningHubStorageLock<LearningHubMutationResult<{ id: string }>>(
        () => {
          const loaded = loadStateForMutation();
          if (!loaded.ok) return loaded.failure;
          const { state } = loaded;

          const questionExists = state.questions.some(
            (question) => question.id === questionId,
          );
          if (!questionExists) {
            return mutationFailure(
              'not-found',
              'The selected question no longer exists.',
            );
          }

          const answer: StoredLearningAnswer = {
            id: generateLocalId('answer'),
            questionId,
            authorId: actor.userId,
            author: snapshotAuthor(actor),
            body,
            codeSnippet: input.codeSnippet?.trim() || null,
            createdAt: new Date().toISOString(),
          };

          const failure = persistState({
            ...state,
            answers: [...state.answers, answer],
          });
          if (failure) return failure;

          return { ok: true, data: { id: answer.id } };
        },
      );
    },

    async toggleQuestionVote(
      questionId: string,
      rawActor: LearningActor | null,
    ) {
      const resolvedActor = resolveActor(
        rawActor,
        'Sign in to vote on a question.',
      );
      if (!resolvedActor.ok) return resolvedActor.failure;
      const { actor } = resolvedActor;

      const id = questionId.trim();
      if (!id) {
        return mutationFailure(
          'validation-failed',
          'A question is required to vote.',
        );
      }

      return withLearningHubStorageLock<
        LearningHubMutationResult<{ upvoted: boolean }>
      >(() => {
        const loaded = loadStateForMutation();
        if (!loaded.ok) return loaded.failure;
        const { state } = loaded;

        const questionExists = state.questions.some(
          (question) => question.id === id,
        );
        if (!questionExists) {
          return mutationFailure(
            'not-found',
            'The selected question no longer exists.',
          );
        }

        const hasExistingVote = state.votes.some(
          (vote) => vote.questionId === id && vote.userId === actor.userId,
        );
        const upvoted = !hasExistingVote;
        const votes = hasExistingVote
          ? state.votes.filter(
              (vote) =>
                !(vote.questionId === id && vote.userId === actor.userId),
            )
          : [
              ...state.votes,
              {
                questionId: id,
                userId: actor.userId,
                createdAt: new Date().toISOString(),
              },
            ];

        const failure = persistState({ ...state, votes });
        if (failure) return failure;

        return { ok: true, data: { upvoted } };
      });
    },

    async toggleQuestionSaved(
      questionId: string,
      rawActor: LearningActor | null,
    ) {
      const resolvedActor = resolveActor(
        rawActor,
        'Sign in to save questions.',
      );
      if (!resolvedActor.ok) return resolvedActor.failure;

      const id = questionId.trim();
      if (!id) {
        return mutationFailure(
          'validation-failed',
          'A question is required to save it for later.',
        );
      }

      return withLearningHubStorageLock<
        LearningHubMutationResult<{ saved: boolean }>
      >(() => {
        const loaded = loadStateForMutation();
        if (!loaded.ok) return loaded.failure;
        const { state } = loaded;

        const questionExists = state.questions.some(
          (question) => question.id === id,
        );
        if (!questionExists) {
          return mutationFailure(
            'not-found',
            'The selected question no longer exists.',
          );
        }

        const existingSavedIds = state.savedQuestionIds ?? [];
        const wasSaved = existingSavedIds.includes(id);
        const savedQuestionIds = wasSaved
          ? existingSavedIds.filter((savedId) => savedId !== id)
          : [...existingSavedIds, id];

        const failure = persistState({ ...state, savedQuestionIds });
        if (failure) return failure;

        return { ok: true, data: { saved: !wasSaved } };
      });
    },

    async setAnswerAccepted(
      input: SetLearningAnswerAcceptedInput,
      rawActor: LearningActor | null,
    ) {
      const resolvedActor = resolveActor(
        rawActor,
        'Sign in to update answer acceptance.',
      );
      if (!resolvedActor.ok) return resolvedActor.failure;
      const { actor } = resolvedActor;

      const questionId = input.questionId.trim();
      const answerId = input.answerId.trim();

      if (!questionId || !answerId) {
        return mutationFailure(
          'validation-failed',
          'A question and answer are required.',
        );
      }
      if (typeof input.accepted !== 'boolean') {
        return mutationFailure(
          'validation-failed',
          'A valid acceptance state is required.',
        );
      }

      return withLearningHubStorageLock<
        LearningHubMutationResult<{ accepted: boolean }>
      >(() => {
        const loaded = loadStateForMutation();
        if (!loaded.ok) return loaded.failure;
        const { state } = loaded;

        const question = state.questions.find(
          (entry) => entry.id === questionId,
        );
        if (!question) {
          return mutationFailure(
            'not-found',
            'The selected question no longer exists.',
          );
        }

        const answer = state.answers.find((entry) => entry.id === answerId);
        if (!answer || answer.questionId !== questionId) {
          return mutationFailure(
            'not-found',
            'The selected answer does not belong to this question.',
          );
        }

        if (question.authorId !== actor.userId) {
          return mutationFailure(
            'permission-denied',
            'Only the question author can accept or unmark an answer.',
          );
        }

        let nextAcceptedAnswerId = question.acceptedAnswerId;
        if (input.accepted) {
          nextAcceptedAnswerId = answerId;
        } else if (question.acceptedAnswerId === answerId) {
          nextAcceptedAnswerId = null;
        }

        const questions = state.questions.map((entry) =>
          entry.id === questionId
            ? { ...entry, acceptedAnswerId: nextAcceptedAnswerId }
            : entry,
        );

        const failure = persistState({ ...state, questions });
        if (failure) return failure;

        return {
          ok: true,
          data: { accepted: nextAcceptedAnswerId === answerId },
        };
      });
    },
  };
}

export const localLearningHubService: LearningHubService =
  createLocalLearningHubService();
