import type {
  CreateLearningAnswerInput,
  CreateLearningQuestionInput,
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
 */
export interface LearningHubService {
  /** Loads all questions with derived counts, solved state, and author data. */
  getSnapshot(): Promise<LearningHubSnapshot>;
  /** Inserts a question with the current actor as author and a generated ID. */
  createQuestion(
    input: CreateLearningQuestionInput,
  ): Promise<LearningHubMutationResult<{ id: string }>>;
  /** Inserts an answer linked to a question with the current actor as author. */
  createAnswer(
    input: CreateLearningAnswerInput,
  ): Promise<LearningHubMutationResult<{ id: string }>>;
  /** Adds or removes the current actor's vote for a question. */
  toggleQuestionVote(
    questionId: string,
  ): Promise<LearningHubMutationResult<{ upvoted: boolean }>>;
  /** Saves or unsaves a question in the current actor's local saved list. */
  toggleQuestionSaved(
    questionId: string,
  ): Promise<LearningHubMutationResult<{ saved: boolean }>>;
  /** Accepts/unmarks an answer; only the question author may do this. */
  setAnswerAccepted(
    input: SetLearningAnswerAcceptedInput,
  ): Promise<LearningHubMutationResult<{ accepted: boolean }>>;
}
