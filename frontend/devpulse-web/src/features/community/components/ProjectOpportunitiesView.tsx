import { useState } from 'react';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { useAuth } from '@/features/auth/context/AuthContext';
import { SmartImage } from '@/shared/components/SmartImage';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import type {
  ApplyToProjectInput,
  CommunityProject,
  CommunityProjectStatus,
  CreateProjectInput,
} from '../api/projects.api';
import {
  useApplyToProject,
  useCommunityProjects,
  useCreateProject,
  useOpenCommunityProjectCount,
} from '../hooks/useCommunityProjects';
import { JoinProjectModal } from './JoinProjectModal';
import { ProjectFormModal } from './ProjectFormModal';

const STATUS_BADGE: Record<CommunityProjectStatus, string> = {
  open: 'bg-mint text-on-mint',
  closed: 'bg-light-surface-subtle border border-border text-secondary-text',
};

const STATUS_LABEL: Record<CommunityProjectStatus, string> = {
  open: 'Open',
  closed: 'Closed',
};

function describeError(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function safeHttpUrl(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const url = new URL(withProtocol);
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

function formatProjectStats(project: CommunityProject): string {
  return `${project.memberCount} ${
    project.memberCount === 1 ? 'member' : 'members'
  }`;
}

export function ProjectOpportunitiesView() {
  const { user } = useAuth();
  const { setCommunityTab, pushToast } = useDevPulse();
  const projectsQuery = useCommunityProjects(user?.id);
  const openCountQuery = useOpenCommunityProjectCount(user?.id);
  const createProjectMutation = useCreateProject(user?.id);
  const applyMutation = useApplyToProject(user?.id);

  const [pitchOpen, setPitchOpen] = useState(false);
  const [joinTarget, setJoinTarget] = useState<CommunityProject | null>(null);

  const handlePitchSubmit = async (input: CreateProjectInput) => {
    await createProjectMutation.mutateAsync(input);
    pushToast('Project published to the community!');
    setPitchOpen(false);
  };

  const handleApplySubmit = async (input: ApplyToProjectInput) => {
    if (!joinTarget) return;
    await applyMutation.mutateAsync({ projectId: joinTarget.id, input });
    pushToast('Join request sent to the project owner.');
    setJoinTarget(null);
  };

  const projects =
    projectsQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const openCount = openCountQuery.data ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-body-sm text-secondary-text">
          {openCountQuery.isSuccess
            ? `${openCount} open ${openCount === 1 ? 'team' : 'teams'} accepting collaborators`
            : 'Discover student-led builds and request to join a team.'}
        </p>
        <button
          type="button"
          onClick={() => setPitchOpen(true)}
          className="dp-btn-dark h-9 inline-flex items-center justify-center gap-1.5 px-5 font-body-sm"
        >
          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
            add
          </span>
          <span>Pitch a Project</span>
        </button>
      </div>

      {projectsQuery.isPending && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-hidden="true">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="h-56 rounded-2xl border border-border bg-light-surface animate-pulse"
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
            We couldn't load project teams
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

      {projectsQuery.isSuccess && projects.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border bg-light-surface p-8 text-center">
          <span
            className="material-symbols-outlined text-[26px] text-secondary-text"
            aria-hidden="true"
          >
            folder_code
          </span>
          <p className="mt-1 font-title-md text-primary-text">
            No project teams yet
          </p>
          <p className="mt-1 font-body-sm text-secondary-text">
            Pitch your idea and invite classmates to build it with you.
          </p>
          <button
            type="button"
            onClick={() => setPitchOpen(true)}
            className="mt-3 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white"
          >
            Pitch the first project
          </button>
        </div>
      )}

      {projectsQuery.isSuccess && projects.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {projects.map((project) => {
            const repoUrl = safeHttpUrl(project.repoUrl);
            const status = project.projectStatus;
            const isAccepted = project.myApplicationStatus === 'accepted';
            const isPending = project.myApplicationStatus === 'pending';
            const isRejected = project.myApplicationStatus === 'rejected';
            const canApply =
              !project.isOwner &&
              !isAccepted &&
              !isPending &&
              project.isOpen;

            return (
              <article
                key={project.id}
                className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-title-md text-primary-text">
                        {project.title}
                      </h3>
                      <p className="mt-0.5 font-label-sm text-secondary-text">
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
                        {project.ownerRole === 'mentor' ? ' • Mentor' : ''}
                      </p>
                    </div>
                    <span
                      className={`font-label-sm shrink-0 rounded-full px-2.5 py-0.5 ${STATUS_BADGE[status]}`}
                    >
                      {STATUS_LABEL[status]}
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

                  {project.rolesNeeded.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-label-sm text-secondary-text">
                        Looking for:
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
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserProfileLink
                      userId={project.ownerId}
                      ariaLabel={`View ${project.ownerName}'s profile`}
                      className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                      content={
                        <SmartImage
                          src={project.ownerAvatarUrl ?? undefined}
                          alt={project.ownerName}
                          className="h-7 w-7 rounded-full object-cover border border-border"
                          fallbackIcon="person"
                        />
                      }
                    />
                    <span className="font-label-sm text-secondary-text truncate">
                      {formatProjectStats(project)}
                    </span>
                    {repoUrl && (
                      <a
                        href={repoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-label-sm text-primary-text underline shrink-0"
                      >
                        Repo
                      </a>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {project.isOwner ? (
                      <button
                        type="button"
                        onClick={() => setCommunityTab('my-projects')}
                        className="rounded-full border border-border px-4 py-1.5 font-label-sm text-primary-text hover:bg-light-surface-subtle"
                      >
                        Manage
                      </button>
                    ) : isAccepted ? (
                      <>
                        <span className="inline-flex items-center gap-1 rounded-full bg-mint px-3 py-1.5 font-label-sm text-on-mint">
                          <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                          Joined
                        </span>
                        <Link
                          to={`/projects/${project.id}/workspace`}
                          className="dp-btn-dark px-4 py-1.5 font-label-sm"
                        >
                          Workspace
                        </Link>
                      </>
                    ) : isPending ? (
                      <button
                        type="button"
                        onClick={() => setCommunityTab('my-projects')}
                        className="rounded-full border border-border px-4 py-1.5 font-label-sm text-secondary-text hover:bg-light-surface-subtle"
                      >
                        Request pending
                      </button>
                    ) : !project.isOpen ? (
                      <span className="rounded-full border border-border px-4 py-1.5 font-label-sm text-secondary-text">
                        Closed
                      </span>
                    ) : canApply ? (
                      <button
                        type="button"
                        onClick={() => setJoinTarget(project)}
                        className="dp-btn-dark px-4 py-1.5 font-label-sm"
                      >
                        {isRejected ? 'Request again' : 'Request to join'}
                      </button>
                    ) : (
                      <span className="rounded-full border border-border px-4 py-1.5 font-label-sm text-secondary-text">
                        {STATUS_LABEL[status]}
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {projectsQuery.hasNextPage && (
        <button
          type="button"
          onClick={() => void projectsQuery.fetchNextPage()}
          disabled={projectsQuery.isFetchingNextPage}
          className="mx-auto rounded-full border border-border bg-light-surface px-5 py-1.5 font-body-sm text-primary-text disabled:opacity-60"
        >
          {projectsQuery.isFetchingNextPage
            ? 'Loading more projects…'
            : 'Load more projects'}
        </button>
      )}

      {projectsQuery.isSuccess &&
        projects.length > 0 &&
        !projectsQuery.hasNextPage && (
          <p className="text-center font-label-sm text-secondary-text">
            You're all caught up.
          </p>
        )}

      {pitchOpen && (
        <ProjectFormModal
          mode="create"
          submitting={createProjectMutation.isPending}
          onClose={() => setPitchOpen(false)}
          onSubmit={handlePitchSubmit}
        />
      )}

      {joinTarget && (
        <JoinProjectModal
          project={joinTarget}
          submitting={applyMutation.isPending}
          onClose={() => setJoinTarget(null)}
          onSubmit={handleApplySubmit}
        />
      )}
    </div>
  );
}
