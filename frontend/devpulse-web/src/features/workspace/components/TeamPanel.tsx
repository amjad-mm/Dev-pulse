import { useState } from 'react';
import { ProjectAvatar } from '@/features/projects/components/ProjectAvatar';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import { formatRelativeTime, roleLabel } from '@/features/projects/utils/format';
import type { ProjectTeam, ProjectTeamMember } from '../types';
import { ConfirmDialog } from './ConfirmDialog';
import { MemberDetailsModal } from './MemberDetailsModal';

interface TeamPanelProps {
  team: ProjectTeam;
  currentUserId: string;
  isOwner: boolean;
  canManage: boolean;
  isOpen: boolean;
  removePendingId: string | null;
  transferPendingId: string | null;
  leavePending: boolean;
  onRemove: (member: ProjectTeamMember) => void;
  onTransfer: (member: ProjectTeamMember) => void;
  onLeave: () => void;
}

export function TeamPanel({
  team,
  currentUserId,
  isOwner,
  canManage,
  isOpen,
  removePendingId,
  transferPendingId,
  leavePending,
  onRemove,
  onTransfer,
  onLeave,
}: TeamPanelProps) {
  const [removing, setRemoving] = useState<ProjectTeamMember | null>(null);
  const [transferring, setTransferring] = useState<ProjectTeamMember | null>(
    null,
  );
  const [viewingMember, setViewingMember] =
    useState<ProjectTeamMember | null>(null);
  const [leaving, setLeaving] = useState(false);

  const me = team.members.find((member) => member.user.id === currentUserId);
  const canLeave = Boolean(me) && !isOwner;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      <section className="xl:col-span-8 rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-title-md text-primary-text">
              Team ({team.members.length})
            </h2>
            <p className="font-label-sm text-secondary-text">
              Owner and accepted members can access this workspace.
            </p>
          </div>
          {me && (
            <span className="font-label-sm rounded-full bg-lavender px-3 py-1 text-on-lavender">
              You are {me.isOwner ? 'the owner' : 'a member'}
            </span>
          )}
        </div>

        {!isOpen && (
          <p className="rounded-xl bg-yellow/50 px-3 py-2 font-body-sm text-on-yellow">
            This project is not open. Team changes are disabled until the owner
            reopens it.
          </p>
        )}

        <div className="flex flex-col gap-2">
          {team.members.map((member) => {
            const isSelf = member.user.id === currentUserId;
            const removePending = removePendingId === member.id;
            const transferPending = transferPendingId === member.id;
            const memberIdentity = (
              <>
                <ProjectAvatar
                  user={member.user}
                  linkable={!isOwner}
                  className="h-9 w-9 text-[11px]"
                />
                <div className="min-w-0">
                  <p className="font-body-sm text-primary-text truncate">
                    {isOwner ? (
                      <span>{member.user.fullName}</span>
                    ) : (
                      <UserProfileLink
                        userId={member.user.id}
                        content={
                          <span className="transition-colors hover:text-primary-text/80">
                            {member.user.fullName}
                          </span>
                        }
                        className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                      />
                    )}
                    {isSelf ? ' (you)' : ''}
                  </p>
                  <p className="font-label-sm text-secondary-text truncate">
                    {member.isOwner
                      ? 'Project owner'
                      : roleLabel(member.user.role)}
                    {' • '}
                    Joined {formatRelativeTime(member.joinedAt)}
                  </p>
                </div>
              </>
            );
            return (
              <article
                key={member.id}
                className="rounded-xl border border-border bg-light-surface-subtle px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                {isOwner ? (
                  <button
                    type="button"
                    onClick={() => setViewingMember(member)}
                    title="View member details"
                    aria-label={`View details for ${member.user.fullName}`}
                    className="-m-1 flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1 text-left transition-colors hover:bg-light-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                  >
                    {memberIdentity}
                    <span
                      className="material-symbols-outlined ml-auto shrink-0 text-[18px] text-secondary-text"
                      aria-hidden="true"
                    >
                      chevron_right
                    </span>
                  </button>
                ) : (
                  <div className="flex min-w-0 items-center gap-2.5">
                    {memberIdentity}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-label-sm rounded-full border border-border bg-light-surface px-2.5 py-0.5 text-primary-text">
                    {member.assignedTasks} assigned
                  </span>
                  <span className="font-label-sm rounded-full bg-mint px-2.5 py-0.5 text-on-mint">
                    {member.completedTasks} done
                  </span>

                  {isOwner && !member.isOwner && canManage && (
                    <>
                      <button
                        type="button"
                        onClick={() => setTransferring(member)}
                        disabled={transferPending}
                        className="font-label-sm rounded-full border border-border px-2.5 py-1 text-primary-text hover:bg-light-surface disabled:opacity-60"
                      >
                        {transferPending ? 'Transferring…' : 'Make owner'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRemoving(member)}
                        disabled={removePending}
                        className="font-label-sm rounded-full border border-border px-2.5 py-1 text-secondary-text hover:text-error disabled:opacity-60"
                      >
                        {removePending ? 'Removing…' : 'Remove'}
                      </button>
                    </>
                  )}

                  {isSelf && !member.isOwner && (
                    <button
                      type="button"
                      onClick={() => setLeaving(true)}
                      disabled={leavePending}
                      className="font-label-sm rounded-full border border-border px-2.5 py-1 text-secondary-text hover:text-error disabled:opacity-60"
                    >
                      {leavePending ? 'Leaving…' : 'Leave project'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <aside className="xl:col-span-4 flex flex-col gap-3">
        <section className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-2">
          <h3 className="font-title-md text-primary-text">Contribution</h3>
          {team.members.map((member) => {
            const total = member.assignedTasks;
            const percent =
              total > 0 ? Math.round((member.completedTasks / total) * 100) : 0;
            return (
              <div key={member.id} className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label-sm text-primary-text truncate">
                    <UserProfileLink
                      userId={member.user.id}
                      content={
                        <span className="transition-colors hover:text-primary-text/80">
                          {member.user.fullName}
                        </span>
                      }
                      className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                    />
                  </span>
                  <span className="font-label-sm text-secondary-text tabular-nums">
                    {member.completedTasks}/{member.assignedTasks}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-light-surface-subtle">
                  <div
                    className="h-full rounded-full bg-dark-card"
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </div>
            );
          })}
        </section>

        <section className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-2">
          <h3 className="font-title-md text-primary-text">Membership</h3>
          {isOwner ? (
            <p className="font-body-sm text-secondary-text">
              You own this project. Transfer ownership to another member before
              you can leave.
            </p>
          ) : canLeave ? (
            <>
              <p className="font-body-sm text-secondary-text">
                Leaving removes your workspace access immediately. Tasks assigned
                to you become unassigned.
              </p>
              <button
                type="button"
                onClick={() => setLeaving(true)}
                disabled={leavePending}
                className="self-start rounded-full border border-border px-4 py-1.5 font-body-sm text-secondary-text hover:text-error disabled:opacity-60"
              >
                {leavePending ? 'Leaving…' : 'Leave project'}
              </button>
            </>
          ) : (
            <p className="font-body-sm text-secondary-text">
              You are not an accepted member of this project.
            </p>
          )}
        </section>
      </aside>

      {removing && (
        <ConfirmDialog
          title={`Remove ${removing.user.fullName}?`}
          body="They will lose access immediately. Any tasks assigned to them will become unassigned."
          confirmLabel="Remove member"
          pending={removePendingId === removing.id}
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            onRemove(removing);
            setRemoving(null);
          }}
        />
      )}

      {transferring && (
        <ConfirmDialog
          title={`Make ${transferring.user.fullName} the owner?`}
          body="Ownership transfers immediately. You will remain on the team as a regular member."
          confirmLabel="Transfer ownership"
          pending={transferPendingId === transferring.id}
          onCancel={() => setTransferring(null)}
          onConfirm={() => {
            onTransfer(transferring);
            setTransferring(null);
          }}
        />
      )}

      {leaving && (
        <ConfirmDialog
          title="Leave this project?"
          body="Your workspace access will end immediately. Tasks assigned to you will become unassigned."
          confirmLabel="Leave project"
          pending={leavePending}
          onCancel={() => setLeaving(false)}
          onConfirm={() => {
            onLeave();
            setLeaving(false);
          }}
        />
      )}

      {viewingMember && isOwner && (
        <MemberDetailsModal
          projectId={team.projectId}
          member={viewingMember}
          onBack={() => setViewingMember(null)}
        />
      )}
    </div>
  );
}
