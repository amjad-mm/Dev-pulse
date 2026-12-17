import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseClient } from '@/shared/lib/supabase';
import { friendlySupabaseError } from '@/features/auth/lib/auth-errors';
import type {
  Page,
  ProjectCategory,
  ProjectDetail,
  ProjectMember,
  ProjectUser,
} from '@/features/projects/types';
import type {
  ActivityPage,
  CreateMilestoneInput,
  CreateTaskInput,
  ProjectActivity,
  ProjectMemberDetails,
  ProjectMilestone,
  ProjectStats,
  ProjectTask,
  ProjectTeam,
  ProjectTeamMember,
  ProjectWorkspace,
  TaskListParams,
  TaskPage,
  UpdateMilestoneInput,
  UpdateTaskInput,
} from '../types';

export type WorkspaceErrorCode = 'forbidden' | 'not_found';

export class WorkspaceAccessError extends Error {
  readonly code: WorkspaceErrorCode;

  constructor(code: WorkspaceErrorCode, message: string) {
    super(message);
    this.name = 'WorkspaceAccessError';
    this.code = code;
  }
}

interface ProjectRow {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  roles_needed: string[];
  tech_stack: string[];
  repo_url: string | null;
  is_open: boolean;
  created_at: string;
}

interface MemberRow {
  userId: string;
  roleRequested: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
  user: ProjectUser;
}

function mapError(error: unknown, fallback: string): Error {
  if (error instanceof WorkspaceAccessError) return error;
  return new Error(friendlySupabaseError(error, fallback));
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : null;
}

function normalizeSkills(value: unknown): string[] {
  return asStringArray(value)
    .map((skill) => skill.trim())
    .filter(Boolean);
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

function mapUser(raw: Record<string, unknown> | null): ProjectUser {
  return {
    id: String(raw?.id ?? ''),
    fullName: String(raw?.full_name ?? 'DevPulse Member'),
    role: String(raw?.role ?? 'student'),
    avatarUrl:
      typeof raw?.avatar_url === 'string' && raw.avatar_url.trim().length > 0
        ? raw.avatar_url.trim()
        : null,
  };
}

function normalizeMemberStatus(value: unknown): MemberRow['status'] {
  return value === 'accepted' || value === 'rejected' ? value : 'pending';
}

async function fetchProjectRecord(
  client: SupabaseClient,
  projectId: string,
): Promise<{ row: ProjectRow; owner: ProjectUser; members: MemberRow[] }> {
  const { data: projectData, error: projectError } = await client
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
      owner:profiles!project_teams_owner_id_fkey (id, full_name, role, avatar_url)
    `,
    )
    .eq('id', projectId)
    .maybeSingle();

  if (projectError) {
    throw mapError(projectError, 'Unable to load this project.');
  }
  if (!projectData) {
    throw new WorkspaceAccessError(
      'not_found',
      'This project does not exist or was removed.',
    );
  }

  const raw = projectData as Record<string, unknown>;
  const owner = mapUser(unwrapEmbed(raw.owner));
  const row: ProjectRow = {
    id: String(raw.id ?? ''),
    owner_id: String(raw.owner_id ?? ''),
    title: String(raw.title ?? 'Untitled project'),
    description: String(raw.description ?? ''),
    roles_needed: asStringArray(raw.roles_needed),
    tech_stack: asStringArray(raw.tech_stack),
    repo_url:
      typeof raw.repo_url === 'string' && raw.repo_url.trim().length > 0
        ? raw.repo_url.trim()
        : null,
    is_open: raw.is_open !== false,
    created_at: String(raw.created_at ?? ''),
  };

  const { data: memberData, error: memberError } = await client
    .from('project_members')
    .select(
      `
      user_id,
      role_requested,
      status,
      created_at,
      member:profiles!project_members_user_id_fkey (id, full_name, role, avatar_url)
    `,
    )
    .eq('project_id', projectId)
    .order('created_at', { ascending: true });

  if (memberError) {
    throw mapError(memberError, 'Unable to load the project team.');
  }

  const members: MemberRow[] = (
    (memberData ?? []) as Array<Record<string, unknown>>
  ).map((member) => {
    const profile = unwrapEmbed(member.member);
    const userId = String(member.user_id ?? '');
    return {
      userId,
      roleRequested:
        typeof member.role_requested === 'string' &&
        member.role_requested.trim().length > 0
          ? member.role_requested.trim()
          : 'Member',
      status: normalizeMemberStatus(member.status),
      createdAt: String(member.created_at ?? ''),
      user: mapUser(profile ? { ...profile, id: profile.id ?? userId } : null),
    };
  });

  return { row, owner, members };
}

async function fetchSignedInUserId(client: SupabaseClient): Promise<string> {
  const { data, error } = await client.auth.getUser();
  const userId = data.user?.id;
  if (error || !userId) {
    throw new Error('Please sign in to open a project workspace.');
  }
  return userId;
}

function buildTeamMembers(
  owner: ProjectUser,
  ownerJoinedAt: string,
  members: MemberRow[],
): ProjectTeamMember[] {
  const accepted = members.filter(
    (member) =>
      member.status === 'accepted' && member.userId !== owner.id,
  );
  return [
    {
      id: owner.id,
      user: owner,
      membershipRole: 'Owner',
      joinedAt: ownerJoinedAt,
      assignedTasks: 0,
      completedTasks: 0,
      isOwner: true,
    },
    ...accepted.map((member) => ({
      id: member.userId,
      user: member.user,
      membershipRole: member.roleRequested,
      joinedAt: member.createdAt,
      assignedTasks: 0,
      completedTasks: 0,
      isOwner: false,
    })),
  ];
}

function buildStats(memberContributions: ProjectTeamMember[]): ProjectStats {
  return {
    totalTasks: 0,
    todoTasks: 0,
    inProgressTasks: 0,
    inReviewTasks: 0,
    completedTasks: 0,
    overdueTasks: 0,
    progressPercent: 0,
    totalMilestones: 0,
    upcomingMilestones: 0,
    inProgressMilestones: 0,
    completedMilestones: 0,
    memberContributions: memberContributions.map((member) => ({
      membershipId: member.id,
      user: member.user,
      membershipRole: member.membershipRole,
      joinedAt: member.joinedAt,
      assignedTasks: 0,
      completedTasks: 0,
    })),
  };
}

function projectCategoryFor(_techStack: string[]): ProjectCategory {
  return 'Other';
}

function unsupported(feature: string): never {
  throw new Error(`${feature} are not supported by the current database schema.`);
}

function emptyPage<T>(page: number, pageSize: number): Page<T> {
  return { items: [], page, pageSize, total: 0, hasNext: false };
}

export const workspaceApi = {
  get: async (projectId: string): Promise<ProjectWorkspace> => {
    const client = requireSupabaseClient();
    const viewerId = await fetchSignedInUserId(client);
    const { row, owner, members } = await fetchProjectRecord(
      client,
      projectId,
    );

    const isOwner = row.owner_id === viewerId;
    const viewerMember = members.find(
      (member) => member.userId === viewerId,
    );
    const isAcceptedMember = viewerMember?.status === 'accepted';
    if (!isOwner && !isAcceptedMember) {
      throw new WorkspaceAccessError(
        'forbidden',
        'Only the project owner and accepted team members can open this workspace. Ask the owner for an invitation.',
      );
    }

    const teamMembers = buildTeamMembers(owner, row.created_at, members);
    const pendingRequestCount = members.filter(
      (member) => member.status === 'pending',
    ).length;

    const projectMembers: ProjectMember[] = teamMembers.map((member) => ({
      id: member.id,
      user: member.user,
      membershipRole: member.membershipRole,
      joinedAt: member.joinedAt,
    }));

    const project: ProjectDetail = {
      id: row.id,
      owner,
      title: row.title,
      summary: row.description,
      description: row.description,
      problem: row.repo_url,
      goals: null,
      category: projectCategoryFor(row.tech_stack),
      technologies: row.tech_stack,
      requiredSkills: row.roles_needed,
      expectedDuration: '',
      weeklyCommitment: '',
      desiredTeamSize: teamMembers.length,
      availablePositions: 0,
      status: row.is_open ? 'open' : 'closed',
      memberCount: teamMembers.length,
      pendingRequestCount,
      createdAt: row.created_at,
      updatedAt: row.created_at,
      isOwner,
      isMember: true,
      canRequest: false,
      myRequestStatus: isOwner
        ? null
        : isAcceptedMember
          ? 'accepted'
          : viewerMember?.status ?? null,
      membershipRole: isOwner
        ? 'Owner'
        : viewerMember?.roleRequested ?? 'Member',
      joinedAt: isOwner ? row.created_at : viewerMember?.createdAt ?? null,
      members: projectMembers,
    };

    return {
      project,
      stats: buildStats(teamMembers),
      milestones: [],
      recentActivity: [],
      membershipRole: project.membershipRole ?? 'Member',
      isOwner,
      canManage: isOwner,
      viewerId,
    };
  },

  getOverview: (projectId: string): Promise<ProjectWorkspace> =>
    workspaceApi.get(projectId),

  getStats: async (projectId: string): Promise<ProjectStats> => {
    const workspace = await workspaceApi.get(projectId);
    return workspace.stats;
  },

  getTeam: async (projectId: string): Promise<ProjectTeam> => {
    const client = requireSupabaseClient();
    await fetchSignedInUserId(client);
    const { row, owner, members } = await fetchProjectRecord(
      client,
      projectId,
    );
    return {
      projectId: row.id,
      owner,
      members: buildTeamMembers(owner, row.created_at, members),
    };
  },

  /**
   * Private team-member details for the project owner (or super admin).
   *
   * The existing schema has no join-request snapshot/contact storage, so this
   * reads the available profile fields (`full_name`, `email`, `batch_code`,
   * `skills`, `avatar_url`) only after verifying ownership and accepted team
   * membership. `phone` remains null because no compatible column exists.
   */
  getMemberDetails: async (
    projectId: string,
    memberId: string,
  ): Promise<ProjectMemberDetails> => {
    const client = requireSupabaseClient();
    const viewerId = await fetchSignedInUserId(client);

    const { data: projectData, error: projectError } = await client
      .from('project_teams')
      .select('id, owner_id, created_at')
      .eq('id', projectId)
      .maybeSingle();

    if (projectError) {
      throw mapError(projectError, 'Unable to load this project.');
    }
    if (!projectData) {
      throw new WorkspaceAccessError(
        'not_found',
        'This project does not exist or was removed.',
      );
    }

    const projectRecord = projectData as Record<string, unknown>;
    const ownerId = String(projectRecord.owner_id ?? '');
    let viewerCanViewDetails = viewerId === ownerId;

    if (!viewerCanViewDetails) {
      const { data: viewerProfile, error: viewerProfileError } = await client
        .from('profiles')
        .select('role')
        .eq('id', viewerId)
        .maybeSingle();

      if (viewerProfileError) {
        throw mapError(
          viewerProfileError,
          'Unable to verify your workspace access.',
        );
      }
      viewerCanViewDetails =
        (viewerProfile as Record<string, unknown> | null)?.role ===
        'super_admin';
    }

    if (!viewerCanViewDetails) {
      throw new WorkspaceAccessError(
        'forbidden',
        'Only the project owner or an administrator can view member contact details.',
      );
    }

    const isOwner = memberId === ownerId;
    let profile: Record<string, unknown> | null = null;
    let roleRequested: string | null = null;
    let joinedAt: string | null = null;

    if (isOwner) {
      const { data: ownerProfileData, error: ownerProfileError } =
        await client
          .from('profiles')
          .select('id, full_name, email, batch_code, skills, avatar_url')
          .eq('id', ownerId)
          .maybeSingle();

      if (ownerProfileError) {
        throw mapError(ownerProfileError, 'Unable to load this member.');
      }
      profile = (ownerProfileData as Record<string, unknown> | null) ?? null;
      roleRequested = 'Project owner';
      joinedAt = asNullableString(projectRecord.created_at);
    } else {
      const { data: memberData, error: memberError } = await client
        .from('project_members')
        .select(
          `
          role_requested,
          status,
          created_at,
          member:profiles!project_members_user_id_fkey (id, full_name, email, batch_code, skills, avatar_url)
        `,
        )
        .eq('project_id', projectId)
        .eq('user_id', memberId)
        .eq('status', 'accepted')
        .maybeSingle();

      if (memberError) {
        throw mapError(memberError, 'Unable to load this member.');
      }
      if (!memberData) {
        throw new WorkspaceAccessError(
          'not_found',
          'This member is not part of the project team.',
        );
      }

      const memberRecord = memberData as Record<string, unknown>;
      profile = unwrapEmbed(memberRecord.member);
      roleRequested = asNullableString(memberRecord.role_requested);
      joinedAt = asNullableString(memberRecord.created_at);
    }

    return {
      userId: memberId,
      fullName: asNullableString(profile?.full_name),
      email: asNullableString(profile?.email),
      phone: null,
      batch: asNullableString(profile?.batch_code),
      skills: normalizeSkills(profile?.skills),
      avatarUrl: asNullableString(profile?.avatar_url),
      roleRequested,
      joinedAt,
      isOwner,
    };
  },

  removeMember: async (projectId: string, memberId: string): Promise<void> => {
    const client = requireSupabaseClient();
    const { error } = await client
      .from('project_members')
      .update({ status: 'rejected' })
      .eq('project_id', projectId)
      .eq('user_id', memberId)
      .eq('status', 'accepted');
    if (error) {
      throw mapError(error, 'Unable to remove this member.');
    }
  },

  leave: async (projectId: string): Promise<void> => {
    const client = requireSupabaseClient();
    const userId = await fetchSignedInUserId(client);
    const { error } = await client
      .from('project_members')
      .update({ status: 'rejected' })
      .eq('project_id', projectId)
      .eq('user_id', userId);
    if (error) {
      throw mapError(error, 'Unable to leave this project.');
    }
  },

  transferOwnership: async (
    projectId: string,
    memberId: string,
  ): Promise<void> => {
    const client = requireSupabaseClient();
    const { error } = await client
      .from('project_teams')
      .update({ owner_id: memberId })
      .eq('id', projectId);
    if (error) {
      throw mapError(error, 'Unable to transfer ownership.');
    }
  },

  listTasks: async (
    _projectId: string,
    params: TaskListParams,
  ): Promise<TaskPage> => {
    requireSupabaseClient();
    return emptyPage<ProjectTask>(params.page, params.pageSize);
  },

  getTask: async (
    _projectId: string,
    _taskId: string,
  ): Promise<ProjectTask> => {
    return unsupported('Task records');
  },

  createTask: async (
    _projectId: string,
    _input: CreateTaskInput,
  ): Promise<ProjectTask> => {
    return unsupported('Tasks');
  },

  updateTask: async (
    _projectId: string,
    _taskId: string,
    _input: UpdateTaskInput,
  ): Promise<ProjectTask> => {
    return unsupported('Tasks');
  },

  deleteTask: async (_projectId: string, _taskId: string): Promise<void> => {
    return unsupported('Tasks');
  },

  listMilestones: async (_projectId: string): Promise<ProjectMilestone[]> => {
    requireSupabaseClient();
    return [];
  },

  createMilestone: async (
    _projectId: string,
    _input: CreateMilestoneInput,
  ): Promise<ProjectMilestone> => {
    return unsupported('Milestones');
  },

  updateMilestone: async (
    _projectId: string,
    _milestoneId: string,
    _input: UpdateMilestoneInput,
  ): Promise<ProjectMilestone> => {
    return unsupported('Milestones');
  },

  deleteMilestone: async (
    _projectId: string,
    _milestoneId: string,
  ): Promise<void> => {
    return unsupported('Milestones');
  },

  listActivity: async (
    _projectId: string,
    page: number,
    pageSize: number,
  ): Promise<ActivityPage> => {
    requireSupabaseClient();
    return emptyPage<ProjectActivity>(page, pageSize);
  },
};
