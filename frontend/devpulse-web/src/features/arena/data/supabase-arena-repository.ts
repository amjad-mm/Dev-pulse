import type { SupabaseClient } from '@supabase/supabase-js';
import { friendlySupabaseError } from '@/features/auth/lib/auth-errors';
import { requireSupabaseClient } from '@/shared/lib/supabase';
import type {
  ArenaCategory,
  ArenaChallengeDefinition,
  ArenaLeaderboardRow,
  ArenaRepository,
  ArenaSnapshot,
  ArenaSubmission,
  ArenaViewer,
  ChallengeSubmissionInput,
  ReasoningSubmissionInput,
  RewardActionType,
  RewardReceipt,
  SubmissionOutcome,
  TypingAttempt,
  TypingAttemptInput,
  TypingAttemptOutcome,
  TypingModeId,
  TypingRewardEvidence,
} from '../types/arena';
import { isRewardActionType, typingReceiptKey, XP_RULES } from './xp-rules';
import { evaluateCodingChallenge, type CheckLine } from '../lib/challenge-checks';
import { buildAchievements } from '../lib/achievements';
import {
  getReasoningContextTerms,
  REASONING_MIN_WORDS,
  validateExplanation,
} from '../lib/explanation-validation';
import { evaluateTypingTiming } from '../lib/anti-abuse';
import { getTypingMode, TYPING_MODES } from '../lib/typing-modes';
import { isValidIstDate, toIstDate } from '../lib/date';

const LOAD_FALLBACK = 'Arena data could not be loaded. Please try again.';
const SAVE_FALLBACK = 'Arena data could not be saved. Please try again.';
const SIGN_IN_REQUIRED = 'Please sign in to use the Arena.';

export const CHALLENGE_COLUMNS =
  'id,slug,title,category,difficulty,duration_mins,xp_reward,prompt,starter_code,expected_keywords,is_active,options,metadata,created_at';
export const LEGACY_CHALLENGE_COLUMNS =
  'id,title,category,difficulty,duration_mins,xp_reward,prompt,starter_code,expected_keywords,is_active,options,metadata,created_at';
const PROFILE_COLUMNS =
  'id,full_name,batch_code,domain,avatar_url,total_xp,current_streak,last_active_date';
const SUBMISSION_COLUMNS =
  'id,challenge_id,code,status,xp_awarded,attempts,created_at,updated_at';
const TYPING_COLUMNS =
  'id,user_id,language,wpm,accuracy,mode,duration_seconds,word_count,created_at';
const ACTIVITY_COLUMNS = 'id,action_type,points,reference_id,created_at';
const LEADERBOARD_COLUMNS =
  'id,full_name,avatar_url,batch_code,domain,total_xp,current_streak,solved_count,rank';
const LEGACY_LEADERBOARD_COLUMNS =
  'id,full_name,avatar_url,batch_code,domain,total_xp,current_streak,rank';

type Dict = Record<string, unknown>;

export interface ChallengeRow {
  id: string;
  slug?: string | null;
  title: string;
  category: string;
  difficulty: string;
  duration_mins: number;
  xp_reward: number;
  prompt: string;
  starter_code: string | null;
  expected_keywords: string[] | null;
  options: unknown;
  metadata: unknown;
  is_active: boolean;
  created_at: string;
}

interface ProfileRow {
  id: string;
  full_name: string | null;
  batch_code: string | null;
  domain: string | null;
  avatar_url: string | null;
  total_xp: number | null;
  current_streak: number | null;
  last_active_date: string | null;
}

interface SubmissionRow {
  id: string;
  challenge_id: string;
  code: string | null;
  status: string;
  xp_awarded: number | null;
  attempts: number | null;
  created_at: string;
  updated_at: string | null;
}

interface TypingRow {
  id: string;
  user_id: string;
  language: string | null;
  wpm: number | null;
  accuracy: number | null;
  mode: string | null;
  duration_seconds: number | null;
  word_count: number | null;
  created_at: string;
}

interface ActivityRow {
  id: string;
  action_type: string;
  points: number | null;
  reference_id: string;
  created_at: string;
}

interface LeaderboardViewRow {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  batch_code: string | null;
  domain: string | null;
  total_xp: number | null;
  current_streak: number | null;
  solved_count?: number | null;
  challenges_solved?: number | null;
  rank: number | null;
}

function isRecord(value: unknown): value is Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorMessageOf(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  if (isRecord(error) && typeof error.message === 'string') return error.message;
  return '';
}

/**
 * Detects a PostgREST/Postgres error caused by querying a column that is not
 * present yet (for example before migration 0021 adds `slug`/`solved_count`).
 */
export function isMissingColumnError(error: unknown, column: string): boolean {
  const message = errorMessageOf(error).toLowerCase();
  if (!message) return false;
  const target = column.toLowerCase();
  return (
    message.includes(target) &&
    (message.includes('does not exist') ||
      message.includes('schema cache') ||
      message.includes('could not find') ||
      message.includes('unknown column') ||
      message.includes('no such column'))
  );
}

/**
 * Runs a PostgREST query selecting optional new columns and retries with a
 * legacy column list when the deploy has not applied the matching migration yet.
 */
export async function withOptionalColumn<TResult extends { error: unknown }>(
  run: (columns: string) => PromiseLike<TResult>,
  fullColumns: string,
  fallbackColumns: string,
  optionalColumn: string,
): Promise<TResult> {
  const result = await run(fullColumns);
  if (result.error && isMissingColumnError(result.error, optionalColumn)) {
    return run(fallbackColumns);
  }
  return result;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === 'string');
}

function mapDbCategory(dbCategory: string): ArenaCategory | null {
  switch (dbCategory) {
    case 'Coding Challenges':
    case 'SQL Challenges':
    case 'SQL Blitz':
    case 'Debugging':
      return 'coding';
    case 'Logical Reasoning':
      return 'logic';
    default:
      return null;
  }
}

function actionTypeForCategory(dbCategory: string): RewardActionType {
  switch (dbCategory) {
    case 'SQL Blitz':
      return 'sql_blitz_solved';
    case 'Debugging':
      return 'debugging_solved';
    case 'Logical Reasoning':
      return 'reasoning_solved';
    default:
      return 'challenge_solved';
  }
}

function languageForCategory(dbCategory: string): string {
  switch (dbCategory) {
    case 'SQL Challenges':
    case 'SQL Blitz':
      return 'sql';
    case 'Logical Reasoning':
      return 'text';
    default:
      return 'javascript';
  }
}

function mapDifficulty(value: string): 'Easy' | 'Medium' | 'Hard' {
  if (value === 'Easy' || value === 'Hard') return value;
  return 'Medium';
}

function mapOptionLabels(raw: unknown): Array<{ id: string; label: string }> | undefined {
  if (!Array.isArray(raw)) return undefined;
  const options: Array<{ id: string; label: string }> = [];
  for (const entry of raw) {
    const rawId =
      isRecord(entry) && typeof entry.id === 'string' ? entry.id.trim() : '';
    const label =
      typeof entry === 'string'
        ? entry.trim()
        : isRecord(entry) && typeof entry.label === 'string'
          ? entry.label.trim()
          : '';
    if (!label) continue;
    const index = options.length;
    const id =
      rawId ||
      (index < 26 ? String.fromCharCode(97 + index) : `o${index + 1}`);
    options.push({ id, label });
  }
  return options.length > 0 ? options : undefined;
}

export function mapChallengeRow(row: ChallengeRow): ArenaChallengeDefinition | null {
  const category = mapDbCategory(row.category);
  if (!category) return null;
  const metadata = isRecord(row.metadata) ? row.metadata : {};
  const hint =
    typeof metadata.hint === 'string' && metadata.hint.trim().length > 0
      ? metadata.hint.trim()
      : 'Break the problem into smaller steps and check every requirement before submitting.';
  const prompt = asString(row.prompt).trim();
  let description = prompt;
  let promptDetails = prompt;
  if (category === 'logic') {
    const splitIndex = prompt.indexOf('\n\n');
    if (splitIndex > 0) {
      description = prompt.slice(0, splitIndex).trim();
      promptDetails = prompt.slice(splitIndex + 2).trim() || description;
    }
  }
  const rawId = asString(row.id).trim();
  const slug =
    typeof row.slug === 'string' && row.slug.trim().length > 0
      ? row.slug.trim()
      : null;

  return {
    id: slug ?? rawId,
    ...(slug ? { slug } : {}),
    title: asString(row.title).trim() || 'Untitled challenge',
    category,
    difficulty: mapDifficulty(asString(row.difficulty)),
    // Coding Challenges pay the flat SQL `challenge_solved` reward (50 XP).
    xp:
      row.category === 'Coding Challenges'
        ? XP_RULES.challenge_solved
        : Math.max(0, Math.round(asNumber(row.xp_reward))),
    actionType: actionTypeForCategory(row.category),
    duration: `${Math.max(0, Math.round(asNumber(row.duration_mins, 15)))} mins`,
    language: languageForCategory(row.category),
    description,
    promptDetails,
    starterCode: asString(row.starter_code),
    hint,
    testCases: [],
    expectedKeywords: asStringArray(row.expected_keywords),
    metadata,
    options: mapOptionLabels(row.options),
    dataSource: 'supabase',
    sourceId: rawId,
  };
}

function toDbTypingMode(modeId: TypingModeId): string {
  return modeId.replace(/-/g, '_');
}

function fromDbTypingMode(mode: unknown): TypingModeId {
  if (typeof mode !== 'string') return 'time-60';
  const candidate = mode.replace(/_/g, '-');
  return TYPING_MODES.some((entry) => entry.id === candidate)
    ? (candidate as TypingModeId)
    : 'time-60';
}

function normalizeTypingModeId(modeId: TypingModeId): TypingModeId {
  return TYPING_MODES.some((entry) => entry.id === modeId) ? modeId : 'time-15';
}

function receiptKeyForLog(actionType: RewardActionType, referenceId: string): string {
  if (actionType === 'typing_sprint_completed') return typingReceiptKey(referenceId);
  if (actionType === 'battle_completed' || actionType === 'battle_won') {
    return `battle:${referenceId}:${actionType}`;
  }
  return `challenge:${referenceId}:${actionType}`;
}

function mapTypingRow(row: TypingRow): TypingAttempt {
  const modeId = fromDbTypingMode(row.mode);
  const definition = getTypingMode(modeId);
  const createdAt = new Date(asString(row.created_at, new Date().toISOString()));
  const completedAt = Number.isFinite(createdAt.getTime())
    ? createdAt.toISOString()
    : new Date().toISOString();
  const wpm = clampInt(asNumber(row.wpm), 0, 250);
  const accuracy = clampInt(asNumber(row.accuracy), 0, 100);
  const fallbackDuration = definition.targetType === 'time' ? definition.targetValue : 30;
  const durationSec = Math.max(
    1,
    Math.round(asNumber(row.duration_seconds, fallbackDuration) || fallbackDuration),
  );
  const typedChars = Math.max(0, Math.round((wpm * 5 * durationSec) / 60));
  const correctChars = Math.round((typedChars * accuracy) / 100);
  const wordCount = asNumber(row.word_count, 0);
  const targetValue =
    definition.targetType === 'words' && wordCount > 0 ? Math.round(wordCount) : definition.targetValue;

  return {
    id: row.id,
    istDate: toIstDate(createdAt),
    modeId,
    targetType: definition.targetType,
    targetValue,
    wpm,
    accuracy,
    correctChars,
    typedChars,
    durationSec,
    completedAt,
  };
}

function toError(error: unknown, fallback: string): Error {
  if (error instanceof Error && error.message === SIGN_IN_REQUIRED) return error;
  return new Error(friendlySupabaseError(error, fallback));
}

function parseRpcObject(data: unknown): Dict {
  if (Array.isArray(data)) {
    const first = data[0];
    return isRecord(first) ? first : {};
  }
  return isRecord(data) ? data : {};
}

function parseRpcNumber(data: unknown): number {
  if (Array.isArray(data)) return parseRpcNumber(data[0]);
  return Math.max(0, Math.round(asNumber(data, 0)));
}

/** Resolves a challenge row by canonical slug first, then raw UUID id. */
async function loadChallengeRowByIdentifier(
  supabase: SupabaseClient,
  identifier: string,
): Promise<{ data: ChallengeRow | null; error: unknown }> {
  const slugResult = await supabase
    .from('challenges')
    .select(CHALLENGE_COLUMNS)
    .eq('slug', identifier)
    .maybeSingle();
  if (!slugResult.error) {
    if (slugResult.data) {
      return { data: slugResult.data as unknown as ChallengeRow, error: null };
    }
  } else if (!isMissingColumnError(slugResult.error, 'slug')) {
    return { data: null, error: slugResult.error };
  }

  let idResult = await supabase
    .from('challenges')
    .select(CHALLENGE_COLUMNS)
    .eq('id', identifier)
    .maybeSingle();
  if (idResult.error && isMissingColumnError(idResult.error, 'slug')) {
    idResult = await supabase
      .from('challenges')
      .select(LEGACY_CHALLENGE_COLUMNS)
      .eq('id', identifier)
      .maybeSingle();
  }
  return {
    data: (idResult.data as unknown as ChallengeRow | null) ?? null,
    error: idResult.error,
  };
}

export class SupabaseArenaRepository implements ArenaRepository {
  /** Serializes mutations so concurrent callers cannot interleave attempts. */
  private tail: Promise<unknown> = Promise.resolve();

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.tail.then(() => task());
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async resolveUserId(supabase: SupabaseClient): Promise<string> {
    const { data, error } = await supabase.auth.getUser();
    if (error) {
      throw new Error(friendlySupabaseError(error, SIGN_IN_REQUIRED));
    }
    if (!data.user) throw new Error(SIGN_IN_REQUIRED);
    return data.user.id;
  }

  private async loadSnapshotFor(
    supabase: SupabaseClient,
    uid: string,
  ): Promise<ArenaSnapshot> {
    const [
      challengesResult,
      profileResult,
      submissionsResult,
      typingResult,
      activityResult,
      leaderboardResult,
    ] = await Promise.all([
      withOptionalColumn(
        (columns) =>
          supabase
            .from('challenges')
            .select(columns)
            .eq('is_active', true)
            .order('created_at', { ascending: true }),
        CHALLENGE_COLUMNS,
        LEGACY_CHALLENGE_COLUMNS,
        'slug',
      ),
      supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', uid).maybeSingle(),
      supabase
        .from('challenge_submissions')
        .select(SUBMISSION_COLUMNS)
        .eq('user_id', uid)
        .order('created_at', { ascending: true }),
      supabase
        .from('typing_sprint_scores')
        .select(TYPING_COLUMNS)
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('activity_logs')
        .select(ACTIVITY_COLUMNS)
        .eq('user_id', uid)
        .order('created_at', { ascending: true })
        .limit(1000),
      withOptionalColumn(
        (columns) =>
          supabase
            .from('leaderboard_view')
            .select(columns)
            .order('rank', { ascending: true })
            .limit(200),
        LEADERBOARD_COLUMNS,
        LEGACY_LEADERBOARD_COLUMNS,
        'solved_count',
      ),
    ]);

    const queryError =
      challengesResult.error ??
      profileResult.error ??
      submissionsResult.error ??
      typingResult.error ??
      activityResult.error ??
      leaderboardResult.error;
    if (queryError) {
      throw new Error(friendlySupabaseError(queryError, LOAD_FALLBACK));
    }

    const challengeRows = (challengesResult.data ?? []) as unknown as ChallengeRow[];
    const catalog = challengeRows
      .map(mapChallengeRow)
      .filter((challenge): challenge is ArenaChallengeDefinition => challenge !== null);
    const catalogById = new Map<string, ArenaChallengeDefinition>();
    const catalogByRawId = new Map<string, ArenaChallengeDefinition>();
    for (const challenge of catalog) {
      catalogById.set(challenge.id, challenge);
      const rawId =
        typeof challenge.sourceId === 'string' && challenge.sourceId.trim().length > 0
          ? challenge.sourceId.trim()
          : challenge.id;
      catalogByRawId.set(rawId, challenge);
    }

    const profile = (profileResult.data ?? null) as unknown as ProfileRow | null;
    const viewer: ArenaViewer = {
      name: asString(profile?.full_name) || 'DevPulse Member',
      batch: asString(profile?.batch_code),
      track: asString(profile?.domain),
      avatar: asString(profile?.avatar_url),
    };
    const totalXp = Math.max(0, Math.round(asNumber(profile?.total_xp)));

    const submissionRows = (submissionsResult.data ?? []) as unknown as SubmissionRow[];
    const submissions: ArenaSubmission[] = [];
    for (const row of submissionRows) {
      const rawChallengeId = asString(row.challenge_id);
      const challenge =
        catalogByRawId.get(rawChallengeId) ?? catalogById.get(rawChallengeId);
      if (!challenge) continue;
      const passed = row.status === 'passed';
      const submittedAt = asString(row.updated_at) || asString(row.created_at);
      submissions.push({
        id: row.id,
        challengeId: challenge.id,
        category: challenge.category,
        passed,
        submittedAt,
        mode: challenge.category === 'logic' ? 'reasoning' : 'static',
      });
    }
    const solvedChallengeIds = [
      ...new Set(
        submissions
          .filter((submission) => submission.passed)
          .map((submission) => submission.challengeId),
      ),
    ];

    const typingRows = (typingResult.data ?? []) as unknown as TypingRow[];
    const typingAttempts = typingRows
      .map(mapTypingRow)
      .sort((a, b) => a.completedAt.localeCompare(b.completedAt))
      .slice(-200);

    const activityRows = (activityResult.data ?? []) as unknown as ActivityRow[];
    const rewardReceipts: RewardReceipt[] = [];
    const receiptsByKey = new Map<string, RewardReceipt>();
    const typingEvidenceByDate = new Map<string, TypingRewardEvidence>();

    for (const row of activityRows) {
      if (!isRewardActionType(row.action_type)) continue;
      const referenceId = asString(row.reference_id).trim();
      const points = Math.round(asNumber(row.points));
      const awardedAt = asString(row.created_at);
      if (!referenceId || points <= 0 || !awardedAt) continue;
      const key = receiptKeyForLog(row.action_type, referenceId);
      if (receiptsByKey.has(key)) continue;
      const receipt: RewardReceipt = {
        key,
        actionType: row.action_type,
        referenceId,
        points,
        awardedAt,
      };
      receiptsByKey.set(key, receipt);
      rewardReceipts.push(receipt);

      if (
        row.action_type === 'typing_sprint_completed' &&
        isValidIstDate(referenceId)
      ) {
        const existing = typingEvidenceByDate.get(referenceId);
        if (!existing || awardedAt < existing.earnedAt) {
          const matchingAttempt = typingAttempts.find(
            (attempt) => attempt.istDate === referenceId,
          );
          typingEvidenceByDate.set(referenceId, {
            istDate: referenceId,
            receiptKey: typingReceiptKey(referenceId),
            earnedAt: awardedAt,
            mode: matchingAttempt?.modeId ?? 'time-60',
          });
        }
      }
    }

    const typingEvidence = [...typingEvidenceByDate.values()].sort((a, b) =>
      a.istDate.localeCompare(b.istDate),
    );
    const earnedXp = rewardReceipts.reduce((sum, receipt) => sum + receipt.points, 0);
    const today = toIstDate();

    const leaderboardRows = (leaderboardResult.data ?? []) as unknown as LeaderboardViewRow[];
    const leaderboard: ArenaLeaderboardRow[] = leaderboardRows.map((row, index) => {
      const solvedRaw = Number(row.solved_count ?? row.challenges_solved ?? 0);
      return {
        id: asString(row.id),
        rank: Math.max(1, Math.round(asNumber(row.rank, index + 1))),
        name: asString(row.full_name) || 'DevPulse Member',
        batch: asString(row.batch_code),
        track: asString(row.domain),
        avatar: asString(row.avatar_url),
        xp: Math.max(0, Math.round(asNumber(row.total_xp))),
        solved: Number.isFinite(solvedRaw) ? Math.max(0, Math.round(solvedRaw)) : 0,
        streakDays: Math.max(0, Math.round(asNumber(row.current_streak))),
        isMe: row.id === uid,
      };
    });

    return {
      viewer,
      baselineXp: 0,
      totalXp,
      earnedXp,
      solvedChallengeIds,
      submissions,
      typingAttempts,
      typingEvidence,
      rewardReceipts,
      achievements: buildAchievements(
        submissions,
        typingAttempts,
        typingEvidence,
        earnedXp,
        rewardReceipts,
      ),
      quarantineCount: 0,
      typingRewardToday: typingEvidence.some((evidence) => evidence.istDate === today),
      todayIstDate: today,
      persistenceWarning: null,
      catalog,
      leaderboard,
    };
  }

  async load(): Promise<ArenaSnapshot> {
    return this.enqueue(async () => {
      try {
        const supabase = requireSupabaseClient();
        const uid = await this.resolveUserId(supabase);
        return await this.loadSnapshotFor(supabase, uid);
      } catch (error) {
        throw toError(error, LOAD_FALLBACK);
      }
    });
  }

  async recordTypingAttempt(input: TypingAttemptInput): Promise<TypingAttemptOutcome> {
    return this.enqueue(async () => {
      try {
        const supabase = requireSupabaseClient();
        const uid = await this.resolveUserId(supabase);
        const now = new Date();
        const nowIso = now.toISOString();
        const istDate = toIstDate(now);
        const modeId = normalizeTypingModeId(input.modeId);
        const targetType = input.targetType === 'words' ? 'words' : 'time';
        const targetValue = Math.max(1, Math.round(asNumber(input.targetValue, 1)));
        const rawWpm = Math.round(asNumber(input.wpm));
        const dbWpm = clampInt(rawWpm, 1, 250);
        const accuracy = clampInt(asNumber(input.accuracy), 0, 100);
        const rawDurationSec = Math.max(1, Math.round(asNumber(input.durationSec, 1)));
        const dbDurationSec = clampInt(rawDurationSec, 5, 600);
        const wordCount =
          targetType === 'words' ? clampInt(targetValue, 1, 500) : null;
        const typedChars = Math.max(0, Math.round(asNumber(input.typedChars)));
        const correctChars = Math.max(0, Math.round(asNumber(input.correctChars)));

        const { data: existingLogs, error: logError } = await supabase
          .from('activity_logs')
          .select('id')
          .eq('user_id', uid)
          .eq('action_type', 'typing_sprint_completed')
          .eq('reference_id', istDate)
          .limit(1);
        if (logError) throw logError;
        const alreadyEarnedToday = (existingLogs ?? []).length > 0;

        const timing = evaluateTypingTiming({
          typedChars,
          correctChars,
          durationSec: rawDurationSec,
          interrupted: input.interrupted,
          clockAnomaly: input.clockAnomaly,
        });

        const { data: inserted, error: insertError } = await supabase
          .from('typing_sprint_scores')
          .insert({
            user_id: uid,
            language: 'English',
            mode: toDbTypingMode(modeId),
            wpm: dbWpm,
            accuracy,
            duration_seconds: dbDurationSec,
            word_count: wordCount,
          })
          .select('id')
          .single();
        if (insertError) throw insertError;

        let xpAwarded = 0;
        let warning: string | undefined;
        let flagged = false;

        if (timing.suspicious) {
          flagged = true;
          warning = timing.message ?? undefined;
        } else if (!alreadyEarnedToday) {
          const { data: rpcData, error: rpcError } = await supabase.rpc(
            'award_activity_xp',
            {
              p_action_type: 'typing_sprint_completed',
              p_reference_id: istDate,
            },
          );
          if (rpcError) throw rpcError;
          xpAwarded = parseRpcNumber(rpcData);
        }

        const attempt: TypingAttempt = {
          id: asString((inserted as Dict | null)?.id) || `typing-${now.getTime()}`,
          istDate,
          modeId,
          targetType,
          targetValue,
          wpm: dbWpm,
          accuracy,
          correctChars,
          typedChars,
          durationSec: rawDurationSec,
          completedAt: nowIso,
          ...(flagged ? { flagged: true } : {}),
        };

        const snapshot = await this.loadSnapshotFor(supabase, uid);
        return {
          attempt,
          xpAwarded,
          alreadyEarnedToday: alreadyEarnedToday || xpAwarded === 0,
          snapshot,
          ...(warning ? { warning } : {}),
        };
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }

  async submitChallenge(input: ChallengeSubmissionInput): Promise<SubmissionOutcome> {
    return this.enqueue(async () => {
      try {
        const supabase = requireSupabaseClient();
        const uid = await this.resolveUserId(supabase);
        const { data: challengeRow, error: challengeError } =
          await loadChallengeRowByIdentifier(supabase, input.challengeId);
        if (challengeError) throw challengeError;
        const challenge = challengeRow ? mapChallengeRow(challengeRow) : null;
        if (!challenge || challenge.category !== 'coding') {
          return {
            passed: false,
            xpAwarded: 0,
            alreadyClaimed: false,
            checks: [
              {
                label: 'Unknown coding challenge',
                passed: false,
                detail: 'This challenge is no longer available.',
              },
            ],
            snapshot: await this.loadSnapshotFor(supabase, uid),
          };
        }

        const dbChallengeId =
          asString(challenge.sourceId).trim() || challenge.id;
        const code = typeof input.code === 'string' ? input.code : '';
        const evaluation = evaluateCodingChallenge(challenge, code);

        const { data: existingData, error: existingError } = await supabase
          .from('challenge_submissions')
          .select('id,status,xp_awarded,attempts')
          .eq('challenge_id', dbChallengeId)
          .eq('user_id', uid)
          .limit(1);
        if (existingError) throw existingError;
        const existing = (existingData ?? [])[0] as Dict | undefined;
        const existingId = existing ? asString(existing.id) : '';
        const existingPassed = existing?.status === 'passed';
        const previousXp = Math.max(0, Math.round(asNumber(existing?.xp_awarded)));
        const nextStatus = existingPassed || evaluation.passed ? 'passed' : 'failed';
        const nowIso = new Date().toISOString();

        if (existing && existingId) {
          const attempts = Math.max(1, Math.round(asNumber(existing.attempts, 1))) + 1;
          const { error: updateError } = await supabase
            .from('challenge_submissions')
            .update({
              code,
              status: nextStatus,
              attempts,
              updated_at: nowIso,
            })
            .eq('id', existingId)
            .eq('user_id', uid);
          if (updateError) throw updateError;
        } else {
          const { error: insertError } = await supabase
            .from('challenge_submissions')
            .insert({
              challenge_id: dbChallengeId,
              user_id: uid,
              code,
              status: nextStatus,
              xp_awarded: 0,
              attempts: 1,
              updated_at: nowIso,
            });
          if (insertError) throw insertError;
        }

        let xpAwarded = 0;
        if (evaluation.passed) {
          const { data: rpcData, error: rpcError } = await supabase.rpc(
            'award_activity_xp',
            {
              p_action_type: challenge.actionType,
              p_reference_id: dbChallengeId,
            },
          );
          if (rpcError) throw rpcError;
          xpAwarded = parseRpcNumber(rpcData);
          if (xpAwarded > 0) {
            const nextXp = Math.max(previousXp, xpAwarded);
            const { error: xpError } = await supabase
              .from('challenge_submissions')
              .update({ xp_awarded: nextXp })
              .eq('challenge_id', dbChallengeId)
              .eq('user_id', uid);
            if (xpError) throw xpError;
          }
        }

        const alreadyClaimed = evaluation.passed && xpAwarded === 0;
        const snapshot = await this.loadSnapshotFor(supabase, uid);
        return {
          passed: evaluation.passed,
          xpAwarded,
          alreadyClaimed,
          checks: evaluation.checks,
          snapshot,
        };
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }

  async submitReasoningAnswer(
    input: ReasoningSubmissionInput,
  ): Promise<SubmissionOutcome> {
    return this.enqueue(async () => {
      try {
        const supabase = requireSupabaseClient();
        const uid = await this.resolveUserId(supabase);
        const { data: challengeRow, error: challengeError } =
          await loadChallengeRowByIdentifier(supabase, input.challengeId);
        if (challengeError) throw challengeError;
        const challenge = challengeRow ? mapChallengeRow(challengeRow) : null;
        if (!challenge || challenge.category !== 'logic') {
          return {
            passed: false,
            xpAwarded: 0,
            alreadyClaimed: false,
            checks: [
              {
                label: 'Unknown reasoning challenge',
                passed: false,
                detail: 'This puzzle is no longer available.',
              },
            ],
            snapshot: await this.loadSnapshotFor(supabase, uid),
          };
        }

        const explanation =
          typeof input.explanation === 'string' ? input.explanation : '';
        const validation = validateExplanation({
          explanation,
          contextTerms: getReasoningContextTerms(challenge),
        });
        const explanationChecks: CheckLine[] = [
          {
            label: `Explanation has at least ${REASONING_MIN_WORDS} words`,
            passed: validation.words >= REASONING_MIN_WORDS,
            detail: `${validation.words} word(s) provided.`,
          },
          {
            label: 'Explanation addresses the scenario',
            passed: validation.relevant,
            detail: validation.relevant
              ? undefined
              : 'Mention an idea from the puzzle so the explanation is relevant.',
          },
          {
            label: 'Explanation is more than a keyword list',
            passed: !validation.keywordOnly,
            detail: validation.keywordOnly
              ? 'Write a sentence or two in your own words instead of listing keywords.'
              : undefined,
          },
        ];
        const explanationPassed = explanationChecks.every((check) => check.passed);

        const optionId = typeof input.optionId === 'string' ? input.optionId : '';
        const option = (challenge.options ?? []).find((entry) => entry.id === optionId);
        if (!option) {
          return {
            passed: false,
            xpAwarded: 0,
            alreadyClaimed: false,
            checks: [
              {
                label: 'Correct answer selected',
                passed: false,
                detail: 'Choose one of the provided options.',
              },
              {
                label: 'Server answer verification',
                passed: false,
                detail:
                  challenge.options && challenge.options.length > 0
                    ? 'Choose an option before submitting.'
                    : 'This puzzle has no answer options configured.',
              },
              ...explanationChecks,
            ],
            snapshot: await this.loadSnapshotFor(supabase, uid),
          };
        }

        if (!explanationPassed) {
          return {
            passed: false,
            xpAwarded: 0,
            alreadyClaimed: false,
            checks: [
              ...explanationChecks,
              {
                label: 'Server answer verification',
                passed: false,
                detail: 'Fix the explanation checks before submitting your answer.',
              },
            ],
            snapshot: await this.loadSnapshotFor(supabase, uid),
          };
        }

        const dbChallengeId =
          asString(challenge.sourceId).trim() || challenge.id;
        const { data: rpcData, error: rpcError } = await supabase.rpc(
          'verify_reasoning_answer',
          {
            p_challenge_id: dbChallengeId,
            p_answer: option.label,
          },
        );
        if (rpcError) throw rpcError;

        const payload = parseRpcObject(rpcData);
        const correct = payload.correct === true;
        const serverExplanation = asString(payload.explanation);
        const xpAwarded = parseRpcNumber(payload.xp_awarded);
        const passed = correct && explanationPassed;
        const alreadyClaimed = passed && xpAwarded === 0;
        const noServerAnswer =
          !correct && /no server answer/i.test(serverExplanation);

        const checks: CheckLine[] = [
          {
            label: 'Correct answer selected',
            passed: correct,
            detail: correct
              ? serverExplanation || undefined
              : serverExplanation || 'Re-read the scenario and try again.',
          },
          ...explanationChecks,
        ];

        const snapshot = await this.loadSnapshotFor(supabase, uid);
        return {
          passed,
          xpAwarded,
          alreadyClaimed,
          checks,
          snapshot,
          ...(noServerAnswer ? { warning: serverExplanation } : {}),
        };
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }
}
