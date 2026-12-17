import { requireSupabaseClient } from '@/shared/lib/supabase';
import { friendlySupabaseError } from '@/features/auth/lib/auth-errors';

export interface DashboardActivityItem {
  id: string;
  action_type: string;
  points: number;
  reference_id: string;
  created_at: string;
}

export interface DashboardChallenge {
  id: string;
  title: string;
  category: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  duration_mins: number;
  xp_reward: number;
  is_daily: boolean;
  created_at: string;
}

export interface DashboardLeaderboardRow {
  id: string;
  full_name: string;
  avatar_url: string | null;
  batch_code: string | null;
  domain: string | null;
  total_xp: number;
  current_streak: number;
  weekly_xp: number;
  rank: number;
}

export interface DashboardPost {
  id: string;
  title: string;
  tag: string;
  created_at: string;
  author_id: string;
  author_name: string;
  author_role: string;
  author_avatar_url: string | null;
  like_count: number;
  comment_count: number;
}

export interface DashboardProjectTeam {
  id: string;
  title: string;
  roles_needed: string[];
  tech_stack: string[];
  is_open: boolean;
  created_at: string;
  owner_id: string;
  owner_name: string;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function firstEmbed(value: unknown): Record<string, unknown> | null {
  if (!value) return null;
  if (Array.isArray(value)) {
    const first = value[0];
    return first && typeof first === 'object'
      ? (first as Record<string, unknown>)
      : null;
  }
  return typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function embedCount(value: unknown): number {
  const first = firstEmbed(value);
  if (!first) return 0;
  return typeof first.count === 'number' ? first.count : 0;
}

export async function fetchDashboardActivity(
  userId: string,
  sinceIso: string,
): Promise<DashboardActivityItem[]> {
  const client = requireSupabaseClient();
  const { data, error } = await client
    .from('activity_logs')
    .select('id, action_type, points, reference_id, created_at')
    .eq('user_id', userId)
    .gte('created_at', sinceIso)
    .order('created_at', { ascending: false })
    .limit(1500);

  if (error) {
    throw new Error(
      friendlySupabaseError(error, 'Unable to load your activity right now.'),
    );
  }

  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id ?? ''),
    action_type: String(row.action_type ?? ''),
    points: typeof row.points === 'number' ? row.points : 0,
    reference_id: String(row.reference_id ?? ''),
    created_at: String(row.created_at ?? ''),
  }));
}

export async function fetchDashboardLeaderboard(userId: string): Promise<{
  rows: DashboardLeaderboardRow[];
  myRank: number | null;
}> {
  const client = requireSupabaseClient();
  const [topRes, myRes] = await Promise.all([
    client
      .from('leaderboard_view')
      .select(
        'id, full_name, avatar_url, batch_code, domain, total_xp, current_streak, weekly_xp, rank',
      )
      .order('rank', { ascending: true })
      .limit(10),
    client
      .from('leaderboard_view')
      .select('rank')
      .eq('id', userId)
      .maybeSingle(),
  ]);

  if (topRes.error) {
    throw new Error(
      friendlySupabaseError(topRes.error, 'Unable to load the leaderboard.'),
    );
  }
  if (myRes.error) {
    throw new Error(
      friendlySupabaseError(myRes.error, 'Unable to load your leaderboard rank.'),
    );
  }

  const rows = ((topRes.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id ?? ''),
    full_name: String(row.full_name ?? 'DevPulse Member'),
    avatar_url:
      typeof row.avatar_url === 'string' && row.avatar_url.length > 0
        ? row.avatar_url
        : null,
    batch_code:
      typeof row.batch_code === 'string' && row.batch_code.length > 0
        ? row.batch_code
        : null,
    domain:
      typeof row.domain === 'string' && row.domain.length > 0
        ? row.domain
        : null,
    total_xp: typeof row.total_xp === 'number' ? row.total_xp : 0,
    current_streak:
      typeof row.current_streak === 'number' ? row.current_streak : 0,
    weekly_xp: typeof row.weekly_xp === 'number' ? row.weekly_xp : 0,
    rank: typeof row.rank === 'number' ? row.rank : 0,
  }));

  const myRankValue = myRes.data
    ? (myRes.data as { rank?: unknown }).rank
    : null;
  return {
    rows,
    myRank: typeof myRankValue === 'number' ? myRankValue : null,
  };
}

export async function fetchDashboardChallenges(): Promise<DashboardChallenge[]> {
  const client = requireSupabaseClient();
  const { data, error } = await client
    .from('challenges')
    .select(
      'id, title, category, difficulty, duration_mins, xp_reward, is_daily, created_at',
    )
    .eq('is_active', true)
    .order('is_daily', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(6);

  if (error) {
    throw new Error(
      friendlySupabaseError(error, 'Unable to load challenges right now.'),
    );
  }

  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const rawDifficulty = String(row.difficulty ?? 'Easy');
    const difficulty: DashboardChallenge['difficulty'] =
      rawDifficulty === 'Medium' || rawDifficulty === 'Hard'
        ? rawDifficulty
        : 'Easy';
    return {
      id: String(row.id ?? ''),
      title: String(row.title ?? 'Untitled challenge'),
      category: String(row.category ?? 'Coding Challenges'),
      difficulty,
      duration_mins:
        typeof row.duration_mins === 'number' ? row.duration_mins : 0,
      xp_reward: typeof row.xp_reward === 'number' ? row.xp_reward : 0,
      is_daily: row.is_daily === true,
      created_at: String(row.created_at ?? ''),
    };
  });
}

const DASHBOARD_POST_SELECT = `
  id,
  title,
  tag,
  created_at,
  author_id,
  author:profiles!community_posts_author_id_fkey (id, full_name, role, avatar_url),
  post_likes (count),
  post_comments (count)
`;

export async function fetchDashboardPosts(): Promise<DashboardPost[]> {
  const client = requireSupabaseClient();
  const { data, error } = await client
    .from('community_posts')
    .select(DASHBOARD_POST_SELECT)
    .order('created_at', { ascending: false })
    .limit(5);

  if (error) {
    throw new Error(
      friendlySupabaseError(error, 'Unable to load community posts right now.'),
    );
  }

  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const author = firstEmbed(row.author);
    return {
      id: String(row.id ?? ''),
      title: String(row.title ?? 'Untitled post'),
      tag: String(row.tag ?? 'Show & Tell'),
      created_at: String(row.created_at ?? ''),
      author_id: String(author?.id ?? row.author_id ?? ''),
      author_name: String(author?.full_name ?? 'DevPulse Member'),
      author_role: String(author?.role ?? 'student'),
      author_avatar_url:
        typeof author?.avatar_url === 'string' && author.avatar_url.length > 0
          ? author.avatar_url
          : null,
      like_count: embedCount(row.post_likes),
      comment_count: embedCount(row.post_comments),
    };
  });
}

export async function fetchDashboardProjectTeams(): Promise<{
  total: number;
  teams: DashboardProjectTeam[];
}> {
  const client = requireSupabaseClient();
  const { data, error, count } = await client
    .from('project_teams')
    .select(
      'id, title, roles_needed, tech_stack, is_open, created_at, owner_id, owner:profiles!project_teams_owner_id_fkey (id, full_name)',
      { count: 'exact' },
    )
    .eq('is_open', true)
    .order('created_at', { ascending: false })
    .limit(3);

  if (error) {
    throw new Error(
      friendlySupabaseError(error, 'Unable to load project teams right now.'),
    );
  }

  const teams = ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const owner = firstEmbed(row.owner);
    return {
      id: String(row.id ?? ''),
      title: String(row.title ?? 'Untitled project'),
      roles_needed: asStringArray(row.roles_needed),
      tech_stack: asStringArray(row.tech_stack),
      is_open: row.is_open !== false,
      created_at: String(row.created_at ?? ''),
      owner_id: String(owner?.id ?? row.owner_id ?? ''),
      owner_name: String(owner?.full_name ?? 'DevPulse Member'),
    };
  });

  return { total: typeof count === 'number' ? count : teams.length, teams };
}
