import { useEffect } from 'react';
import { ProjectAvatar } from '@/features/projects/components/ProjectAvatar';
import { useMemberDetails } from '../hooks/useWorkspace';
import type { ProjectTeamMember } from '../types';
import { formatMemberDetailValue } from '../utils/format';

interface MemberDetailsModalProps {
  projectId: string;
  member: ProjectTeamMember;
  onBack: () => void;
}

function describeError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function DetailRow({
  icon,
  label,
  value,
}: {
  icon: string;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-light-surface-subtle px-3.5 py-3 flex items-start gap-3">
      <span
        className="material-symbols-outlined mt-0.5 text-[18px] text-secondary-text"
        aria-hidden="true"
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="font-label-sm text-secondary-text">{label}</p>
        <p className="mt-0.5 break-words font-body-sm text-primary-text">
          {value}
        </p>
      </div>
    </div>
  );
}

export function MemberDetailsModal({
  projectId,
  member,
  onBack,
}: MemberDetailsModalProps) {
  const detailsQuery = useMemberDetails(projectId, member.user.id);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onBack();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onBack]);

  const details = detailsQuery.data;
  const displayName = details?.fullName ?? member.user.fullName;
  const displayAvatarUrl = details
    ? details.avatarUrl
    : member.user.avatarUrl;
  const avatarUser = {
    id: member.user.id,
    fullName: displayName,
    role: member.user.role,
    avatarUrl: displayAvatarUrl,
  };
  const roleLine = details?.isOwner
    ? 'Project owner'
    : details?.roleRequested ?? member.membershipRole;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-dark-card/40 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-details-title"
      onClick={onBack}
    >
      <div
        className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl border border-border bg-light-surface shadow-2xl sm:max-h-[90vh] sm:max-w-lg sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center gap-2 border-b border-border bg-light-surface px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onBack}
            autoFocus
            className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 font-label-sm text-primary-text transition-colors hover:bg-light-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
          >
            <span
              className="material-symbols-outlined text-[16px]"
              aria-hidden="true"
            >
              arrow_back
            </span>
            Back
          </button>
          <span className="ml-auto font-label-sm text-secondary-text">
            Team member details
          </span>
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto p-4 sm:p-6">
          <div className="flex items-center gap-3">
            <ProjectAvatar
              user={avatarUser}
              linkable={false}
              className="h-14 w-14 text-base"
            />
            <div className="min-w-0">
              <h2
                id="member-details-title"
                className="truncate font-headline-md text-primary-text"
              >
                {details
                  ? formatMemberDetailValue(details.fullName)
                  : displayName}
              </h2>
              <p className="mt-0.5 truncate font-label-sm text-secondary-text">
                {detailsQuery.isPending
                  ? member.isOwner
                    ? 'Project owner'
                    : member.membershipRole
                  : roleLine || 'Not provided'}
              </p>
            </div>
          </div>

          {detailsQuery.isPending && (
            <div
              className="flex flex-col gap-2 animate-pulse"
              aria-label="Loading member details"
            >
              {Array.from({ length: 5 }).map((_, index) => (
                <div
                  key={index}
                  className="h-14 rounded-xl bg-light-surface-subtle"
                />
              ))}
            </div>
          )}

          {detailsQuery.isError && (
            <div
              role="alert"
              className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-light-surface-subtle p-5 text-center"
            >
              <span
                className="material-symbols-outlined text-[30px] text-secondary-text"
                aria-hidden="true"
              >
                lock
              </span>
              <p className="font-title-md text-primary-text">
                Unable to load member details
              </p>
              <p className="max-w-sm font-body-sm text-secondary-text">
                {describeError(
                  detailsQuery.error,
                  'Check your connection and try again.',
                )}
              </p>
              <button
                type="button"
                onClick={() => void detailsQuery.refetch()}
                disabled={detailsQuery.isFetching}
                className="mt-1 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white disabled:opacity-60"
              >
                {detailsQuery.isFetching ? 'Retrying...' : 'Retry'}
              </button>
            </div>
          )}

          {detailsQuery.isSuccess && details && (
            <>
              <div className="flex flex-col gap-2.5">
                <DetailRow
                  icon="badge"
                  label="Full name"
                  value={formatMemberDetailValue(details.fullName)}
                />
                <DetailRow
                  icon="mail"
                  label="Email address"
                  value={formatMemberDetailValue(details.email)}
                />
                <DetailRow
                  icon="call"
                  label="Contact number"
                  value={formatMemberDetailValue(details.phone)}
                />
                <DetailRow
                  icon="school"
                  label="Batch / cohort"
                  value={formatMemberDetailValue(details.batch)}
                />
                <div className="rounded-xl border border-border bg-light-surface-subtle px-3.5 py-3 flex items-start gap-3">
                  <span
                    className="material-symbols-outlined mt-0.5 text-[18px] text-secondary-text"
                    aria-hidden="true"
                  >
                    psychology
                  </span>
                  <div className="min-w-0">
                    <p className="font-label-sm text-secondary-text">Skills</p>
                    {details.skills.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {details.skills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-full bg-lavender px-2.5 py-0.5 font-label-sm text-on-lavender"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-0.5 font-body-sm text-primary-text">
                        Not provided
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <p className="rounded-xl border border-border bg-light-surface-subtle px-3 py-2 font-label-sm text-secondary-text">
                Contact details are only visible to the project owner or an
                administrator.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
