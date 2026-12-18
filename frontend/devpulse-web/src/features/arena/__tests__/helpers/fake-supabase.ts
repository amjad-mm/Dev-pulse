import type { SupabaseClient } from '@supabase/supabase-js';
import type { CodingProblemDefinition } from '../../types/arena';
import type { LogicChallengeDefinition } from '../../data/fixtures/logic-challenges';
import { XP_RULES } from '../../data/xp-rules';

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: null | { message: string; code?: string } };

const TABLES = [
  'challenges',
  'profiles',
  'challenge_submissions',
  'typing_sprint_scores',
  'activity_logs',
  'leaderboard_view',
  'arena_battles',
] as const;

type TableName = (typeof TABLES)[number];

export interface FakeArenaSeed {
  userId?: string;
  challenges?: Row[];
  profile?: Row;
  /** Multiple profiles (used by two-player Live Battle tests). */
  profiles?: Row[];
  battles?: Row[];
  leaderboard?: Row[];
  submissions?: Row[];
  activityLogs?: Row[];
  /** Simulates PostgREST errors for columns not yet added by a migration. */
  missingColumns?: string[];
}

export interface FakeArenaDb {
  tables: Record<TableName, Row[]>;
  seq: number;
  /** Active auth user. Switch with `harness.setUser(...)`. */
  activeUserId: string;
  missingColumns: Set<string>;
}

export interface FakeRealtimeRegistration {
  type: string;
  config: Record<string, unknown>;
  callback: (...args: unknown[]) => void;
}

export interface FakeRealtimeChannel {
  name: string;
  options: unknown;
  subscribed: boolean;
  presenceKey: string | null;
  registrations: FakeRealtimeRegistration[];
  sentMessages: Array<{ type?: string; event?: string; payload?: unknown }>;
  trackCalls: unknown[];
  untrackCalls: number;
  unsubscribeCalls: number;
  removed: boolean;
  subscribe(callback?: (status: string, error?: Error) => void): FakeRealtimeChannel;
  on(
    type: string,
    filter: Record<string, unknown>,
    callback: (...args: unknown[]) => void,
  ): FakeRealtimeChannel;
  track(payload: unknown): Promise<unknown>;
  untrack(): Promise<unknown>;
  unsubscribe(): Promise<unknown>;
  send(message: { type?: string; event?: string; payload?: unknown }): Promise<unknown>;
  presenceState(): Record<string, unknown[]>;
  emitStatus(status: string, error?: Error): void;
  emitPostgresChange(payload: unknown): void;
  emitBroadcast(event: string, payload: unknown): void;
  emitPresenceState(state: Record<string, unknown[]>): void;
}

export interface FakeSupabaseHarness {
  client: SupabaseClient;
  db: FakeArenaDb;
  channels: FakeRealtimeChannel[];
  setUser: (userId: string) => void;
}

const DEFAULT_USER_ID = 'arena-test-user';
const BASE_TIMESTAMP = Date.UTC(2026, 0, 1, 0, 0, 0);

function isTableName(value: string): value is TableName {
  return (TABLES as readonly string[]).includes(value);
}

function timestampForSequence(sequence: number): string {
  return new Date(BASE_TIMESTAMP + sequence * 1000).toISOString();
}

export function challengeRowFromFixture(
  challenge: CodingProblemDefinition,
  overrides: Row = {},
): Row {
  const starterCode =
    challenge.starterCodeByLanguage?.javascript ?? challenge.starterCode;
  return {
    id: challenge.id,
    slug: challenge.id,
    title: challenge.title,
    category: 'Coding Challenges',
    difficulty: challenge.difficulty,
    duration_mins: challenge.estimatedMinutes,
    xp_reward: challenge.xpReward ?? XP_RULES.challenge_solved,
    prompt: challenge.promptDetails,
    starter_code: starterCode,
    expected_keywords: challenge.expectedKeywords ?? [],
    options: [] as unknown[],
    metadata: { hint: challenge.mentorHint },
    is_active: true,
    created_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function logicChallengeRowFromFixture(
  challenge: LogicChallengeDefinition,
  overrides: Row = {},
): Row {
  const durationMins =
    challenge.difficulty === 'Easy' ? 2 : challenge.difficulty === 'Medium' ? 3 : 4;
  return {
    id: challenge.id,
    slug: challenge.id,
    title: challenge.title,
    category: 'Logical Reasoning',
    difficulty: challenge.difficulty,
    duration_mins: durationMins,
    xp_reward: XP_RULES.reasoning_solved,
    prompt: `${challenge.description}\n\n${challenge.promptDetails}`,
    starter_code: challenge.starterCode,
    expected_keywords: challenge.expectedKeywords ?? [],
    options: challenge.options,
    metadata: {
      ...challenge.metadata,
      hint: challenge.hint,
    },
    is_active: true,
    created_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

class FakeQueryBuilder {
  private filters: Array<(row: Row) => boolean> = [];
  private orders: Array<{ column: string; ascending: boolean }> = [];
  private maxRows: number | null = null;
  private mode: 'many' | 'maybeSingle' | 'single' = 'many';
  private action: 'select' | 'insert' | 'update' = 'select';
  private payload: Row | Row[] | null = null;
  private selectedColumns: string[] | null = null;

  constructor(
    private readonly db: FakeArenaDb,
    private readonly table: TableName,
  ) {}

  select(columns?: string): this {
    if (typeof columns === 'string' && columns.trim().length > 0) {
      this.selectedColumns = columns
        .split(',')
        .map((column) => column.trim())
        .filter((column) => column.length > 0 && column !== '*');
    }
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filters.push((row) => row[column] === value);
    return this;
  }

  is(column: string, value: unknown): this {
    this.filters.push((row) => {
      if (value === null) return row[column] === null || row[column] === undefined;
      return row[column] === value;
    });
    return this;
  }

  in(column: string, values: readonly unknown[]): this {
    const list = [...values];
    this.filters.push((row) => list.includes(row[column]));
    return this;
  }

  /**
   * Supports the simple `col.eq.value,col.eq.value` expressions the Live
   * Battle repository uses to load battles for either participant.
   */
  or(expression: string): this {
    const clauses = expression
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.length > 0)
      .map((part) => {
        const match = /^([A-Za-z0-9_]+)\.eq\.(.*)$/.exec(part);
        return match ? { column: match[1], value: match[2] } : null;
      })
      .filter((clause): clause is { column: string; value: string } => clause !== null);

    if (clauses.length > 0) {
      this.filters.push((row) =>
        clauses.some((clause) => String(row[clause.column] ?? '') === clause.value),
      );
    }
    return this;
  }

  order(column: string, options?: { ascending?: boolean }): this {
    this.orders.push({ column, ascending: options?.ascending ?? true });
    return this;
  }

  limit(count: number): this {
    this.maxRows = count;
    return this;
  }

  maybeSingle(): this {
    this.mode = 'maybeSingle';
    return this;
  }

  single(): this {
    this.mode = 'single';
    return this;
  }

  insert(payload: Row | Row[]): this {
    this.action = 'insert';
    this.payload = payload;
    return this;
  }

  update(payload: Row): this {
    this.action = 'update';
    this.payload = payload;
    return this;
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }

  private matches(row: Row): boolean {
    return this.filters.every((filter) => filter(row));
  }

  private arenaBattleDefaults(item: Row): Row {
    if (this.table !== 'arena_battles') return item;
    const row: Row = {
      opponent_id: null,
      status: 'pending',
      started_at: null,
      ends_at: null,
      challenger_code: '',
      opponent_code: '',
      challenger_submitted_at: null,
      opponent_submitted_at: null,
      winner_id: null,
      duration_mins: 10,
      ...item,
    };
    for (const key of [
      'opponent_id',
      'started_at',
      'ends_at',
      'challenger_submitted_at',
      'opponent_submitted_at',
      'winner_id',
    ]) {
      if (row[key] === undefined) row[key] = null;
    }
    if (row.challenger_code === undefined) row.challenger_code = '';
    if (row.opponent_code === undefined) row.opponent_code = '';
    return row;
  }

  private execute(): QueryResult {
    const rows = this.db.tables[this.table];

    if (this.selectedColumns) {
      const missing = this.selectedColumns.find((column) =>
        this.db.missingColumns.has(column),
      );
      if (missing) {
        return {
          data: null,
          error: {
            message: `column ${this.table}.${missing} does not exist`,
            code: '42703',
          },
        };
      }
    }

    if (this.action === 'insert') {
      const items = Array.isArray(this.payload)
        ? this.payload
        : [this.payload ?? {}];
      const inserted = items.map((item) => {
        this.db.seq += 1;
        const sequence = this.db.seq;
        const row = this.arenaBattleDefaults({ ...item });
        if (!('id' in row) || row.id === undefined) row.id = `${this.table}-${sequence}`;
        if (!('created_at' in row) || row.created_at === undefined) {
          row.created_at = timestampForSequence(sequence);
        }
        if (
          this.table === 'arena_battles' &&
          (!('updated_at' in row) || row.updated_at === undefined)
        ) {
          row.updated_at = row.created_at;
        }
        rows.push(row);
        return { ...row };
      });
      const data =
        this.mode === 'single'
          ? inserted[0] ?? null
          : this.mode === 'maybeSingle'
            ? inserted[0] ?? null
            : inserted;
      return { data, error: null };
    }

    if (this.action === 'update') {
      const patch = this.payload as Row | null;
      const updated: Row[] = [];
      if (patch) {
        rows.forEach((row, index) => {
          if (!this.matches(row)) return;
          rows[index] = { ...row, ...patch };
          updated.push({ ...rows[index] });
        });
      }
      if (this.mode === 'maybeSingle' || this.mode === 'single') {
        return { data: updated[0] ?? null, error: null };
      }
      return { data: updated, error: null };
    }

    let selected = rows
      .filter((row) => this.matches(row))
      .map((row) => ({ ...row }));

    for (let index = this.orders.length - 1; index >= 0; index -= 1) {
      const { column, ascending } = this.orders[index];
      selected.sort((leftRow, rightRow) => {
        const left = leftRow[column];
        const right = rightRow[column];
        if (typeof left === 'number' && typeof right === 'number') {
          return ascending ? left - right : right - left;
        }
        const leftText = typeof left === 'string' ? left : String(left ?? '');
        const rightText = typeof right === 'string' ? right : String(right ?? '');
        const comparison = leftText.localeCompare(rightText);
        return ascending ? comparison : -comparison;
      });
    }

    if (this.maxRows !== null) selected = selected.slice(0, this.maxRows);
    if (this.mode === 'maybeSingle' || this.mode === 'single') {
      return { data: selected[0] ?? null, error: null };
    }
    return { data: selected, error: null };
  }
}

class FakeChannel implements FakeRealtimeChannel {
  subscribed = false;
  presenceKey: string | null;
  registrations: FakeRealtimeRegistration[] = [];
  sentMessages: Array<{ type?: string; event?: string; payload?: unknown }> = [];
  trackCalls: unknown[] = [];
  untrackCalls = 0;
  unsubscribeCalls = 0;
  removed = false;
  private readonly subscribeCallbacks: Array<(status: string, error?: Error) => void> = [];
  private presenceMap = new Map<string, unknown[]>();

  constructor(
    public readonly name: string,
    public readonly options: unknown,
  ) {
    const config =
      typeof options === 'object' && options !== null
        ? (options as { config?: { presence?: { key?: unknown } } })
        : null;
    const key = config?.config?.presence?.key;
    this.presenceKey = typeof key === 'string' && key.length > 0 ? key : null;
  }

  on(
    type: string,
    filter: Record<string, unknown>,
    callback: (...args: unknown[]) => void,
  ): FakeRealtimeChannel {
    this.registrations.push({
      type,
      config: filter ?? {},
      callback,
    });
    return this;
  }

  subscribe(callback?: (status: string, error?: Error) => void): FakeRealtimeChannel {
    if (callback && !this.subscribeCallbacks.includes(callback)) {
      this.subscribeCallbacks.push(callback);
    }
    this.subscribed = true;
    if (callback) callback('SUBSCRIBED');
    return this;
  }

  track(payload: unknown): Promise<unknown> {
    this.trackCalls.push(payload);
    const key = this.presenceKey ?? 'self';
    this.presenceMap.set(key, [payload]);
    return Promise.resolve({ status: 'ok' });
  }

  untrack(): Promise<unknown> {
    this.untrackCalls += 1;
    return Promise.resolve({ status: 'ok' });
  }

  unsubscribe(): Promise<unknown> {
    this.unsubscribeCalls += 1;
    this.subscribed = false;
    return Promise.resolve({ status: 'ok' });
  }

  send(message: { type?: string; event?: string; payload?: unknown }): Promise<unknown> {
    this.sentMessages.push(message);
    return Promise.resolve({ status: 'ok' });
  }

  presenceState(): Record<string, unknown[]> {
    const state: Record<string, unknown[]> = {};
    for (const [key, entries] of this.presenceMap.entries()) {
      state[key] = [...entries];
    }
    return state;
  }

  emitStatus(status: string, error?: Error): void {
    for (const callback of this.subscribeCallbacks) callback(status, error);
  }

  emitPostgresChange(payload: unknown): void {
    for (const registration of this.registrations) {
      if (registration.type !== 'postgres_changes') continue;
      registration.callback(payload);
    }
  }

  emitBroadcast(event: string, payload: unknown): void {
    for (const registration of this.registrations) {
      if (registration.type !== 'broadcast') continue;
      if (registration.config.event !== event) continue;
      registration.callback({ type: 'broadcast', event, payload });
    }
  }

  emitPresenceState(state: Record<string, unknown[]>): void {
    this.presenceMap = new Map(
      Object.entries(state).map(([key, entries]) => [key, [...entries]]),
    );
    for (const registration of this.registrations) {
      if (registration.type !== 'presence') continue;
      registration.callback({ event: registration.config.event });
    }
  }
}

export function createFakeSupabase(seed: FakeArenaSeed = {}): FakeSupabaseHarness {
  const userId = seed.userId ?? DEFAULT_USER_ID;
  const profiles = seed.profiles
    ? seed.profiles.map((row) => ({ ...row }))
    : seed.profile
      ? [{ ...seed.profile }]
      : [
          {
            id: userId,
            full_name: 'Arena Tester',
            batch_code: 'Batch 01',
            domain: 'Frontend',
            avatar_url: '',
            total_xp: 0,
            current_streak: 0,
            last_active_date: null,
          },
        ];

  const db: FakeArenaDb = {
    seq: 0,
    activeUserId: userId,
    missingColumns: new Set(seed.missingColumns ?? []),
    tables: {
      challenges: [...(seed.challenges ?? [])],
      profiles,
      challenge_submissions: [...(seed.submissions ?? [])],
      typing_sprint_scores: [],
      activity_logs: [...(seed.activityLogs ?? [])],
      leaderboard_view: [...(seed.leaderboard ?? [])],
      arena_battles: [...(seed.battles ?? [])].map((row) => ({ ...row })),
    },
  };

  const awardActivityXp = (actionType: string, referenceId: string): number => {
    const actingUserId = db.activeUserId;
    if (!actionType || !referenceId) return 0;

    const existing = db.tables.activity_logs.find(
      (row) =>
        row.user_id === actingUserId &&
        row.action_type === actionType &&
        row.reference_id === referenceId,
    );
    if (existing) return 0;

    const points = XP_RULES[actionType as keyof typeof XP_RULES] ?? 0;
    if (points <= 0) return 0;

    db.seq += 1;
    db.tables.activity_logs.push({
      id: `activity-${db.seq}`,
      user_id: actingUserId,
      action_type: actionType,
      points,
      reference_id: referenceId,
      created_at: timestampForSequence(db.seq),
    });
    const profile = db.tables.profiles.find((row) => row.id === actingUserId);
    if (profile) {
      const priorXp = typeof profile.total_xp === 'number' ? profile.total_xp : 0;
      profile.total_xp = priorXp + points;
    }
    return points;
  };

  const verifyReasoningAnswer = (
    challengeId: string,
    answer: string,
  ): QueryResult => {
    const actingUserId = db.activeUserId;
    const challenge = db.tables.challenges.find((row) => row.id === challengeId);
    const metadata =
      challenge && typeof challenge.metadata === 'object' && challenge.metadata !== null
        ? (challenge.metadata as Row)
        : {};
    const options = Array.isArray(challenge?.options)
      ? (challenge.options as unknown[])
      : [];
    const correctOptionId =
      typeof metadata.correctOptionId === 'string'
        ? metadata.correctOptionId
        : '';
    const correctOption = options.find(
      (option) =>
        typeof option === 'object' &&
        option !== null &&
        (option as Row).id === correctOptionId &&
        typeof (option as Row).label === 'string',
    ) as Row | undefined;
    const correctAnswer =
      typeof metadata.correctAnswer === 'string'
        ? metadata.correctAnswer
        : typeof correctOption?.label === 'string'
          ? correctOption.label
          : null;
    if (!correctAnswer) {
      return {
        data: {
          correct: false,
          explanation: 'No server answer configured for this challenge.',
          xp_awarded: 0,
        },
        error: null,
      };
    }

    const normalize = (value: unknown) =>
      String(value ?? '').trim().toLowerCase();
    const isMatch = normalize(answer) === normalize(correctAnswer);
    const submissions = db.tables.challenge_submissions;
    let submission = submissions.find(
      (row) => row.challenge_id === challengeId && row.user_id === actingUserId,
    );
    if (submission) {
      submission.code = answer;
      submission.status =
        submission.status === 'passed' || isMatch ? 'passed' : 'failed';
      submission.attempts =
        (typeof submission.attempts === 'number' ? submission.attempts : 1) + 1;
      submission.updated_at = timestampForSequence(++db.seq);
    } else {
      db.seq += 1;
      submission = {
        id: `challenge_submissions-${db.seq}`,
        challenge_id: challengeId,
        user_id: actingUserId,
        code: answer,
        status: isMatch ? 'passed' : 'failed',
        xp_awarded: 0,
        attempts: 1,
        created_at: timestampForSequence(db.seq),
        updated_at: timestampForSequence(db.seq),
      };
      submissions.push(submission);
    }

    let xp = 0;
    if (isMatch) {
      const slug =
        typeof challenge?.slug === 'string' && challenge.slug.trim().length > 0
          ? challenge.slug.trim()
          : challengeId;
      xp = awardActivityXp(
        'reasoning_solved',
        `lr:${slug}:${actingUserId}`,
      );
      if (xp > 0) {
        submission.xp_awarded = Math.max(
          typeof submission.xp_awarded === 'number' ? submission.xp_awarded : 0,
          xp,
        );
      }
    }

    return {
      data: {
        correct: isMatch,
        explanation: isMatch
          ? String(metadata.answerExplanation ?? '')
          : 'Not quite right — review the logic and try again.',
        xp_awarded: xp,
      },
      error: null,
    };
  };

  const channels: FakeRealtimeChannel[] = [];

  const client = {
    auth: {
      getUser: async () => ({
        data: {
          user: {
            id: db.activeUserId,
            email: `${db.activeUserId}@example.com`,
          },
        },
        error: null,
      }),
    },
    from: (table: string) => {
      if (!isTableName(table)) {
        throw new Error(`Unknown Supabase table: ${table}`);
      }
      return new FakeQueryBuilder(db, table);
    },
    channel: (name: string, options?: unknown) => {
      const channel = new FakeChannel(name, options);
      channels.push(channel);
      return channel;
    },
    removeChannel: (channel: FakeRealtimeChannel) => {
      const target = channels.find((entry) => entry === channel);
      if (target) target.removed = true;
      return Promise.resolve('ok');
    },
    rpc: async (fn: string, args?: Record<string, unknown>) => {
      if (fn === 'verify_reasoning_answer') {
        return verifyReasoningAnswer(
          String(args?.p_challenge_id ?? ''),
          typeof args?.p_answer === 'string' ? args.p_answer : '',
        );
      }
      if (fn !== 'award_activity_xp') {
        return {
          data: null,
          error: { message: `Unsupported RPC in test harness: ${fn}` },
        };
      }
      const actionType = String(args?.p_action_type ?? '');
      const referenceId = String(args?.p_reference_id ?? '');
      return {
        data: awardActivityXp(actionType, referenceId),
        error: null,
      };
    },
  } as unknown as SupabaseClient;

  return {
    client,
    db,
    channels,
    setUser: (nextUserId: string) => {
      db.activeUserId = nextUserId;
    },
  };
}
