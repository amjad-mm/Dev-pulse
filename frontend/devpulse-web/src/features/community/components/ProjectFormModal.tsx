import { useEffect, useState, type FormEvent } from 'react';
import { PROJECT_TECHNOLOGIES } from '@/features/projects/utils/format';
import type {
  CommunityProject,
  CreateProjectInput,
} from '../api/projects.api';
import { TagInput } from './TagInput';

export const PROJECT_ROLE_SUGGESTIONS = [
  'Frontend Developer',
  'Backend Developer',
  'Full Stack Developer',
  'UI/UX Designer',
  'Mobile Developer',
  'Data Scientist',
  'ML Engineer',
  'DevOps Engineer',
  'QA Engineer',
  'Product Manager',
  'Technical Writer',
  'Researcher',
];

interface ProjectFormModalProps {
  mode: 'create' | 'edit';
  project?: CommunityProject;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (input: CreateProjectInput) => Promise<void> | void;
}

function describeError(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function validateRepoUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > 500) {
    return 'Repository URL must be 500 characters or fewer.';
  }
  if (!/^https?:\/\/[^\s]+$/i.test(trimmed)) {
    return 'Repository URL must start with http:// or https://.';
  }
  return null;
}

export function ProjectFormModal({
  mode,
  project,
  submitting,
  onClose,
  onSubmit,
}: ProjectFormModalProps) {
  const [title, setTitle] = useState(project?.title ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [roles, setRoles] = useState<string[]>(project?.rolesNeeded ?? []);
  const [techStack, setTechStack] = useState<string[]>(
    project?.techStack ?? [],
  );
  const [maxMembers, setMaxMembers] = useState(
    String(project?.maxAdditionalMembers ?? 3),
  );
  const [repoUrl, setRepoUrl] = useState(project?.repoUrl ?? '');
  const [error, setError] = useState<string | null>(null);

  const detailsLocked = mode === 'edit' && Boolean(project?.detailsLocked);
  const acceptedAdditionalCount = project?.acceptedAdditionalCount ?? 0;
  const minimumLimit = Math.max(1, acceptedAdditionalCount);

  useEffect(() => {
    setTitle(project?.title ?? '');
    setDescription(project?.description ?? '');
    setRoles(project?.rolesNeeded ?? []);
    setTechStack(project?.techStack ?? []);
    setMaxMembers(String(project?.maxAdditionalMembers ?? 3));
    setRepoUrl(project?.repoUrl ?? '');
    setError(null);
  }, [project?.id, mode]);

  const parsedLimit = /^\d+$/.test(maxMembers.trim())
    ? Number(maxMembers.trim())
    : Number.NaN;
  const totalTeamSize =
    Number.isFinite(parsedLimit) && parsedLimit >= 1 ? parsedLimit + 1 : null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    const cleanTitle = title.trim();
    const cleanDescription = description.trim();

    if (cleanTitle.length < 3 || cleanTitle.length > 120) {
      setError('Project title must be between 3 and 120 characters.');
      return;
    }
    if (cleanDescription.length < 10 || cleanDescription.length > 2000) {
      setError('Project description must be between 10 and 2000 characters.');
      return;
    }
    if (roles.length < 1) {
      setError('Add at least one role needed for this project.');
      return;
    }
    if (techStack.length < 1) {
      setError('Add at least one technology to the project tech stack.');
      return;
    }
    if (
      !Number.isInteger(parsedLimit) ||
      parsedLimit < 1 ||
      parsedLimit > 50
    ) {
      setError('Maximum additional members must be a whole number from 1 to 50.');
      return;
    }
    if (mode === 'edit' && parsedLimit < acceptedAdditionalCount) {
      setError(
        `Member limit cannot be lower than the ${acceptedAdditionalCount} accepted additional ${
          acceptedAdditionalCount === 1 ? 'member' : 'members'
        }.`,
      );
      return;
    }
    const repoError = validateRepoUrl(repoUrl);
    if (repoError) {
      setError(repoError);
      return;
    }

    try {
      await onSubmit({
        title: cleanTitle,
        description: cleanDescription,
        rolesNeeded: roles,
        techStack,
        maxAdditionalMembers: parsedLimit,
        repoUrl: repoUrl.trim() || null,
      });
    } catch (submitError) {
      setError(
        describeError(
          submitError,
          mode === 'create'
            ? 'Unable to publish your project.'
            : 'Unable to update this project.',
        ),
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-light-surface border border-border p-5 sm:p-6 flex flex-col gap-4 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-headline-md text-primary-text">
            {mode === 'create' ? 'Pitch a Project' : 'Project settings'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close project form"
            className="w-8 h-8 rounded-full border border-border inline-flex items-center justify-center disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {detailsLocked && (
          <p className="rounded-xl bg-yellow/50 px-3 py-2 font-body-sm text-on-yellow">
            Title, description, roles needed, and tech stack are locked after
            the first accepted team member. You can still update the member
            limit, repository link, availability, and team.
          </p>
        )}

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">Project title</span>
          <input
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Campus event finder"
            disabled={submitting || detailsLocked}
            maxLength={120}
            className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-70"
          />
          <span className="font-label-sm text-secondary-text">
            {title.trim().length}/120
          </span>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">Description</span>
          <textarea
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What are you building, and what problem does it solve?"
            disabled={submitting || detailsLocked}
            maxLength={2000}
            className="rounded-xl bg-light-surface-subtle border border-border p-3 font-body-sm text-primary-text disabled:opacity-70"
          />
          <span className="font-label-sm text-secondary-text">
            {description.trim().length}/2000
          </span>
        </label>

        <div className="flex flex-col gap-1.5">
          <span className="font-label-sm text-secondary-text">
            Roles needed <span className="text-error">*</span>
          </span>
          <TagInput
            value={roles}
            onChange={setRoles}
            suggestions={PROJECT_ROLE_SUGGESTIONS}
            placeholder="Add a role and press Enter"
            disabled={submitting || detailsLocked}
            ariaLabel="Add role needed"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="font-label-sm text-secondary-text">
            Tech stack <span className="text-error">*</span>
          </span>
          <TagInput
            value={techStack}
            onChange={setTechStack}
            suggestions={PROJECT_TECHNOLOGIES}
            placeholder="Add a technology and press Enter"
            disabled={submitting || detailsLocked}
            ariaLabel="Add tech stack item"
          />
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">
            Maximum additional members{' '}
            <span className="text-error">*</span>{' '}
            <span className="font-normal">(you are not counted)</span>
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={minimumLimit}
            max={50}
            step={1}
            value={maxMembers}
            onChange={(event) => setMaxMembers(event.target.value)}
            disabled={submitting}
            className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
          />
          <span className="font-label-sm text-secondary-text">
            {totalTeamSize
              ? `Total team size including you: ${totalTeamSize} ${
                  totalTeamSize === 1 ? 'member' : 'members'
                }.`
              : 'Enter a whole number from 1 to 50.'}
            {acceptedAdditionalCount > 0
              ? ` Accepted additional members: ${acceptedAdditionalCount}.`
              : ''}
          </span>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">
            Repository URL <span className="font-normal">(optional)</span>
          </span>
          <input
            type="url"
            value={repoUrl}
            onChange={(event) => setRepoUrl(event.target.value)}
            placeholder="https://github.com/..."
            disabled={submitting}
            maxLength={500}
            className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text disabled:opacity-60"
          />
          <span className="font-label-sm text-secondary-text">
            Only the owner and accepted team members can see the repository
            link.
          </span>
        </label>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 font-body-sm text-error">
            {error}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="h-9 rounded-full border border-border px-4 font-body-sm text-primary-text disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="h-9 rounded-full bg-dark-card px-5 font-body-sm text-white disabled:opacity-60"
          >
            {submitting
              ? mode === 'create'
                ? 'Publishing...'
                : 'Saving...'
              : mode === 'create'
                ? 'Publish Project'
                : 'Save changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
