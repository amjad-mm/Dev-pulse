import { useState, type FormEvent } from 'react';
import { Check } from 'lucide-react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { useAuth } from '@/features/auth/context/AuthContext';
import { SmartImage } from '@/shared/components/SmartImage';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import type { CommunityProject } from '../api/projects.api';
import {
  useCommunityProjects,
  useCreateProject,
  useRequestToJoin,
} from '../hooks/useCommunityProjects';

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

function splitList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function ProjectOpportunitiesView() {
  const { user } = useAuth();
  const { setCommunityTab, pushToast } = useDevPulse();
  const projectsQuery = useCommunityProjects(user?.id);
  const createProjectMutation = useCreateProject(user?.id);
  const requestMutation = useRequestToJoin(user?.id);

  const [pitchOpen, setPitchOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [rolesInput, setRolesInput] = useState('');
  const [techInput, setTechInput] = useState('');
  const [repoInput, setRepoInput] = useState('');
  const [pitchError, setPitchError] = useState<string | null>(null);

  const [joinTarget, setJoinTarget] = useState<CommunityProject | null>(null);
  const [joinRole, setJoinRole] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  const openPitch = () => {
    setTitle('');
    setDescription('');
    setRolesInput('');
    setTechInput('');
    setRepoInput('');
    setPitchError(null);
    setPitchOpen(true);
  };

  const handlePitchSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (createProjectMutation.isPending || !user) return;
    setPitchError(null);

    const cleanTitle = title.trim();
    const cleanDescription = description.trim();
    if (cleanTitle.length < 3) {
      setPitchError('Give your project a title with at least 3 characters.');
      return;
    }
    if (cleanDescription.length < 10) {
      setPitchError('Describe the project with at least 10 characters.');
      return;
    }

    try {
      await createProjectMutation.mutateAsync({
        ownerId: user.id,
        title: cleanTitle,
        description: cleanDescription,
        rolesNeeded: splitList(rolesInput),
        techStack: splitList(techInput),
        repoUrl: repoInput.trim(),
      });
      pushToast('Project published to the community!');
      setPitchOpen(false);
    } catch (error) {
      setPitchError(describeError(error, 'Unable to publish your project.'));
    }
  };

  const openJoinModal = (project: CommunityProject) => {
    setJoinTarget(project);
    setJoinRole(project.rolesNeeded[0] ?? 'Developer');
    setJoinError(null);
  };

  const handleJoinSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!joinTarget || !user || requestMutation.isPending) return;
    setJoinError(null);
    const role = joinRole.trim() || 'Developer';
    try {
      await requestMutation.mutateAsync({
        projectId: joinTarget.id,
        memberId: user.id,
        roleRequested: role,
      });
      pushToast('Join request sent to the project owner.');
      setJoinTarget(null);
    } catch (error) {
      setJoinError(describeError(error, 'Unable to send your join request.'));
    }
  };

  const projects = projectsQuery.data ?? [];
  const openProjects = projects.filter(
    (project) => project.isOpen || project.isOwner,
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-body-sm text-secondary-text">
          {projectsQuery.isSuccess
            ? `${openProjects.length} open ${openProjects.length === 1 ? 'team' : 'teams'} accepting collaborators`
            : 'Discover student-led builds and request to join a team.'}
        </p>
        <button
          type="button"
          onClick={openPitch}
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
            <div key={index} className="h-56 rounded-2xl border border-border bg-light-surface animate-pulse" />
          ))}
        </div>
      )}

      {projectsQuery.isError && (
        <div className="rounded-2xl border border-dashed border-border bg-light-surface p-8 text-center">
          <span className="material-symbols-outlined text-[26px] text-secondary-text" aria-hidden="true">
            cloud_off
          </span>
          <p className="mt-1 font-title-md text-primary-text">
            We couldn't load project teams
          </p>
          <p className="mt-1 font-body-sm text-secondary-text">
            {describeError(projectsQuery.error, 'Check your connection and try again.')}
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

      {projectsQuery.isSuccess && openProjects.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border bg-light-surface p-8 text-center">
          <span className="material-symbols-outlined text-[26px] text-secondary-text" aria-hidden="true">
            folder_code
          </span>
          <p className="mt-1 font-title-md text-primary-text">
            No open project teams yet
          </p>
          <p className="mt-1 font-body-sm text-secondary-text">
            Pitch your idea and invite classmates to build it with you.
          </p>
          <button
            type="button"
            onClick={openPitch}
            className="mt-3 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white"
          >
            Pitch the first project
          </button>
        </div>
      )}

      {projectsQuery.isSuccess && openProjects.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {openProjects.map((project) => {
            const repoUrl = safeHttpUrl(project.repoUrl);
            const isJoined = project.myRequestStatus === 'accepted';
            const isPending = project.myRequestStatus === 'pending';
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
                      className={`font-label-sm shrink-0 rounded-full px-2.5 py-0.5 ${
                        project.isOpen
                          ? 'bg-mint text-on-mint'
                          : 'bg-light-surface-subtle border border-border text-secondary-text'
                      }`}
                    >
                      {project.isOpen ? 'Open' : 'Closed'}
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

                <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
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
                      {project.memberCount}{' '}
                      {project.memberCount === 1 ? 'member' : 'members'}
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

                  {project.isOwner ? (
                    <button
                      type="button"
                      onClick={() => setCommunityTab('my-projects')}
                      className="rounded-full border border-border px-4 py-1.5 font-label-sm text-primary-text hover:bg-light-surface-subtle"
                    >
                      Manage
                    </button>
                  ) : isJoined ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-mint px-4 py-1.5 font-label-sm text-on-mint">
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                      Joined
                    </span>
                  ) : isPending ? (
                    <button
                      type="button"
                      disabled
                      className="rounded-full border border-border px-4 py-1.5 font-label-sm text-secondary-text disabled:opacity-70"
                    >
                      Request pending
                    </button>
                  ) : !project.isOpen ? (
                    <span className="rounded-full border border-border px-4 py-1.5 font-label-sm text-secondary-text">
                      Closed
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openJoinModal(project)}
                      className="dp-btn-dark px-4 py-1.5 font-label-sm"
                    >
                      Request to join
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {pitchOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4">
          <form
            onSubmit={handlePitchSubmit}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-light-surface border border-border p-6 flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline-md text-primary-text">Pitch a Project</h2>
              <button
                type="button"
                onClick={() => setPitchOpen(false)}
                disabled={createProjectMutation.isPending}
                aria-label="Close project pitch dialog"
                className="w-8 h-8 rounded-full border border-border inline-flex items-center justify-center disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label-sm text-secondary-text">Project title</span>
              <input
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Campus event finder"
                disabled={createProjectMutation.isPending}
                maxLength={120}
                className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label-sm text-secondary-text">Description</span>
              <textarea
                rows={4}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What are you building, and what problem does it solve?"
                disabled={createProjectMutation.isPending}
                maxLength={2000}
                className="rounded-xl bg-light-surface-subtle border border-border p-3 font-body-sm text-primary-text disabled:opacity-60"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label-sm text-secondary-text">
                  Roles needed <span className="font-normal">(comma separated)</span>
                </span>
                <input
                  type="text"
                  value={rolesInput}
                  onChange={(event) => setRolesInput(event.target.value)}
                  placeholder="Frontend Dev, Designer"
                  disabled={createProjectMutation.isPending}
                  className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label-sm text-secondary-text">
                  Tech stack <span className="font-normal">(comma separated)</span>
                </span>
                <input
                  type="text"
                  value={techInput}
                  onChange={(event) => setTechInput(event.target.value)}
                  placeholder="React, Supabase"
                  disabled={createProjectMutation.isPending}
                  className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label-sm text-secondary-text">
                Repository URL <span className="font-normal">(optional)</span>
              </span>
              <input
                type="url"
                value={repoInput}
                onChange={(event) => setRepoInput(event.target.value)}
                placeholder="https://github.com/..."
                disabled={createProjectMutation.isPending}
                className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
              />
            </label>

            {pitchError && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 font-body-sm text-error">
                {pitchError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPitchOpen(false)}
                disabled={createProjectMutation.isPending}
                className="h-9 rounded-full border border-border px-4 font-body-sm text-primary-text disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createProjectMutation.isPending}
                className="h-9 rounded-full bg-dark-card px-5 font-body-sm text-white disabled:opacity-60"
              >
                {createProjectMutation.isPending ? 'Publishing…' : 'Publish Project'}
              </button>
            </div>
          </form>
        </div>
      )}

      {joinTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4">
          <form
            onSubmit={handleJoinSubmit}
            className="w-full max-w-md rounded-2xl bg-light-surface border border-border p-6 flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline-md text-primary-text">
                Request to join {joinTarget.title}
              </h2>
              <button
                type="button"
                onClick={() => setJoinTarget(null)}
                disabled={requestMutation.isPending}
                aria-label="Close join request dialog"
                className="w-8 h-8 rounded-full border border-border inline-flex items-center justify-center disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label-sm text-secondary-text">
                Role you want to contribute as
              </span>
              {joinTarget.rolesNeeded.length > 0 ? (
                <select
                  value={joinRole}
                  onChange={(event) => setJoinRole(event.target.value)}
                  disabled={requestMutation.isPending}
                  className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
                >
                  {joinTarget.rolesNeeded.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                  <option value="Developer">Other / Developer</option>
                </select>
              ) : (
                <input
                  type="text"
                  value={joinRole}
                  onChange={(event) => setJoinRole(event.target.value)}
                  placeholder="Developer"
                  disabled={requestMutation.isPending}
                  className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
                />
              )}
            </label>

            {joinError && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 font-body-sm text-error">
                {joinError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setJoinTarget(null)}
                disabled={requestMutation.isPending}
                className="h-9 rounded-full border border-border px-4 font-body-sm text-primary-text disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={requestMutation.isPending}
                className="h-9 rounded-full bg-dark-card px-5 font-body-sm text-white disabled:opacity-60"
              >
                {requestMutation.isPending ? 'Sending…' : 'Send request'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
