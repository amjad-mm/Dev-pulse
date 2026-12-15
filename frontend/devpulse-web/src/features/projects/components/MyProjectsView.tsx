import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { ApiClientError } from '@/services/api-client';
import { ProjectAvatar } from '../components/ProjectAvatar';
import { ProjectDetailModal } from '../components/ProjectDetailModal';
import { ProjectPitchForm } from '../components/ProjectPitchForm';
import { ProjectSkeleton } from '../components/ProjectSkeleton';
import { JoinStatusPill, ProjectStatusPill } from '../components/ProjectStatusPill';
import {
  useCancelJoinRequest,
  useCreateProject,
  useUpdateProject,
} from '../hooks/useProjectMutations';
import {
  useJoinedProjects,
  useMyJoinRequests,
  useOwnedProjects,
} from '../hooks/useProjects';
import type {
  CreateProjectInput,
  JoinRequest,
  JoinRequestStatus,
  ProjectDetail,
  ProjectSummary,
  UpdateProjectInput,
} from '../types';
import {
  formatRelativeTime,
  membershipLabel,
  roleLabel,
} from '../utils/format';

type MyProjectsTab = 'owned' | 'joined' | 'requests';

const TABS: { id: MyProjectsTab; label: string }[] = [
  { id: 'owned', label: 'Projects I Own' },
  { id: 'joined', label: 'Projects I Joined' },
  { id: 'requests', label: 'My Join Requests' },
];

const REQUEST_STATUS_FILTERS: {
  label: string;
  value: JoinRequestStatus | undefined;
}[] = [
  { label: 'All', value: undefined },
  { label: 'Pending', value: 'pending' },
  { label: 'Accepted', value: 'accepted' },
  { label: 'Rejected', value: 'rejected' },
  { label: 'Cancelled', value: 'cancelled' },
];

function describeError(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

export function MyProjectsView() {
  const { pushToast } = useDevPulse();

  const [tab, setTab] = useState<MyProjectsTab>('owned');
  const [requestFilter, setRequestFilter] = useState<JoinRequestStatus | undefined>(
    undefined,
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [pitchOpen, setPitchOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectDetail | null>(null);

  const ownedQuery = useOwnedProjects(undefined, 9);
  const joinedQuery = useJoinedProjects(9);
  const requestsQuery = useMyJoinRequests(requestFilter, 10);

  const createMutation = useCreateProject();
  const updateMutation = useUpdateProject();
  const cancelMutation = useCancelJoinRequest();

  const owned = ownedQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const joined = joinedQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const requests = requestsQuery.data?.pages.flatMap((page) => page.items) ?? [];

  const handleCreate = async (input: CreateProjectInput | UpdateProjectInput) => {
    try {
      const created = await createMutation.mutateAsync(input as CreateProjectInput);
      setPitchOpen(false);
      pushToast('Project published.');
      setSelectedProjectId(created.id);
      setTab('owned');
    } catch (error) {
      throw new Error(describeError(error, 'Unable to publish your project.'));
    }
  };

  const handleUpdate = async (input: CreateProjectInput | UpdateProjectInput) => {
    if (!editingProject) return;
    try {
      const updated = await updateMutation.mutateAsync({
        projectId: editingProject.id,
        input,
      });
      setEditingProject(null);
      pushToast('Project updated.');
      setSelectedProjectId(updated.id);
    } catch (error) {
      throw new Error(describeError(error, 'Unable to update this project.'));
    }
  };

  const handleCancelRequest = async (request: JoinRequest) => {
    try {
      await cancelMutation.mutateAsync({
        projectId: request.projectId,
        requestId: request.id,
      });
      pushToast('Join request cancelled.');
    } catch (error) {
      pushToast(describeError(error, 'Unable to cancel this request.'));
    }
  };

  const activeQuery =
    tab === 'owned' ? ownedQuery : tab === 'joined' ? joinedQuery : requestsQuery;

  const openOwnedOrJoined = (project: ProjectSummary) => {
    setSelectedProjectId(project.id);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-border bg-light-surface p-1">
          {TABS.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setTab(item.id)}
                className={`rounded-full px-3.5 py-1 font-label-sm transition-colors ${
                  active
                    ? 'bg-dark-card text-white'
                    : 'text-secondary-text hover:text-primary-text'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setPitchOpen(true)}
          className="h-9 inline-flex items-center justify-center gap-1.5 rounded-full bg-dark-card px-5 font-body-sm text-white hover:bg-[#202124]"
        >
          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
            add
          </span>
          <span>Pitch a project</span>
        </button>
      </div>

      {tab === 'requests' && (
        <div className="flex flex-wrap items-center gap-1.5">
          {REQUEST_STATUS_FILTERS.map((filter) => {
            const active = requestFilter === filter.value;
            return (
              <button
                key={filter.label}
                type="button"
                aria-pressed={active}
                onClick={() => setRequestFilter(filter.value)}
                className={`font-label-sm rounded-full px-3 py-1 transition-colors ${
                  active
                    ? 'bg-dark-card text-white'
                    : 'border border-border bg-light-surface text-secondary-text hover:text-primary-text'
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
      )}

      {activeQuery.isPending && <ProjectSkeleton count={3} />}

      {activeQuery.isError && (
        <div className="rounded-2xl border border-dashed border-border bg-light-surface p-8 text-center">
          <span
            className="material-symbols-outlined text-[26px] text-secondary-text"
            aria-hidden="true"
          >
            cloud_off
          </span>
          <p className="mt-1 font-title-md text-primary-text">
            We couldn't load your projects
          </p>
          <p className="mt-1 font-body-sm text-secondary-text">
            {describeError(activeQuery.error, 'Check your connection and try again.')}
          </p>
          <button
            type="button"
            onClick={() => activeQuery.refetch()}
            className="mt-3 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white"
          >
            Retry
          </button>
        </div>
      )}

      {!activeQuery.isPending && !activeQuery.isError && tab === 'owned' && (
        <ProjectList
          projects={owned}
          emptyTitle="You haven't pitched a project yet"
          emptyBody="Publish an opportunity and start building a team around your idea."
          emptyActionLabel="Pitch your first project"
          onEmptyAction={() => setPitchOpen(true)}
          onOpen={openOwnedOrJoined}
          mode="owned"
          hasNextPage={ownedQuery.hasNextPage}
          isFetchingNextPage={ownedQuery.isFetchingNextPage}
          onLoadMore={() => ownedQuery.fetchNextPage()}
        />
      )}

      {!activeQuery.isPending && !activeQuery.isError && tab === 'joined' && (
        <ProjectList
          projects={joined}
          emptyTitle="You haven't joined a team yet"
          emptyBody="Browse Project Opportunities and request to join a project that matches your skills."
          onOpen={openOwnedOrJoined}
          mode="joined"
          hasNextPage={joinedQuery.hasNextPage}
          isFetchingNextPage={joinedQuery.isFetchingNextPage}
          onLoadMore={() => joinedQuery.fetchNextPage()}
        />
      )}

      {!activeQuery.isPending && !activeQuery.isError && tab === 'requests' && (
        <div className="flex flex-col gap-2.5">
          {requests.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-light-surface p-10 text-center flex flex-col items-center gap-2">
              <span
                className="material-symbols-outlined text-[30px] text-secondary-text"
                aria-hidden="true"
              >
                outbox
              </span>
              <h2 className="font-title-md text-primary-text">
                {requestFilter ? `No ${requestFilter} requests` : 'No join requests yet'}
              </h2>
              <p className="max-w-md font-body-sm text-secondary-text">
                When you request to join a project, its status will appear here.
              </p>
              <button
                type="button"
                onClick={() => {
                  setRequestFilter(undefined);
                  setTab('joined');
                }}
                className="mt-1 rounded-full border border-border px-4 py-1.5 font-body-sm text-primary-text"
              >
                Browse your joined projects
              </button>
            </div>
          ) : (
            requests.map((request) => (
              <JoinRequestCard
                key={request.id}
                request={request}
                onOpen={() => setSelectedProjectId(request.projectId)}
                onCancel={() => handleCancelRequest(request)}
                cancelling={
                  cancelMutation.isPending &&
                  cancelMutation.variables?.requestId === request.id
                }
              />
            ))
          )}

          {requestsQuery.hasNextPage && (
            <button
              type="button"
              onClick={() => requestsQuery.fetchNextPage()}
              disabled={requestsQuery.isFetchingNextPage}
              className="mx-auto rounded-full border border-border bg-light-surface px-5 py-1.5 font-body-sm text-primary-text disabled:opacity-60"
            >
              {requestsQuery.isFetchingNextPage ? 'Loading…' : 'Load more requests'}
            </button>
          )}
        </div>
      )}

      {pitchOpen && (
        <ProjectPitchForm
          onClose={() => setPitchOpen(false)}
          onSubmit={handleCreate}
          isSubmitting={createMutation.isPending}
        />
      )}

      {editingProject && (
        <ProjectPitchForm
          project={editingProject}
          onClose={() => {
            setEditingProject(null);
            setSelectedProjectId(editingProject.id);
          }}
          onSubmit={handleUpdate}
          isSubmitting={updateMutation.isPending}
        />
      )}

      {selectedProjectId && (
        <ProjectDetailModal
          projectId={selectedProjectId}
          onClose={() => setSelectedProjectId(null)}
          onToast={pushToast}
          onEdit={(project) => {
            setSelectedProjectId(null);
            setEditingProject(project);
          }}
          onDeleted={() => setSelectedProjectId(null)}
        />
      )}
    </div>
  );
}

function ProjectList({
  projects,
  mode,
  emptyTitle,
  emptyBody,
  emptyActionLabel,
  onEmptyAction,
  onOpen,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
}: {
  projects: ProjectSummary[];
  mode: 'owned' | 'joined';
  emptyTitle: string;
  emptyBody: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  onOpen: (project: ProjectSummary) => void;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
}) {
  const navigate = useNavigate();

  if (projects.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-light-surface p-10 text-center flex flex-col items-center gap-2">
        <span
          className="material-symbols-outlined text-[30px] text-secondary-text"
          aria-hidden="true"
        >
          {mode === 'owned' ? 'folder_code' : 'group_add'}
        </span>
        <h2 className="font-title-md text-primary-text">{emptyTitle}</h2>
        <p className="max-w-md font-body-sm text-secondary-text">{emptyBody}</p>
        {emptyActionLabel && onEmptyAction && (
          <button
            type="button"
            onClick={onEmptyAction}
            className="mt-1 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white"
          >
            {emptyActionLabel}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {projects.map((project) => (
          <article
            key={project.id}
            className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-label-sm rounded-full bg-light-surface-subtle px-2.5 py-0.5 text-secondary-text">
                  {project.category}
                </span>
                <span className="font-label-sm rounded-full bg-light-surface-subtle px-2.5 py-0.5 text-secondary-text">
                  {mode === 'owned'
                    ? membershipLabel('owner')
                    : membershipLabel(project.membershipRole)}
                </span>
              </div>
              <ProjectStatusPill status={project.status} />
            </div>

            <button
              type="button"
              onClick={() => onOpen(project)}
              className="text-left"
            >
              <h3 className="font-title-md text-primary-text hover:underline">
                {project.title}
              </h3>
            </button>

            <p className="font-body-sm text-secondary-text line-clamp-2">
              {project.summary}
            </p>

            <div className="flex items-center gap-2.5">
              <ProjectAvatar user={project.owner} className="h-8 w-8 text-[11px]" />
              <div className="min-w-0">
                <p className="font-body-sm text-primary-text truncate">
                  {project.owner.fullName}
                </p>
                <p className="font-label-sm text-secondary-text truncate">
                  {mode === 'owned'
                    ? `Posted ${formatRelativeTime(project.createdAt)}`
                    : `Owner • ${roleLabel(project.owner.role)}`}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-xl bg-light-surface-subtle px-3 py-2">
              <div>
                <p className="font-label-sm text-secondary-text">Team</p>
                <p className="font-body-sm text-primary-text tabular-nums">
                  {project.memberCount}/{project.desiredTeamSize}
                </p>
              </div>
              <div>
                <p className="font-label-sm text-secondary-text">Open</p>
                <p className="font-body-sm text-primary-text tabular-nums">
                  {project.availablePositions}
                </p>
              </div>
              <div>
                <p className="font-label-sm text-secondary-text">
                  {mode === 'owned' ? 'Requests' : 'Joined'}
                </p>
                <p className="font-body-sm text-primary-text tabular-nums">
                  {mode === 'owned'
                    ? project.pendingRequestCount
                    : formatRelativeTime(project.joinedAt ?? project.updatedAt)}
                </p>
              </div>
            </div>

            {mode === 'joined' && (
              <p className="font-label-sm rounded-lg bg-lavender/40 px-2.5 py-1.5 text-secondary-text">
                You have workspace access. Open the task board, milestones, team,
                and activity timeline.
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onOpen(project)}
                className="self-start rounded-full border border-border bg-light-surface px-4 py-1.5 font-body-sm text-primary-text hover:bg-light-surface-subtle"
              >
                {mode === 'owned'
                  ? project.pendingRequestCount > 0
                    ? `Manage project • ${project.pendingRequestCount} pending`
                    : 'Manage project'
                  : 'View project'}
              </button>
              <button
                type="button"
                onClick={() =>
                  navigate(`/projects/${project.id}/workspace`)
                }
                className="self-start inline-flex items-center gap-1 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white hover:bg-[#202124]"
              >
                <span
                  className="material-symbols-outlined text-[15px]"
                  aria-hidden="true"
                >
                  space_dashboard
                </span>
                Open workspace
              </button>
            </div>
          </article>
        ))}
      </div>

      {hasNextPage && (
        <button
          type="button"
          onClick={onLoadMore}
          disabled={isFetchingNextPage}
          className="mx-auto rounded-full border border-border bg-light-surface px-5 py-1.5 font-body-sm text-primary-text disabled:opacity-60"
        >
          {isFetchingNextPage ? 'Loading more…' : 'Load more projects'}
        </button>
      )}
    </div>
  );
}

function JoinRequestCard({
  request,
  onOpen,
  onCancel,
  cancelling,
}: {
  request: JoinRequest;
  onOpen: () => void;
  onCancel: () => void;
  cancelling: boolean;
}) {
  return (
    <article className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onOpen}
            className="text-left font-title-md text-primary-text hover:underline"
          >
            {request.projectTitle}
          </button>
          <p className="font-label-sm text-secondary-text">
            Owner {request.projectOwner.fullName} • Requested{' '}
            {formatRelativeTime(request.createdAt)}
          </p>
        </div>
        <JoinStatusPill status={request.status} />
      </div>

      <p className="font-body-sm text-secondary-text line-clamp-2">
        {request.projectSummary}
      </p>

      {request.introduction && (
        <p className="font-body-sm text-primary-text rounded-xl bg-light-surface-subtle px-3 py-2 line-clamp-2">
          “{request.introduction}”
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
        <p className="font-label-sm text-secondary-text">
          {request.status === 'pending'
            ? `${request.availablePositions} open ${request.availablePositions === 1 ? 'slot' : 'slots'} remaining`
            : request.reviewedAt
              ? `Reviewed ${formatRelativeTime(request.reviewedAt)}`
              : 'Awaiting owner review'}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpen}
            className="rounded-full border border-border px-3.5 py-1 font-label-sm text-primary-text hover:bg-light-surface-subtle"
          >
            View project
          </button>
          {request.canCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={cancelling}
              className="rounded-full border border-border px-3.5 py-1 font-label-sm text-secondary-text hover:text-error disabled:opacity-60"
            >
              {cancelling ? 'Cancelling…' : 'Cancel request'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
