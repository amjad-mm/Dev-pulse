import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockState = vi.hoisted(() => ({
  from: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock('@/shared/lib/supabase', () => ({
  requireSupabaseClient: () => ({
    from: mockState.from,
    auth: {
      getUser: mockState.getUser,
    },
  }),
}));

import { workspaceApi, WorkspaceAccessError } from '../api/workspace.api';
import { formatMemberDetailValue } from '../utils/format';

interface QueryResult {
  data?: unknown;
  error?: unknown;
  count?: number | null;
}

function createQuery(result: QueryResult) {
  const query: Record<string, unknown> = {};
  const chain = () => query;
  query.select = vi.fn(chain);
  query.eq = vi.fn(chain);
  query.in = vi.fn(chain);
  query.order = vi.fn(chain);
  query.range = vi.fn(chain);
  query.limit = vi.fn(chain);
  query.single = vi.fn(async () => result);
  query.maybeSingle = vi.fn(async () => result);
  query.then = (
    onFulfilled: (value: QueryResult) => unknown,
    onRejected?: (reason: unknown) => unknown,
  ) => Promise.resolve(result).then(onFulfilled, onRejected);
  return query;
}

function selectedColumns(query: Record<string, unknown>): string {
  return String(
    (query.select as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] ?? '',
  );
}

function projectRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'p-1',
    owner_id: 'owner-1',
    title: 'Campus Finder',
    description: 'Helps students find campus events.',
    roles_needed: ['Developer'],
    tech_stack: ['React'],
    repo_url: '',
    is_open: true,
    created_at: '2026-01-01T00:00:00.000Z',
    owner: {
      id: 'owner-1',
      full_name: 'Owner One',
      role: 'student',
      avatar_url: null,
    },
    ...overrides,
  };
}

beforeEach(() => {
  mockState.from.mockReset();
  mockState.getUser.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('workspace member details access', () => {
  it('lets the project owner load an accepted member profile without inventing a phone number', async () => {
    mockState.getUser.mockResolvedValue({
      data: { user: { id: 'owner-1' } },
      error: null,
    });
    const projectQuery = createQuery({
      data: {
        id: 'p-1',
        owner_id: 'owner-1',
        created_at: '2026-01-01T00:00:00.000Z',
      },
      error: null,
    });
    const memberQuery = createQuery({
      data: {
        role_requested: 'Frontend Developer',
        status: 'accepted',
        created_at: '2026-01-02T00:00:00.000Z',
        member: {
          id: 'u-2',
          full_name: 'Applicant Name',
          email: 'applicant@example.com',
          batch_code: 'CSE-2026',
          skills: ['React', ' TypeScript ', ''],
          avatar_url: 'https://example.com/avatar.png',
        },
      },
      error: null,
    });
    mockState.from
      .mockReturnValueOnce(projectQuery)
      .mockReturnValueOnce(memberQuery);

    const details = await workspaceApi.getMemberDetails('p-1', 'u-2');

    expect(mockState.from).toHaveBeenNthCalledWith(1, 'project_teams');
    expect(mockState.from).toHaveBeenNthCalledWith(2, 'project_members');
    expect(selectedColumns(projectQuery)).toBe('id, owner_id, created_at');
    expect(selectedColumns(projectQuery)).not.toContain('email');
    expect(selectedColumns(projectQuery)).not.toContain('phone');
    expect(selectedColumns(memberQuery)).toContain(
      'profiles!project_members_user_id_fkey (id, full_name, email, batch_code, skills, avatar_url)',
    );
    expect(memberQuery.eq).toHaveBeenNthCalledWith(1, 'project_id', 'p-1');
    expect(memberQuery.eq).toHaveBeenNthCalledWith(2, 'user_id', 'u-2');
    expect(memberQuery.eq).toHaveBeenNthCalledWith(3, 'status', 'accepted');
    expect(details).toEqual({
      userId: 'u-2',
      fullName: 'Applicant Name',
      email: 'applicant@example.com',
      phone: null,
      batch: 'CSE-2026',
      skills: ['React', 'TypeScript'],
      avatarUrl: 'https://example.com/avatar.png',
      roleRequested: 'Frontend Developer',
      joinedAt: '2026-01-02T00:00:00.000Z',
      isOwner: false,
    });
  });

  it('lets the owner view their own owner profile details', async () => {
    mockState.getUser.mockResolvedValue({
      data: { user: { id: 'owner-1' } },
      error: null,
    });
    const projectQuery = createQuery({
      data: {
        id: 'p-1',
        owner_id: 'owner-1',
        created_at: '2026-01-01T00:00:00.000Z',
      },
      error: null,
    });
    const profileQuery = createQuery({
      data: {
        id: 'owner-1',
        full_name: 'Owner One',
        email: 'owner@example.com',
        batch_code: 'B24',
        skills: ['Leadership'],
        avatar_url: null,
      },
      error: null,
    });
    mockState.from
      .mockReturnValueOnce(projectQuery)
      .mockReturnValueOnce(profileQuery);

    const details = await workspaceApi.getMemberDetails('p-1', 'owner-1');

    expect(mockState.from).toHaveBeenNthCalledWith(1, 'project_teams');
    expect(mockState.from).toHaveBeenNthCalledWith(2, 'profiles');
    expect(profileQuery.eq).toHaveBeenCalledWith('id', 'owner-1');
    expect(details).toMatchObject({
      userId: 'owner-1',
      fullName: 'Owner One',
      email: 'owner@example.com',
      phone: null,
      batch: 'B24',
      skills: ['Leadership'],
      roleRequested: 'Project owner',
      joinedAt: '2026-01-01T00:00:00.000Z',
      isOwner: true,
    });
  });

  it('blocks regular team members before any private profile details are queried', async () => {
    mockState.getUser.mockResolvedValue({
      data: { user: { id: 'member-2' } },
      error: null,
    });
    const projectQuery = createQuery({
      data: {
        id: 'p-1',
        owner_id: 'owner-1',
        created_at: '2026-01-01T00:00:00.000Z',
      },
      error: null,
    });
    const viewerProfileQuery = createQuery({
      data: { role: 'student' },
      error: null,
    });
    mockState.from
      .mockReturnValueOnce(projectQuery)
      .mockReturnValueOnce(viewerProfileQuery);

    let caught: unknown;
    try {
      await workspaceApi.getMemberDetails('p-1', 'u-2');
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(WorkspaceAccessError);
    expect(caught).toMatchObject({ code: 'forbidden' });

    expect(mockState.from).toHaveBeenCalledTimes(2);
    expect(mockState.from).toHaveBeenNthCalledWith(1, 'project_teams');
    expect(mockState.from).toHaveBeenNthCalledWith(2, 'profiles');
    expect(selectedColumns(projectQuery)).toBe('id, owner_id, created_at');
    expect(selectedColumns(viewerProfileQuery)).toBe('role');
    expect(selectedColumns(viewerProfileQuery)).not.toContain('email');
  });

  it('allows a super admin to review member details', async () => {
    mockState.getUser.mockResolvedValue({
      data: { user: { id: 'admin-1' } },
      error: null,
    });
    const projectQuery = createQuery({
      data: {
        id: 'p-1',
        owner_id: 'owner-1',
        created_at: '2026-01-01T00:00:00.000Z',
      },
      error: null,
    });
    const viewerProfileQuery = createQuery({
      data: { role: 'super_admin' },
      error: null,
    });
    const memberQuery = createQuery({
      data: {
        role_requested: 'Developer',
        status: 'accepted',
        created_at: '2026-01-02T00:00:00.000Z',
        member: {
          id: 'u-2',
          full_name: 'Applicant Name',
          email: 'applicant@example.com',
          batch_code: 'CSE-2026',
          skills: ['React'],
          avatar_url: null,
        },
      },
      error: null,
    });
    mockState.from
      .mockReturnValueOnce(projectQuery)
      .mockReturnValueOnce(viewerProfileQuery)
      .mockReturnValueOnce(memberQuery);

    const details = await workspaceApi.getMemberDetails('p-1', 'u-2');

    expect(mockState.from).toHaveBeenCalledTimes(3);
    expect(details).toMatchObject({
      userId: 'u-2',
      email: 'applicant@example.com',
      isOwner: false,
    });
  });

  it('rejects pending or removed members as team targets', async () => {
    mockState.getUser.mockResolvedValue({
      data: { user: { id: 'owner-1' } },
      error: null,
    });
    const projectQuery = createQuery({
      data: {
        id: 'p-1',
        owner_id: 'owner-1',
        created_at: '2026-01-01T00:00:00.000Z',
      },
      error: null,
    });
    const memberQuery = createQuery({ data: null, error: null });
    mockState.from
      .mockReturnValueOnce(projectQuery)
      .mockReturnValueOnce(memberQuery);

    await expect(
      workspaceApi.getMemberDetails('p-1', 'pending-user'),
    ).rejects.toMatchObject({ code: 'not_found' });
    expect(memberQuery.eq).toHaveBeenCalledWith('status', 'accepted');
  });

  it('maps empty profile fields to null so the UI can show Not provided', async () => {
    mockState.getUser.mockResolvedValue({
      data: { user: { id: 'owner-1' } },
      error: null,
    });
    const projectQuery = createQuery({
      data: {
        id: 'p-1',
        owner_id: 'owner-1',
        created_at: '2026-01-01T00:00:00.000Z',
      },
      error: null,
    });
    const memberQuery = createQuery({
      data: {
        role_requested: ' ',
        status: 'accepted',
        created_at: '2026-01-02T00:00:00.000Z',
        member: {
          id: 'u-2',
          full_name: '   ',
          email: null,
          batch_code: '',
          skills: [],
          avatar_url: ' ',
        },
      },
      error: null,
    });
    mockState.from
      .mockReturnValueOnce(projectQuery)
      .mockReturnValueOnce(memberQuery);

    const details = await workspaceApi.getMemberDetails('p-1', 'u-2');

    expect(details).toMatchObject({
      fullName: null,
      email: null,
      phone: null,
      batch: null,
      skills: [],
      avatarUrl: null,
      roleRequested: null,
    });
    expect(formatMemberDetailValue(details.fullName)).toBe('Not provided');
    expect(formatMemberDetailValue(details.email)).toBe('Not provided');
    expect(formatMemberDetailValue(details.phone)).toBe('Not provided');
    expect(formatMemberDetailValue(details.batch)).toBe('Not provided');
  });
});

describe('member detail display formatting', () => {
  it('trims values and falls back to Not provided for missing or blank values', () => {
    expect(formatMemberDetailValue('  CSE-2026  ')).toBe('CSE-2026');
    expect(formatMemberDetailValue('')).toBe('Not provided');
    expect(formatMemberDetailValue('   ')).toBe('Not provided');
    expect(formatMemberDetailValue(null)).toBe('Not provided');
    expect(formatMemberDetailValue(undefined)).toBe('Not provided');
  });
});

describe('existing workspace reads', () => {
  it('still loads an owner workspace with the team member list and no private columns', async () => {
    mockState.getUser.mockResolvedValue({
      data: { user: { id: 'owner-1' } },
      error: null,
    });
    const projectQuery = createQuery({
      data: projectRow(),
      error: null,
    });
    const memberQuery = createQuery({
      data: [
        {
          user_id: 'u-2',
          role_requested: 'Developer',
          status: 'accepted',
          created_at: '2026-01-02T00:00:00.000Z',
          member: {
            id: 'u-2',
            full_name: 'Member Two',
            role: 'student',
            avatar_url: null,
          },
        },
      ],
      error: null,
    });
    mockState.from
      .mockReturnValueOnce(projectQuery)
      .mockReturnValueOnce(memberQuery);

    const workspace = await workspaceApi.get('p-1');

    expect(workspace.isOwner).toBe(true);
    expect(workspace.canManage).toBe(true);
    expect(workspace.project.members.map((member) => member.id)).toEqual([
      'owner-1',
      'u-2',
    ]);
    expect(workspace.project.memberCount).toBe(2);
    expect(selectedColumns(projectQuery)).not.toContain('email');
    expect(selectedColumns(projectQuery)).not.toContain('phone');
    expect(selectedColumns(memberQuery)).not.toContain('email');
    expect(selectedColumns(memberQuery)).not.toContain('phone');
  });
});
