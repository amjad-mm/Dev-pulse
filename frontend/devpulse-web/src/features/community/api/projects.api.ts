import { requireSupabaseClient } from '@/shared/lib/supabase';
import { friendlySupabaseError } from '@/features/auth/lib/auth-errors';

/**
 * Live-compatible community project API.
 *
 * Uses only the existing Supabase tables (`project_teams`, `project_members`,
 * `profiles`) and existing RLS policies. No workflow migration or RPC is
 * required.
 */

export type ProjectWorkflowVersion = 1;
export type CommunityProjectStatus = 'open' | 'closed';
export type ProjectApplicationStatus =
  | 'pending'
  | 'accepted'
  | 'rejected';
export type ProjectReviewDecision = 'accepted' | 'rejected';
export type MemberRecordStatus = 'pending' | 'accepted' | 'rejected';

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
  workflowVersion: ProjectWorkflowVersion;
  projectStatus: CommunityProjectStatus;
  /**
   * The existing `project_teams` table has no member-limit column, so this is
   * always null for persisted projects.
   */
  maxAdditionalMembers: number | null;
  acceptedAdditionalCount: number;
  memberCount: number;
  availableSlots: number | null;
  myApplicationStatus: ProjectApplicationStatus | null;
  isOwner: boolean;
  detailsLocked: boolean;
  createdAt: string;
}

export interface OwnerJoinRequest {
  projectId: string;
  projectTitle: string;
  userId: string;
  userName: string;
  userAvatarUrl: string | null;
  roleRequested: string | null;
  status: MemberRecordStatus;
  createdAt: string;
}

export interface CreateProjectInput {
  title: string;
  description: string;
  rolesNeeded: string[];
  techStack: string[];
  /**
   * Kept for the updated Pitch Project form. The current database schema has
   * no column for this value, so it is validated in the form but not stored.
   */
  maxAdditionalMembers: number;
  repoUrl?: string | null;
}

export interface UpdateProjectInput extends CreateProjectInput {}

export interface ApplyToProjectInput {
  fullName: string;
  batch: string;
  skills: string[];
  contactPhone: string;
  contactEmail: string;
  roleRequested: string;
}

const PROJECT_SELECT = `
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
`;

interface ErrorLike {
  code?: unknown;
  message?: unknown;
}

function errorShape(error: unknown): ErrorLike {
  if (!error || typeof error !== 'object') return {};
  const record = error as Record<string, unknown>;
  return { code: record.code, message: record.message };
}

export function mapProjectError(error: unknown, fallback: string): Error {
  const { code, message } = errorShape(error);
  if (code === 'P0001' && typeof message === 'string' && message.trim()) {
    return new Error(message.trim());
  }
  return new Error(friendlySupabaseError(error, fallback));
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : null;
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

export function isProjectApplicationStatus(
  value: unknown,
): value is ProjectApplicationStatus {
  return value === 'pending' || value === 'accepted' || value === 'rejected';
}

function mapCommunityProject(
  row: Record<string, unknown>,
  userId: string | null,
): CommunityProject {
  const owner = unwrapEmbed(row.owner);
  const members = Array.isArray(row.project_members)
    ? (row.project_members as Array<Record<string, unknown>>)
    : [];
  const acceptedAdditionalCount = members.filter(
    (member) => member.status === 'accepted',
  ).length;
  const mine = userId
    ? members.find((member) => member.user_id === userId)
    : undefined;
  const myStatus = isProjectApplicationStatus(mine?.status)
    ? mine.status
    : null;
  const isOpen = row.is_open !== false;
  const ownerId = asString(row.owner_id);

  return {
    id: asString(row.id),
    ownerId,
    ownerName: asString(owner?.full_name, 'DevPulse Member'),
    ownerRole: asString(owner?.role, 'student'),
    ownerAvatarUrl: asNullableString(owner?.avatar_url),
    title: asString(row.title, 'Untitled project'),
    description: asString(row.description),
    rolesNeeded: asStringArray(row.roles_needed),
    techStack: asStringArray(row.tech_stack),
    repoUrl: asNullableString(row.repo_url),
    isOpen,
    workflowVersion: 1,
    projectStatus: isOpen ? 'open' : 'closed',
    maxAdditionalMembers: null,
    acceptedAdditionalCount,
    memberCount: acceptedAdditionalCount + 1,
    availableSlots: null,
    myApplicationStatus: myStatus,
    isOwner: Boolean(userId) && ownerId === userId,
    detailsLocked: false,
    createdAt: asString(row.created_at),
  };
}

function sortProjectRows(
  rows: Array<Record<string, unknown>>,
): Array<Record<string, unknown>> {
  return [...rows].sort((left, right) => {
    const leftTime = Date.parse(asString(left.created_at));
    const rightTime = Date.parse(asString(right.created_at));
    if (Number.isFinite(leftTime) && Number.isFinite(rightTime)) {
      if (rightTime !== leftTime) return rightTime - leftTime;
    }
    return asString(right.id).localeCompare(asString(left.id));
  });
}

export const COMMUNITY_PROJECTS_PAGE_SIZE = 24;

export interface CommunityProjectPage {
  items: CommunityProject[];
  nextOffset: number | null;
}

/**
 * Deterministic pagination directly against `public.project_teams` with the
 * existing `project_members` and `profiles` embeds. No RPC dependency.
 */
export async function fetchCommunityProjectsPage(
  userId: string | null,
  offset = 0,
  limit = COMMUNITY_PROJECTS_PAGE_SIZE,
): Promise<CommunityProjectPage> {
  const client = requireSupabaseClient();
  const safeOffset = Number.isFinite(offset)
    ? Math.max(0, Math.floor(offset))
    : 0;
  const safeLimit = Number.isFinite(limit)
    ? Math.min(Math.max(1, Math.floor(limit)), 99)
    : COMMUNITY_PROJECTS_PAGE_SIZE;

  const { data, error } = await client
    .from('project_teams')
    .select(PROJECT_SELECT)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(safeOffset, safeOffset + safeLimit);

  if (error) {
    throw mapProjectError(error, 'Unable to load project teams.');
  }

  const rows = (data ?? []) as Array<Record<string, unknown>>;
  const hasMore = rows.length > safeLimit;
  const pageRows = hasMore ? rows.slice(0, safeLimit) : rows;

  return {
    items: pageRows.map((row) => mapCommunityProject(row, userId)),
    nextOffset: hasMore ? safeOffset + safeLimit : null,
  };
}

/**
 * Returns every project the signed-in user owns or has a join-request/
 * membership row for. Uses two existing-table queries instead of an RPC.
 */
export async function fetchMyCommunityProjects(
  userId: string,
): Promise<CommunityProject[]> {
  const client = requireSupabaseClient();

  const { data: ownedData, error: ownedError } = await client
    .from('project_teams')
    .select(PROJECT_SELECT)
    .eq('owner_id', userId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });

  if (ownedError) {
    throw mapProjectError(ownedError, 'Unable to load your projects.');
  }

  const { data: memberData, error: memberError } = await client
    .from('project_members')
    .select('project_id')
    .eq('user_id', userId);

  if (memberError) {
    throw mapProjectError(memberError, 'Unable to load your projects.');
  }

  const ownedRows = (ownedData ?? []) as Array<Record<string, unknown>>;
  const ownedIds = new Set(ownedRows.map((row) => asString(row.id)));
  const memberProjectIds = Array.from(
    new Set(
      ((memberData ?? []) as Array<Record<string, unknown>>)
        .map((row) => asString(row.project_id))
        .filter(Boolean),
    ),
  ).filter((projectId) => !ownedIds.has(projectId));

  let memberRows: Array<Record<string, unknown>> = [];
  if (memberProjectIds.length > 0) {
    const { data: membershipData, error: membershipError } = await client
      .from('project_teams')
      .select(PROJECT_SELECT)
      .in('id', memberProjectIds)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

    if (membershipError) {
      throw mapProjectError(
        membershipError,
        'Unable to load your projects.',
      );
    }
    memberRows = (membershipData ?? []) as Array<Record<string, unknown>>;
  }

  return sortProjectRows([...ownedRows, ...memberRows]).map((row) =>
    mapCommunityProject(row, userId),
  );
}

export async function fetchOpenCommunityProjectCount(): Promise<number> {
  const client = requireSupabaseClient();
  const { count, error } = await client
    .from('project_teams')
    .select('id', { count: 'exact', head: true })
    .eq('is_open', true);

  if (error) {
    throw mapProjectError(error, 'Unable to load project counts.');
  }
  return Math.max(0, Math.floor(count ?? 0));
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
    throw mapProjectError(error, 'Unable to load join requests.');
  }

  return ((data ?? []) as Array<Record<string, unknown>>)
    .map((row) => {
      const project = unwrapEmbed(row.project_teams);
      const member = unwrapEmbed(row.profiles);
      const rawStatus = String(row.status ?? 'pending');
      return {
        projectId: asString(row.project_id),
        projectTitle: asString(project?.title, 'Project team'),
        userId: asString(row.user_id),
        userName: asString(member?.full_name, 'DevPulse Member'),
        userAvatarUrl: asNullableString(member?.avatar_url),
        roleRequested: asNullableString(row.role_requested),
        status: rawStatus === 'accepted' || rawStatus === 'rejected'
          ? rawStatus
          : 'pending',
        createdAt: asString(row.created_at),
      } satisfies OwnerJoinRequest;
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
      title: input.title.trim(),
      description: input.description.trim(),
      roles_needed: input.rolesNeeded,
      tech_stack: input.techStack,
      repo_url: input.repoUrl?.trim() ?? '',
      is_open: true,
    })
    .select('id')
    .single();

  if (error) {
    throw mapProjectError(error, 'Unable to publish your project.');
  }
  const id = asString((data as Record<string, unknown> | null)?.id);
  if (!id) throw new Error('Unable to publish your project. Please try again.');
  return id;
}

export async function updateCommunityProject(
  projectId: string,
  input: UpdateProjectInput,
): Promise<void> {
  const client = requireSupabaseClient();
  const { error } = await client
    .from('project_teams')
    .update({
      title: input.title.trim(),
      description: input.description.trim(),
      roles_needed: input.rolesNeeded,
      tech_stack: input.techStack,
      repo_url: input.repoUrl?.trim() ?? '',
    })
    .eq('id', projectId)
    .select('id')
    .single();

  if (error) {
    throw mapProjectError(error, 'Unable to update this project.');
  }
}

export async function setCommunityProjectClosed(
  projectId: string,
  closed: boolean,
): Promise<void> {
  const client = requireSupabaseClient();
  const { error } = await client
    .from('project_teams')
    .update({ is_open: !closed })
    .eq('id', projectId)
    .select('id')
    .single();

  if (error) {
    throw mapProjectError(
      error,
      closed
        ? 'Unable to close this project.'
        : 'Unable to reopen this project.',
    );
  }
}

export async function deleteCommunityProject(projectId: string): Promise<void> {
  const client = requireSupabaseClient();
  const { error } = await client
    .from('project_teams')
    .delete()
    .eq('id', projectId)
    .select('id')
    .single();

  if (error) {
    throw mapProjectError(error, 'Unable to delete this project.');
  }
}

/**
 * Submits a join request using the existing `project_members` table and
 * existing insert/update RLS policies. Only `project_id`, `user_id`,
 * `role_requested`, and `status` exist in the current schema; the other
 * updated form fields are validated in the UI but cannot be persisted here.
 */
export async function applyToCommunityProject(
  projectId: string,
  userId: string,
  input: ApplyToProjectInput,
): Promise<void> {
  const client = requireSupabaseClient();
  const { error } = await client
    .from('project_members')
    .upsert(
      {
        project_id: projectId,
        user_id: userId,
        role_requested: input.roleRequested.trim() || 'Developer',
        status: 'pending',
      },
      { onConflict: 'project_id,user_id' },
    )
    .select('project_id')
    .single();

  if (error) {
    throw mapProjectError(error, 'Unable to send your join request.');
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
    .eq('user_id', userId)
    .eq('status', 'pending')
    .select('project_id')
    .single();

  if (error) {
    throw mapProjectError(error, 'Unable to withdraw your join request.');
  }
}

export async function reviewProjectJoinRequest(
  projectId: string,
  memberId: string,
  status: ProjectReviewDecision,
): Promise<void> {
  const client = requireSupabaseClient();
  const { error } = await client
    .from('project_members')
    .update({ status })
    .eq('project_id', projectId)
    .eq('user_id', memberId)
    .eq('status', 'pending')
    .select('project_id')
    .single();

  if (error) {
    throw mapProjectError(error, 'Unable to update this join request.');
  }
}
