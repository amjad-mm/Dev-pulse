import type { SupabaseClient } from '@supabase/supabase-js';
import type { CodingProblemDefinition } from '../../types/arena';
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
] as const;

type TableName = (typeof TABLES)[number];

export interface FakeArenaSeed {
  userId?: string;
  challenges?: Row[];
  profile?: Row;
  leaderboard?: Row[];
  submissions?: Row[];
  activityLogs?: Row[];
}

export interface FakeArenaDb {
  tables: Record<TableName, Row[]>;
  seq: number;
}

export interface FakeSupabaseHarness {
  client: SupabaseClient;
  db: FakeArenaDb;
}

const DEFAULT_USER_ID = 'arena-test-user';
const BASE_TIMESTAMP = Date.UTC(2026, 0, 1, 0, 0, 0);

function isTableName(value: string): value is TableName {
  return (TABLES as readonly string[]).includes(value);
}

function timestampForSequence(sequence: number): string {
  return new Date(BASE_TIMESTAMP + sequence * 1000).toISOString();
}

export function challengeRowFromFixture(challenge: CodingProblemDefinition): Row {
  const starterCode =
    challenge.starterCodeByLanguage?.javascript ?? challenge.starterCode;
  return {
    id: challenge.id,
    title: challenge.title,
    category: 'Coding Challenges',
    difficulty: challenge.difficulty,
    duration_mins: challenge.estimatedMinutes,
    xp_reward: challenge.xpReward,
    prompt: challenge.promptDetails,
    starter_code: starterCode,
    expected_keywords: [] as string[],
    options: [] as unknown[],
    metadata: { hint: challenge.mentorHint },
    is_active: true,
    created_at: '2026-01-01T00:00:00.000Z',
  };
}

class FakeQueryBuilder {
  private filters: Array<{ column: string; value: unknown }> = [];
  private orders: Array<{ column: string; ascending: boolean }> = [];
  private maxRows: number | null = null;
  private mode: 'many' | 'maybeSingle' | 'single' = 'many';
  private action: 'select' | 'insert' | 'update' = 'select';
  private payload: Row | Row[] | null = null;

  constructor(
    private readonly db: FakeArenaDb,
    private readonly table: TableName,
  ) {}

  select(_columns?: string): this {
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filters.push({ column, value });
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
    return this.filters.every(({ column, value }) => row[column] === value);
  }

  private execute(): QueryResult {
    const rows = this.db.tables[this.table];

    if (this.action === 'insert') {
      const items = Array.isArray(this.payload)
        ? this.payload
        : [this.payload ?? {}];
      const inserted = items.map((item) => {
        this.db.seq += 1;
        const sequence = this.db.seq;
        const row: Row = { ...item };
        if (!('id' in row)) row.id = `${this.table}-${sequence}`;
        if (!('created_at' in row)) row.created_at = timestampForSequence(sequence);
        rows.push(row);
        return { ...row };
      });
      return {
        data: this.mode === 'single' ? inserted[0] ?? null : inserted,
        error: null,
      };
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

export function createFakeSupabase(seed: FakeArenaSeed = {}): FakeSupabaseHarness {
  const userId = seed.userId ?? DEFAULT_USER_ID;
  const db: FakeArenaDb = {
    seq: 0,
    tables: {
      challenges: [...(seed.challenges ?? [])],
      profiles: seed.profile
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
          ],
      challenge_submissions: [...(seed.submissions ?? [])],
      typing_sprint_scores: [],
      activity_logs: [...(seed.activityLogs ?? [])],
      leaderboard_view: [...(seed.leaderboard ?? [])],
    },
  };

  const client = {
    auth: {
      getUser: async () => ({
        data: {
          user: { id: userId, email: 'arena-tester@example.com' },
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
    rpc: async (fn: string, args?: Record<string, unknown>) => {
      if (fn !== 'award_activity_xp') {
        return {
          data: null,
          error: { message: `Unsupported RPC in test harness: ${fn}` },
        };
      }
      const actionType = String(args?.p_action_type ?? '');
      const referenceId = String(args?.p_reference_id ?? '');
      if (!actionType || !referenceId) return { data: 0, error: null };

      const existing = db.tables.activity_logs.find(
        (row) =>
          row.user_id === userId &&
          row.action_type === actionType &&
          row.reference_id === referenceId,
      );
      if (existing) return { data: 0, error: null };

      const points = XP_RULES[actionType as keyof typeof XP_RULES] ?? 0;
      if (points <= 0) return { data: 0, error: null };

      db.seq += 1;
      db.tables.activity_logs.push({
        id: `activity-${db.seq}`,
        user_id: userId,
        action_type: actionType,
        points,
        reference_id: referenceId,
        created_at: timestampForSequence(db.seq),
      });
      const profile = db.tables.profiles.find((row) => row.id === userId);
      if (profile) {
        const priorXp = typeof profile.total_xp === 'number' ? profile.total_xp : 0;
        profile.total_xp = priorXp + points;
      }
      return { data: points, error: null };
    },
  } as unknown as SupabaseClient;

  return { client, db };
}
