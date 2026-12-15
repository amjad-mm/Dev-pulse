import { requireSupabaseClient } from '@/shared/lib/supabase';
import { friendlySupabaseError } from '@/features/auth/lib/auth-errors';
import type { EditableProfilePatch } from '@/features/auth/types';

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

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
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

export async function fetchProfileRank(userId: string): Promise<number | null> {
  const client = requireSupabaseClient();
  const { data, error } = await client
    .from('leaderboard_view')
    .select('rank')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(
      friendlySupabaseError(error, 'Unable to load your leaderboard rank.'),
    );
  }
  if (!data) return null;
  const rank = (data as { rank?: unknown }).rank;
  return typeof rank === 'number' ? rank : null;
}

export async function fetchProfileProjects(
  userId: string,
): Promise<ProfileProject[]> {
  const client = requireSupabaseClient();
  const [ownedRes, joinedRes] = await Promise.all([
    client
      .from('project_teams')
      .select(
        'id, title, description, tech_stack, roles_needed, is_open, created_at, owner_id',
      )
      .eq('owner_id', userId)
      .order('created_at', { ascending: false })
      .limit(12),
    client
      .from('project_members')
      .select(
        'status, project_teams!inner(id, title, description, tech_stack, roles_needed, is_open, created_at, owner_id)',
      )
      .eq('user_id', userId)
      .eq('status', 'accepted')
      .order('created_at', { ascending: false })
      .limit(12),
  ]);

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
