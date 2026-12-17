import { requireSupabaseClient } from '@/shared/lib/supabase';
import { friendlySupabaseError } from '@/features/auth/lib/auth-errors';
import type { EditableProfilePatch, ProfileRole } from '@/features/auth/types';
import { isValidUuid } from '@/utils/career-safety';

export interface ActivityLogEntry {
  id: string;
  action_type: string;
  points: number;
  reference_id: string;
  created_at: string;
}

export interface ProfileProject {
  id: string;
  title: string;
  description: string;
  techStack: string[];
  rolesNeeded: string[];
  isOpen: boolean;
  createdAt: string;
  isOwner: boolean;
}

/**
 * Strictly the public, non-sensitive profile columns. Email, resume data,
 * account controls, roles' admin flags, and private settings are never
 * selected by public-profile queries.
 */
export const PUBLIC_PROFILE_SELECT =
  'id, full_name, username, avatar_url, role, domain, batch_code, bio, skills, city, github_url, linkedin_url, leetcode_url, portfolio_url, total_xp, current_streak, last_active_date, created_at';

export interface PublicProfile {
  id: string;
  full_name: string;
  username: string | null;
  avatar_url: string | null;
  role: ProfileRole;
  domain: string | null;
  batch_code: string | null;
  bio: string;
  skills: string[];
  city: string | null;
  github_url: string | null;
  linkedin_url: string | null;
  leetcode_url: string | null;
  portfolio_url: string | null;
  total_xp: number;
  current_streak: number;
  last_active_date: string | null;
  created_at: string;
}

export interface PublicProfileStats {
  challengesSolved: number;
  ownedProjects: number;
  joinedProjects: number;
  totalProjects: number;
}

const PROFILE_ROLES: ProfileRole[] = ['student', 'mentor', 'super_admin'];

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
}

function asOptionalTrimmed(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : null;
}

function asNonNegativeInt(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? Math.floor(numeric) : 0;
}

export function isValidProfileUserId(
  value: string | null | undefined,
): value is string {
  return isValidUuid(value);
}

export async function fetchProfileActivity(
  userId: string,
  sinceIso: string,
): Promise<ActivityLogEntry[]> {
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

export async function fetchProfileRank(
  userId: string,
  signal?: AbortSignal,
): Promise<number | null> {
  const client = requireSupabaseClient();
  const baseQuery = client
    .from('leaderboard_view')
    .select('rank')
    .eq('id', userId);
  const query = signal ? baseQuery.abortSignal(signal) : baseQuery;
  const { data, error } = await query.maybeSingle();

  if (error) {
    throw new Error(
      friendlySupabaseError(error, 'Unable to load your leaderboard rank.'),
    );
  }
  if (!data) return null;
  const rank = (data as { rank?: unknown }).rank;
  return typeof rank === 'number' ? rank : null;
}

export async function fetchPublicProfile(
  userId: string,
  signal?: AbortSignal,
): Promise<PublicProfile | null> {
  const normalizedId = userId?.trim();
  if (!isValidUuid(normalizedId)) return null;

  const client = requireSupabaseClient();
  const baseQuery = client
    .from('profiles')
    .select(PUBLIC_PROFILE_SELECT)
    .eq('id', normalizedId)
    .eq('is_banned', false);
  const query = signal ? baseQuery.abortSignal(signal) : baseQuery;
  const { data, error } = await query.maybeSingle();

  if (error) {
    throw new Error(
      friendlySupabaseError(error, 'Unable to load this profile right now.'),
    );
  }
  if (!data) return null;

  const row = data as Record<string, unknown>;
  const rawRole = asOptionalTrimmed(row.role) ?? 'student';
  const role = PROFILE_ROLES.includes(rawRole as ProfileRole)
    ? (rawRole as ProfileRole)
    : 'student';

  return {
    id: String(row.id ?? ''),
    full_name: asOptionalTrimmed(row.full_name) ?? 'DevPulse Member',
    username: asOptionalTrimmed(row.username),
    avatar_url: asOptionalTrimmed(row.avatar_url),
    role,
    domain: asOptionalTrimmed(row.domain),
    batch_code: asOptionalTrimmed(row.batch_code),
    bio: typeof row.bio === 'string' ? row.bio.trim() : '',
    skills: asStringArray(row.skills),
    city: asOptionalTrimmed(row.city),
    github_url: asOptionalTrimmed(row.github_url),
    linkedin_url: asOptionalTrimmed(row.linkedin_url),
    leetcode_url: asOptionalTrimmed(row.leetcode_url),
    portfolio_url: asOptionalTrimmed(row.portfolio_url),
    total_xp: asNonNegativeInt(row.total_xp),
    current_streak: asNonNegativeInt(row.current_streak),
    last_active_date: asOptionalTrimmed(row.last_active_date),
    created_at: typeof row.created_at === 'string' ? row.created_at : '',
  };
}

export async function fetchPublicProfileStats(
  userId: string,
  signal?: AbortSignal,
): Promise<PublicProfileStats | null> {
  const normalizedId = userId?.trim();
  if (!isValidUuid(normalizedId)) return null;

  const client = requireSupabaseClient();
  let query = client.rpc('get_public_profile_stats', {
    p_user_id: normalizedId,
  });
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;

  if (error) {
    throw new Error(
      friendlySupabaseError(
        error,
        'Unable to load profile statistics right now.',
      ),
    );
  }
  if (!data) return null;

  let raw: unknown = data;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
  }
  if (!raw || typeof raw !== 'object') return null;
  const stats = raw as Record<string, unknown>;

  return {
    challengesSolved: asNonNegativeInt(stats.challenges_solved),
    ownedProjects: asNonNegativeInt(stats.owned_projects),
    joinedProjects: asNonNegativeInt(stats.joined_projects),
    totalProjects: asNonNegativeInt(stats.total_projects),
  };
}

export async function fetchProfileProjects(
  userId: string,
  signal?: AbortSignal,
): Promise<ProfileProject[]> {
  const client = requireSupabaseClient();
  let ownedQuery = client
    .from('project_teams')
    .select(
      'id, title, description, tech_stack, roles_needed, is_open, created_at, owner_id',
    )
    .eq('owner_id', userId)
    .order('created_at', { ascending: false })
    .limit(12);
  let joinedQuery = client
    .from('project_members')
    .select(
      'status, project_teams!inner(id, title, description, tech_stack, roles_needed, is_open, created_at, owner_id)',
    )
    .eq('user_id', userId)
    .eq('status', 'accepted')
    .order('created_at', { ascending: false })
    .limit(12);
  if (signal) {
    ownedQuery = ownedQuery.abortSignal(signal);
    joinedQuery = joinedQuery.abortSignal(signal);
  }
  const [ownedRes, joinedRes] = await Promise.all([ownedQuery, joinedQuery]);

  if (ownedRes.error) {
    throw new Error(
      friendlySupabaseError(ownedRes.error, 'Unable to load your projects.'),
    );
  }
  if (joinedRes.error) {
    throw new Error(
      friendlySupabaseError(joinedRes.error, 'Unable to load your projects.'),
    );
  }

  const projects = new Map<string, ProfileProject>();

  for (const row of (ownedRes.data ?? []) as Array<Record<string, unknown>>) {
    const id = String(row.id ?? '');
    if (!id) continue;
    projects.set(id, {
      id,
      title: String(row.title ?? 'Untitled project'),
      description: String(row.description ?? ''),
      techStack: asStringArray(row.tech_stack),
      rolesNeeded: asStringArray(row.roles_needed),
      isOpen: row.is_open !== false,
      createdAt: String(row.created_at ?? ''),
      isOwner: true,
    });
  }

  for (const row of (joinedRes.data ?? []) as Array<Record<string, unknown>>) {
    const rawProject = row.project_teams;
    const embedded = Array.isArray(rawProject) ? rawProject[0] : rawProject;
    if (!embedded || typeof embedded !== 'object') continue;
    const project = embedded as Record<string, unknown>;
    const id = String(project.id ?? '');
    if (!id || projects.has(id)) continue;
    projects.set(id, {
      id,
      title: String(project.title ?? 'Untitled project'),
      description: String(project.description ?? ''),
      techStack: asStringArray(project.tech_stack),
      rolesNeeded: asStringArray(project.roles_needed),
      isOpen: project.is_open !== false,
      createdAt: String(project.created_at ?? ''),
      isOwner: false,
    });
  }

  return [...projects.values()].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}

const ALLOWED_PATCH_KEYS: Array<keyof EditableProfilePatch> = [
  'full_name',
  'avatar_url',
  'batch_code',
  'domain',
  'bio',
  'skills',
  'city',
  'github_url',
  'linkedin_url',
  'leetcode_url',
];

export async function updateMyProfile(
  userId: string,
  patch: EditableProfilePatch,
): Promise<void> {
  const client = requireSupabaseClient();

  // Guard at runtime: protected columns (total_xp, current_streak, role, ...)
  // can never be sent from the client even by mistake.
  const safePatch: Record<string, unknown> = {};
  for (const key of ALLOWED_PATCH_KEYS) {
    if (patch[key] !== undefined) safePatch[key] = patch[key];
  }

  const { data, error } = await client
    .from('profiles')
    .update(safePatch)
    .eq('id', userId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new Error(
      friendlySupabaseError(error, 'Unable to save your profile changes.'),
    );
  }
  if (!data) {
    throw new Error('We could not find your profile to update. Please try again.');
  }
}
