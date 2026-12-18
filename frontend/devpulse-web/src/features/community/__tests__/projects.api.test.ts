import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockState = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('@/shared/lib/supabase', () => ({
  requireSupabaseClient: () => ({
    from: mockState.from,
    rpc: mockState.rpc,
  }),
}));

import {
  applyToCommunityProject,
  COMMUNITY_PROJECTS_PAGE_SIZE,
  createCommunityProject,
  deleteCommunityProject,
  fetchCommunityProjectsPage,
  fetchMyCommunityProjects,
  fetchOpenCommunityProjectCount,
  fetchOwnerJoinRequests,
  isProjectApplicationStatus,
  mapProjectError,
  reviewProjectJoinRequest,
  setCommunityProjectClosed,
  updateCommunityProject,
  withdrawProjectJoinRequest,
} from '../api/projects.api';

interface QueryResult {
  data?: unknown;
  error?: unknown;
  count?: number | null;
}

function createQuery(result: QueryResult) {
  const query: Record<string, unknown> = {};
  const chain = () => query;
  query.select = vi.fn(chain);
  query.insert = vi.fn(chain);
  query.update = vi.fn(chain);
  query.delete = vi.fn(chain);
  query.upsert = vi.fn(chain);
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

function projectRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'p-1',
    owner_id: 'owner-1',
    title: 'Campus Finder',
    description: 'Helps students find campus events.',
    roles_needed: ['Frontend Developer'],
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
    project_members: [],
    ...overrides,
  };
}

beforeEach(() => {
  mockState.from.mockReset();
  mockState.rpc.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('project error mapping', () => {
  it('surfaces safe business-rule messages and sanitizes raw database errors', () => {
    expect(
      mapProjectError(
        { code: 'P0001', message: 'This project is not accepting requests' },
        'fallback',
      ).message,
    ).toBe('This project is not accepting requests');

    const message = mapProjectError(
      {
        code: '42501',
        message: 'permission denied for table profiles',
      },
      'Unable to load projects.',
    ).message;
    expect(message).not.toContain('permission denied');
    expect(message).not.toContain('profiles');
    expect(message).toBe('You do not have permission to do that.');
  });

  it('translates access errors from direct table mutations', async () => {
    const query = createQuery({
      data: null,
      error: {
        code: '42501',
        message: 'new row violates row-level security policy',
      },
    });
    mockState.from.mockReturnValue(query);

    await expect(
      createCommunityProject('user-1', {
        title: 'Campus Finder',
        description: 'Helps students find campus events.',
        rolesNeeded: ['Developer'],
        techStack: ['React'],
        maxAdditionalMembers: 2,
      }),
    ).rejects.toThrow('You do not have permission to do that.');
  });
});

describe('community project reads', () => {
  it('loads project teams directly and maps existing-table fields', async () => {
    const query = createQuery({
      data: [
        projectRow({
          id: 'p-1',
          is_open: true,
          repo_url: '  https://github.com/example/campus  ',
          project_members: [
            { user_id: 'viewer-1', status: 'accepted' },
            { user_id: 'other-1', status: 'accepted' },
            { user_id: 'other-2', status: 'pending' },
          ],
        }),
        projectRow({
          id: 'p-2',
          is_open: false,
          owner: {
            id: 'owner-2',
            full_name: 'Owner Two',
            role: 'mentor',
            avatar_url: 'https://example.com/a.png',
          },
          repo_url: '   ',
          project_members: [],
        }),
      ],
      error: null,
    });
    mockState.from.mockReturnValue(query);

    const page = await fetchCommunityProjectsPage('viewer-1');

    expect(mockState.from).toHaveBeenCalledWith('project_teams');
    const selectedColumns = (query.select as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as string;
    expect(selectedColumns).toContain('project_members (user_id, status)');
    expect(selectedColumns).toContain(
      'owner:profiles!project_teams_owner_id_fkey',
    );
    expect(selectedColumns).not.toContain('email');
    expect(selectedColumns).not.toContain('phone');
    expect(selectedColumns).not.toContain('batch_code');
    expect(selectedColumns).not.toContain('skills');
    expect(query.order).toHaveBeenNthCalledWith(1, 'created_at', {
      ascending: false,
    });
    expect(query.order).toHaveBeenNthCalledWith(2, 'id', {
      ascending: false,
    });
    expect(query.range).toHaveBeenCalledWith(0, COMMUNITY_PROJECTS_PAGE_SIZE);
    expect(query.limit).not.toHaveBeenCalled();
    expect(mockState.rpc).not.toHaveBeenCalled();
    expect(page.nextOffset).toBeNull();

    expect(page.items).toHaveLength(2);
    expect(page.items[0]).toMatchObject({
      id: 'p-1',
      ownerId: 'owner-1',
      ownerName: 'Owner One',
      ownerRole: 'student',
      repoUrl: 'https://github.com/example/campus',
      isOpen: true,
      workflowVersion: 1,
      projectStatus: 'open',
      maxAdditionalMembers: null,
      acceptedAdditionalCount: 2,
      memberCount: 3,
      availableSlots: null,
      myApplicationStatus: 'accepted',
      isOwner: false,
      detailsLocked: false,
    });
    expect(page.items[1]).toMatchObject({
      id: 'p-2',
      ownerName: 'Owner Two',
      ownerRole: 'mentor',
      ownerAvatarUrl: 'https://example.com/a.png',
      repoUrl: null,
      isOpen: false,
      projectStatus: 'closed',
      memberCount: 1,
      myApplicationStatus: null,
      detailsLocked: false,
    });
  });

  it('reports the next offset when an extra row proves more projects exist', async () => {
    const rows = Array.from({ length: 3 }, (_, index) =>
      projectRow({ id: `p-${index}` }),
    );
    const query = createQuery({ data: rows, error: null });
    mockState.from.mockReturnValue(query);

    const page = await fetchCommunityProjectsPage('viewer-1', 0, 2);

    expect(query.range).toHaveBeenCalledWith(0, 2);
    expect(page.items).toHaveLength(2);
    expect(page.nextOffset).toBe(2);
  });

  it('loads owned and joined projects using only existing tables', async () => {
    const ownedQuery = createQuery({
      data: [
        projectRow({
          id: 'mine-1',
          owner_id: 'u-1',
          created_at: '2026-01-03T00:00:00.000Z',
        }),
      ],
      error: null,
    });
    const membershipQuery = createQuery({
      data: [{ project_id: 'mine-1' }, { project_id: 'joined-1' }],
      error: null,
    });
    const joinedProjectQuery = createQuery({
      data: [
        projectRow({
          id: 'joined-1',
          owner_id: 'owner-2',
          created_at: '2026-01-02T00:00:00.000Z',
          project_members: [{ user_id: 'u-1', status: 'pending' }],
        }),
      ],
      error: null,
    });
    mockState.from
      .mockReturnValueOnce(ownedQuery)
      .mockReturnValueOnce(membershipQuery)
      .mockReturnValueOnce(joinedProjectQuery);

    const mine = await fetchMyCommunityProjects('u-1');

    expect(mockState.from).toHaveBeenNthCalledWith(1, 'project_teams');
    expect(mockState.from).toHaveBeenNthCalledWith(2, 'project_members');
    expect(mockState.from).toHaveBeenNthCalledWith(3, 'project_teams');
    expect(ownedQuery.eq).toHaveBeenCalledWith('owner_id', 'u-1');
    expect(membershipQuery.eq).toHaveBeenCalledWith('user_id', 'u-1');
    expect(joinedProjectQuery.in).toHaveBeenCalledWith('id', ['joined-1']);
    expect(mockState.rpc).not.toHaveBeenCalled();

    expect(mine.map((project) => project.id)).toEqual(['mine-1', 'joined-1']);
    expect(mine[0]).toMatchObject({ isOwner: true, myApplicationStatus: null });
    expect(mine[1]).toMatchObject({
      isOwner: false,
      myApplicationStatus: 'pending',
    });
  });

  it('counts open teams directly with an exact head query', async () => {
    const query = createQuery({ count: 7, error: null });
    mockState.from.mockReturnValue(query);

    const openCount = await fetchOpenCommunityProjectCount();

    expect(mockState.from).toHaveBeenCalledWith('project_teams');
    expect(query.select).toHaveBeenCalledWith('id', {
      count: 'exact',
      head: true,
    });
    expect(query.eq).toHaveBeenCalledWith('is_open', true);
    expect(openCount).toBe(7);
    expect(mockState.rpc).not.toHaveBeenCalled();
  });

  it('loads pending owner join requests without selecting private profile fields', async () => {
    const query = createQuery({
      data: [
        {
          project_id: 'p-1',
          user_id: 'u-2',
          role_requested: 'Backend Developer',
          status: 'pending',
          created_at: '2026-01-01T00:00:00.000Z',
          project_teams: {
            id: 'p-1',
            title: 'Campus Finder',
            owner_id: 'owner-1',
          },
          profiles: {
            full_name: 'Applicant Name',
            avatar_url: null,
          },
        },
      ],
      error: null,
    });
    mockState.from.mockReturnValue(query);

    const requests = await fetchOwnerJoinRequests('owner-1');

    expect(mockState.from).toHaveBeenCalledWith('project_members');
    const selectedColumns = (query.select as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as string;
    expect(selectedColumns).toContain('project_teams!inner');
    expect(selectedColumns).toContain(
      'profiles!project_members_user_id_fkey (full_name, avatar_url)',
    );
    expect(selectedColumns).not.toContain('email');
    expect(selectedColumns).not.toContain('phone');
    expect(query.eq).toHaveBeenCalledWith('status', 'pending');
    expect(query.eq).toHaveBeenCalledWith(
      'project_teams.owner_id',
      'owner-1',
    );
    expect(query.order).toHaveBeenCalledWith('created_at', {
      ascending: false,
    });
    expect(query.limit).toHaveBeenCalledWith(100);
    expect(requests).toEqual([
      {
        projectId: 'p-1',
        projectTitle: 'Campus Finder',
        userId: 'u-2',
        userName: 'Applicant Name',
        userAvatarUrl: null,
        roleRequested: 'Backend Developer',
        status: 'pending',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
  });
});

describe('project mutations against existing tables', () => {
  it('creates a project without inventing unsupported columns', async () => {
    const query = createQuery({ data: { id: 'new-project-id' }, error: null });
    mockState.from.mockReturnValue(query);

    const id = await createCommunityProject('user-1', {
      title: '  Campus Finder  ',
      description: '  Helps students find campus events.  ',
      rolesNeeded: ['Frontend Developer'],
      techStack: ['React'],
      maxAdditionalMembers: 3,
      repoUrl: '  ',
    });

    expect(id).toBe('new-project-id');
    expect(mockState.from).toHaveBeenCalledWith('project_teams');
    expect(query.insert).toHaveBeenCalledWith({
      owner_id: 'user-1',
      title: 'Campus Finder',
      description: 'Helps students find campus events.',
      roles_needed: ['Frontend Developer'],
      tech_stack: ['React'],
      repo_url: '',
      is_open: true,
    });
    const insertPayload = (query.insert as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as Record<string, unknown>;
    expect(insertPayload).not.toHaveProperty('max_additional_members');
    expect(insertPayload).not.toHaveProperty('maxAdditionalMembers');
    expect(query.select).toHaveBeenCalledWith('id');
    expect(query.single).toHaveBeenCalled();
    expect(mockState.rpc).not.toHaveBeenCalled();
  });

  it('rejects an empty inserted project id', async () => {
    const query = createQuery({ data: null, error: null });
    mockState.from.mockReturnValue(query);

    await expect(
      createCommunityProject('user-1', {
        title: 'Campus Finder',
        description: 'Helps students find campus events.',
        rolesNeeded: ['Developer'],
        techStack: ['React'],
        maxAdditionalMembers: 2,
      }),
    ).rejects.toThrow('Unable to publish your project');
  });

  it('updates supported project settings and availability directly', async () => {
    const updateQuery = createQuery({ data: { id: 'p-1' }, error: null });
    mockState.from.mockReturnValueOnce(updateQuery);

    await updateCommunityProject('p-1', {
      title: ' Updated ',
      description: ' Updated description text ',
      rolesNeeded: ['Developer'],
      techStack: ['TypeScript'],
      maxAdditionalMembers: 5,
      repoUrl: ' https://github.com/example/repo ',
    });

    expect(mockState.from).toHaveBeenNthCalledWith(1, 'project_teams');
    expect(updateQuery.update).toHaveBeenCalledWith({
      title: 'Updated',
      description: 'Updated description text',
      roles_needed: ['Developer'],
      tech_stack: ['TypeScript'],
      repo_url: 'https://github.com/example/repo',
    });
    const updatePayload = (updateQuery.update as ReturnType<typeof vi.fn>)
      .mock.calls[0][0] as Record<string, unknown>;
    expect(updatePayload).not.toHaveProperty('max_additional_members');
    expect(updateQuery.eq).toHaveBeenCalledWith('id', 'p-1');
    expect(updateQuery.select).toHaveBeenCalledWith('id');
    expect(updateQuery.single).toHaveBeenCalled();

    const closeQuery = createQuery({ data: { id: 'p-1' }, error: null });
    const openQuery = createQuery({ data: { id: 'p-1' }, error: null });
    mockState.from
      .mockReturnValueOnce(closeQuery)
      .mockReturnValueOnce(openQuery);

    await setCommunityProjectClosed('p-1', true);
    expect(closeQuery.update).toHaveBeenCalledWith({ is_open: false });
    expect(closeQuery.eq).toHaveBeenCalledWith('id', 'p-1');

    await setCommunityProjectClosed('p-1', false);
    expect(openQuery.update).toHaveBeenCalledWith({ is_open: true });
    expect(openQuery.eq).toHaveBeenCalledWith('id', 'p-1');
    expect(mockState.rpc).not.toHaveBeenCalled();
  });

  it('deletes an owned project through project_teams', async () => {
    const query = createQuery({ data: { id: 'p-1' }, error: null });
    mockState.from.mockReturnValue(query);

    await deleteCommunityProject('p-1');

    expect(mockState.from).toHaveBeenCalledWith('project_teams');
    expect(query.delete).toHaveBeenCalled();
    expect(query.eq).toHaveBeenCalledWith('id', 'p-1');
    expect(query.select).toHaveBeenCalledWith('id');
    expect(query.single).toHaveBeenCalled();
    expect(mockState.rpc).not.toHaveBeenCalled();
  });

  it('submits only persistable join-request fields to project_members', async () => {
    const query = createQuery({
      data: { project_id: 'p-1' },
      error: null,
    });
    mockState.from.mockReturnValue(query);

    await applyToCommunityProject('p-1', 'u-1', {
      fullName: '  Applicant Name ',
      batch: ' CSE-2026 ',
      skills: ['React'],
      contactPhone: '+8801712345678',
      contactEmail: ' applicant@example.com ',
      roleRequested: ' ',
    });

    expect(mockState.from).toHaveBeenCalledWith('project_members');
    expect(query.upsert).toHaveBeenCalledWith(
      {
        project_id: 'p-1',
        user_id: 'u-1',
        role_requested: 'Developer',
        status: 'pending',
      },
      { onConflict: 'project_id,user_id' },
    );
    const upsertPayload = (query.upsert as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as Record<string, unknown>;
    expect(Object.keys(upsertPayload).sort()).toEqual([
      'project_id',
      'role_requested',
      'status',
      'user_id',
    ]);
    expect(query.select).toHaveBeenCalledWith('project_id');
    expect(query.single).toHaveBeenCalled();
    expect(mockState.rpc).not.toHaveBeenCalled();
  });

  it('withdraws and reviews join requests through status updates', async () => {
    const withdrawQuery = createQuery({
      data: { project_id: 'p-1' },
      error: null,
    });
    const acceptQuery = createQuery({
      data: { project_id: 'p-1' },
      error: null,
    });
    const rejectQuery = createQuery({
      data: { project_id: 'p-1' },
      error: null,
    });
    mockState.from
      .mockReturnValueOnce(withdrawQuery)
      .mockReturnValueOnce(acceptQuery)
      .mockReturnValueOnce(rejectQuery);

    await withdrawProjectJoinRequest('p-1', 'u-1');
    expect(withdrawQuery.update).toHaveBeenCalledWith({ status: 'rejected' });
    expect(withdrawQuery.eq).toHaveBeenNthCalledWith(1, 'project_id', 'p-1');
    expect(withdrawQuery.eq).toHaveBeenNthCalledWith(2, 'user_id', 'u-1');
    expect(withdrawQuery.eq).toHaveBeenNthCalledWith(3, 'status', 'pending');
    expect(withdrawQuery.select).toHaveBeenCalledWith('project_id');

    await reviewProjectJoinRequest('p-1', 'u-2', 'accepted');
    expect(acceptQuery.update).toHaveBeenCalledWith({ status: 'accepted' });
    expect(acceptQuery.eq).toHaveBeenNthCalledWith(1, 'project_id', 'p-1');
    expect(acceptQuery.eq).toHaveBeenNthCalledWith(2, 'user_id', 'u-2');
    expect(acceptQuery.eq).toHaveBeenNthCalledWith(3, 'status', 'pending');
    expect(acceptQuery.select).toHaveBeenCalledWith('project_id');

    await reviewProjectJoinRequest('p-1', 'u-3', 'rejected');
    expect(rejectQuery.update).toHaveBeenCalledWith({ status: 'rejected' });
    expect(rejectQuery.eq).toHaveBeenNthCalledWith(1, 'project_id', 'p-1');
    expect(rejectQuery.eq).toHaveBeenNthCalledWith(2, 'user_id', 'u-3');
    expect(rejectQuery.eq).toHaveBeenNthCalledWith(3, 'status', 'pending');
    expect(mockState.rpc).not.toHaveBeenCalled();
  });
});

describe('join request status guard', () => {
  it('accepts only the statuses supported by project_members', () => {
    for (const status of ['pending', 'accepted', 'rejected']) {
      expect(isProjectApplicationStatus(status)).toBe(true);
    }
    for (const status of [
      'cancelled',
      'removed',
      'withdrawn',
      null,
      1,
      undefined,
    ]) {
      expect(isProjectApplicationStatus(status)).toBe(false);
    }
  });
});
