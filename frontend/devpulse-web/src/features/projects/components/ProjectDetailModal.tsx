import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiClientError } from '@/services/api-client';
import { useProject, useMyJoinRequests, useProjectJoinRequests } from '../hooks/useProjects';
import {
  useCancelJoinRequest,
  useCreateJoinRequest,
  useDeleteProject,
  useReviewJoinRequest,
  useUpdateProject,
} from '../hooks/useProjectMutations';
import type { JoinRequestStatus, ProjectDetail, ProjectStatus } from '../types';
import {
  categoryClass,
  formatDateTime,
  formatRelativeTime,
  membershipLabel,
  roleLabel,
  statusClass,
  statusLabel,
} from '../utils/format';
import { JoinProjectModal } from './JoinProjectModal';
import { ProjectAvatar } from './ProjectAvatar';
import { JoinStatusPill, ProjectStatusPill } from './ProjectStatusPill';

interface ProjectDetailModalProps {
  projectId: string;
  autoJoin?: boolean;
  onClose: () => void;
  onToast: (message: string) => void;
  onEdit: (project: ProjectDetail) => void;
  onDeleted: () => void;
}

function describeError(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

const REQUEST_FILTERS: { label: string; value: JoinRequestStatus | undefined }[] = [
  { label: 'Pending', value: 'pending' },
  { label: 'All', value: undefined },
];

export function ProjectDetailModal({
  projectId,
  autoJoin = false,
  onClose,
  onToast,
  onEdit,
  onDeleted,
}: ProjectDetailModalProps) {
  const navigate = useNavigate();
  const projectQuery = useProject(projectId);
  const project = projectQuery.data;

  const myRequestsQuery = useMyJoinRequests('pending', 50);
  const myRequest = myRequestsQuery.data?.pages
    .flatMap((page) => page.items)
    .find((request) => request.projectId === projectId);

  const createJoinMutation = useCreateJoinRequest();
  const reviewMutation = useReviewJoinRequest();
  const cancelMutation = useCancelJoinRequest();
  const deleteMutation = useDeleteProject();
  const updateMutation = useUpdateProject();

  const [requestFilter, setRequestFilter] = useState<JoinRequestStatus | undefined>(
    'pending',
  );
  const [joinOpen, setJoinOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const autoJoinHandled = useRef(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !joinOpen) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, joinOpen]);

  useEffect(() => {
    if (!autoJoin || !project || autoJoinHandled.current) return;
    autoJoinHandled.current = true;
    if (project.canRequest) setJoinOpen(true);
  }, [autoJoin, project]);

  const handleJoinSubmit = async (input: { introduction?: string }) => {
    await createJoinMutation.mutateAsync({
      projectId,
      input,
    });
    setJoinOpen(false);
    onToast('Join request sent to the project owner.');
  };

  const handleReview = async (
    requestId: string,
    status: 'accepted' | 'rejected',
  ) => {
    try {
      await reviewMutation.mutateAsync({ projectId, requestId, status });
      onToast(
        status === 'accepted'
          ? 'Request accepted. The developer is now a team member.'
          : 'Request rejected.',
      );
    } catch (error) {
      onToast(describeError(error, 'Unable to review this request.'));
    }
  };

  const handleCancel = async () => {
    if (!myRequest) return;
    try {
      await cancelMutation.mutateAsync({ projectId, requestId: myRequest.id });
      onToast('Join request cancelled.');
    } catch (error) {
      onToast(describeError(error, 'Unable to cancel your request.'));
    }
  };

  const handleDelete = async () => {
    try {
      await deleteMutation.mutateAsync(projectId);
      onToast('Project deleted.');
      onDeleted();
      onClose();
    } catch (error) {
      onToast(describeError(error, 'Unable to delete this project.'));
    }
  };

  const handleStatusChange = async (nextStatus: ProjectStatus) => {
    try {
      await updateMutation.mutateAsync({
        projectId,
        input: { status: nextStatus },
      });
      onToast(
        nextStatus === 'open'
          ? 'Recruitment reopened.'
          : nextStatus === 'paused'
            ? 'Recruitment paused.'
            : 'Recruitment closed.',
      );
    } catch (error) {
      onToast(describeError(error, 'Unable to update the project status.'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-detail-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl border border-border bg-light-surface p-6 flex flex-col gap-5 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {project ? (
              <>
                <span
                  className={`font-label-sm rounded-full px-2.5 py-0.5 ${categoryClass(project.category)}`}
                >
                  {project.category}
                </span>
                <ProjectStatusPill status={project.status} />
              </>
            ) : (
              <span className="h-5 w-24 rounded-full bg-light-surface-subtle" />
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 shrink-0 rounded-full border border-border inline-flex items-center justify-center"
            aria-label="Close project details"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {projectQuery.isPending && (
          <div className="flex flex-col gap-3 animate-pulse" aria-hidden="true">
            <div className="h-7 w-3/4 rounded-full bg-light-surface-subtle" />
            <div className="h-3 w-full rounded-full bg-light-surface-subtle" />
            <div className="h-3 w-5/6 rounded-full bg-light-surface-subtle" />
            <div className="h-20 rounded-xl bg-light-surface-subtle" />
            <div className="h-20 rounded-xl bg-light-surface-subtle" />
          </div>
        )}

        {projectQuery.isError && (
          <div className="rounded-xl border border-dashed border-border bg-light-surface-subtle p-6 text-center">
            <p className="font-title-md text-primary-text">
              We couldn't load this project.
            </p>
            <p className="mt-1 font-body-sm text-secondary-text">
              {describeError(projectQuery.error, 'Please try again.')}
            </p>
            <button
              type="button"
              onClick={() => projectQuery.refetch()}
              className="mt-3 rounded-full border border-border bg-light-surface px-4 py-1.5 font-body-sm text-primary-text"
            >
              Retry
            </button>
          </div>
        )}

        {project && (
          <>
            <div>
              <h2
                id="project-detail-title"
                className="font-headline-lg text-primary-text text-pretty"
              >
                {project.title}
              </h2>
              <p className="mt-1 font-body-md text-secondary-text text-pretty">
                {project.summary}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-light-surface-subtle px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <ProjectAvatar user={project.owner} className="h-10 w-10 text-xs" />
                <div className="min-w-0">
                  <p className="font-body-sm text-primary-text truncate">
                    {project.owner.fullName}
                  </p>
                  <p className="font-label-sm text-secondary-text truncate">
                    Project owner • {roleLabel(project.owner.role)}
                  </p>
                </div>
              </div>
              <p className="font-label-sm text-secondary-text">
                Posted {formatRelativeTime(project.createdAt)}
              </p>
            </div>

            <section className="flex flex-col gap-2">
              <h3 className="font-title-md text-primary-text">About this project</h3>
              <p className="font-body-md text-primary-text whitespace-pre-wrap text-pretty">
                {project.description}
              </p>
            </section>

            {(project.problem || project.goals) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {project.problem && (
                  <section className="rounded-xl bg-pink/40 p-4">
                    <h3 className="font-title-md text-primary-text">Problem to solve</h3>
                    <p className="mt-1 font-body-sm text-primary-text whitespace-pre-wrap">
                      {project.problem}
                    </p>
                  </section>
                )}
                {project.goals && (
                  <section className="rounded-xl bg-mint/40 p-4">
                    <h3 className="font-title-md text-primary-text">Project goals</h3>
                    <p className="mt-1 font-body-sm text-primary-text whitespace-pre-wrap">
                      {project.goals}
                    </p>
                  </section>
                )}
              </div>
            )}

            <section className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <div className="rounded-xl border border-border bg-light-surface p-3">
                <p className="font-label-sm text-secondary-text">Team</p>
                <p className="font-title-md text-primary-text tabular-nums">
                  {project.memberCount} / {project.desiredTeamSize}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-light-surface p-3">
                <p className="font-label-sm text-secondary-text">Open slots</p>
                <p className="font-title-md text-primary-text tabular-nums">
                  {project.availablePositions}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-light-surface p-3">
                <p className="font-label-sm text-secondary-text">Duration</p>
                <p className="font-body-sm text-primary-text">
                  {project.expectedDuration}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-light-surface p-3">
                <p className="font-label-sm text-secondary-text">Commitment</p>
                <p className="font-body-sm text-primary-text">
                  {project.weeklyCommitment}
                </p>
              </div>
            </section>

            <section className="flex flex-col gap-2">
              <h3 className="font-title-md text-primary-text">Tech stack</h3>
              <div className="flex flex-wrap gap-1.5">
                {project.technologies.map((technology) => (
                  <span
                    key={technology}
                    className="font-label-sm rounded-full border border-border bg-light-surface px-2.5 py-0.5 text-primary-text"
                  >
                    {technology}
                  </span>
                ))}
              </div>
            </section>

            <section className="flex flex-col gap-2">
              <h3 className="font-title-md text-primary-text">Required skills</h3>
              <div className="flex flex-wrap gap-1.5">
                {project.requiredSkills.map((skill) => (
                  <span
                    key={skill}
                    className="font-label-sm rounded-full bg-soft-blue/70 px-2.5 py-0.5 text-on-soft-blue"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </section>

            <section className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-title-md text-primary-text">
                  Team ({project.memberCount})
                </h3>
                <span
                  className={`font-label-sm rounded-full px-2.5 py-0.5 ${statusClass(project.status)}`}
                >
                  {statusLabel(project.status)}
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {project.members.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-light-surface-subtle px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ProjectAvatar
                        user={member.user}
                        className="h-8 w-8 text-[11px]"
                      />
                      <div className="min-w-0">
                        <p className="font-body-sm text-primary-text truncate">
                          {member.user.fullName}
                        </p>
                        <p className="font-label-sm text-secondary-text truncate">
                          {roleLabel(member.user.role)}
                        </p>
                      </div>
                    </div>
                    <span className="font-label-sm shrink-0 rounded-full border border-border bg-light-surface px-2.5 py-0.5 text-primary-text">
                      {membershipLabel(member.membershipRole)}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {(project.isMember || project.isOwner) && (
              <div className="rounded-xl bg-lavender/40 px-4 py-3 flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <span
                    className="material-symbols-outlined text-[19px] text-on-lavender"
                    aria-hidden="true"
                  >
                    workspace_premium
                  </span>
                  <div>
                    <p className="font-body-sm text-primary-text">
                      {project.isOwner
                        ? 'You own this project.'
                        : `You are a ${membershipLabel(project.membershipRole).toLowerCase()} on this team.`}
                    </p>
                    <p className="font-label-sm text-secondary-text">
                      The shared workspace includes the task board, milestones,
                      team management, progress, and activity timeline.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(`/projects/${project.id}/workspace`);
                  }}
                  className="h-8 shrink-0 self-start rounded-full bg-dark-card px-4 font-label-sm text-white"
                >
                  Open workspace
                </button>
              </div>
            )}

            {!project.isOwner && (
              <section className="rounded-xl border border-border bg-light-surface p-4 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-title-md text-primary-text">
                    Recruitment status
                  </h3>
                  {project.myRequestStatus && (
                    <JoinStatusPill status={project.myRequestStatus} />
                  )}
                </div>

                {project.myRequestStatus === 'pending' && (
                  <p className="font-body-sm text-secondary-text">
                    Your request is waiting for the owner's review.
                  </p>
                )}
                {project.myRequestStatus === 'accepted' && (
                  <p className="font-body-sm text-secondary-text">
                    Your request was accepted. You are now part of this team.
                  </p>
                )}
                {project.myRequestStatus === 'rejected' && (
                  <p className="font-body-sm text-secondary-text">
                    Your last request was rejected. You can submit a new request if
                    positions are open.
                  </p>
                )}
                {project.myRequestStatus === 'cancelled' && (
                  <p className="font-body-sm text-secondary-text">
                    You cancelled your previous request.
                  </p>
                )}
                {!project.myRequestStatus && project.status === 'open' && (
                  <p className="font-body-sm text-secondary-text">
                    The owner is looking for {project.availablePositions}{' '}
                    {project.availablePositions === 1 ? 'developer' : 'developers'}.
                  </p>
                )}
                {project.status !== 'open' && (
                  <p className="font-body-sm text-secondary-text">
                    This project is not accepting new join requests right now.
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  {project.canRequest && (
                    <button
                      type="button"
                      onClick={() => setJoinOpen(true)}
                      className="h-9 rounded-full bg-dark-card px-5 font-body-sm text-white"
                    >
                      Request to join
                    </button>
                  )}
                  {project.myRequestStatus === 'pending' && myRequest && (
                    <button
                      type="button"
                      onClick={handleCancel}
                      disabled={cancelMutation.isPending}
                      className="h-9 rounded-full border border-border px-4 font-body-sm text-primary-text disabled:opacity-60"
                    >
                      {cancelMutation.isPending
                        ? 'Cancelling…'
                        : 'Cancel pending request'}
                    </button>
                  )}
                </div>
              </section>
            )}

            {project.isOwner && (
              <section className="rounded-xl border border-border bg-light-surface p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-title-md text-primary-text">
                      Manage project
                    </h3>
                    <p className="font-label-sm text-secondary-text">
                      Edit details, change recruitment status, or remove the project.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onEdit(project)}
                    className="h-8 rounded-full border border-border px-4 font-body-sm text-primary-text"
                  >
                    Edit details
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {project.status !== 'open' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange('open')}
                      disabled={updateMutation.isPending}
                      className="h-8 rounded-full bg-mint px-4 font-label-sm text-on-mint disabled:opacity-60"
                    >
                      Reopen recruitment
                    </button>
                  )}
                  {project.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange('paused')}
                      disabled={updateMutation.isPending}
                      className="h-8 rounded-full bg-yellow px-4 font-label-sm text-on-yellow disabled:opacity-60"
                    >
                      Pause recruitment
                    </button>
                  )}
                  {project.status !== 'closed' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange('closed')}
                      disabled={updateMutation.isPending}
                      className="h-8 rounded-full border border-border px-4 font-label-sm text-primary-text disabled:opacity-60"
                    >
                      Close recruitment
                    </button>
                  )}
                </div>

                {confirmingDelete ? (
                  <div className="rounded-xl bg-red-50 p-3 flex flex-col gap-2">
                    <p className="font-body-sm text-error">
                      Delete “{project.title}”? This permanently removes its
                      memberships and join requests.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleDelete}
                        disabled={deleteMutation.isPending}
                        className="h-8 rounded-full bg-error px-4 font-label-sm font-semibold text-white disabled:opacity-60"
                      >
                        {deleteMutation.isPending ? 'Deleting…' : 'Confirm delete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingDelete(false)}
                        disabled={deleteMutation.isPending}
                        className="h-8 rounded-full border border-border px-4 font-label-sm text-primary-text"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    className="self-start inline-flex items-center gap-1.5 font-label-sm text-secondary-text hover:text-error"
                  >
                    <span
                      className="material-symbols-outlined text-[16px]"
                      aria-hidden="true"
                    >
                      delete
                    </span>
                    Delete project
                  </button>
                )}
              </section>
            )}

            {project.isOwner && (
              <section className="rounded-xl border border-border bg-light-surface p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-title-md text-primary-text">
                      Join requests
                    </h3>
                    <p className="font-label-sm text-secondary-text">
                      {project.pendingRequestCount} pending •{' '}
                      {project.availablePositions} open{' '}
                      {project.availablePositions === 1 ? 'slot' : 'slots'}
                    </p>
                  </div>
                  <div className="inline-flex rounded-full border border-border bg-light-surface-subtle p-0.5">
                    {REQUEST_FILTERS.map((filter) => {
                      const active = requestFilter === filter.value;
                      return (
                        <button
                          key={filter.label}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setRequestFilter(filter.value)}
                          className={`rounded-full px-3 py-0.5 font-label-sm transition-colors ${
                            active
                              ? 'bg-dark-card text-white'
                              : 'text-secondary-text hover:text-primary-text'
                          }`}
                        >
                          {filter.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* The query is intentionally refreshed when the filter changes. */}
                <OwnerRequestList
                  key={requestFilter ?? 'all'}
                  projectId={projectId}
                  status={requestFilter}
                  onReview={handleReview}
                  reviewingRequestId={
                    reviewMutation.isPending
                      ? reviewMutation.variables?.requestId ?? null
                      : null
                  }
                />
              </section>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <p className="font-label-sm text-secondary-text">
                Project created {formatDateTime(project.createdAt)} • Updated{' '}
                {formatRelativeTime(project.updatedAt)}
              </p>
              {project.isOwner ? (
                <span className="font-label-sm rounded-full bg-dark-card px-3 py-1 text-white">
                  Owner view
                </span>
              ) : project.isMember ? (
                <span className="font-label-sm rounded-full bg-mint px-3 py-1 text-on-mint">
                  Team member
                </span>
              ) : null}
            </div>
          </>
        )}

        {joinOpen && project && (
          <JoinProjectModal
            project={project}
            onClose={() => setJoinOpen(false)}
            onSubmit={handleJoinSubmit}
            isSubmitting={createJoinMutation.isPending}
          />
        )}
      </div>
    </div>
  );
}

function OwnerRequestList({
  projectId,
  status,
  onReview,
  reviewingRequestId,
}: {
  projectId: string;
  status: JoinRequestStatus | undefined;
  onReview: (requestId: string, status: 'accepted' | 'rejected') => void;
  reviewingRequestId: string | null;
}) {
  const requestsQuery = useProjectJoinRequests(projectId, status);
  const requests = requestsQuery.data?.pages.flatMap((page) => page.items) ?? [];

  if (requestsQuery.isPending) {
    return (
      <div className="flex flex-col gap-2 animate-pulse" aria-hidden="true">
        <div className="h-16 rounded-xl bg-light-surface-subtle" />
        <div className="h-16 rounded-xl bg-light-surface-subtle" />
      </div>
    );
  }

  if (requestsQuery.isError) {
    return (
      <div className="rounded-xl border border-dashed border-border p-4 text-center">
        <p className="font-body-sm text-secondary-text">
          Couldn't load join requests.
        </p>
        <button
          type="button"
          onClick={() => requestsQuery.refetch()}
          className="mt-2 rounded-full border border-border px-4 py-1.5 font-body-sm text-primary-text"
        >
          Retry
        </button>
      </div>
    );
  }

  if (requests.length === 0) {
    return (
      <p className="rounded-xl bg-light-surface-subtle p-3 font-body-sm text-secondary-text">
        {status === 'pending'
          ? 'No pending join requests right now.'
          : 'No join requests have been submitted for this project yet.'}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {requests.map((request) => {
        const pending = reviewingRequestId === request.id;
        return (
          <div
            key={request.id}
            className="rounded-xl bg-light-surface-subtle p-3 flex flex-col gap-2"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <ProjectAvatar
                  user={request.applicant}
                  className="h-8 w-8 text-[11px]"
                />
                <div className="min-w-0">
                  <p className="font-body-sm text-primary-text truncate">
                    {request.applicant.fullName}
                  </p>
                  <p className="font-label-sm text-secondary-text truncate">
                    {roleLabel(request.applicant.role)} •{' '}
                    {formatRelativeTime(request.createdAt)}
                  </p>
                </div>
              </div>
              <JoinStatusPill status={request.status} />
            </div>

            {request.introduction ? (
              <p className="font-body-sm text-primary-text whitespace-pre-wrap">
                {request.introduction}
              </p>
            ) : (
              <p className="font-label-sm text-secondary-text italic">
                No introduction provided.
              </p>
            )}

            {request.canReview ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onReview(request.id, 'accepted')}
                  disabled={pending}
                  className="h-8 rounded-full bg-mint px-4 font-label-sm text-on-mint disabled:opacity-60"
                >
                  {pending ? 'Saving…' : 'Accept'}
                </button>
                <button
                  type="button"
                  onClick={() => onReview(request.id, 'rejected')}
                  disabled={pending}
                  className="h-8 rounded-full border border-border px-4 font-label-sm text-primary-text disabled:opacity-60"
                >
                  Reject
                </button>
              </div>
            ) : null}
          </div>
        );
      })}

      {requestsQuery.hasNextPage && (
        <button
          type="button"
          onClick={() => requestsQuery.fetchNextPage()}
          disabled={requestsQuery.isFetchingNextPage}
          className="self-center rounded-full border border-border px-4 py-1.5 font-body-sm text-primary-text disabled:opacity-60"
        >
          {requestsQuery.isFetchingNextPage ? 'Loading…' : 'Load more requests'}
        </button>
      )}
    </div>
  );
}
