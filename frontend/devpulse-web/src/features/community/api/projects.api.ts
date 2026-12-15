import { requireSupabaseClient } from '@/shared/lib/supabase';
import { friendlySupabaseError } from '@/features/auth/lib/auth-errors';

export type ProjectRequestStatus = 'pending' | 'accepted' | 'rejected';

export interface CommunityProject {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerRole: string;
  ownerAvatarUrl: string | null;
  title: string;
  description: string;
  rolesNeeded: string[];
  techStack: string[];
  repoUrl: string | null;
  isOpen: boolean;
  createdAt: string;
  memberCount: number;
  myRequestStatus: ProjectRequestStatus | null;
  isOwner: boolean;
}

export interface OwnerJoinRequest {
  projectId: string;
  projectTitle: string;
  userId: string;
  userName: string;
  userAvatarUrl: string | null;
  roleRequested: string | null;
  status: ProjectRequestStatus;
  createdAt: string;
}

export interface CreateProjectInput {
  title: string;
  description: string;
  rolesNeeded: string[];
  techStack: string[];
  repoUrl?: string;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function unwrapEmbed(value: unknown): Record<string, unknown> | null {
  if (!value) return null;
  if (Array.isArray(value)) {
    const first = value[0];
    return first && typeof first === 'object'
      ? (first as Record<string, unknown>)
      : null;
  }
  return typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function mapError(error: unknown, fallback: string): Error {
  return new Error(friendlySupabaseError(error, fallback));
}

function isRequestStatus(value: unknown): value is ProjectRequestStatus {
  return value === 'pending' || value === 'accepted' || value === 'rejected';
}

export async function fetchCommunityProjects(
  userId: string,
): Promise<CommunityProject[]> {
  const client = requireSupabaseClient();
  const { data, error } = await client
    .from('project_teams')
    .select(
      `
      id,
      owner_id,
      title,
      description,
      roles_needed,
      tech_stack,
      repo_url,
      is_open,
      created_at,
      owner:profiles!project_teams_owner_id_fkey (id, full_name, role, avatar_url),
      project_members (user_id, status)
    `,
    )
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    throw mapError(error, 'Unable to load project teams.');
  }

  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const owner = unwrapEmbed(row.owner);
    const members = Array.isArray(row.project_members)
      ? (row.project_members as Array<Record<string, unknown>>)
      : [];
    const acceptedCount = members.filter(
      (member) => member.status === 'accepted',
    ).length;
    const mine = members.find((member) => member.user_id === userId);
    const myStatus = mine && isRequestStatus(mine.status) ? mine.status : null;

    return {
      id: String(row.id ?? ''),
      ownerId: String(row.owner_id ?? ''),
      ownerName: String(owner?.full_name ?? 'DevPulse Member'),
      ownerRole: String(owner?.role ?? 'student'),
      ownerAvatarUrl:
        typeof owner?.avatar_url === 'string' && owner.avatar_url.length > 0
          ? owner.avatar_url
          : null,
      title: String(row.title ?? 'Untitled project'),
      description: String(row.description ?? ''),
      rolesNeeded: asStringArray(row.roles_needed),
      techStack: asStringArray(row.tech_stack),
      repoUrl:
        typeof row.repo_url === 'string' && row.repo_url.trim().length > 0
          ? row.repo_url.trim()
          : null,
      isOpen: row.is_open !== false,
      createdAt: String(row.created_at ?? ''),
      memberCount: acceptedCount,
      myRequestStatus: myStatus,
      isOwner: String(row.owner_id ?? '') === userId,
    };
  });
}

export async function fetchOwnerJoinRequests(
  ownerId: string,
): Promise<OwnerJoinRequest[]> {
  const client = requireSupabaseClient();
  const { data, error } = await client
    .from('project_members')
    .select(
      `
      project_id,
      user_id,
      role_requested,
      status,
      created_at,
      project_teams!inner (id, title, owner_id),
      profiles!project_members_user_id_fkey (full_name, avatar_url)
    `,
    )
    .eq('status', 'pending')
    .eq('project_teams.owner_id', ownerId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    throw mapError(error, 'Unable to load join requests.');
  }

  return ((data ?? []) as Array<Record<string, unknown>>)
    .map((row) => {
      const project = unwrapEmbed(row.project_teams);
      const member = unwrapEmbed(row.profiles);
      const rawStatus = String(row.status ?? 'pending');
      return {
        projectId: String(row.project_id ?? ''),
        projectTitle: String(project?.title ?? 'Project team'),
        userId: String(row.user_id ?? ''),
        userName: String(member?.full_name ?? 'DevPulse Member'),
        userAvatarUrl:
          typeof member?.avatar_url === 'string' && member.avatar_url.length > 0
            ? member.avatar_url
            : null,
        roleRequested:
          typeof row.role_requested === 'string' && row.role_requested.length > 0
            ? row.role_requested
            : null,
        status: isRequestStatus(rawStatus) ? rawStatus : 'pending',
        createdAt: String(row.created_at ?? ''),
      };
    })
    .filter((request) => Boolean(request.projectId) && Boolean(request.userId));
}

export async function createCommunityProject(
  userId: string,
  input: CreateProjectInput,
): Promise<string> {
  const client = requireSupabaseClient();
  const { data, error } = await client
    .from('project_teams')
    .insert({
      owner_id: userId,
      title: input.title,
      description: input.description,
      roles_needed: input.rolesNeeded,
      tech_stack: input.techStack,
      repo_url: input.repoUrl?.trim() ?? '',
      is_open: true,
    })
    .select('id')
    .single();

  if (error) {
    throw mapError(error, 'Unable to publish your project.');
  }
  const id = String((data as { id?: unknown } | null)?.id ?? '');
  if (!id) throw new Error('Unable to publish your project. Please try again.');
  return id;
}

export async function requestToJoinProject(
  projectId: string,
  userId: string,
  roleRequested: string,
): Promise<void> {
  const client = requireSupabaseClient();
  const { error } = await client.from('project_members').upsert(
    {
      project_id: projectId,
      user_id: userId,
      role_requested: roleRequested,
      status: 'pending',
    },
    { onConflict: 'project_id,user_id' },
  );
  if (error) {
    throw mapError(error, 'Unable to send your join request.');
  }
}

export async function reviewProjectJoinRequest(
  projectId: string,
  memberId: string,
  status: 'accepted' | 'rejected',
): Promise<void> {
  const client = requireSupabaseClient();
  const { error } = await client
    .from('project_members')
    .update({ status })
    .eq('project_id', projectId)
    .eq('user_id', memberId);
  if (error) {
    throw mapError(error, 'Unable to update this join request.');
  }
}

export async function withdrawProjectJoinRequest(
  projectId: string,
  userId: string,
): Promise<void> {
  const client = requireSupabaseClient();
  const { error } = await client
    .from('project_members')
    .update({ status: 'rejected' })
    .eq('project_id', projectId)
    .eq('user_id', userId);
  if (error) {
    throw mapError(error, 'Unable to withdraw your join request.');
  }
}
