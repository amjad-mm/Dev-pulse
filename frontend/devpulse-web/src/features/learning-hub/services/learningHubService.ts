import type {
  CreateLearningAnswerInput,
  CreateLearningQuestionInput,
  LearningActor,
  LearningDifficulty,
  LearningHubMutationResult,
  LearningHubSnapshot,
  LearningQuestion,
  LearningStatusFilter,
  LearningTab,
  LearningTopic,
  SetLearningAnswerAcceptedInput,
} from '../types';

/**
 * Query passed from the Learning Hub hook to the service. All supported
 * discovery filters are applied on the server so pagination and counts stay
 * accurate for the whole dataset.
 */
export interface LearningHubSnapshotQuery {
  search?: string;
  stacks?: string[];
  topic?: 'all' | LearningTopic;
  difficulty?: 'all' | LearningDifficulty;
  status?: LearningStatusFilter;
  category?: string;
  tab?: LearningTab;
  /**
   * Zero-based row offset for paginated feed queries. Load-more requests pass
   * `offset = loadedRows` with `pageSize` so only the next page is fetched.
   */
  offset?: number;
  /** Rows per feed page. Takes precedence over the legacy `limit` alias. */
  pageSize?: number;
  /** @deprecated Use `pageSize`. Maximum number of feed rows to load. */
  limit?: number;
  /** Question opened in the detail view, which may sit outside the page. */
  focusQuestionId?: string | null;
}


/**
 * Operations the Learning Hub UI depends on.
 *
 * The Supabase implementation implements this interface with live queries,
 * triggers, votes, saved rows, and RPCs. Every operation receives the
 * authenticated actor resolved by the hook from the existing auth context.
 * The service never falls back to a demo identity and rejects mutations that
 * do not have an authenticated actor.
 */
export interface LearningHubService {
  /** Loads a filtered page of questions with real counts, author data, and stats. */
  getSnapshot(
    actor: LearningActor | null,
    query?: LearningHubSnapshotQuery,
  ): Promise<LearningHubSnapshot>;
  /**
   * Refreshes only the requested question rows (realtime row-level updates)
   * without reloading the rest of the feed. Optional so lightweight mocks do
   * not need to implement it; callers fall back to a page refresh.
   */
  refreshQuestionRows?(
    questionIds: string[],
    actor: LearningActor | null,
  ): Promise<LearningQuestion[]>;
  /** Inserts a question with the current actor as author and a generated ID. */
  createQuestion(
    input: CreateLearningQuestionInput,
    actor: LearningActor | null,
  ): Promise<LearningHubMutationResult<{ id: string }>>;
  /** Deletes a question when the actor is its author (or a super admin via RLS). */
  deleteQuestion(
    questionId: string,
    actor: LearningActor | null,
  ): Promise<LearningHubMutationResult<{ id: string }>>;
  /** Inserts an answer linked to a question with the current actor as author. */
  createAnswer(
    input: CreateLearningAnswerInput,
    actor: LearningActor | null,
  ): Promise<LearningHubMutationResult<{ id: string }>>;
  /** Adds or removes the current actor's vote for a question. */
  toggleQuestionVote(
    questionId: string,
    actor: LearningActor | null,
  ): Promise<LearningHubMutationResult<{ upvoted: boolean }>>;
  /** Adds or removes the current actor's vote for an answer. */
  toggleAnswerVote(
    answerId: string,
    actor: LearningActor | null,
  ): Promise<LearningHubMutationResult<{ upvoted: boolean }>>;
  /** Saves or unsaves a question for the current actor. */
  toggleQuestionSaved(
    questionId: string,
    actor: LearningActor | null,
  ): Promise<LearningHubMutationResult<{ saved: boolean }>>;
  /** Accepts/unmarks an answer; server-side RPC enforces the question author. */
  setAnswerAccepted(
    input: SetLearningAnswerAcceptedInput,
    actor: LearningActor | null,
  ): Promise<LearningHubMutationResult<{ accepted: boolean }>>;
}
