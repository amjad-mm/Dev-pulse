import type { SupabaseClient } from '@supabase/supabase-js';
import { friendlySupabaseError } from '@/features/auth/lib/auth-errors';
import { requireSupabaseClient } from '@/shared/lib/supabase';
import type {
  ArenaChallengeDefinition,
  CodingProblemDefinition,
} from '../types/arena';
import type {
  LiveBattleAnswerView,
  LiveBattleChallengeView,
  LiveBattleCompletionReason,
  LiveBattleConfig,
  LiveBattleCreateInput,
  LiveBattleCreateRoomInput,
  LiveBattleDifficulty,
  LiveBattleEntry,
  LiveBattleJoinInput,
  LiveBattleParticipant,
  LiveBattleQuestionCount,
  LiveBattleQuestionView,
  LiveBattleRepository,
  LiveBattleSnapshot,
  LiveBattleStatus,
  LiveBattleSubmitOutcome,
  LiveBattleSubmitResult,
} from '../types/live-battle';
import { evaluateCodingChallenge } from '../lib/challenge-checks';
import { CODING_CHALLENGE_CATALOG } from '../lib/coding/catalog';
import {
  clampBattleDuration,
  createAnswerEnvelope,
  isSixDigitRoomCode,
  normalizeRoomCode,
  parseBattleCodeColumn,
  readBattleConfig,
  serializeAnswerEnvelope,
  serializeBattleConfig,
  type StoredBattleAnswerEnvelope,
} from '../lib/live-battle/codec';
import {
  calculateBattleXp,
  computeAnswerStats,
  generateRoomCode,
  resolveBattleOutcome,
  selectBattleQuestions,
  type BattleOutcome,
} from '../lib/live-battle/engine';
import {
  findCuratedChallenge,
  normalizeBattleDifficulty,
  toLiveBattleChallengeView,
  toLiveBattleQuestionView,
  verifyBattleCode,
} from '../lib/live-battle/questions';
import {
  CHALLENGE_COLUMNS,
  LEGACY_CHALLENGE_COLUMNS,
  mapChallengeRow,
  withOptionalColumn,
  type ChallengeRow,
} from './supabase-arena-repository';

const LOAD_FALLBACK = 'Live Battle data could not be loaded. Please try again.';
const SAVE_FALLBACK = 'The battle could not be updated. Please try again.';
const SIGN_IN_REQUIRED = 'Please sign in to use Live Battle.';

const BATTLE_COLUMNS =
  'id,challenger_id,opponent_id,challenge_id,status,duration_mins,started_at,ends_at,challenger_code,opponent_code,challenger_submitted_at,opponent_submitted_at,winner_id,created_at,updated_at';
const PROFILE_COLUMNS = 'id,full_name,avatar_url,batch_code';

const OWN_ERROR_MESSAGES = [
  SIGN_IN_REQUIRED,
  'This battle is no longer available.',
  'This battle is not active.',
  'This battle has already finished.',
  'Only the challenged player can respond to this battle.',
  'This challenge has already been answered or cancelled.',
  'Only the challenger can cancel this challenge.',
  'Only pending challenges can be cancelled.',
  'Only pending or lobby battles can be cancelled.',
  'Only accepted battles can be started.',
  'This challenge is no longer available.',
  'Live Battle challenges must be coding challenges.',
  'Choose an opponent from the list.',
  'Enter the 6-digit room code.',
  'No open battle room matches that code.',
  'That battle room is no longer available.',
  'You cannot join your own battle room.',
  'No coding challenges are available for Live Battle yet.',
  'Rematch needs both players in the battle.',
  'Could not allocate a unique room code. Please try again.',
  'This battle is not accepting responses right now.',
];

type Dict = Record<string, unknown>;

interface BattleRow {
  id: string;
  challenger_id: string;
  opponent_id: string | null;
  challenge_id: string;
  status: string;
  duration_mins: number;
  started_at: string | null;
  ends_at: string | null;
  challenger_code: string | null;
  opponent_code: string | null;
  challenger_submitted_at: string | null;
  opponent_submitted_at: string | null;
  winner_id: string | null;
  created_at: string;
  updated_at: string | null;
}

interface ProfileRow {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  batch_code: string | null;
}

interface ResolvedBattleRow {
  config: LiveBattleConfig;
  questions: LiveBattleQuestionView[];
  legacyChallenge: ArenaChallengeDefinition | null;
}

interface AnalyzedBattleRow extends ResolvedBattleRow {
  status: LiveBattleStatus;
  challengerEnvelope: StoredBattleAnswerEnvelope;
  opponentEnvelope: StoredBattleAnswerEnvelope;
  forfeitedBy: string | null;
  outcome: BattleOutcome;
}

const VALID_STATUSES: LiveBattleStatus[] = [
  'pending',
  'accepted',
  'active',
  'completed',
  'declined',
  'cancelled',
];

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

function asIsoOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function mapStatus(value: unknown): LiveBattleStatus {
  return typeof value === 'string' && (VALID_STATUSES as string[]).includes(value)
    ? (value as LiveBattleStatus)
    : 'cancelled';
}

function normalizeTitle(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function mapParticipant(row: ProfileRow): LiveBattleParticipant {
  return {
    id: row.id,
    name: asString(row.full_name).trim() || 'DevPulse Member',
    avatar: asString(row.avatar_url),
    batch: asString(row.batch_code),
  };
}

function toError(error: unknown, fallback: string): Error {
  if (error instanceof Error && error.message) {
    if (OWN_ERROR_MESSAGES.includes(error.message)) return error;
    if (error.message.includes('fetch')) {
      return new Error(friendlySupabaseError(error, fallback));
    }
  }
  return new Error(friendlySupabaseError(error, fallback));
}

function indexChallengeCatalog(
  catalog: readonly ArenaChallengeDefinition[],
): Map<string, ArenaChallengeDefinition> {
  const byId = new Map<string, ArenaChallengeDefinition>();
  for (const challenge of catalog) {
    byId.set(challenge.id, challenge);
    const rawId = challenge.sourceId?.trim();
    if (rawId && !byId.has(rawId)) byId.set(rawId, challenge);
  }
  return byId;
}

function pickDbChallengeForCurated(
  curated: CodingProblemDefinition,
  dbCoding: readonly ArenaChallengeDefinition[],
): ArenaChallengeDefinition {
  const title = normalizeTitle(curated.title);
  const matched =
    dbCoding.find(
      (challenge) =>
        challenge.id === curated.id ||
        challenge.sourceId === curated.id ||
        curated.aliases?.includes(challenge.id) === true ||
        normalizeTitle(challenge.title) === title,
    ) ?? null;
  const fallback = matched ?? dbCoding[0];
  if (!fallback) {
    throw new Error('No coding challenges are available for Live Battle yet.');
  }
  return fallback;
}

interface PlannedQuestionSet {
  questionIds: string[];
  difficulty: LiveBattleDifficulty;
  questionCount: LiveBattleQuestionCount;
  mainDbChallenge: ArenaChallengeDefinition;
}

function planBattleQuestionSet(
  catalog: readonly ArenaChallengeDefinition[],
  options: {
    difficulty?: LiveBattleDifficulty;
    questionCount?: LiveBattleQuestionCount;
    seed: string;
    requestedChallengeId?: string;
  },
): PlannedQuestionSet {
  const dbCoding = catalog.filter((challenge) => challenge.category === 'coding');
  if (dbCoding.length === 0) {
    throw new Error('No coding challenges are available for Live Battle yet.');
  }
  const count: LiveBattleQuestionCount = options.questionCount === 2 ? 2 : 1;
  const plans: Array<{
    questionId: string;
    curated: CodingProblemDefinition | null;
    dbChallenge: ArenaChallengeDefinition;
  }> = [];

  let requestedDb: ArenaChallengeDefinition | null = null;
  let requestedCurated: CodingProblemDefinition | null = null;
  if (options.requestedChallengeId) {
    const requested = options.requestedChallengeId;
    requestedDb =
      dbCoding.find(
        (challenge) =>
          challenge.id === requested || challenge.sourceId === requested,
      ) ?? null;
    requestedCurated =
      CODING_CHALLENGE_CATALOG.find(
        (challenge) =>
          challenge.id === requested || challenge.aliases?.includes(requested) === true,
      ) ??
      (requestedDb ? findCuratedChallenge(requestedDb) : null);
    if (!requestedDb && !requestedCurated) {
      throw new Error('This challenge is no longer available.');
    }
  }

  let difficulty: LiveBattleDifficulty;
  if (options.difficulty) {
    difficulty = normalizeBattleDifficulty(options.difficulty);
  } else if (requestedCurated) {
    difficulty = requestedCurated.difficulty;
  } else if (requestedDb) {
    difficulty = normalizeBattleDifficulty(requestedDb.difficulty);
  } else {
    difficulty = 'Medium';
  }

  if (requestedCurated) {
    plans.push({
      questionId: requestedCurated.id,
      curated: requestedCurated,
      dbChallenge:
        requestedDb ?? pickDbChallengeForCurated(requestedCurated, dbCoding),
    });
  } else if (requestedDb) {
    plans.push({
      questionId: requestedDb.id,
      curated: null,
      dbChallenge: requestedDb,
    });
  }

  // Ask for two candidates so a requested challenge that overlaps the seeded
  // selection still leaves enough unique questions for a 2-question battle.
  const candidates = selectBattleQuestions(
    CODING_CHALLENGE_CATALOG,
    difficulty,
    2,
    options.seed,
  );
  for (const curated of candidates) {
    if (plans.length >= count) break;
    if (
      plans.some(
        (plan) =>
          plan.questionId === curated.id ||
          (plan.curated && plan.curated.id === curated.id),
      )
    ) {
      continue;
    }
    plans.push({
      questionId: curated.id,
      curated,
      dbChallenge: pickDbChallengeForCurated(curated, dbCoding),
    });
  }

  if (plans.length === 0) {
    const fallback = CODING_CHALLENGE_CATALOG[0];
    if (!fallback) {
      throw new Error('No coding challenges are available for Live Battle yet.');
    }
    plans.push({
      questionId: fallback.id,
      curated: fallback,
      dbChallenge: pickDbChallengeForCurated(fallback, dbCoding),
    });
  }

  const selected = plans.slice(0, count);
  return {
    questionIds: selected.map((plan) => plan.questionId),
    difficulty,
    questionCount: selected.length === 2 ? 2 : 1,
    mainDbChallenge: selected[0].dbChallenge,
  };
}

function buildQuestionViews(
  questionIds: readonly string[],
  challengeById: Map<string, ArenaChallengeDefinition>,
): LiveBattleQuestionView[] {
  const views: LiveBattleQuestionView[] = [];
  for (const id of questionIds) {
    const curated = CODING_CHALLENGE_CATALOG.find(
      (challenge) => challenge.id === id || challenge.aliases?.includes(id) === true,
    );
    if (curated) {
      views.push(toLiveBattleQuestionView(curated, views.length));
      continue;
    }
    const dbChallenge = challengeById.get(id);
    if (dbChallenge) {
      views.push(toLiveBattleQuestionView(dbChallenge, views.length));
    }
  }
  return views;
}

function resolveQuestionsForRow(
  row: BattleRow,
  challengeById: Map<string, ArenaChallengeDefinition>,
): ResolvedBattleRow | null {
  const dbChallenge = challengeById.get(row.challenge_id) ?? null;
  let config = readBattleConfig(row.challenger_code, row.opponent_code);

  if (!config) {
    const parsedChallenger = parseBattleCodeColumn(row.challenger_code);
    const status = mapStatus(row.status);
    const legacyRoomCode =
      parsedChallenger.kind === 'legacy-room-code' &&
      (status === 'pending' || status === 'accepted')
        ? parsedChallenger.code
        : '';
    const curated =
      (dbChallenge ? findCuratedChallenge(dbChallenge) : null) ??
      CODING_CHALLENGE_CATALOG.find(
        (challenge) =>
          challenge.id === row.challenge_id ||
          challenge.aliases?.includes(row.challenge_id) === true,
      ) ??
      null;
    const questionId = curated?.id ?? dbChallenge?.id ?? row.challenge_id;
    if (!questionId) return null;
    config = {
      roomCode: legacyRoomCode,
      difficulty: curated?.difficulty ?? normalizeBattleDifficulty(dbChallenge?.difficulty),
      questionCount: 1,
      questionIds: [questionId],
      durationMins: clampBattleDuration(row.duration_mins, 15),
    };
  }

  const wanted: LiveBattleQuestionCount = config.questionCount === 2 ? 2 : 1;
  let questions = buildQuestionViews(config.questionIds, challengeById).slice(0, wanted);
  if (questions.length === 0 && dbChallenge) {
    questions = [toLiveBattleQuestionView(dbChallenge, 0)];
  }
  if (questions.length === 0) return null;

  const questionCount: LiveBattleQuestionCount = questions.length >= 2 ? 2 : 1;
  const effectiveConfig: LiveBattleConfig = {
    ...config,
    questionCount,
    questionIds: questions.map((question) => question.coding.id),
  };
  return {
    config: effectiveConfig,
    questions,
    legacyChallenge: dbChallenge ?? findCuratedChallengeForId(row.challenge_id),
  };
}

function findCuratedChallengeForId(
  challengeId: string,
): CodingProblemDefinition | null {
  return (
    CODING_CHALLENGE_CATALOG.find(
      (challenge) =>
        challenge.id === challengeId || challenge.aliases?.includes(challengeId) === true,
    ) ?? null
  );
}

function readPlayerEnvelope(
  raw: unknown,
  config: LiveBattleConfig,
  legacyChallenge: ArenaChallengeDefinition | null,
  legacy: { submittedAt: string | null; allowRoomCodeAsCode: boolean },
): StoredBattleAnswerEnvelope {
  const parsed = parseBattleCodeColumn(raw);
  if (parsed.kind === 'answers') {
    const answers: LiveBattleAnswerView[] = [];
    for (let index = 0; index < config.questionCount; index += 1) {
      const existing = parsed.envelope.answers[index];
      answers.push(
        existing
          ? { ...existing, index }
          : { index, code: '', submittedAt: null, passed: false },
      );
    }
    return {
      ...parsed.envelope,
      config,
      answers,
    };
  }

  const envelope = createAnswerEnvelope(config);
  const legacyCode =
    parsed.kind === 'legacy-code'
      ? parsed.code
      : parsed.kind === 'legacy-room-code' && legacy.allowRoomCodeAsCode
        ? parsed.code
        : '';
  if (legacyCode.trim().length > 0) {
    const passed = legacyChallenge
      ? evaluateCodingChallenge(legacyChallenge, legacyCode).passed
      : false;
    envelope.answers[0] = {
      index: 0,
      code: legacyCode,
      submittedAt: legacy.submittedAt,
      passed,
    };
  }
  return envelope;
}

function analyzeBattleRow(
  row: BattleRow,
  challengeById: Map<string, ArenaChallengeDefinition>,
  nowMs: number,
): AnalyzedBattleRow | null {
  const resolved = resolveQuestionsForRow(row, challengeById);
  if (!resolved) return null;
  const { config, questions, legacyChallenge } = resolved;
  const status = mapStatus(row.status);
  const allowRoomCodeAsCode = status === 'active' || status === 'completed';
  const challengerEnvelope = readPlayerEnvelope(
    row.challenger_code,
    config,
    legacyChallenge,
    {
      submittedAt: asIsoOrNull(row.challenger_submitted_at),
      allowRoomCodeAsCode,
    },
  );
  const opponentEnvelope = readPlayerEnvelope(
    row.opponent_code,
    config,
    legacyChallenge,
    {
      submittedAt: asIsoOrNull(row.opponent_submitted_at),
      allowRoomCodeAsCode,
    },
  );
  const forfeitedBy = challengerEnvelope.forfeited
    ? row.challenger_id
    : opponentEnvelope.forfeited
      ? row.opponent_id
      : null;
  const outcome = resolveBattleOutcome({
    challengerId: row.challenger_id,
    opponentId: row.opponent_id,
    challengerAnswers: challengerEnvelope.answers,
    opponentAnswers: opponentEnvelope.answers,
    startedAt: row.started_at,
    endsAt: row.ends_at,
    nowMs,
    forfeitedBy,
  });
  return {
    config,
    questions,
    legacyChallenge,
    status,
    challengerEnvelope,
    opponentEnvelope,
    forfeitedBy,
    outcome,
  };
}

function latestSubmittedAt(answers: readonly LiveBattleAnswerView[]): string | null {
  let latest: string | null = null;
  for (const answer of answers) {
    if (answer.submittedAt && (!latest || answer.submittedAt > latest)) {
      latest = answer.submittedAt;
    }
  }
  return latest;
}

function latestCode(answers: readonly LiveBattleAnswerView[]): string {
  let code = '';
  for (const answer of answers) {
    if (answer.code.trim().length > 0) code = answer.code;
  }
  return code;
}

function extractRoomCode(row: BattleRow): string {
  const parsed = parseBattleCodeColumn(row.challenger_code);
  if (parsed.kind === 'config') return parsed.config.roomCode;
  if (parsed.kind === 'legacy-room-code') return parsed.code;
  const config = readBattleConfig(row.challenger_code, row.opponent_code);
  return config?.roomCode ?? '';
}

export class SupabaseLiveBattleRepository implements LiveBattleRepository {
  private tail: Promise<unknown> = Promise.resolve();
  private readonly resolveClient: () => SupabaseClient;

  /**
   * `resolveClient` defaults to the shared browser Supabase singleton; tests
   * can inject a scoped client to simulate two players sharing one database.
   */
  constructor(resolveClient: () => SupabaseClient = requireSupabaseClient) {
    this.resolveClient = resolveClient;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.tail.then(() => task());
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async resolveUser(
    supabase: SupabaseClient,
  ): Promise<{ id: string; fallbackName: string }> {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw new Error(friendlySupabaseError(error, SIGN_IN_REQUIRED));
    if (!data.user) throw new Error(SIGN_IN_REQUIRED);
    const email = typeof data.user.email === 'string' ? data.user.email : '';
    const fallbackName = email.split('@')[0]?.trim() || 'DevPulse Member';
    return { id: data.user.id, fallbackName };
  }

  private async loadChallengeCatalog(
    supabase: SupabaseClient,
  ): Promise<ArenaChallengeDefinition[]> {
    const { data, error } = await withOptionalColumn(
      (columns) =>
        supabase
          .from('challenges')
          .select(columns)
          .eq('is_active', true)
          .order('created_at', { ascending: true }),
      CHALLENGE_COLUMNS,
      LEGACY_CHALLENGE_COLUMNS,
      'slug',
    );
    if (error) throw error;
    return ((data ?? []) as unknown as ChallengeRow[])
      .map(mapChallengeRow)
      .filter((challenge): challenge is ArenaChallengeDefinition => challenge !== null);
  }

  private async listOpenBattleRows(
    supabase: SupabaseClient,
  ): Promise<BattleRow[]> {
    const { data, error } = await supabase
      .from('arena_battles')
      .select(BATTLE_COLUMNS)
      .eq('status', 'pending')
      .is('opponent_id', null)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return ((data ?? []) as unknown as BattleRow[]).map((row) => ({ ...row }));
  }

  private async fetchBattleRow(
    supabase: SupabaseClient,
    battleId: string,
  ): Promise<BattleRow | null> {
    const { data, error } = await supabase
      .from('arena_battles')
      .select(BATTLE_COLUMNS)
      .eq('id', battleId)
      .maybeSingle();
    if (error) throw error;
    return data ? ({ ...(data as unknown as BattleRow) } as BattleRow) : null;
  }

  private async loadSnapshotFor(
    supabase: SupabaseClient,
    uid: string,
    fallbackName: string,
  ): Promise<LiveBattleSnapshot> {
    const [profilesResult, challengesResult, battlesResult] = await Promise.all([
      supabase
        .from('profiles')
        .select(PROFILE_COLUMNS)
        .order('full_name', { ascending: true })
        .limit(300),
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
      supabase
        .from('arena_battles')
        .select(BATTLE_COLUMNS)
        .or(`challenger_id.eq.${uid},opponent_id.eq.${uid}`)
        .order('updated_at', { ascending: false })
        .limit(100),
    ]);

    const queryError =
      profilesResult.error ?? challengesResult.error ?? battlesResult.error;
    if (queryError) {
      throw new Error(friendlySupabaseError(queryError, LOAD_FALLBACK));
    }

    const profileRows = (profilesResult.data ?? []) as unknown as ProfileRow[];
    const participants = new Map<string, LiveBattleParticipant>();
    for (const row of profileRows) {
      participants.set(row.id, mapParticipant(row));
    }
    const viewer: LiveBattleParticipant =
      participants.get(uid) ?? {
        id: uid,
        name: fallbackName,
        avatar: '',
        batch: '',
      };
    const opponents = profileRows
      .filter((row) => row.id !== uid)
      .map(mapParticipant);

    const challengeRows = (challengesResult.data ?? []) as unknown as ChallengeRow[];
    const catalog = challengeRows
      .map(mapChallengeRow)
      .filter((challenge): challenge is ArenaChallengeDefinition => challenge !== null);
    const challengeById = indexChallengeCatalog(catalog);

    const battleRows = (
      (battlesResult.data ?? []) as unknown as BattleRow[]
    ).map((row) => ({ ...row }));
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    // Finalize active battles that have naturally completed or timed out.
    for (const row of battleRows) {
      if (row.status !== 'active') continue;
      const analysis = analyzeBattleRow(row, challengeById, nowMs);
      if (!analysis || !analysis.outcome.complete) continue;
      const { error: expireError } = await supabase
        .from('arena_battles')
        .update({
          status: 'completed',
          winner_id: analysis.outcome.winnerId,
          updated_at: nowIso,
        })
        .eq('id', row.id)
        .eq('status', 'active')
        .select('id');
      if (expireError) {
        throw new Error(friendlySupabaseError(expireError, LOAD_FALLBACK));
      }
      row.status = 'completed';
      row.winner_id = analysis.outcome.winnerId;
      row.updated_at = nowIso;
    }

    const battles: LiveBattleEntry[] = [];
    for (const row of battleRows) {
      const isChallenger = row.challenger_id === uid;
      const isOpponent = row.opponent_id === uid;
      if (!isChallenger && !isOpponent) continue;

      const analysis = analyzeBattleRow(row, challengeById, nowMs);
      if (!analysis) continue;
      const { config, questions, challengerEnvelope, opponentEnvelope, forfeitedBy } =
        analysis;
      const status = mapStatus(row.status);
      const myEnvelope = isChallenger ? challengerEnvelope : opponentEnvelope;
      const otherEnvelope = isChallenger ? opponentEnvelope : challengerEnvelope;
      const myAnswers = myEnvelope.answers;
      const opponentAnswers = otherEnvelope.answers;
      const myStats = computeAnswerStats(myAnswers, row.started_at);
      const otherStats = computeAnswerStats(opponentAnswers, row.started_at);

      const challenger =
        participants.get(row.challenger_id) ?? {
          id: row.challenger_id,
          name: 'DevPulse Member',
          avatar: '',
          batch: '',
        };
      const opponent = row.opponent_id
        ? participants.get(row.opponent_id) ?? {
            id: row.opponent_id,
            name: 'DevPulse Member',
            avatar: '',
            batch: '',
          }
        : null;

      const resolvedWinnerId =
        status === 'completed' ? row.winner_id ?? analysis.outcome.winnerId : null;
      const viewerWon = resolvedWinnerId === uid;

      let completionReason: LiveBattleCompletionReason | null = null;
      if (status === 'cancelled' || status === 'declined') {
        completionReason = 'cancelled';
      } else if (status === 'completed') {
        completionReason = forfeitedBy
          ? 'forfeit'
          : analysis.outcome.complete
            ? analysis.outcome.reason
            : resolvedWinnerId
              ? 'timeout'
              : 'draw';
      }

      const xpAwarded =
        status === 'completed'
          ? calculateBattleXp({
              viewerId: uid,
              winnerId: resolvedWinnerId,
              allSolved: myStats.allSolved,
              finishedBeforeTimeout: false,
              forfeitedBy,
            })
          : 0;

      const mySubmittedAt =
        latestSubmittedAt(myAnswers) ??
        (isChallenger
          ? asIsoOrNull(row.challenger_submitted_at)
          : asIsoOrNull(row.opponent_submitted_at));
      const opponentSubmitted =
        opponentAnswers.some(
          (answer) => answer.submittedAt !== null || answer.passed,
        ) ||
        Boolean(
          isChallenger ? row.opponent_submitted_at : row.challenger_submitted_at,
        );

      const primaryQuestion = questions[0];
      const challengeView: LiveBattleChallengeView = {
        id: primaryQuestion.id,
        title: primaryQuestion.title,
        category: primaryQuestion.category,
        difficulty: primaryQuestion.difficulty,
        prompt: primaryQuestion.prompt,
        starterCode: primaryQuestion.starterCode,
        durationMins: config.durationMins,
        xpReward: primaryQuestion.xpReward,
        ...(primaryQuestion.expectedKeywords
          ? { expectedKeywords: primaryQuestion.expectedKeywords }
          : {}),
        ...(primaryQuestion.topic ? { topic: primaryQuestion.topic } : {}),
      };

      battles.push({
        id: row.id,
        challengerId: row.challenger_id,
        opponentId: row.opponent_id,
        challengeId: row.challenge_id,
        status,
        durationMins: clampBattleDuration(row.duration_mins, config.durationMins),
        startedAt: row.started_at ?? null,
        endsAt: row.ends_at ?? null,
        winnerId: resolvedWinnerId,
        createdAt: asString(row.created_at),
        updatedAt: asString(row.updated_at) || asString(row.created_at),
        challenger,
        opponent,
        challenge: challengeView,
        isChallenger,
        isOpponent,
        myCode: latestCode(myAnswers),
        mySubmittedAt,
        opponentSubmitted,
        viewerWon,
        roomCode: config.roomCode,
        difficulty: config.difficulty,
        questionCount: config.questionCount,
        questions,
        myAnswers,
        opponentAnswers,
        mySolvedCount: myStats.solvedCount,
        opponentSolvedCount: otherStats.solvedCount,
        myFinishedAt:
          myStats.finishedAt ?? (myEnvelope.forfeited ? myEnvelope.finishedAt : null),
        opponentFinishedAt:
          otherStats.finishedAt ??
          (otherEnvelope.forfeited ? otherEnvelope.finishedAt : null),
        completionReason,
        xpAwarded,
        xpServerAwarded: 0,
        forfeitedBy,
        canRematch:
          (status === 'completed' || status === 'cancelled' || status === 'declined') &&
          Boolean(row.opponent_id),
      });
    }

    await this.reconcileBattleXp(supabase, uid, battles);

    return {
      viewer,
      opponents,
      challenges: catalog
        .filter((challenge) => challenge.category === 'coding')
        .map(toLiveBattleChallengeView),
      battles,
    };
  }

  /**
   * Persists battle XP through the existing `award_activity_xp` RPC.
   *
   * The deployed schema exposes fixed action rewards (`battle_won` = 75 XP,
   * `battle_completed` = 25 XP), and `calculateBattleXp` mirrors those same
   * amounts for the UI while the server ledger records the canonical battle
   * actions so dashboard and leaderboard totals update.
   */
  private async reconcileBattleXp(
    supabase: SupabaseClient,
    uid: string,
    battles: LiveBattleEntry[],
  ): Promise<void> {
    const candidates = battles.filter(
      (entry) => entry.status === 'completed' && entry.xpAwarded > 0,
    );
    if (candidates.length === 0) return;

    const logged = new Map<string, number>();
    try {
      const { data, error } = await supabase
        .from('activity_logs')
        .select('action_type,reference_id,points')
        .eq('user_id', uid)
        .in('action_type', ['battle_completed', 'battle_won'])
        .limit(500);
      if (!error) {
        for (const row of (data ?? []) as unknown as Array<{
          action_type?: unknown;
          reference_id?: unknown;
          points?: unknown;
        }>) {
          const key = `${asString(row.action_type)}:${asString(row.reference_id)}`;
          logged.set(key, Math.max(0, Math.round(asNumber(row.points, 0))));
        }
      }
    } catch {
      // Reconciliation is best-effort; never fail loading the battle list.
    }

    for (const entry of candidates) {
      const action = entry.winnerId === uid ? 'battle_won' : 'battle_completed';
      const key = `${action}:${entry.id}`;
      if (logged.has(key)) {
        entry.xpServerAwarded = logged.get(key) ?? 0;
        continue;
      }
      try {
        const { data, error } = await supabase.rpc('award_activity_xp', {
          p_action_type: action,
          p_reference_id: entry.id,
        });
        if (error) continue;
        const points = Math.max(0, Math.round(asNumber(data, 0)));
        entry.xpServerAwarded = points;
        logged.set(key, points);
      } catch {
        // Reward reconciliation is best-effort; loading battle history must not fail.
      }
    }
  }

  private async createBattleRecord(
    supabase: SupabaseClient,
    user: { id: string; fallbackName: string },
    options: {
      opponentId: string | null;
      durationMins: number;
      difficulty?: LiveBattleDifficulty;
      questionCount?: LiveBattleQuestionCount;
      challengeId?: string;
    },
  ): Promise<LiveBattleSnapshot> {
    const durationMins = clampBattleDuration(options.durationMins, 15);

    if (options.opponentId) {
      if (options.opponentId === user.id) {
        throw new Error('Choose an opponent from the list.');
      }
      const { data: opponentData, error: opponentError } = await supabase
        .from('profiles')
        .select('id')
        .eq('id', options.opponentId)
        .maybeSingle();
      if (opponentError) throw opponentError;
      if (!opponentData) throw new Error('Choose an opponent from the list.');
    }

    const catalog = await this.loadChallengeCatalog(supabase);
    const openCodes = options.opponentId
      ? []
      : (await this.listOpenBattleRows(supabase))
          .map(extractRoomCode)
          .filter((code) => isSixDigitRoomCode(code));
    const roomCode = generateRoomCode(openCodes);
    const plan = planBattleQuestionSet(catalog, {
      difficulty: options.difficulty,
      questionCount: options.questionCount ?? 1,
      seed: `${roomCode}:${options.difficulty ?? ''}`,
      requestedChallengeId: options.challengeId,
    });
    const config: LiveBattleConfig = {
      roomCode,
      difficulty: plan.difficulty,
      questionCount: plan.questionCount,
      questionIds: plan.questionIds,
      durationMins,
    };

    const { error: insertError } = await supabase.from('arena_battles').insert({
      challenger_id: user.id,
      opponent_id: options.opponentId,
      challenge_id: plan.mainDbChallenge.sourceId ?? plan.mainDbChallenge.id,
      status: 'pending',
      duration_mins: durationMins,
      challenger_code: serializeBattleConfig(config),
      updated_at: new Date().toISOString(),
    });
    if (insertError) throw insertError;

    return this.loadSnapshotFor(supabase, user.id, user.fallbackName);
  }

  async load(): Promise<LiveBattleSnapshot> {
    return this.enqueue(async () => {
      try {
        const supabase = this.resolveClient();
        const user = await this.resolveUser(supabase);
        return await this.loadSnapshotFor(supabase, user.id, user.fallbackName);
      } catch (error) {
        throw toError(error, LOAD_FALLBACK);
      }
    });
  }

  async createRoom(input: LiveBattleCreateRoomInput): Promise<LiveBattleSnapshot> {
    return this.enqueue(async () => {
      try {
        const supabase = this.resolveClient();
        const user = await this.resolveUser(supabase);
        return await this.createBattleRecord(supabase, user, {
          opponentId: null,
          durationMins: input.durationMins,
          difficulty: normalizeBattleDifficulty(input.difficulty),
          questionCount: input.questionCount === 2 ? 2 : 1,
        });
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }

  async joinRoom(input: LiveBattleJoinInput): Promise<LiveBattleSnapshot> {
    return this.enqueue(async () => {
      try {
        const supabase = this.resolveClient();
        const user = await this.resolveUser(supabase);
        const roomCode = normalizeRoomCode(input.roomCode);
        if (!isSixDigitRoomCode(roomCode)) {
          throw new Error('Enter the 6-digit room code.');
        }
        const openRows = await this.listOpenBattleRows(supabase);
        const row = openRows.find((entry) => extractRoomCode(entry) === roomCode);
        if (!row) {
          const snapshot = await this.loadSnapshotFor(
            supabase,
            user.id,
            user.fallbackName,
          );
          const existing = snapshot.battles.find(
            (entry) =>
              entry.roomCode === roomCode &&
              entry.status !== 'cancelled' &&
              entry.status !== 'declined' &&
              (entry.isChallenger || entry.isOpponent),
          );
          if (existing) return snapshot;
          throw new Error('No open battle room matches that code.');
        }
        if (row.challenger_id === user.id) {
          throw new Error('You cannot join your own battle room.');
        }
        const nowIso = new Date().toISOString();
        const { data: updatedRows, error: updateError } = await supabase
          .from('arena_battles')
          .update({
            opponent_id: user.id,
            status: 'accepted',
            updated_at: nowIso,
          })
          .eq('id', row.id)
          .eq('status', 'pending')
          .is('opponent_id', null)
          .select('id');
        if (updateError) throw updateError;
        if (((updatedRows ?? []) as unknown[]).length === 0) {
          throw new Error('That battle room is no longer available.');
        }
        return await this.loadSnapshotFor(supabase, user.id, user.fallbackName);
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }

  async createBattle(input: LiveBattleCreateInput): Promise<LiveBattleSnapshot> {
    return this.enqueue(async () => {
      try {
        const supabase = this.resolveClient();
        const user = await this.resolveUser(supabase);
        const opponentId = typeof input.opponentId === 'string' ? input.opponentId : '';
        if (!opponentId || opponentId === user.id) {
          throw new Error('Choose an opponent from the list.');
        }
        return await this.createBattleRecord(supabase, user, {
          opponentId,
          durationMins: input.durationMins,
          ...(input.difficulty ? { difficulty: input.difficulty } : {}),
          ...(input.questionCount ? { questionCount: input.questionCount } : {}),
          ...(input.challengeId ? { challengeId: input.challengeId } : {}),
        });
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }

  async respondBattle(
    battleId: string,
    accept: boolean,
  ): Promise<LiveBattleSnapshot> {
    return this.enqueue(async () => {
      try {
        const supabase = this.resolveClient();
        const user = await this.resolveUser(supabase);
        const { data: battleData, error: battleError } = await supabase
          .from('arena_battles')
          .select('id,challenger_id,opponent_id,status')
          .eq('id', battleId)
          .maybeSingle();
        if (battleError) throw battleError;
        const battle = battleData as Dict | null;
        if (!battle) throw new Error('This battle is no longer available.');
        if (asString(battle.opponent_id) !== user.id) {
          throw new Error('Only the challenged player can respond to this battle.');
        }
        if (asString(battle.status) !== 'pending') {
          throw new Error('This challenge has already been answered or cancelled.');
        }
        const { error: updateError } = await supabase
          .from('arena_battles')
          .update({
            status: accept ? 'accepted' : 'declined',
            updated_at: new Date().toISOString(),
          })
          .eq('id', battleId)
          .eq('status', 'pending');
        if (updateError) throw updateError;
        return await this.loadSnapshotFor(supabase, user.id, user.fallbackName);
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }

  async cancelBattle(battleId: string): Promise<LiveBattleSnapshot> {
    return this.enqueue(async () => {
      try {
        const supabase = this.resolveClient();
        const user = await this.resolveUser(supabase);
        const { data: battleData, error: battleError } = await supabase
          .from('arena_battles')
          .select('id,challenger_id,opponent_id,status')
          .eq('id', battleId)
          .maybeSingle();
        if (battleError) throw battleError;
        const battle = battleData as Dict | null;
        if (!battle) throw new Error('This battle is no longer available.');
        const status = asString(battle.status);
        const isChallenger = asString(battle.challenger_id) === user.id;
        const isParticipant =
          isChallenger || asString(battle.opponent_id) === user.id;
        if (!isParticipant) {
          throw new Error('This battle is no longer available.');
        }
        if (status === 'pending' && !isChallenger) {
          throw new Error('Only the challenger can cancel this challenge.');
        }
        if (status !== 'pending' && status !== 'accepted') {
          throw new Error('Only pending or lobby battles can be cancelled.');
        }
        const { error: updateError } = await supabase
          .from('arena_battles')
          .update({ status: 'cancelled', updated_at: new Date().toISOString() })
          .eq('id', battleId)
          .eq('status', status);
        if (updateError) throw updateError;
        return await this.loadSnapshotFor(supabase, user.id, user.fallbackName);
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }

  async startBattle(battleId: string): Promise<LiveBattleSnapshot> {
    return this.enqueue(async () => {
      try {
        const supabase = this.resolveClient();
        const user = await this.resolveUser(supabase);
        const row = await this.fetchBattleRow(supabase, battleId);
        if (!row) throw new Error('This battle is no longer available.');
        const isParticipant =
          row.challenger_id === user.id || row.opponent_id === user.id;
        if (!isParticipant) throw new Error('This battle is no longer available.');
        if (row.status === 'active') {
          return await this.loadSnapshotFor(supabase, user.id, user.fallbackName);
        }
        if (row.status === 'completed') {
          throw new Error('This battle has already finished.');
        }
        if (row.status !== 'accepted' || !row.opponent_id) {
          throw new Error('Only accepted battles can be started.');
        }
        const catalog = await this.loadChallengeCatalog(supabase);
        const challengeById = indexChallengeCatalog(catalog);
        const resolved = resolveQuestionsForRow(row, challengeById);
        if (!resolved) throw new Error('This challenge is no longer available.');

        const now = new Date();
        const durationMins = clampBattleDuration(
          row.duration_mins,
          resolved.config.durationMins,
        );
        const config = { ...resolved.config, durationMins };
        const endsAt = new Date(now.getTime() + durationMins * 60_000);
        const nowIso = now.toISOString();
        const { error: updateError } = await supabase
          .from('arena_battles')
          .update({
            status: 'active',
            started_at: nowIso,
            ends_at: endsAt.toISOString(),
            challenger_code: serializeAnswerEnvelope(createAnswerEnvelope(config)),
            opponent_code: serializeAnswerEnvelope(createAnswerEnvelope(config)),
            updated_at: nowIso,
          })
          .eq('id', battleId)
          .eq('status', 'accepted');
        if (updateError) throw updateError;
        return await this.loadSnapshotFor(supabase, user.id, user.fallbackName);
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }

  async forfeitBattle(battleId: string): Promise<LiveBattleSnapshot> {
    return this.enqueue(async () => {
      try {
        const supabase = this.resolveClient();
        const user = await this.resolveUser(supabase);
        const row = await this.fetchBattleRow(supabase, battleId);
        if (!row) throw new Error('This battle is no longer available.');
        const isChallenger = row.challenger_id === user.id;
        const isOpponent = row.opponent_id === user.id;
        if (!isChallenger && !isOpponent) {
          throw new Error('This battle is no longer available.');
        }
        if (row.status === 'completed') {
          return await this.loadSnapshotFor(supabase, user.id, user.fallbackName);
        }
        if (row.status !== 'active' || !row.opponent_id) {
          throw new Error('This battle is not active.');
        }
        const catalog = await this.loadChallengeCatalog(supabase);
        const challengeById = indexChallengeCatalog(catalog);
        const resolved = resolveQuestionsForRow(row, challengeById);
        if (!resolved) throw new Error('This challenge is no longer available.');
        const { config, legacyChallenge } = resolved;
        const challengerEnvelope = readPlayerEnvelope(
          row.challenger_code,
          config,
          legacyChallenge,
          { submittedAt: asIsoOrNull(row.challenger_submitted_at), allowRoomCodeAsCode: true },
        );
        const opponentEnvelope = readPlayerEnvelope(
          row.opponent_code,
          config,
          legacyChallenge,
          { submittedAt: asIsoOrNull(row.opponent_submitted_at), allowRoomCodeAsCode: true },
        );
        const nowIso = new Date().toISOString();
        const myEnvelope = isChallenger ? challengerEnvelope : opponentEnvelope;
        myEnvelope.forfeited = true;
        myEnvelope.finishedAt = nowIso;
        const codeField = isChallenger ? 'challenger_code' : 'opponent_code';
        const winnerId = isChallenger ? row.opponent_id : row.challenger_id;
        const { error: updateError } = await supabase
          .from('arena_battles')
          .update({
            [codeField]: serializeAnswerEnvelope(myEnvelope),
            status: 'completed',
            winner_id: winnerId,
            updated_at: nowIso,
          })
          .eq('id', battleId)
          .eq('status', 'active');
        if (updateError) throw updateError;
        return await this.loadSnapshotFor(supabase, user.id, user.fallbackName);
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }

  async claimForfeit(battleId: string): Promise<LiveBattleSnapshot> {
    return this.enqueue(async () => {
      try {
        const supabase = this.resolveClient();
        const user = await this.resolveUser(supabase);
        const row = await this.fetchBattleRow(supabase, battleId);
        if (!row) throw new Error('This battle is no longer available.');
        const isChallenger = row.challenger_id === user.id;
        const isOpponent = row.opponent_id === user.id;
        if (!isChallenger && !isOpponent) {
          throw new Error('This battle is no longer available.');
        }
        if (row.status === 'completed') {
          return await this.loadSnapshotFor(supabase, user.id, user.fallbackName);
        }
        if (row.status !== 'active' || !row.opponent_id) {
          throw new Error('This battle is not active.');
        }
        const catalog = await this.loadChallengeCatalog(supabase);
        const challengeById = indexChallengeCatalog(catalog);
        const resolved = resolveQuestionsForRow(row, challengeById);
        if (!resolved) throw new Error('This challenge is no longer available.');
        const { config, legacyChallenge } = resolved;
        const challengerEnvelope = readPlayerEnvelope(
          row.challenger_code,
          config,
          legacyChallenge,
          { submittedAt: asIsoOrNull(row.challenger_submitted_at), allowRoomCodeAsCode: true },
        );
        const opponentEnvelope = readPlayerEnvelope(
          row.opponent_code,
          config,
          legacyChallenge,
          { submittedAt: asIsoOrNull(row.opponent_submitted_at), allowRoomCodeAsCode: true },
        );
        const nowIso = new Date().toISOString();
        // The caller stays; the other player is treated as disconnected/forfeited.
        const otherIsChallenger = !isChallenger;
        const otherEnvelope = otherIsChallenger ? challengerEnvelope : opponentEnvelope;
        otherEnvelope.forfeited = true;
        otherEnvelope.finishedAt = nowIso;
        const otherCodeField = otherIsChallenger ? 'challenger_code' : 'opponent_code';
        const { error: updateError } = await supabase
          .from('arena_battles')
          .update({
            [otherCodeField]: serializeAnswerEnvelope(otherEnvelope),
            status: 'completed',
            winner_id: user.id,
            updated_at: nowIso,
          })
          .eq('id', battleId)
          .eq('status', 'active');
        if (updateError) throw updateError;
        return await this.loadSnapshotFor(supabase, user.id, user.fallbackName);
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }

  async rematchBattle(battleId: string): Promise<LiveBattleSnapshot> {
    return this.enqueue(async () => {
      try {
        const supabase = this.resolveClient();
        const user = await this.resolveUser(supabase);
        const row = await this.fetchBattleRow(supabase, battleId);
        if (!row) throw new Error('This battle is no longer available.');
        const isParticipant =
          row.challenger_id === user.id || row.opponent_id === user.id;
        if (!isParticipant) throw new Error('This battle is no longer available.');
        if (!row.opponent_id) {
          throw new Error('Rematch needs both players in the battle.');
        }
        const catalog = await this.loadChallengeCatalog(supabase);
        const challengeById = indexChallengeCatalog(catalog);
        const resolved = resolveQuestionsForRow(row, challengeById);
        const otherParticipantId =
          row.challenger_id === user.id ? row.opponent_id : row.challenger_id;
        const difficulty = resolved?.config.difficulty ?? 'Medium';
        const questionCount = resolved?.config.questionCount ?? 1;
        const durationMins = clampBattleDuration(
          row.duration_mins,
          resolved?.config.durationMins ?? 15,
        );
        return await this.createBattleRecord(supabase, user, {
          opponentId: otherParticipantId,
          durationMins,
          difficulty,
          questionCount,
        });
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }

  async submitCode(
    battleId: string,
    code: string,
    questionIndex?: number,
  ): Promise<LiveBattleSubmitResult> {
    return this.enqueue(async () => {
      try {
        const supabase = this.resolveClient();
        const user = await this.resolveUser(supabase);
        const row = await this.fetchBattleRow(supabase, battleId);
        if (!row) throw new Error('This battle is no longer available.');
        const isChallenger = row.challenger_id === user.id;
        const isOpponent = row.opponent_id === user.id;
        if (!isChallenger && !isOpponent) {
          throw new Error('This battle is no longer available.');
        }
        if (row.status === 'completed') {
          throw new Error('This battle has already finished.');
        }
        if (row.status !== 'active') {
          throw new Error('This battle is not active.');
        }

        const catalog = await this.loadChallengeCatalog(supabase);
        const challengeById = indexChallengeCatalog(catalog);
        const resolved = resolveQuestionsForRow(row, challengeById);
        if (!resolved) throw new Error('This challenge is no longer available.');
        const { config, questions, legacyChallenge } = resolved;
        const now = new Date();
        const nowIso = now.toISOString();

        const challengerEnvelope = readPlayerEnvelope(
          row.challenger_code,
          config,
          legacyChallenge,
          { submittedAt: asIsoOrNull(row.challenger_submitted_at), allowRoomCodeAsCode: true },
        );
        const opponentEnvelope = readPlayerEnvelope(
          row.opponent_code,
          config,
          legacyChallenge,
          { submittedAt: asIsoOrNull(row.opponent_submitted_at), allowRoomCodeAsCode: true },
        );
        const myEnvelope = isChallenger ? challengerEnvelope : opponentEnvelope;
        const targetIndex = (() => {
          if (typeof questionIndex === 'number' && Number.isFinite(questionIndex)) {
            return Math.max(0, Math.min(questions.length - 1, Math.round(questionIndex)));
          }
          const firstUnsolved = myEnvelope.answers.findIndex((answer) => !answer.passed);
          return firstUnsolved >= 0 ? firstUnsolved : 0;
        })();
        const question = questions[targetIndex] ?? questions[0];

        const endsMs = Date.parse(asString(row.ends_at));
        if (Number.isFinite(endsMs) && now.getTime() >= endsMs) {
          const outcome = resolveBattleOutcome({
            challengerId: row.challenger_id,
            opponentId: row.opponent_id,
            challengerAnswers: challengerEnvelope.answers,
            opponentAnswers: opponentEnvelope.answers,
            startedAt: row.started_at,
            endsAt: row.ends_at,
            nowMs: now.getTime(),
            timedOut: true,
          });
          const { error: expireError } = await supabase
            .from('arena_battles')
            .update({
              status: 'completed',
              winner_id: outcome.winnerId,
              updated_at: nowIso,
            })
            .eq('id', battleId)
            .eq('status', 'active')
            .select('id');
          if (expireError) throw expireError;
          const snapshot = await this.loadSnapshotFor(
            supabase,
            user.id,
            user.fallbackName,
          );
          const refreshed = snapshot.battles.find((entry) => entry.id === battleId);
          return {
            snapshot,
            outcome: {
              passed: false,
              completed: true,
              won: refreshed?.viewerWon ?? false,
              xpAwarded: refreshed?.xpAwarded ?? 0,
              checks: [
                {
                  label: 'Battle time window ended',
                  passed: false,
                  detail: 'The deadline for this battle has passed.',
                },
              ],
              questionIndex: targetIndex,
              solvedCount: refreshed?.mySolvedCount ?? 0,
              totalQuestions: questions.length,
              finished: Boolean(refreshed?.myFinishedAt),
              completionReason: refreshed?.completionReason ?? 'timeout',
              winnerId: refreshed?.winnerId ?? outcome.winnerId,
            },
          };
        }

        if (!question) throw new Error('This challenge is no longer available.');
        const safeCode = typeof code === 'string' ? code : '';
        const verification = await verifyBattleCode(question, safeCode);
        const existingAnswer = myEnvelope.answers[targetIndex] ?? {
          index: targetIndex,
          code: '',
          submittedAt: null,
          passed: false,
        };
        const wasPassed = existingAnswer.passed;
        if (!wasPassed) {
          myEnvelope.answers[targetIndex] = {
            index: targetIndex,
            code: safeCode,
            submittedAt: nowIso,
            passed: verification.passed,
          };
        } else if (verification.passed) {
          // Keep the original solve timestamp; only refresh the stored code.
          myEnvelope.answers[targetIndex] = {
            ...existingAnswer,
            code: safeCode,
          };
        }

        const codeField = isChallenger ? 'challenger_code' : 'opponent_code';
        const submittedField = isChallenger
          ? 'challenger_submitted_at'
          : 'opponent_submitted_at';
        const { error: saveError } = await supabase
          .from('arena_battles')
          .update({
            ...(wasPassed && !verification.passed
              ? {}
              : { [codeField]: serializeAnswerEnvelope(myEnvelope) }),
            [submittedField]: nowIso,
            updated_at: nowIso,
          })
          .eq('id', battleId)
          .eq('status', 'active');
        if (saveError) throw saveError;

        const finalChallenger = isChallenger ? myEnvelope : challengerEnvelope;
        const finalOpponent = isOpponent ? myEnvelope : opponentEnvelope;
        const battleOutcome = resolveBattleOutcome({
          challengerId: row.challenger_id,
          opponentId: row.opponent_id,
          challengerAnswers: finalChallenger.answers,
          opponentAnswers: finalOpponent.answers,
          startedAt: row.started_at,
          endsAt: row.ends_at,
          nowMs: now.getTime(),
        });

        if (battleOutcome.complete) {
          const { error: completeError } = await supabase
            .from('arena_battles')
            .update({
              status: 'completed',
              winner_id: battleOutcome.winnerId,
              updated_at: nowIso,
            })
            .eq('id', battleId)
            .eq('status', 'active')
            .select('id');
          if (completeError) throw completeError;
        }

        const snapshot = await this.loadSnapshotFor(
          supabase,
          user.id,
          user.fallbackName,
        );
        const refreshed = snapshot.battles.find((entry) => entry.id === battleId);
        const passed = existingAnswer.passed || verification.passed;
        const completed = refreshed
          ? refreshed.status === 'completed'
          : battleOutcome.complete;
        const won = refreshed ? refreshed.viewerWon : battleOutcome.winnerId === user.id;
        const outcome: LiveBattleSubmitOutcome = {
          passed,
          completed,
          won,
          xpAwarded: refreshed?.xpAwarded ?? 0,
          checks: verification.checks,
          questionIndex: targetIndex,
          solvedCount: refreshed?.mySolvedCount ?? 0,
          totalQuestions: questions.length,
          finished: Boolean(refreshed?.myFinishedAt),
          completionReason: refreshed?.completionReason ?? null,
          winnerId: refreshed?.winnerId ?? battleOutcome.winnerId ?? null,
        };
        return { snapshot, outcome };
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }
}
