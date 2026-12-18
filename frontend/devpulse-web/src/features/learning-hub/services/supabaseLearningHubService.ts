import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseClient } from '@/shared/lib/supabase';
import { QUESTION_CATEGORIES } from '../config/learningHubTaxonomy';
import type {
  CreateLearningAnswerInput,
  CreateLearningQuestionInput,
  LearningActor,
  LearningAnswer,
  LearningAnswerRow,
  LearningDifficulty,
  LearningHubCategoryCount,
  LearningHubMutationFailure,
  LearningHubMutationFailureCode,
  LearningHubStats,
  LearningProfileSummary,
  LearningQuestion,
  LearningQuestionRow,
  LearningStackTone,
  LearningTopic,
  SetLearningAnswerAcceptedInput,
} from '../types';
import type { LearningHubService, LearningHubSnapshotQuery } from './learningHubService';

const DEFAULT_PAGE_SIZE = 24;
const MAX_PAGE_SIZE = 240;
const TRENDING_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const POPULAR_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const POPULAR_WEEK_LIMIT = 3;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

const ROLE_LABELS: Record<string, string> = {
  student: 'Student',
  mentor: 'Mentor',
  super_admin: 'Super Admin',
};

const QUESTION_SELECT =
  'id, author_id, title, body, code_snippet, stack_tag, tech_stack, topic, difficulty, is_solved, accepted_answer_id, upvotes_count, answers_count, created_at, author:profiles!questions_author_id_fkey(id, full_name, username, avatar_url, batch_code, role)';

const ANSWER_SELECT =
  'id, question_id, author_id, body, code_snippet, is_accepted, upvotes_count, created_at, author:profiles!answers_author_id_fkey(id, full_name, username, avatar_url, batch_code, role)';

/** Tracks per-action mutations so duplicate clicks/submits cannot race. */
const inFlightLocks = new Set<string>();

function mutationFailure(
  code: LearningHubMutationFailureCode,
  message: string,
): LearningHubMutationFailure {
  return { ok: false, code, message };
}

function normalizeText(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function normalizeOptionalText(value: unknown): string | null {
  const text = typeof value === 'string' ? value.trim() : '';
  return text ? text : null;
}

function isValidUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function normalizeActor(
  rawActor: LearningActor | null | undefined,
): LearningActor | null {
  if (!rawActor) return null;
  const userId = normalizeText(rawActor.userId);
  if (!userId) return null;
  return {
    userId,
    displayName: normalizeText(rawActor.displayName) || 'User',
    role: normalizeText(rawActor.role) || 'Member',
    batch: normalizeText(rawActor.batch),
    avatarUrl:
      typeof rawActor.avatarUrl === 'string' ? rawActor.avatarUrl.trim() : '',
    isSuperAdmin: rawActor.isSuperAdmin === true,
  };
}

type ActorResolution =
  | { ok: true; actor: LearningActor }
  | { ok: false; failure: LearningHubMutationFailure };

function resolveActor(
  rawActor: LearningActor | null,
  message: string,
): ActorResolution {
  const actor = normalizeActor(rawActor);
  if (!actor) {
    return { ok: false, failure: mutationFailure('unauthenticated', message) };
  }
  return { ok: true, actor };
}

interface DbErrorShape {
  code?: string | null;
  message?: string | null;
}

function asDbError(error: unknown): DbErrorShape {
  if (error && typeof error === 'object') {
    const record = error as Record<string, unknown>;
    return {
      code: typeof record.code === 'string' ? record.code : null,
      message: typeof record.message === 'string' ? record.message : null,
    };
  }
  if (error instanceof Error) return { message: error.message };
  if (typeof error === 'string') return { message: error };
  return {};
}

function describeDbError(error: unknown, fallback: string): string {
  const db = asDbError(error);
  return db.message?.trim() || fallback;
}

function mapDbError(
  error: unknown,
  fallback: string,
  context: 'question' | 'answer' | 'generic' = 'generic',
): LearningHubMutationFailure {
  const db = asDbError(error);
  const code = db.code ?? '';
  const message = db.message ?? '';

  if (/failed to fetch|networkerror|network request failed|load failed/i.test(message)) {
    return mutationFailure(
      'unexpected-error',
      'Could not reach the Learning Hub service. Check your connection and try again.',
    );
  }

  if (code === '22P02') {
    return mutationFailure(
      'validation-failed',
      'The selected record reference is not valid.',
    );
  }

  if (code === '23514' || /violates check constraint/i.test(message)) {
    if (/answers_body_check/i.test(message)) {
      return mutationFailure(
        'validation-failed',
        'Answer must be between 5 and 8000 characters.',
      );
    }
    if (/questions_title_check/i.test(message) || /title/i.test(message)) {
      return mutationFailure(
        'validation-failed',
        'Question title must be between 5 and 220 characters.',
      );
    }
    if (/questions_body_check/i.test(message)) {
      return mutationFailure(
        'validation-failed',
        'Question description must be between 10 and 8000 characters.',
      );
    }
    if (/difficulty/i.test(message)) {
      return mutationFailure(
        'validation-failed',
        'Difficulty must be Beginner, Intermediate, or Advanced.',
      );
    }
    return mutationFailure(
      'validation-failed',
      context === 'answer'
        ? 'Answer must be between 5 and 8000 characters.'
        : 'The submitted data does not meet Learning Hub requirements.',
    );
  }

  if (code === '23503' || /foreign key constraint/i.test(message)) {
    return mutationFailure(
      'not-found',
      'The related question or profile no longer exists.',
    );
  }

  if (code === '23505' || /duplicate key/i.test(message)) {
    return mutationFailure(
      'unexpected-error',
      'That action has already been recorded.',
    );
  }

  if (
    code === '42501' ||
    /row-level security|permission denied|not authorized/i.test(message)
  ) {
    if (/forbidden|only the question author/i.test(message)) {
      return mutationFailure(
        'permission-denied',
        'Only the question author can accept or unmark an answer.',
      );
    }
    return mutationFailure(
      'permission-denied',
      'You do not have permission to perform this action.',
    );
  }

  if (code === 'PGRST116') {
    return mutationFailure('not-found', 'The selected record no longer exists.');
  }

  if (/jwt|not authenticated|authentication required/i.test(message)) {
    return mutationFailure('unauthenticated', 'Sign in to continue.');
  }

  if (/forbidden|only the question author/i.test(message)) {
    return mutationFailure(
      'permission-denied',
      'Only the question author can accept or unmark an answer.',
    );
  }

  if (/not found|does not belong/i.test(message)) {
    return mutationFailure('not-found', 'The selected record no longer exists.');
  }

  return mutationFailure('unexpected-error', fallback);
}

function isUniqueViolation(error: unknown): boolean {
  const db = asDbError(error);
  return db.code === '23505' || /duplicate key/i.test(db.message ?? '');
}

function normalizeDifficultyInput(value: unknown): LearningDifficulty | null {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (normalized === 'beginner') return 'Beginner';
  if (normalized === 'intermediate') return 'Intermediate';
  if (normalized === 'advanced') return 'Advanced';
  return null;
}

function displayDifficulty(value: unknown): string {
  return normalizeDifficultyInput(value) ?? (normalizeText(value) || 'Intermediate');
}

function formatRoleLabel(value: unknown): string {
  const raw = normalizeText(value);
  if (!raw) return 'Member';
  const label = ROLE_LABELS[raw.toLowerCase()];
  if (label) return label;
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function firstProfile(
  profile: LearningProfileSummary | LearningProfileSummary[] | null,
): LearningProfileSummary | null {
  if (Array.isArray(profile)) return profile[0] ?? null;
  return profile ?? null;
}

function formatAuthor(
  profile: LearningProfileSummary | LearningProfileSummary[] | null,
): {
  author: string;
  authorMeta: string;
  authorAvatar: string;
} {
  const record = firstProfile(profile);
  const author =
    normalizeText(record?.full_name) ||
    normalizeText(record?.username) ||
    'User';
  const role = formatRoleLabel(record?.role);
  const batch = normalizeText(record?.batch_code);
  return {
    author,
    authorMeta: batch ? `${role} • ${batch}` : role,
    authorAvatar: normalizeOptionalText(record?.avatar_url) ?? '',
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

function parseTimestamp(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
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
    year:
      date.getFullYear() === new Date(nowMs).getFullYear()
        ? undefined
        : 'numeric',
  });
}

function buildAnswerModels(
  questionId: string,
  acceptedAnswerId: string | null,
  answerRows: LearningAnswerRow[],
  votedAnswerIds: ReadonlySet<string>,
  nowMs: number,
): LearningAnswer[] {
  const relevantRows = answerRows
    .filter((answer) => answer.question_id === questionId)
    .sort((a, b) => {
      const acceptedA = a.is_accepted === true || acceptedAnswerId === a.id;
      const acceptedB = b.is_accepted === true || acceptedAnswerId === b.id;
      if (acceptedA !== acceptedB) return acceptedA ? -1 : 1;
      return (
        parseTimestamp(a.created_at) - parseTimestamp(b.created_at) ||
        a.id.localeCompare(b.id)
      );
    });

  return relevantRows.map((answer) => {
    const author = formatAuthor(answer.author);
    return {
      id: answer.id,
      authorId: answer.author_id,
      author: author.author,
      authorRole: author.authorMeta,
      authorAvatar: author.authorAvatar,
      body: answer.body,
      code: answer.code_snippet ?? undefined,
      codeSnippet: answer.code_snippet ?? undefined,
      createdAt: formatTimeAgo(answer.created_at, nowMs),
      accepted:
        answer.is_accepted === true || acceptedAnswerId === answer.id,
      upvotes:
        typeof answer.upvotes_count === 'number' &&
        Number.isFinite(answer.upvotes_count)
          ? Math.max(0, answer.upvotes_count)
          : 0,
      upvotedByMe: votedAnswerIds.has(answer.id),
    };
  });
}

function buildQuestionModel(
  row: LearningQuestionRow,
  answerRows: LearningAnswerRow[],
  votedQuestionIds: ReadonlySet<string>,
  votedAnswerIds: ReadonlySet<string>,
  nowMs: number,
): LearningQuestion {
  const author = formatAuthor(row.author);
  const answers = buildAnswerModels(
    row.id,
    row.accepted_answer_id,
    answerRows,
    votedAnswerIds,
    nowMs,
  );
  const stackTag = normalizeOptionalText(row.stack_tag);
  const techStack = normalizeOptionalText(row.tech_stack);
  const stack = stackTag ?? techStack ?? null;
  const timeAgo = formatTimeAgo(row.created_at, nowMs);
  const answersCount =
    typeof row.answers_count === 'number' && Number.isFinite(row.answers_count)
      ? Math.max(0, row.answers_count)
      : answers.length;

  let lastActivityMs = parseTimestamp(row.created_at);
  for (const rowAnswer of answerRows) {
    if (rowAnswer.question_id !== row.id) continue;
    lastActivityMs = Math.max(lastActivityMs, parseTimestamp(rowAnswer.created_at));
  }

  const upvotedByMe = votedQuestionIds.has(row.id);
  return {
    id: row.id,
    authorId: row.author_id,
    title: row.title,
    excerpt: makeExcerpt(row.body),
    stack,
    techStack,
    stackTone: getStackTone(stack),
    topic: normalizeOptionalText(row.topic),
    difficulty: displayDifficulty(row.difficulty),
    author: author.author,
    authorMeta: author.authorMeta,
    authorAvatar: author.authorAvatar,
    createdAt: timeAgo,
    createdAtIso: row.created_at,
    lastActivityIso: new Date(lastActivityMs).toISOString(),
    timeAgo,
    body: row.body,
    codeSnippet: normalizeOptionalText(row.code_snippet) ?? undefined,
    solved: row.is_solved === true,
    upvotes:
      typeof row.upvotes_count === 'number' && Number.isFinite(row.upvotes_count)
        ? Math.max(0, row.upvotes_count)
        : 0,
    upvoted: upvotedByMe,
    upvotedByMe,
    answers,
    answersCount,
  };
}

function clampLimit(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_PAGE_SIZE;
  }
  return Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(value)));
}

function clampOffset(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.min(100_000, Math.max(0, Math.floor(value)));
}

function quoteFilterValue(value: string): string {
  if (/[,\"()]/.test(value)) {
    return `"${value.replace(/\\/g, '\\\\').replace(/\"/g, '\\\"')}"`;
  }
  return value;
}

async function fetchSavedQuestionIds(
  client: SupabaseClient,
  actor: LearningActor | null,
): Promise<string[]> {
  if (!actor) return [];
  const { data, error } = await client
    .from('saved_questions')
    .select('question_id')
    .eq('user_id', actor.userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(
      `Unable to load saved questions: ${describeDbError(
        error,
        'Unknown database error',
      )}`,
    );
  }

  const savedIds: string[] = [];
  const seen = new Set<string>();
  for (const row of (data ?? []) as Array<{ question_id?: unknown }>) {
    if (typeof row.question_id === 'string' && !seen.has(row.question_id)) {
      seen.add(row.question_id);
      savedIds.push(row.question_id);
    }
  }
  return savedIds;
}

async function fetchStats(client: SupabaseClient): Promise<{
  stats: LearningHubStats;
  categoryCounts: LearningHubCategoryCount[];
}> {
  const countQuestions = () =>
    client.from('questions').select('id', { count: 'exact', head: true });

  const [
    totalQuestionsResult,
    solvedQuestionsResult,
    openQuestionsResult,
    totalAnswersResult,
    ...categoryResults
  ] = await Promise.all([
    countQuestions(),
    countQuestions().eq('is_solved', true),
    countQuestions().eq('is_solved', false),
    client.from('answers').select('id', { count: 'exact', head: true }),
    ...QUESTION_CATEGORIES.map((category) =>
      countQuestions().in('stack_tag', category.stacks),
    ),
  ]);

  for (const result of [
    totalQuestionsResult,
    solvedQuestionsResult,
    openQuestionsResult,
    totalAnswersResult,
    ...categoryResults,
  ]) {
    if (result.error) {
      throw new Error(
        `Unable to load Learning Hub statistics: ${describeDbError(
          result.error,
          'Unknown database error',
        )}`,
      );
    }
  }

  return {
    stats: {
      totalQuestions: totalQuestionsResult.count ?? 0,
      totalAnswers: totalAnswersResult.count ?? 0,
      solvedQuestions: solvedQuestionsResult.count ?? 0,
      openQuestions: openQuestionsResult.count ?? 0,
    },
    categoryCounts: QUESTION_CATEGORIES.map((category, index) => ({
      id: category.id,
      count: categoryResults[index]?.count ?? 0,
    })),
  };
}

async function fetchFeedQuestions(
  client: SupabaseClient,
  query: LearningHubSnapshotQuery,
  savedQuestionIds: string[],
  pageSize: number,
  offset: number,
  nowMs: number,
): Promise<{ rows: LearningQuestionRow[]; count: number }> {
  const tab = query.tab ?? 'all';
  if (tab === 'saved' && savedQuestionIds.length === 0) {
    return { rows: [], count: 0 };
  }

  let builder = client
    .from('questions')
    .select(QUESTION_SELECT, { count: 'exact' });

  const searchTerm = normalizeText(query.search)
    .replace(/[,\"()%\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (searchTerm) {
    const pattern = `%${searchTerm}%`;
    builder = builder.or(
      [
        `title.ilike.${pattern}`,
        `body.ilike.${pattern}`,
        `stack_tag.ilike.${pattern}`,
        `tech_stack.ilike.${pattern}`,
        `topic.ilike.${pattern}`,
      ].join(','),
    );
  }

  const stacks = Array.from(
    new Set((query.stacks ?? []).map((stack) => stack.trim()).filter(Boolean)),
  );
  if (stacks.length > 0) {
    const clauses = stacks.flatMap((stack) => [
      `stack_tag.eq.${quoteFilterValue(stack)}`,
      `tech_stack.ilike.${quoteFilterValue(`%${stack}%`)}`,
    ]);
    builder = builder.or(clauses.join(','));
  }

  const category = QUESTION_CATEGORIES.find(
    (entry) => entry.id === query.category,
  );
  if (category) {
    builder = builder.in('stack_tag', category.stacks);
  }

  if (query.topic && query.topic !== 'all') {
    builder = builder.eq('topic', query.topic);
  }

  if (query.difficulty && query.difficulty !== 'all') {
    builder = builder.eq('difficulty', query.difficulty);
  }

  if (query.status === 'solved') {
    builder = builder.eq('is_solved', true);
  } else if (query.status === 'open') {
    builder = builder.eq('is_solved', false);
  }

  if (tab === 'saved') {
    builder = builder.in('id', savedQuestionIds);
  }

  if (tab === 'popular') {
    builder = builder
      .order('upvotes_count', { ascending: false })
      .order('answers_count', { ascending: false })
      .order('created_at', { ascending: false });
  } else if (tab === 'trending') {
    builder = builder
      .gte('created_at', new Date(nowMs - TRENDING_WINDOW_MS).toISOString())
      .order('upvotes_count', { ascending: false })
      .order('answers_count', { ascending: false })
      .order('created_at', { ascending: false });
  } else {
    builder = builder.order('created_at', { ascending: false });
  }

  const { data, error, count } = await builder
    .order('id', { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (error) {
    throw new Error(
      `Unable to load Learning Hub questions: ${describeDbError(
        error,
        'Unknown database error',
      )}`,
    );
  }

  return {
    rows: (data ?? []) as unknown as LearningQuestionRow[],
    count: count ?? 0,
  };
}

async function fetchFocusQuestionRow(
  client: SupabaseClient,
  focusId: string,
): Promise<LearningQuestionRow | null> {
  if (!isValidUuid(focusId)) return null;
  const { data, error } = await client
    .from('questions')
    .select(QUESTION_SELECT)
    .eq('id', focusId)
    .maybeSingle();

  if (error && error.code !== 'PGRST116') {
    throw new Error(
      `Unable to load the selected question: ${describeDbError(
        error,
        'Unknown database error',
      )}`,
    );
  }
  return (data as unknown as LearningQuestionRow | null) ?? null;
}

async function fetchPopularThisWeekRows(
  client: SupabaseClient,
  nowMs: number,
): Promise<LearningQuestionRow[]> {
  const { data, error } = await client
    .from('questions')
    .select(QUESTION_SELECT)
    .gte('created_at', new Date(nowMs - POPULAR_WEEK_MS).toISOString())
    .order('upvotes_count', { ascending: false })
    .order('answers_count', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(POPULAR_WEEK_LIMIT);

  if (error) {
    throw new Error(
      `Unable to load popular questions: ${describeDbError(
        error,
        'Unknown database error',
      )}`,
    );
  }
  return (data ?? []) as unknown as LearningQuestionRow[];
}

async function fetchAnswers(
  client: SupabaseClient,
  questionIds: string[],
): Promise<LearningAnswerRow[]> {
  if (questionIds.length === 0) return [];
  const { data, error } = await client
    .from('answers')
    .select(ANSWER_SELECT)
    .in('question_id', questionIds)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true });

  if (error) {
    throw new Error(
      `Unable to load Learning Hub answers: ${describeDbError(
        error,
        'Unknown database error',
      )}`,
    );
  }
  return (data ?? []) as unknown as LearningAnswerRow[];
}

async function fetchUserQuestionVotes(
  client: SupabaseClient,
  userId: string,
  questionIds: string[],
): Promise<Set<string>> {
  if (!userId || questionIds.length === 0) return new Set();
  const { data, error } = await client
    .from('question_votes')
    .select('question_id')
    .eq('user_id', userId)
    .in('question_id', questionIds);

  if (error) {
    throw new Error(
      `Unable to load your question votes: ${describeDbError(
        error,
        'Unknown database error',
      )}`,
    );
  }
  return new Set(
    ((data ?? []) as Array<{ question_id?: unknown }>)
      .map((row) => (typeof row.question_id === 'string' ? row.question_id : ''))
      .filter(Boolean),
  );
}

async function fetchUserAnswerVotes(
  client: SupabaseClient,
  userId: string,
  answerIds: string[],
): Promise<Set<string>> {
  if (!userId || answerIds.length === 0) return new Set();
  const { data, error } = await client
    .from('answer_votes')
    .select('answer_id')
    .eq('user_id', userId)
    .in('answer_id', answerIds);

  if (error) {
    throw new Error(
      `Unable to load your answer votes: ${describeDbError(
        error,
        'Unknown database error',
      )}`,
    );
  }
  return new Set(
    ((data ?? []) as Array<{ answer_id?: unknown }>)
      .map((row) => (typeof row.answer_id === 'string' ? row.answer_id : ''))
      .filter(Boolean),
  );
}

async function logActivity(
  client: SupabaseClient,
  actor: LearningActor,
  entry: { actionType: string; points: number; referenceId: string },
): Promise<void> {
  try {
    await client.from('activity_logs').insert({
      user_id: actor.userId,
      action_type: entry.actionType,
      points: entry.points,
      reference_id: entry.referenceId,
    });
  } catch {
    // Activity logging is best-effort and must never break the primary action.
  }
}

function logActivityNonBlocking(
  client: SupabaseClient,
  actor: LearningActor,
  entry: { actionType: string; points: number; referenceId: string },
): void {
  void logActivity(client, actor, entry);
}

export function createSupabaseLearningHubService(): LearningHubService {
  return {
    async getSnapshot(rawActor, query = {}) {
      const client = requireSupabaseClient();
      const actor = normalizeActor(rawActor);
      const currentUserId = actor?.userId ?? '';
      const nowMs = Date.now();
      const pageSize = clampLimit(query.pageSize ?? query.limit);
      const offset = clampOffset(query.offset);
      const focusId = normalizeText(query.focusQuestionId);

      const [savedQuestionIds, statsResult] = await Promise.all([
        fetchSavedQuestionIds(client, actor),
        fetchStats(client),
      ]);

      const [feedResult, focusRow, popularRows] = await Promise.all([
        fetchFeedQuestions(
          client,
          query,
          savedQuestionIds,
          pageSize,
          offset,
          nowMs,
        ),
        focusId
          ? fetchFocusQuestionRow(client, focusId)
          : Promise.resolve(null),
        fetchPopularThisWeekRows(client, nowMs),
      ]);

      const feedRows = feedResult.rows;
      const knownIds = new Set<string>();
      const allRows: LearningQuestionRow[] = [];
      for (const row of [...feedRows, ...popularRows, ...(focusRow ? [focusRow] : [])]) {
        if (knownIds.has(row.id)) continue;
        knownIds.add(row.id);
        allRows.push(row);
      }
      const allQuestionIds = Array.from(knownIds);

      const [answerRows, votedQuestionIds] = await Promise.all([
        fetchAnswers(client, allQuestionIds),
        fetchUserQuestionVotes(client, currentUserId, allQuestionIds),
      ]);
      const answerIds = Array.from(
        new Set(answerRows.map((row) => row.id)),
      );
      const votedAnswerIds = await fetchUserAnswerVotes(
        client,
        currentUserId,
        answerIds,
      );

      const modelById = new Map<string, LearningQuestion>();
      for (const row of allRows) {
        modelById.set(
          row.id,
          buildQuestionModel(
            row,
            answerRows,
            votedQuestionIds,
            votedAnswerIds,
            nowMs,
          ),
        );
      }

      const questions = feedRows
        .map((row) => modelById.get(row.id))
        .filter((question): question is LearningQuestion => Boolean(question));
      const popularThisWeek = popularRows
        .map((row) => modelById.get(row.id))
        .filter((question): question is LearningQuestion => Boolean(question));
      const focusedQuestion = focusId
        ? modelById.get(focusId) ?? null
        : null;

      return {
        questions,
        focusedQuestion,
        currentUserId,
        notice: null,
        savedQuestionIds,
        popularThisWeek,
        totalCount: feedResult.count,
        hasMore: offset + questions.length < feedResult.count,
        stats: statsResult.stats,
        categoryCounts: statsResult.categoryCounts,
      };
    },

    async refreshQuestionRows(questionIds, rawActor) {
      const client = requireSupabaseClient();
      const actor = normalizeActor(rawActor);
      const nowMs = Date.now();
      const ids = Array.from(
        new Set(
          questionIds
            .map((id) => normalizeText(id))
            .filter((id) => isValidUuid(id)),
        ),
      );
      if (ids.length === 0) return [];

      const { data, error } = await client
        .from('questions')
        .select(QUESTION_SELECT)
        .in('id', ids);
      if (error) {
        throw new Error(
          `Unable to refresh Learning Hub questions: ${describeDbError(
            error,
            'Unknown database error',
          )}`,
        );
      }
      const rows = (data ?? []) as unknown as LearningQuestionRow[];
      if (rows.length === 0) return [];
      const rowIds = rows.map((row) => row.id);
      const currentUserId = actor?.userId ?? '';
      const [answerRows, votedQuestionIds] = await Promise.all([
        fetchAnswers(client, rowIds),
        fetchUserQuestionVotes(client, currentUserId, rowIds),
      ]);
      const votedAnswerIds = await fetchUserAnswerVotes(
        client,
        currentUserId,
        Array.from(new Set(answerRows.map((answer) => answer.id))),
      );
      const byId = new Map(
        rows.map((row) => [
          row.id,
          buildQuestionModel(
            row,
            answerRows,
            votedQuestionIds,
            votedAnswerIds,
            nowMs,
          ),
        ]),
      );
      return ids
        .map((id) => byId.get(id))
        .filter((question): question is LearningQuestion => Boolean(question));
    },

    async createQuestion(input: CreateLearningQuestionInput, rawActor) {
      const resolved = resolveActor(rawActor, 'Sign in to post a question.');
      if (!resolved.ok) return resolved.failure;
      const { actor } = resolved;

      const title = (input.title ?? '').trim();
      const body = (input.body ?? '').trim();
      const difficulty = normalizeDifficultyInput(input.difficulty);
      const stack = normalizeText(input.techStack) || 'React';
      const topic = normalizeText(input.topic);
      const codeSnippet = (input.codeSnippet ?? '').trim();

      if (title.length < 5 || title.length > 220) {
        return mutationFailure(
          'validation-failed',
          'Question title must be between 5 and 220 characters.',
        );
      }
      if (body.length < 10 || body.length > 8000) {
        return mutationFailure(
          'validation-failed',
          'Question description must be between 10 and 8000 characters.',
        );
      }
      if (!difficulty) {
        return mutationFailure(
          'validation-failed',
          'Difficulty must be Beginner, Intermediate, or Advanced.',
        );
      }
      if (!VALID_TOPICS.has(topic)) {
        return mutationFailure(
          'validation-failed',
          'Please choose a valid topic.',
        );
      }

      const lockKey = `create-question:${actor.userId}`;
      if (inFlightLocks.has(lockKey)) {
        return mutationFailure(
          'unexpected-error',
          'Your question is already being posted. Please wait.',
        );
      }
      inFlightLocks.add(lockKey);

      try {
        const client = requireSupabaseClient();
        const { data, error } = await client
          .from('questions')
          .insert({
            author_id: actor.userId,
            title,
            body,
            code_snippet: codeSnippet,
            stack_tag: stack,
            tech_stack: stack,
            topic,
            difficulty,
          })
          .select('id')
          .single();

        if (error) {
          return mapDbError(error, 'Question could not be posted.', 'question');
        }
        const inserted = data as { id?: unknown } | null;
        if (!inserted || typeof inserted.id !== 'string') {
          return mutationFailure(
            'unexpected-error',
            'Question could not be posted. Please try again.',
          );
        }

        logActivityNonBlocking(client, actor, {
          actionType: 'question_created',
          points: 10,
          referenceId: inserted.id,
        });

        return { ok: true, data: { id: inserted.id } };
      } finally {
        inFlightLocks.delete(lockKey);
      }
    },

    async deleteQuestion(questionId: string, rawActor) {
      const resolved = resolveActor(rawActor, 'Sign in to delete a question.');
      if (!resolved.ok) return resolved.failure;
      const { actor } = resolved;
      const id = normalizeText(questionId);
      if (!id) {
        return mutationFailure(
          'validation-failed',
          'A question is required to delete it.',
        );
      }

      const lockKey = `delete-question:${actor.userId}:${id}`;
      if (inFlightLocks.has(lockKey)) {
        return mutationFailure(
          'unexpected-error',
          'This question is already being deleted.',
        );
      }
      inFlightLocks.add(lockKey);

      try {
        const client = requireSupabaseClient();
        const { data, error } = await client
          .from('questions')
          .delete()
          .eq('id', id)
          .select('id');

        if (error) {
          return mapDbError(error, 'Question could not be deleted.');
        }
        const deletedRows = (data ?? []) as Array<{ id?: unknown }>;
        if (deletedRows.length === 0) {
          return mutationFailure(
            'permission-denied',
            'You can only delete questions you created, or the question no longer exists.',
          );
        }
        return { ok: true, data: { id } };
      } finally {
        inFlightLocks.delete(lockKey);
      }
    },

    async createAnswer(input: CreateLearningAnswerInput, rawActor) {
      const resolved = resolveActor(rawActor, 'Sign in to post an answer.');
      if (!resolved.ok) return resolved.failure;
      const { actor } = resolved;

      const questionId = normalizeText(input.questionId);
      const body = (input.body ?? '').trim();
      const codeSnippet = (input.codeSnippet ?? '').trim();

      if (!questionId) {
        return mutationFailure(
          'validation-failed',
          'A question is required before posting an answer.',
        );
      }
      if (body.length < 5 || body.length > 8000) {
        return mutationFailure(
          'validation-failed',
          'Answer must be between 5 and 8000 characters.',
        );
      }

      const lockKey = `create-answer:${actor.userId}:${questionId}`;
      if (inFlightLocks.has(lockKey)) {
        return mutationFailure(
          'unexpected-error',
          'Your answer is already being posted. Please wait.',
        );
      }
      inFlightLocks.add(lockKey);

      try {
        const client = requireSupabaseClient();
        // answers_count is maintained by the database trigger on public.answers.
        const { data, error } = await client
          .from('answers')
          .insert({
            question_id: questionId,
            author_id: actor.userId,
            body,
            code_snippet: codeSnippet,
          })
          .select('id')
          .single();

        if (error) {
          return mapDbError(error, 'Answer could not be posted.', 'answer');
        }
        const inserted = data as { id?: unknown } | null;
        if (!inserted || typeof inserted.id !== 'string') {
          return mutationFailure(
            'unexpected-error',
            'Answer could not be posted. Please try again.',
          );
        }

        logActivityNonBlocking(client, actor, {
          actionType: 'answer_created',
          points: 15,
          referenceId: inserted.id,
        });

        return { ok: true, data: { id: inserted.id } };
      } finally {
        inFlightLocks.delete(lockKey);
      }
    },

    async toggleQuestionVote(questionId: string, rawActor) {
      const resolved = resolveActor(rawActor, 'Sign in to vote on a question.');
      if (!resolved.ok) return resolved.failure;
      const { actor } = resolved;
      const id = normalizeText(questionId);
      if (!id) {
        return mutationFailure(
          'validation-failed',
          'A question is required to vote.',
        );
      }

      const lockKey = `question-vote:${actor.userId}:${id}`;
      if (inFlightLocks.has(lockKey)) {
        return mutationFailure(
          'unexpected-error',
          'Vote is already being updated.',
        );
      }
      inFlightLocks.add(lockKey);

      try {
        const client = requireSupabaseClient();
        const existing = await client
          .from('question_votes')
          .select('question_id')
          .eq('user_id', actor.userId)
          .eq('question_id', id)
          .maybeSingle();
        if (existing.error) {
          return mapDbError(existing.error, 'Vote could not be updated.');
        }

        let upvoted: boolean;
        if (existing.data) {
          const { error } = await client
            .from('question_votes')
            .delete()
            .eq('user_id', actor.userId)
            .eq('question_id', id);
          if (error) {
            return mapDbError(error, 'Vote could not be updated.');
          }
          upvoted = false;
        } else {
          const { error } = await client
            .from('question_votes')
            .insert({ user_id: actor.userId, question_id: id });
          if (error) {
            if (isUniqueViolation(error)) {
              upvoted = true;
            } else {
              return mapDbError(error, 'Vote could not be updated.');
            }
          } else {
            upvoted = true;
          }
        }

        // questions.upvotes_count is maintained by the database trigger.
        return { ok: true, data: { upvoted } };
      } finally {
        inFlightLocks.delete(lockKey);
      }
    },

    async toggleAnswerVote(answerId: string, rawActor) {
      const resolved = resolveActor(rawActor, 'Sign in to vote on an answer.');
      if (!resolved.ok) return resolved.failure;
      const { actor } = resolved;
      const id = normalizeText(answerId);
      if (!id) {
        return mutationFailure(
          'validation-failed',
          'An answer is required to vote.',
        );
      }

      const lockKey = `answer-vote:${actor.userId}:${id}`;
      if (inFlightLocks.has(lockKey)) {
        return mutationFailure(
          'unexpected-error',
          'Vote is already being updated.',
        );
      }
      inFlightLocks.add(lockKey);

      try {
        const client = requireSupabaseClient();
        const existing = await client
          .from('answer_votes')
          .select('answer_id')
          .eq('user_id', actor.userId)
          .eq('answer_id', id)
          .maybeSingle();
        if (existing.error) {
          return mapDbError(existing.error, 'Vote could not be updated.');
        }

        let upvoted: boolean;
        if (existing.data) {
          const { error } = await client
            .from('answer_votes')
            .delete()
            .eq('user_id', actor.userId)
            .eq('answer_id', id);
          if (error) {
            return mapDbError(error, 'Vote could not be updated.');
          }
          upvoted = false;
        } else {
          const { error } = await client
            .from('answer_votes')
            .insert({ user_id: actor.userId, answer_id: id });
          if (error) {
            if (isUniqueViolation(error)) {
              upvoted = true;
            } else {
              return mapDbError(error, 'Vote could not be updated.');
            }
          } else {
            upvoted = true;
          }
        }

        // answers.upvotes_count is maintained by the database trigger.
        return { ok: true, data: { upvoted } };
      } finally {
        inFlightLocks.delete(lockKey);
      }
    },

    async toggleQuestionSaved(questionId: string, rawActor) {
      const resolved = resolveActor(rawActor, 'Sign in to save questions.');
      if (!resolved.ok) return resolved.failure;
      const { actor } = resolved;
      const id = normalizeText(questionId);
      if (!id) {
        return mutationFailure(
          'validation-failed',
          'A question is required to save it for later.',
        );
      }

      const lockKey = `saved-question:${actor.userId}:${id}`;
      if (inFlightLocks.has(lockKey)) {
        return mutationFailure(
          'unexpected-error',
          'Saved questions are already being updated.',
        );
      }
      inFlightLocks.add(lockKey);

      try {
        const client = requireSupabaseClient();
        const existing = await client
          .from('saved_questions')
          .select('question_id')
          .eq('user_id', actor.userId)
          .eq('question_id', id)
          .maybeSingle();
        if (existing.error) {
          return mapDbError(
            existing.error,
            'Saved questions could not be updated.',
          );
        }

        let saved: boolean;
        if (existing.data) {
          const { error } = await client
            .from('saved_questions')
            .delete()
            .eq('user_id', actor.userId)
            .eq('question_id', id);
          if (error) {
            return mapDbError(
              error,
              'Saved questions could not be updated.',
            );
          }
          saved = false;
        } else {
          const { error } = await client
            .from('saved_questions')
            .insert({ user_id: actor.userId, question_id: id });
          if (error) {
            if (isUniqueViolation(error)) {
              saved = true;
            } else {
              return mapDbError(
                error,
                'Saved questions could not be updated.',
              );
            }
          } else {
            saved = true;
          }
        }

        return { ok: true, data: { saved } };
      } finally {
        inFlightLocks.delete(lockKey);
      }
    },

    async setAnswerAccepted(
      input: SetLearningAnswerAcceptedInput,
      rawActor,
    ) {
      const resolved = resolveActor(
        rawActor,
        'Sign in to update answer acceptance.',
      );
      if (!resolved.ok) return resolved.failure;
      const { actor } = resolved;

      const questionId = normalizeText(input.questionId);
      const answerId = normalizeText(input.answerId);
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

      const lockKey = `accept-answer:${actor.userId}:${questionId}`;
      if (inFlightLocks.has(lockKey)) {
        return mutationFailure(
          'unexpected-error',
          'Answer acceptance is already being updated.',
        );
      }
      inFlightLocks.add(lockKey);

      try {
        const client = requireSupabaseClient();
        const { data, error } = await client.rpc('accept_learning_answer', {
          p_question_id: questionId,
          p_answer_id: input.accepted ? answerId : null,
        });

        if (error) {
          return mapDbError(
            error,
            'Answer acceptance could not be updated.',
          );
        }

        let payload: Record<string, unknown> | null = null;
        if (typeof data === 'string') {
          try {
            const parsed: unknown = JSON.parse(data);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              payload = parsed as Record<string, unknown>;
            }
          } catch {
            payload = null;
          }
        } else if (Array.isArray(data)) {
          const first: unknown = data[0];
          if (first && typeof first === 'object') {
            payload = first as Record<string, unknown>;
          }
        } else if (data && typeof data === 'object') {
          payload = data as Record<string, unknown>;
        }

        if (!payload) {
          return mutationFailure(
            'unexpected-error',
            'Answer acceptance could not be confirmed. Please refresh and try again.',
          );
        }

        const acceptedAnswerId =
          typeof payload.accepted_answer_id === 'string'
            ? payload.accepted_answer_id
            : null;
        const isSolved = payload.is_solved === true;
        const accepted = isSolved && acceptedAnswerId === answerId;

        if (accepted) {
          logActivityNonBlocking(client, actor, {
            actionType: 'answer_accepted',
            points: 20,
            referenceId: answerId,
          });
        }

        return { ok: true, data: { accepted } };
      } finally {
        inFlightLocks.delete(lockKey);
      }
    },
  };
}

export const supabaseLearningHubService: LearningHubService =
  createSupabaseLearningHubService();
