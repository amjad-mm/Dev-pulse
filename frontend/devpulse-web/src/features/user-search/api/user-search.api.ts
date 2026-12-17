import { requireSupabaseClient } from '@/shared/lib/supabase';
import { friendlySupabaseError } from '@/features/auth/lib/auth-errors';
import type { ProfileRole } from '@/features/auth/types';

export const USER_SEARCH_MIN_LENGTH = 2;
export const USER_SEARCH_DEBOUNCE_MS = 300;
export const USER_SEARCH_DEFAULT_LIMIT = 8;
export const USER_SEARCH_MAX_LIMIT = 50;

export interface UserSearchResult {
  id: string;
  fullName: string;
  username: string | null;
  avatarUrl: string | null;
  role: ProfileRole;
  domain: string | null;
  batchCode: string | null;
  totalXp: number;
  rank: number | null;
}

const USER_SEARCH_COLUMNS =
  'id, full_name, username, avatar_url, role, domain, batch_code, total_xp';

const VALID_ROLES: ProfileRole[] = ['student', 'mentor', 'super_admin'];

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asOptionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : null;
}

function normalizeRole(value: unknown): ProfileRole {
  const role = asString(value, 'student').trim();
  return VALID_ROLES.includes(role as ProfileRole)
    ? (role as ProfileRole)
    : 'student';
}

function asFiniteNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * Sanitizes a search term for PostgREST's `or()` filter syntax while keeping
 * ordinary name/username characters (including spaces, dots, hyphens, and
 * apostrophes). Reserved filter syntax and LIKE wildcards are removed or
 * escaped; the value itself is still sent as a parameterized PostgREST filter.
 */
export function sanitizeUserSearchTerm(raw: string): string {
  const collapsed = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!collapsed) return '';

  // Remove PostgREST filter delimiters/quotes/backslashes and LIKE wildcards.
  const cleaned = collapsed
    .replace(/[,()"\\%*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);

  return cleaned;
}

function escapeIlikeValue(value: string): string {
  // `_` is a single-character LIKE wildcard. Escape it so usernames such as
  // `jane_doe` match their literal underscore where Postgres supports it.
  return value.replace(/_/g, '\\_');
}

function compareSearchResults(term: string) {
  const needle = term.toLocaleLowerCase();
  return (a: UserSearchResult, b: UserSearchResult): number => {
    const score = (entry: UserSearchResult): number => {
      const name = entry.fullName.toLocaleLowerCase();
      const username = (entry.username ?? '').toLocaleLowerCase();
      if (name === needle || username === needle) return 0;
      if (name.startsWith(needle) || username.startsWith(needle)) return 1;
      return 2;
    };
    return (
      score(a) - score(b) ||
      b.totalXp - a.totalXp ||
      a.fullName.localeCompare(b.fullName)
    );
  };
}

export async function searchUsers(
  rawTerm: string,
  options: { limit?: number; signal?: AbortSignal } = {},
): Promise<UserSearchResult[]> {
  const term = sanitizeUserSearchTerm(rawTerm);
  if (term.length < USER_SEARCH_MIN_LENGTH) return [];

  const limit = Math.min(
    USER_SEARCH_MAX_LIMIT,
    Math.max(1, Math.floor(options.limit ?? USER_SEARCH_DEFAULT_LIMIT)),
  );
  const client = requireSupabaseClient();
  const pattern = `%${escapeIlikeValue(term)}%`;

  let query = client
    .from('profiles')
    .select(USER_SEARCH_COLUMNS)
    .eq('is_banned', false)
    .or(`full_name.ilike."${pattern}",username.ilike."${pattern}"`)
    .order('total_xp', { ascending: false })
    .order('full_name', { ascending: true })
    .limit(limit);

  if (options.signal) {
    query = query.abortSignal(options.signal);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(
      friendlySupabaseError(error, 'Unable to search users right now.'),
    );
  }

  const rows = ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id ?? ''),
    fullName: asString(row.full_name).trim() || 'DevPulse Member',
    username: asOptionalString(row.username),
    avatarUrl: asOptionalString(row.avatar_url),
    role: normalizeRole(row.role),
    domain: asOptionalString(row.domain),
    batchCode: asOptionalString(row.batch_code),
    totalXp: Math.max(0, asFiniteNumber(row.total_xp)),
    rank: null as number | null,
  }));

  const withIds = rows.filter((row) => row.id);
  if (withIds.length === 0) return [];

  try {
    let rankQuery = client
      .from('leaderboard_view')
      .select('id, rank')
      .in(
        'id',
        withIds.map((row) => row.id),
      );
    if (options.signal) {
      rankQuery = rankQuery.abortSignal(options.signal);
    }
    const { data: rankData, error: rankError } = await rankQuery;
    if (!rankError && rankData) {
      const ranks = new Map<string, number>();
      for (const entry of rankData as Array<Record<string, unknown>>) {
        const id = String(entry.id ?? '');
        const rank =
          typeof entry.rank === 'number' && Number.isFinite(entry.rank)
            ? entry.rank
            : null;
        if (id && rank !== null) ranks.set(id, rank);
      }
      for (const row of withIds) {
        row.rank = ranks.get(row.id) ?? null;
      }
    }
  } catch {
    // Rank is optional in search results; keep the search usable if it fails.
  }

  return [...withIds].sort(compareSearchResults(term));
}
