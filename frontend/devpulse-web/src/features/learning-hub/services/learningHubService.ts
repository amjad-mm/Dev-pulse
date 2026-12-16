import type {
  CreateLearningAnswerInput,
  CreateLearningQuestionInput,
  LearningActor,
  LearningHubMutationResult,
  LearningHubSnapshot,
  SetLearningAnswerAcceptedInput,
} from '../types';

/**
 * Operations the Learning Hub UI depends on.
 *
 * A future Supabase repository can implement this same interface with live
 * queries/RPCs, while the current local implementation reads and writes
 * browser localStorage. Methods are async on purpose so the UI does not need
 * to change when the data source becomes remote.
 *
 * Every operation receives the authenticated actor resolved by the hook from
 * the existing auth context. The service never falls back to a demo identity
 * and rejects mutations that do not have an authenticated actor.
 */
export interface LearningHubService {
  /** Loads all questions with derived counts, solved state, and author data. */
  getSnapshot(actor: LearningActor | null): Promise<LearningHubSnapshot>;
  /** Inserts a question with the current actor as author and a generated ID. */
  createQuestion(
    input: CreateLearningQuestionInput,
    actor: LearningActor | null,
  ): Promise<LearningHubMutationResult<{ id: string }>>;
  /** Deletes a question and its answers/votes when the actor is its author. */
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
  /** Saves or unsaves a question in the current actor's local saved list. */
  toggleQuestionSaved(
    questionId: string,
    actor: LearningActor | null,
  ): Promise<LearningHubMutationResult<{ saved: boolean }>>;
  /** Accepts/unmarks an answer; only the question author may do this. */
  setAnswerAccepted(
    input: SetLearningAnswerAcceptedInput,
    actor: LearningActor | null,
  ): Promise<LearningHubMutationResult<{ accepted: boolean }>>;
}
