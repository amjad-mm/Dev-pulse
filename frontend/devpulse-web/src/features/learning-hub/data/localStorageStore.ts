import type {
  LearningAuthor,
  LearningDifficulty,
  LearningHubStorageNotice,
  LearningTopic,
  StoredLearningAnswer,
  StoredLearningHubState,
  StoredLearningQuestion,
  StoredQuestionVote,
} from '../types';

export const LEARNING_HUB_STORAGE_KEY = 'devpulse_learning_hub_local_v1';
const CORRUPT_BACKUP_PREFIX = `${LEARNING_HUB_STORAGE_KEY}_backup_`;

/**
 * One-time cleanup marker. Earlier builds seeded sample questions and existing
 * browsers may still hold old demo/test questions. The first load after this
 * release clears all pre-existing Learning Hub question data and records this
 * marker so questions created afterward are kept normally across reloads.
 */
const EXISTING_QUESTIONS_CLEANUP_KEY = `${LEARNING_HUB_STORAGE_KEY}_existing_questions_cleared_v1`;
const EXISTING_QUESTIONS_CLEANUP_VALUE = 'done';

/**
 * Previously auto-seeded fixture records used these deterministic ID
 * prefixes. They are filtered out on load so existing browsers stop showing
 * the removed sample questions without touching genuine user-created records.
 */
const LEGACY_SAMPLE_QUESTION_PREFIX = 'sample-question-';
const LEGACY_SAMPLE_ANSWER_PREFIX = 'sample-answer-';

/**
 * Keeps a recovery notice visible across repeated snapshot reads (including
 * React StrictMode double-fetches and storage-triggered refreshes) until the
 * user successfully saves new data or reloads the page.
 */
let pendingStorageNotice: LearningHubStorageNotice | null = null;

/**
 * Newest corrupt-data backups are kept; older backups are pruned whenever a new
 * backup is created so localStorage usage stays bounded.
 */
export const MAX_CORRUPT_BACKUPS = 3;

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

export interface LoadStoredStateResult {
  state: StoredLearningHubState;
  recoveredFromCorruption: boolean;
  notice: LearningHubStorageNotice | null;
}

export type StoreWriteResult =
  | { ok: true }
  | { ok: false; message: string };

type BackupResult =
  | { ok: true; key: string }
  | { ok: false; message: string };

interface SanitizeResult {
  state: StoredLearningHubState;
  droppedQuestions: number;
  droppedAnswers: number;
  droppedVotes: number;
  repairedAcceptedAnswers: number;
  droppedSavedRefs: number;
  clearedSavedList: boolean;
  legacyFixturesRemoved: boolean;
  changed: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function readOptionalString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function readTimestamp(value: unknown): string | null {
  const text = readNonEmptyString(value);
  if (!text) return null;
  const timestamp = Date.parse(text);
  if (Number.isNaN(timestamp)) return null;
  return new Date(timestamp).toISOString();
}

function isTopic(value: string): value is LearningTopic {
  return VALID_TOPICS.has(value);
}

function isDifficulty(value: string): value is LearningDifficulty {
  return VALID_DIFFICULTIES.has(value);
}

function parseAuthor(value: unknown): LearningAuthor | undefined {
  if (!isRecord(value)) return undefined;
  const displayName = readNonEmptyString(value.displayName);
  if (!displayName) return undefined;
  return {
    displayName,
    role: readOptionalString(value.role) ?? '',
    batch: readOptionalString(value.batch) ?? '',
    avatarUrl: readOptionalString(value.avatarUrl) ?? '',
  };
}

function parseQuestion(value: unknown): StoredLearningQuestion | null {
  if (!isRecord(value)) return null;

  const id = readNonEmptyString(value.id);
  const authorId = readNonEmptyString(value.authorId);
  const author = parseAuthor(value.author);
  const title = readNonEmptyString(value.title);
  const body = readNonEmptyString(value.body);
  const techStack = readNonEmptyString(value.techStack);
  const topic = readNonEmptyString(value.topic);
  const difficulty = readNonEmptyString(value.difficulty);
  const createdAt = readTimestamp(value.createdAt);

  if (
    !id ||
    !authorId ||
    !title ||
    !body ||
    !techStack ||
    !topic ||
    !isTopic(topic) ||
    !difficulty ||
    !isDifficulty(difficulty) ||
    !createdAt
  ) {
    return null;
  }

  const acceptedAnswerId = readOptionalString(value.acceptedAnswerId);

  return {
    id,
    authorId,
    author,
    title,
    body,
    codeSnippet: readOptionalString(value.codeSnippet),
    difficulty,
    techStack,
    topic,
    createdAt,
    acceptedAnswerId,
  };
}

function parseAnswer(value: unknown): StoredLearningAnswer | null {
  if (!isRecord(value)) return null;

  const id = readNonEmptyString(value.id);
  const questionId = readNonEmptyString(value.questionId);
  const authorId = readNonEmptyString(value.authorId);
  const author = parseAuthor(value.author);
  const body = readNonEmptyString(value.body);
  const createdAt = readTimestamp(value.createdAt);

  if (!id || !questionId || !authorId || !body || !createdAt) {
    return null;
  }

  return {
    id,
    questionId,
    authorId,
    author,
    body,
    codeSnippet: readOptionalString(value.codeSnippet),
    createdAt,
  };
}

function parseVote(value: unknown): StoredQuestionVote | null {
  if (!isRecord(value)) return null;

  const questionId = readNonEmptyString(value.questionId);
  const userId = readNonEmptyString(value.userId);
  const createdAt = readTimestamp(value.createdAt);

  if (!questionId || !userId || !createdAt) return null;

  return { questionId, userId, createdAt };
}

function sanitizeStoredState(value: unknown): SanitizeResult | null {
  if (!isRecord(value)) return null;
  if (value.version !== 1) return null;
  if (
    !Array.isArray(value.questions) ||
    !Array.isArray(value.answers) ||
    !Array.isArray(value.votes)
  ) {
    return null;
  }

  let droppedQuestions = 0;
  let droppedAnswers = 0;
  let droppedVotes = 0;
  let repairedAcceptedAnswers = 0;
  let droppedSavedRefs = 0;
  let clearedSavedList = false;
  let legacyFixturesRemoved = false;

  const questionIds = new Set<string>();
  const legacySampleQuestionIds = new Set<string>();
  const questions: StoredLearningQuestion[] = [];
  for (const rawQuestion of value.questions) {
    const question = parseQuestion(rawQuestion);
    if (question && question.id.startsWith(LEGACY_SAMPLE_QUESTION_PREFIX)) {
      legacyFixturesRemoved = true;
      legacySampleQuestionIds.add(question.id);
      continue;
    }
    if (!question || questionIds.has(question.id)) {
      droppedQuestions += 1;
      continue;
    }
    questionIds.add(question.id);
    questions.push(question);
  }

  const answerIds = new Set<string>();
  const validAnswerIdsByQuestion = new Map<string, Set<string>>();
  const answers: StoredLearningAnswer[] = [];
  for (const rawAnswer of value.answers) {
    const answer = parseAnswer(rawAnswer);
    if (answer && answer.id.startsWith(LEGACY_SAMPLE_ANSWER_PREFIX)) {
      legacyFixturesRemoved = true;
      continue;
    }
    if (answer && legacySampleQuestionIds.has(answer.questionId)) {
      legacyFixturesRemoved = true;
      continue;
    }
    if (!answer || answerIds.has(answer.id) || !questionIds.has(answer.questionId)) {
      droppedAnswers += 1;
      continue;
    }

    answerIds.add(answer.id);
    answers.push(answer);

    const questionAnswerIds =
      validAnswerIdsByQuestion.get(answer.questionId) ?? new Set<string>();
    questionAnswerIds.add(answer.id);
    validAnswerIdsByQuestion.set(answer.questionId, questionAnswerIds);
  }

  for (const question of questions) {
    if (
      question.acceptedAnswerId &&
      !validAnswerIdsByQuestion.get(question.id)?.has(question.acceptedAnswerId)
    ) {
      question.acceptedAnswerId = null;
      repairedAcceptedAnswers += 1;
    }
  }

  const voteKeys = new Set<string>();
  const votes: StoredQuestionVote[] = [];
  for (const rawVote of value.votes) {
    const vote = parseVote(rawVote);
    if (vote && legacySampleQuestionIds.has(vote.questionId)) {
      legacyFixturesRemoved = true;
      continue;
    }
    if (!vote || !questionIds.has(vote.questionId)) {
      droppedVotes += 1;
      continue;
    }
    const voteKey = `${vote.questionId}\u0000${vote.userId}`;
    if (voteKeys.has(voteKey)) {
      droppedVotes += 1;
      continue;
    }
    voteKeys.add(voteKey);
    votes.push(vote);
  }

  const savedQuestionIds: string[] = [];
  const rawSavedQuestionIds = value.savedQuestionIds;
  if (rawSavedQuestionIds !== undefined) {
    if (!Array.isArray(rawSavedQuestionIds)) {
      clearedSavedList = true;
    } else {
      const savedIds = new Set<string>();
      for (const rawSavedId of rawSavedQuestionIds) {
        const savedId = readNonEmptyString(rawSavedId);
        if (savedId && legacySampleQuestionIds.has(savedId)) {
          legacyFixturesRemoved = true;
          continue;
        }
        if (!savedId || !questionIds.has(savedId) || savedIds.has(savedId)) {
          droppedSavedRefs += 1;
          continue;
        }
        savedIds.add(savedId);
        savedQuestionIds.push(savedId);
      }
    }
  }

  const changed =
    droppedQuestions > 0 ||
    droppedAnswers > 0 ||
    droppedVotes > 0 ||
    repairedAcceptedAnswers > 0 ||
    droppedSavedRefs > 0 ||
    clearedSavedList;

  return {
    state: {
      version: 1,
      questions,
      answers,
      votes,
      savedQuestionIds,
    },
    droppedQuestions,
    droppedAnswers,
    droppedVotes,
    repairedAcceptedAnswers,
    droppedSavedRefs,
    clearedSavedList,
    legacyFixturesRemoved,
    changed,
  };
}

function getBackupSortValue(key: string): number {
  const suffix = key.slice(CORRUPT_BACKUP_PREFIX.length);
  const timestamp = Number.parseInt(suffix, 10);
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function listBackupKeysNewestFirst(storage: Storage): string[] {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key && key.startsWith(CORRUPT_BACKUP_PREFIX)) {
      keys.push(key);
    }
  }
  return keys.sort((a, b) => {
    const timeDiff = getBackupSortValue(b) - getBackupSortValue(a);
    return timeDiff !== 0 ? timeDiff : b.localeCompare(a);
  });
}

function pruneBackups(storage: Storage, keepCount: number): void {
  try {
    const backupKeys = listBackupKeysNewestFirst(storage);
    for (const key of backupKeys.slice(Math.max(0, keepCount))) {
      try {
        storage.removeItem(key);
      } catch {
        // Ignore individual backup cleanup failures; retention is best effort.
      }
    }
  } catch {
    // Accessing storage can fail in restricted browser environments.
  }
}

function backupCorruptValue(rawValue: string): BackupResult {
  if (typeof window === 'undefined') {
    return { ok: false, message: 'Browser storage is not available.' };
  }

  try {
    const storage = window.localStorage;
    const baseKey = `${CORRUPT_BACKUP_PREFIX}${Date.now()}`;
    let backupKey = baseKey;
    let collisionIndex = 1;
    while (storage.getItem(backupKey) !== null) {
      backupKey = `${baseKey}_${collisionIndex}`;
      collisionIndex += 1;
    }

    const existingBackupKeys = listBackupKeysNewestFirst(storage);
    let removedForSpace = 0;
    while (true) {
      try {
        storage.setItem(backupKey, rawValue);
        break;
      } catch {
        // Free the oldest existing backup one at a time and retry so the
        // current corrupt payload can still be preserved when possible.
        const oldestKey = existingBackupKeys[existingBackupKeys.length - 1 - removedForSpace];
        if (!oldestKey) {
          return {
            ok: false,
            message: 'Browser storage is full or unavailable.',
          };
        }
        removedForSpace += 1;
        try {
          storage.removeItem(oldestKey);
        } catch {
          return {
            ok: false,
            message: 'Browser storage is full or unavailable.',
          };
        }
      }
    }

    pruneBackups(storage, MAX_CORRUPT_BACKUPS);
    return { ok: true, key: backupKey };
  } catch {
    return {
      ok: false,
      message: 'Browser storage is full or unavailable.',
    };
  }
}

function createInitialState(): StoredLearningHubState {
  return {
    version: 1,
    questions: [],
    answers: [],
    votes: [],
    savedQuestionIds: [],
  };
}

function repairPartiallyCorruptState(
  rawValue: string,
  sanitized: SanitizeResult,
): LoadStoredStateResult {
  const backup = backupCorruptValue(rawValue);
  if (!backup.ok) {
    throw new Error(
      'Some stored Learning Hub records are invalid, and a backup could not be saved. Existing browser data was left untouched so it is not lost. Free browser storage or check permissions, then try again.',
    );
  }

  const saveResult = saveStoredState(sanitized.state);
  if (!saveResult.ok) {
    throw new Error(
      `Some stored Learning Hub records are invalid and were backed up, but the repaired data could not be saved (${saveResult.message}). Existing browser data was left untouched.`,
    );
  }

  const changes: string[] = [];
  if (sanitized.droppedQuestions > 0) {
    changes.push(
      `removed ${sanitized.droppedQuestions} invalid or duplicate question${
        sanitized.droppedQuestions === 1 ? '' : 's'
      }`,
    );
  }
  if (sanitized.droppedAnswers > 0) {
    changes.push(
      `removed ${sanitized.droppedAnswers} invalid, duplicate, or orphaned answer${
        sanitized.droppedAnswers === 1 ? '' : 's'
      }`,
    );
  }
  if (sanitized.droppedVotes > 0) {
    changes.push(
      `removed ${sanitized.droppedVotes} invalid, duplicate, or orphaned vote${
        sanitized.droppedVotes === 1 ? '' : 's'
      }`,
    );
  }
  if (sanitized.repairedAcceptedAnswers > 0) {
    changes.push(
      `cleared ${sanitized.repairedAcceptedAnswers} invalid accepted-answer link${
        sanitized.repairedAcceptedAnswers === 1 ? '' : 's'
      }`,
    );
  }
  if (sanitized.clearedSavedList) {
    changes.push('cleared invalid saved-question data');
  }
  if (sanitized.droppedSavedRefs > 0) {
    changes.push(
      `removed ${sanitized.droppedSavedRefs} invalid or unavailable saved-question reference${
        sanitized.droppedSavedRefs === 1 ? '' : 's'
      }`,
    );
  }

  const notice: LearningHubStorageNotice = {
    kind: 'recovery',
    backupKey: backup.key,
    message: `Some stored Learning Hub records were invalid; ${changes.join(
      ', ',
    )}. The previous data was backed up in this browser before repair.`,
  };
  pendingStorageNotice = notice;

  return {
    state: sanitized.state,
    recoveredFromCorruption: true,
    notice,
  };
}

function recoverFromTopLevelCorruption(rawValue: string): LoadStoredStateResult {
  const backup = backupCorruptValue(rawValue);
  if (!backup.ok) {
    throw new Error(
      'Stored Learning Hub data is corrupted, and a backup could not be saved. Existing browser data was left untouched so it is not lost. Free browser storage or check permissions, then try again.',
    );
  }

  const emptyState = createInitialState();
  const saveResult = saveStoredState(emptyState);
  if (!saveResult.ok) {
    throw new Error(
      `Stored Learning Hub data was corrupted and backed up, but the reset state could not be saved (${saveResult.message}). Existing data was left untouched.`,
    );
  }

  const notice: LearningHubStorageNotice = {
    kind: 'recovery',
    backupKey: backup.key,
    message:
      'Stored Learning Hub data was corrupted. The previous data was backed up in this browser and the Learning Hub was reset.',
  };
  pendingStorageNotice = notice;

  return {
    state: emptyState,
    recoveredFromCorruption: true,
    notice,
  };
}

/**
 * Clears all questions, answers, votes, and saved references that existed
 * before this release, plus question-specific corrupt-data backups. Runs at
 * most once per browser and returns null when the cleanup marker is present.
 */
function runExistingQuestionsCleanup(): LoadStoredStateResult | null {
  if (typeof window === 'undefined') return null;

  let storage: Storage;
  try {
    storage = window.localStorage;
  } catch {
    throw new Error(
      'Could not read Learning Hub data from browser storage. Check browser storage permissions and try again.',
    );
  }

  let cleanupMarker: string | null;
  try {
    cleanupMarker = storage.getItem(EXISTING_QUESTIONS_CLEANUP_KEY);
  } catch {
    throw new Error(
      'Could not read Learning Hub data from browser storage. Check browser storage permissions and try again.',
    );
  }
  if (cleanupMarker === EXISTING_QUESTIONS_CLEANUP_VALUE) return null;

  const emptyState = createInitialState();
  let stateCleared = false;
  try {
    storage.setItem(LEARNING_HUB_STORAGE_KEY, JSON.stringify(emptyState));
    stateCleared = true;
  } catch {
    try {
      storage.removeItem(LEARNING_HUB_STORAGE_KEY);
      stateCleared = true;
    } catch {
      stateCleared = false;
    }
  }

  if (!stateCleared) {
    return {
      state: emptyState,
      recoveredFromCorruption: false,
      notice: {
        kind: 'storage-warning',
        message:
          'Existing Learning Hub questions could not be cleared from browser storage. Check browser storage permissions or available space and try again.',
      },
    };
  }

  try {
    for (const backupKey of listBackupKeysNewestFirst(storage)) {
      try {
        storage.removeItem(backupKey);
      } catch {
        // Ignore individual backup cleanup failures; clear main state anyway.
      }
    }
  } catch {
    // Ignore backup enumeration failures in restricted storage environments.
  }

  pendingStorageNotice = null;

  try {
    storage.setItem(
      EXISTING_QUESTIONS_CLEANUP_KEY,
      EXISTING_QUESTIONS_CLEANUP_VALUE,
    );
  } catch {
    return {
      state: emptyState,
      recoveredFromCorruption: false,
      notice: {
        kind: 'storage-warning',
        message:
          'Existing Learning Hub questions were cleared, but browser storage could not record the cleanup. New questions may be cleared again on the next load.',
      },
    };
  }

  return {
    state: emptyState,
    recoveredFromCorruption: false,
    notice: null,
  };
}

/**
 * Loads the local Learning Hub state.
 *
 * - First load after this release: clear any pre-existing questions, answers,
 *   votes, saved references, and old Learning Hub backups once. The cleanup
 *   marker keeps questions created afterward intact across refreshes.
 * - Missing storage key: return an empty state. No sample content is seeded.
 * - Valid storage key: return sanitized records without overwriting user data.
 *   Previously auto-seeded fixture records are filtered out and cleaned from
 *   storage while genuine user-created records are preserved.
 * - Partially invalid records: back up the original raw payload first, then
 *   persist the repaired state and report what changed.
 * - Top-level corruption: back up the raw payload, reset to empty data, and
 *   report recovery. If a backup cannot be saved, existing data is left
 *   untouched and an error is surfaced instead of overwriting it.
 */
export function loadStoredState(): LoadStoredStateResult {
  if (typeof window === 'undefined') {
    return { state: createInitialState(), recoveredFromCorruption: false, notice: null };
  }

  const cleanupResult = runExistingQuestionsCleanup();
  if (cleanupResult) return cleanupResult;

  let rawValue: string | null;
  try {
    rawValue = window.localStorage.getItem(LEARNING_HUB_STORAGE_KEY);
  } catch {
    throw new Error(
      'Could not read Learning Hub data from browser storage. Check browser storage permissions and try again.',
    );
  }

  if (rawValue === null) {
    return { state: createInitialState(), recoveredFromCorruption: false, notice: null };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawValue);
  } catch {
    return recoverFromTopLevelCorruption(rawValue);
  }

  const sanitized = sanitizeStoredState(parsed);
  if (!sanitized) {
    return recoverFromTopLevelCorruption(rawValue);
  }

  if (sanitized.changed) {
    return repairPartiallyCorruptState(rawValue, sanitized);
  }

  const result: LoadStoredStateResult = {
    state: sanitized.state,
    recoveredFromCorruption: pendingStorageNotice?.kind === 'recovery',
    notice: pendingStorageNotice,
  };

  if (sanitized.legacyFixturesRemoved) {
    const existingNotice = pendingStorageNotice;
    const saveResult = saveStoredState(sanitized.state);
    if (existingNotice) {
      pendingStorageNotice = existingNotice;
    }
    if (!saveResult.ok && !existingNotice) {
      result.notice = {
        kind: 'storage-warning',
        message: `Previously seeded sample questions are hidden, but browser storage could not be updated (${saveResult.message}). Changes cannot be saved yet.`,
      };
    }
  }

  return result;
}

export function saveStoredState(state: StoredLearningHubState): StoreWriteResult {
  if (typeof window === 'undefined') {
    return {
      ok: false,
      message: 'Local storage is not available in this environment.',
    };
  }

  try {
    window.localStorage.setItem(LEARNING_HUB_STORAGE_KEY, JSON.stringify(state));
  } catch {
    return {
      ok: false,
      message:
        'Could not save Learning Hub data to local storage. Check browser storage permissions or available space and try again.',
    };
  }

  // Any state saved by this release is new data and must survive the one-time
  // cleanup even if the browser had not loaded Learning Hub before this save.
  try {
    window.localStorage.setItem(
      EXISTING_QUESTIONS_CLEANUP_KEY,
      EXISTING_QUESTIONS_CLEANUP_VALUE,
    );
  } catch {
    // Best effort: normal app flows already record the marker during load.
  }

  pendingStorageNotice = null;
  return { ok: true };
}
