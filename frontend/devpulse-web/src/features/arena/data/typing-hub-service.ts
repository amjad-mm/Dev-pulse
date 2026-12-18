import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseClient } from '@/shared/lib/supabase';
import {
  computeTypingDashboard,
  type TypingDashboardMetrics,
  type TypingProfileRecord,
  type TypingScoreRecord,
} from '../lib/typing-hub-analytics';

/**
 * Live Supabase data access for the Typing Hub (Dashboard + Leaderboard).
 *
 * Only existing Arena tables/column names are queried:
 *  - `typing_sprint_scores` (id, user_id, language, wpm, accuracy, mode,
 *    duration_seconds, word_count, created_at)
 *  - `profiles` (id, full_name, batch_code, domain, avatar_url)
 *
 * No browser-storage mocks or client-side score seeding are used anywhere.
 */

export const TYPING_SCORE_COLUMNS =
  'id,user_id,language,wpm,accuracy,mode,duration_seconds,word_count,created_at';
export const TYPING_PROFILE_COLUMNS =
  'id,full_name,batch_code,domain,avatar_url';

const TYPING_SCORE_LIMIT = 500;

type DbRow = Record<string, unknown>;

function toStringValue(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : value === null || value === undefined ? fallback : String(value);
}

function toNumberValue(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = toNumberValue(value, Number.NaN);
  return Number.isFinite(parsed) ? parsed : null;
}

function asRows(data: unknown): DbRow[] {
  if (!Array.isArray(data)) return [];
  return data.filter(
    (row): row is DbRow =>
      typeof row === 'object' && row !== null && !Array.isArray(row),
  );
}

function describeError(error: unknown): string {
  if (typeof error === 'string' && error.trim().length > 0) return error;
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim().length > 0) return message;
  }
  return 'Live typing data is unavailable right now.';
}

/* -------------------------------------------------------------------------- */
/* Row mapping                                                                */
/* -------------------------------------------------------------------------- */

export function mapTypingScoreRow(row: DbRow): TypingScoreRecord {
  return {
    id: toStringValue(row.id),
    userId: toStringValue(row.user_id),
    language: toStringValue(row.language, 'English') || 'English',
    wpm: Math.max(0, toNumberValue(row.wpm, 0)),
    accuracy: Math.min(100, Math.max(0, toNumberValue(row.accuracy, 0))),
    mode: toStringValue(row.mode, 'time_30') || 'time_30',
    durationSeconds: Math.max(0, toNumberValue(row.duration_seconds, 0)),
    wordCount: toNullableNumber(row.word_count),
    createdAt: toStringValue(row.created_at),
  };
}

export function mapTypingProfileRow(row: DbRow): TypingProfileRecord {
  return {
    id: toStringValue(row.id),
    fullName: toStringValue(row.full_name),
    batch: toStringValue(row.batch_code),
    domain: toStringValue(row.domain),
    avatarUrl: toStringValue(row.avatar_url),
  };
}

/* -------------------------------------------------------------------------- */
/* Query helpers                                                              */
/* -------------------------------------------------------------------------- */

function resolveClient(): SupabaseClient | null {
  try {
    return requireSupabaseClient();
  } catch {
    // Missing Supabase env / offline preview: surface clean empty states.
    return null;
  }
}

export async function fetchCurrentUserId(
  client: SupabaseClient,
): Promise<string | null> {
  try {
    const result = await client.auth.getUser();
    const user = (result as { data?: { user?: { id?: unknown } } } | null)?.data
      ?.user;
    if (typeof user?.id === 'string' && user.id.trim().length > 0) {
      return user.id;
    }
    return null;
  } catch {
    // Unauthenticated / offline sessions still see the public leaderboard.
    return null;
  }
}

async function fetchAllTypingScores(
  client: SupabaseClient,
): Promise<TypingScoreRecord[]> {
  const result = await client
    .from('typing_sprint_scores')
    .select(TYPING_SCORE_COLUMNS)
    .order('wpm', { ascending: false })
    .order('accuracy', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(TYPING_SCORE_LIMIT);
  if (result.error) {
    throw new Error(result.error.message || 'Could not load typing scores.');
  }
  return asRows(result.data).map(mapTypingScoreRow);
}

async function fetchOwnTypingScores(
  client: SupabaseClient,
  userId: string,
): Promise<TypingScoreRecord[]> {
  const result = await client
    .from('typing_sprint_scores')
    .select(TYPING_SCORE_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(TYPING_SCORE_LIMIT);
  if (result.error) {
    throw new Error(
      result.error.message || 'Could not load your typing history.',
    );
  }
  return asRows(result.data).map(mapTypingScoreRow);
}

async function fetchTypingProfiles(
  client: SupabaseClient,
  userIds: string[],
): Promise<Record<string, TypingProfileRecord>> {
  const uniqueIds = [...new Set(userIds.filter((id) => id.trim().length > 0))];
  if (uniqueIds.length === 0) return {};
  try {
    const result = await client
      .from('profiles')
      .select(TYPING_PROFILE_COLUMNS)
      .in('id', uniqueIds);
    if (result.error) return {};
    const profiles: Record<string, TypingProfileRecord> = {};
    for (const row of asRows(result.data)) {
      const mapped = mapTypingProfileRow(row);
      if (mapped.id) profiles[mapped.id] = mapped;
    }
    return profiles;
  } catch {
    // Profile lookups fail open; scores still render with fallback names.
    return {};
  }
}

/* -------------------------------------------------------------------------- */
/* Public loaders                                                             */
/* -------------------------------------------------------------------------- */

export interface TypingHubData {
  viewerId: string | null;
  /** Live scores belonging to the signed-in user ([] when signed out). */
  ownScores: TypingScoreRecord[];
  /** Live scores across all players, ordered by highest WPM. */
  allScores: TypingScoreRecord[];
  profiles: Record<string, TypingProfileRecord>;
  error: string | null;
}

export async function loadTypingHubData(
  clientOverride?: SupabaseClient | null,
): Promise<TypingHubData> {
  const client = clientOverride === undefined ? resolveClient() : clientOverride;
  if (!client) {
    return {
      viewerId: null,
      ownScores: [],
      allScores: [],
      profiles: {},
      error: null,
    };
  }

  try {
    const viewerId = await fetchCurrentUserId(client);
    const [allScores, ownScores] = await Promise.all([
      fetchAllTypingScores(client),
      viewerId
        ? fetchOwnTypingScores(client, viewerId)
        : Promise.resolve<TypingScoreRecord[]>([]),
    ]);
    const profileIds = [
      ...allScores.map((score) => score.userId),
      ...ownScores.map((score) => score.userId),
      ...(viewerId ? [viewerId] : []),
    ];
    const profiles = await fetchTypingProfiles(client, profileIds);
    return {
      viewerId,
      ownScores,
      allScores,
      profiles,
      error: null,
    };
  } catch (error) {
    return {
      viewerId: null,
      ownScores: [],
      allScores: [],
      profiles: {},
      error: describeError(error),
    };
  }
}

export interface TypingDashboardData {
  viewerId: string | null;
  metrics: TypingDashboardMetrics;
  hasHistory: boolean;
  error: string | null;
}

export async function loadTypingDashboardData(
  now: Date = new Date(),
): Promise<TypingDashboardData> {
  const data = await loadTypingHubData();
  const metrics = computeTypingDashboard({
    ownScores: data.ownScores,
    allScores: data.allScores,
    profiles: data.profiles,
    viewerId: data.viewerId,
    now,
  });
  return {
    viewerId: data.viewerId,
    metrics,
    hasHistory: data.error === null && data.ownScores.length > 0,
    error: data.error,
  };
}

export interface TypingLeaderboardData {
  viewerId: string | null;
  allScores: TypingScoreRecord[];
  profiles: Record<string, TypingProfileRecord>;
  error: string | null;
}

export async function loadTypingLeaderboardData(): Promise<TypingLeaderboardData> {
  const data = await loadTypingHubData();
  return {
    viewerId: data.viewerId,
    allScores: data.allScores,
    profiles: data.profiles,
    error: data.error,
  };
}
