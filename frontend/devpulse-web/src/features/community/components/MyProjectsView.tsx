import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { useAuth } from '@/features/auth/context/AuthContext';
import { SmartImage } from '@/shared/components/SmartImage';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import type {
  CommunityProject,
  CommunityProjectStatus,
  CreateProjectInput,
} from '../api/projects.api';
import {
  useDeleteProject,
  useMyCommunityProjects,
  useOwnerJoinRequests,
  useReviewJoinRequest,
  useSetProjectClosed,
  useUpdateProject,
  useWithdrawJoinRequest,
} from '../hooks/useCommunityProjects';
import { DeleteProjectModal } from './DeleteProjectModal';
import { ProjectFormModal } from './ProjectFormModal';

const PROJECT_STATUS_BADGE: Record<CommunityProjectStatus, string> = {
  open: 'bg-mint text-on-mint',
  closed:
    'bg-light-surface-subtle border border-border text-secondary-text',
};

const PROJECT_STATUS_LABEL: Record<CommunityProjectStatus, string> = {
  open: 'Open',
  closed: 'Closed',
};

function describeError(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function ProjectStatusBadge({ status }: { status: CommunityProjectStatus }) {
  return (
    <span
      className={`font-label-sm shrink-0 rounded-full px-2.5 py-0.5 ${PROJECT_STATUS_BADGE[status]}`}
    >
      {PROJECT_STATUS_LABEL[status]}
    </span>
  );
}

export function MyProjectsView() {
  const { user } = useAuth();
  const { setCommunityTab, pushToast } = useDevPulse();
  const userId = user?.id ?? null;

  const projectsQuery = useMyCommunityProjects(userId);
  const requestsQuery = useOwnerJoinRequests(userId);
  const reviewMutation = useReviewJoinRequest();
  const withdrawMutation = useWithdrawJoinRequest();
  const updateProjectMutation = useUpdateProject();
  const closeProjectMutation = useSetProjectClosed();
  const deleteProjectMutation = useDeleteProject();

  const [editingProject, setEditingProject] = useState<CommunityProject | null>(
    null,
  );
  const [deletingProject, setDeletingProject] =
    useState<CommunityProject | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const projects = projectsQuery.data ?? [];
  const ownedProjects = projects.filter((project) => project.isOwner);
  const joinedProjects = projects.filter(
    (project) =>
      !project.isOwner && project.myApplicationStatus === 'accepted',
  );
  const pendingRequests = projects.filter(
    (project) => !project.isOwner && project.myApplicationStatus === 'pending',
  );
  const ownerRequests = requestsQuery.data ?? [];
  const requestCountByProject = new Map<string, number>();
  for (const request of ownerRequests) {
    requestCountByProject.set(
      request.projectId,
      (requestCountByProject.get(request.projectId) ?? 0) + 1,
    );
  }

  const handleReview = async (
    projectId: string,
    memberId: string,
    status: 'accepted' | 'rejected',
  ) => {
    try {
      await reviewMutation.mutateAsync({ projectId, memberId, status });
      pushToast(
        status === 'accepted'
          ? 'Member added to your team.'
          : 'Request declined.',
      );
    } catch (error) {
      pushToast(describeError(error, 'Unable to update this join request.'));
    }
  };

  const handleWithdraw = async (projectId: string, memberId: string) => {
    try {
      await withdrawMutation.mutateAsync({ projectId, memberId });
      pushToast('Join request withdrawn.');
    } catch (error) {
      pushToast(describeError(error, 'Unable to withdraw your join request.'));
    }
  };

  const handleEditSubmit = async (input: CreateProjectInput) => {
    if (!editingProject) return;
    await updateProjectMutation.mutateAsync({
      projectId: editingProject.id,
      input,
    });
    pushToast('Project updated.');
    setEditingProject(null);
  };

  const handleSetClosed = async (project: CommunityProject, closed: boolean) => {
    try {
      await closeProjectMutation.mutateAsync({
        projectId: project.id,
        closed,
      });
      pushToast(closed ? 'Project closed.' : 'Project reopened.');
    } catch (error) {
      pushToast(
        describeError(
          error,
          closed
            ? 'Unable to close this project.'
            : 'Unable to reopen this project.',
        ),
      );
    }
  };

  const handleDeleteProject = async () => {
    if (!deletingProject || deleteProjectMutation.isPending) return;
    setDeleteError(null);
    try {
      await deleteProjectMutation.mutateAsync({
        projectId: deletingProject.id,
      });
      pushToast('Project deleted.');
      setDeletingProject(null);
      setDeleteError(null);
    } catch (error) {
      setDeleteError(describeError(error, 'Unable to delete this project.'));
    }
  };

  const hasAnyContent =
    ownedProjects.length > 0 ||
    joinedProjects.length > 0 ||
    pendingRequests.length > 0 ||
    ownerRequests.length > 0;

  return (
    <div className="flex flex-col gap-5">
      {projectsQuery.isPending && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-hidden="true">
          {[0, 1].map((index) => (
            <div
              key={index}
              className="h-44 rounded-2xl border border-border bg-light-surface animate-pulse"
            />
          ))}
        </div>
      )}

      {projectsQuery.isError && (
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
            {describeError(
              projectsQuery.error,
              'Check your connection and try again.',
            )}
          </p>
          <button
            type="button"
            onClick={() => void projectsQuery.refetch()}
            className="mt-3 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white"
          >
            Retry
          </button>
        </div>
      )}

      {projectsQuery.isSuccess && !hasAnyContent && !requestsQuery.isPending && (
        <div className="rounded-2xl border border-dashed border-border bg-light-surface p-8 text-center">
          <span
            className="material-symbols-outlined text-[26px] text-secondary-text"
            aria-hidden="true"
          >
            folder_code
          </span>
          <p className="mt-1 font-title-md text-primary-text">
            No projects or join requests yet
          </p>
          <p className="mt-1 font-body-sm text-secondary-text">
            Pitch your own project or browse open teams to find a match.
          </p>
          <button
            type="button"
            onClick={() => setCommunityTab('opportunities')}
            className="mt-3 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white"
          >
            Browse opportunities
          </button>
        </div>
      )}

      {ownedProjects.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-headline-md text-primary-text">
            Projects you own ({ownedProjects.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ownedProjects.map((project) => {
              const pendingCount = requestCountByProject.get(project.id) ?? 0;
              const isClosingThis =
                closeProjectMutation.isPending &&
                closeProjectMutation.variables?.projectId === project.id;
              return (
                <article
                  key={project.id}
                  className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-title-md text-primary-text">
                      {project.title}
                    </h3>
                    <ProjectStatusBadge status={project.projectStatus} />
                  </div>
                  <p className="font-body-sm text-secondary-text whitespace-pre-wrap">
                    {project.description}
                  </p>
                  {project.techStack.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {project.techStack.map((tech) => (
                        <span
                          key={tech}
                          className="font-label-sm bg-light-surface-subtle border border-border rounded-full px-2.5 py-0.5 text-primary-text"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  )}
                  {project.rolesNeeded.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-label-sm text-secondary-text">
                        Roles:
                      </span>
                      {project.rolesNeeded.map((role) => (
                        <span
                          key={role}
                          className="font-label-sm bg-soft-blue text-on-soft-blue rounded-full px-2.5 py-0.5"
                        >
                          {role}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <span className="font-label-sm text-secondary-text">
                      {project.memberCount}{' '}
                      {project.memberCount === 1 ? 'member' : 'members'} •{' '}
                      {pendingCount} pending{' '}
                      {pendingCount === 1 ? 'request' : 'requests'}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingProject(project)}
                        className="rounded-full border border-border px-3 py-1 font-label-sm text-primary-text hover:bg-light-surface-subtle"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={isClosingThis}
                        onClick={() =>
                          void handleSetClosed(project, project.isOpen)
                        }
                        className="rounded-full border border-border px-3 py-1 font-label-sm text-primary-text hover:bg-light-surface-subtle disabled:opacity-60"
                      >
                        {isClosingThis
                          ? 'Saving…'
                          : project.isOpen
                            ? 'Close'
                            : 'Reopen'}
                      </button>
                      <button
                        type="button"
                        disabled={
                          deleteProjectMutation.isPending &&
                          deleteProjectMutation.variables?.projectId ===
                            project.id
                        }
                        onClick={() => {
                          setDeleteError(null);
                          setDeletingProject(project);
                        }}
                        className="rounded-full border border-error/40 px-3 py-1 font-label-sm text-error hover:bg-error/10 disabled:opacity-60"
                      >
                        Delete
                      </button>
                      <Link
                        to={`/projects/${project.id}/workspace`}
                        className="rounded-full bg-dark-card px-3 py-1 font-label-sm text-white hover:bg-[#202124]"
                      >
                        Workspace
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {ownedProjects.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-headline-md text-primary-text">
            Join requests to review
          </h2>

          {requestsQuery.isPending && (
            <div className="space-y-2" aria-hidden="true">
              {[0, 1].map((index) => (
                <div
                  key={index}
                  className="h-16 rounded-xl bg-light-surface animate-pulse"
                />
              ))}
            </div>
          )}

          {requestsQuery.isError && (
            <div className="rounded-xl border border-dashed border-border bg-light-surface p-4 flex items-center justify-between gap-3">
              <span className="font-body-sm text-secondary-text">
                {describeError(
                  requestsQuery.error,
                  "We couldn't load join requests.",
                )}
              </span>
              <button
                type="button"
                onClick={() => void requestsQuery.refetch()}
                className="rounded-full border border-border px-3 py-1 font-label-sm text-primary-text shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {requestsQuery.isSuccess && ownerRequests.length === 0 && (
            <div className="rounded-2xl border border-dashed border-border bg-light-surface p-5 text-center">
              <p className="font-body-sm text-secondary-text">
                No pending join requests for your projects right now.
              </p>
            </div>
          )}

          {requestsQuery.isSuccess && ownerRequests.length > 0 && (
            <ul className="flex flex-col gap-2">
              {ownerRequests.map((request) => {
                const isPendingThis =
                  reviewMutation.isPending &&
                  reviewMutation.variables?.projectId === request.projectId &&
                  reviewMutation.variables?.memberId === request.userId;
                return (
                  <li
                    key={`${request.projectId}:${request.userId}`}
                    className="rounded-2xl border border-border bg-light-surface p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserProfileLink
                        userId={request.userId}
                        ariaLabel={`View ${request.userName}'s profile`}
                        className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                        content={
                          <SmartImage
                            src={request.userAvatarUrl ?? undefined}
                            alt={request.userName}
                            className="h-9 w-9 shrink-0 rounded-full object-cover border border-border"
                            fallbackIcon="person"
                          />
                        }
                      />
                      <div className="min-w-0">
                        <UserProfileLink
                          userId={request.userId}
                          content={
                            <span className="block font-body-sm font-medium text-primary-text truncate transition-colors hover:text-primary-text/80">
                              {request.userName}
                            </span>
                          }
                          className="block max-w-full rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                        />
                        <p className="font-label-sm text-secondary-text">
                          wants to join{' '}
                          <span className="text-primary-text">
                            {request.projectTitle}
                          </span>{' '}
                          as {request.roleRequested ?? 'Developer'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isPendingThis}
                        onClick={() =>
                          void handleReview(
                            request.projectId,
                            request.userId,
                            'accepted',
                          )
                        }
                        className="dp-btn-dark px-4 py-1.5 font-label-sm disabled:opacity-60"
                      >
                        {isPendingThis ? 'Working…' : 'Accept'}
                      </button>
                      <button
                        type="button"
                        disabled={isPendingThis}
                        onClick={() =>
                          void handleReview(
                            request.projectId,
                            request.userId,
                            'rejected',
                          )
                        }
                        className="rounded-full border border-border px-4 py-1.5 font-label-sm text-primary-text hover:bg-light-surface-subtle disabled:opacity-60"
                      >
                        Decline
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {joinedProjects.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-headline-md text-primary-text">
            Teams you joined ({joinedProjects.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {joinedProjects.map((project) => (
              <article
                key={project.id}
                className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-title-md text-primary-text">
                      {project.title}
                    </h3>
                    <p className="font-label-sm text-secondary-text">
                      by{' '}
                      <UserProfileLink
                        userId={project.ownerId}
                        content={
                          <span className="transition-colors hover:text-primary-text">
                            {project.ownerName}
                          </span>
                        }
                        className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                      />
                    </p>
                  </div>
                  <span className="font-label-sm shrink-0 bg-mint text-on-mint rounded-full px-2.5 py-0.5">
                    Team member
                  </span>
                </div>
                <p className="font-body-sm text-secondary-text whitespace-pre-wrap">
                  {project.description}
                </p>
                {project.techStack.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {project.techStack.map((tech) => (
                      <span
                        key={tech}
                        className="font-label-sm bg-light-surface-subtle border border-border rounded-full px-2.5 py-0.5 text-primary-text"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                  <ProjectStatusBadge status={project.projectStatus} />
                  <Link
                    to={`/projects/${project.id}/workspace`}
                    className="rounded-full bg-dark-card px-4 py-1.5 font-label-sm text-white hover:bg-[#202124]"
                  >
                    Open workspace
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {pendingRequests.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-headline-md text-primary-text">
            Your pending requests ({pendingRequests.length})
          </h2>
          <ul className="flex flex-col gap-2">
            {pendingRequests.map((project) => {
              const isPendingThis =
                withdrawMutation.isPending &&
                withdrawMutation.variables?.projectId === project.id;
              return (
                <li
                  key={project.id}
                  className="rounded-2xl border border-border bg-light-surface p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-body-sm font-medium text-primary-text truncate">
                      {project.title}
                    </p>
                    <p className="font-label-sm text-secondary-text">
                      Owner:{' '}
                      <UserProfileLink
                        userId={project.ownerId}
                        content={
                          <span className="transition-colors hover:text-primary-text">
                            {project.ownerName}
                          </span>
                        }
                        className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                      />{' '}
                      • Waiting for review
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isPendingThis || !userId}
                    onClick={() =>
                      void handleWithdraw(project.id, userId as string)
                    }
                    className="rounded-full border border-border px-4 py-1.5 font-label-sm text-primary-text hover:bg-light-surface-subtle disabled:opacity-60"
                  >
                    {isPendingThis ? 'Withdrawing…' : 'Withdraw request'}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {editingProject && (
        <ProjectFormModal
          mode="edit"
          project={editingProject}
          submitting={updateProjectMutation.isPending}
          onClose={() => setEditingProject(null)}
          onSubmit={handleEditSubmit}
        />
      )}

      {deletingProject && (
        <DeleteProjectModal
          open
          projectTitle={deletingProject.title}
          pending={deleteProjectMutation.isPending}
          error={deleteError}
          onConfirm={() => void handleDeleteProject()}
          onClose={() => {
            if (!deleteProjectMutation.isPending) {
              setDeletingProject(null);
              setDeleteError(null);
            }
          }}
        />
      )}
    </div>
  );
}
