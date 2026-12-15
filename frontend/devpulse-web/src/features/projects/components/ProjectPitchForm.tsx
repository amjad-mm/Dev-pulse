import { useState } from 'react';
import type { FormEvent } from 'react';
import type {
  CreateProjectInput,
  ProjectCategory,
  ProjectDetail,
  ProjectStatus,
  UpdateProjectInput,
} from '../types';
import {
  PROJECT_CATEGORIES,
  PROJECT_STATUSES,
  parseCommaList,
} from '../utils/format';

interface ProjectPitchFormProps {
  project?: ProjectDetail | null;
  onClose: () => void;
  onSubmit: (input: CreateProjectInput | UpdateProjectInput) => Promise<void>;
  isSubmitting: boolean;
}

const TITLE_MIN = 3;
const TITLE_MAX = 160;
const SUMMARY_MIN = 10;
const SUMMARY_MAX = 280;
const DESCRIPTION_MIN = 20;
const DESCRIPTION_MAX = 8000;
const TEXT_MAX = 3000;
const SHORT_FIELD_MAX = 80;
const MAX_LIST_ITEM_LENGTH = 40;
const MAX_LIST_ITEMS = 15;

const inputClass =
  'w-full rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text focus:outline-none focus:ring-2 focus:ring-lavender';
const textareaClass =
  'w-full rounded-xl bg-light-surface-subtle border border-border p-3 font-body-sm text-primary-text focus:outline-none focus:ring-2 focus:ring-lavender';

export function ProjectPitchForm({
  project,
  onClose,
  onSubmit,
  isSubmitting,
}: ProjectPitchFormProps) {
  const editing = Boolean(project);
  const [title, setTitle] = useState(project?.title ?? '');
  const [summary, setSummary] = useState(project?.summary ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [problem, setProblem] = useState(project?.problem ?? '');
  const [goals, setGoals] = useState(project?.goals ?? '');
  const [category, setCategory] = useState<ProjectCategory>(
    project?.category ?? 'Web App',
  );
  const [technologies, setTechnologies] = useState(
    project?.technologies.join(', ') ?? '',
  );
  const [requiredSkills, setRequiredSkills] = useState(
    project?.requiredSkills.join(', ') ?? '',
  );
  const [expectedDuration, setExpectedDuration] = useState(
    project?.expectedDuration ?? '',
  );
  const [weeklyCommitment, setWeeklyCommitment] = useState(
    project?.weeklyCommitment ?? '',
  );
  const [desiredTeamSize, setDesiredTeamSize] = useState(
    String(project?.desiredTeamSize ?? 4),
  );
  const [availablePositions, setAvailablePositions] = useState(
    String(project?.availablePositions ?? 3),
  );
  const [status, setStatus] = useState<ProjectStatus>(
    project?.status ?? 'open',
  );
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setError(null);

    const trimmedTitle = title.trim();
    const trimmedSummary = summary.trim();
    const trimmedDescription = description.trim();
    const trimmedDuration = expectedDuration.trim();
    const trimmedCommitment = weeklyCommitment.trim();

    if (trimmedTitle.length < TITLE_MIN) {
      setError(`Add a project title with at least ${TITLE_MIN} characters.`);
      return;
    }
    if (trimmedSummary.length < SUMMARY_MIN) {
      setError(`Add a short summary with at least ${SUMMARY_MIN} characters.`);
      return;
    }
    if (trimmedDescription.length < DESCRIPTION_MIN) {
      setError(
        `Add a full description with at least ${DESCRIPTION_MIN} characters.`,
      );
      return;
    }
    if (!trimmedDuration) {
      setError('Add an expected duration, such as "4 weeks".');
      return;
    }
    if (!trimmedCommitment) {
      setError('Add an expected weekly commitment.');
      return;
    }

    const technologyList = parseCommaList(technologies);
    const skillList = parseCommaList(requiredSkills);
    if (technologyList.length === 0) {
      setError('Add at least one technology.');
      return;
    }
    if (technologyList.length > MAX_LIST_ITEMS) {
      setError(`Add no more than ${MAX_LIST_ITEMS} technologies.`);
      return;
    }
    if (technologyList.some((item) => item.length > MAX_LIST_ITEM_LENGTH)) {
      setError(
        `Each technology must be ${MAX_LIST_ITEM_LENGTH} characters or fewer.`,
      );
      return;
    }
    if (skillList.length === 0) {
      setError('Add at least one required skill.');
      return;
    }
    if (skillList.length > MAX_LIST_ITEMS) {
      setError(`Add no more than ${MAX_LIST_ITEMS} required skills.`);
      return;
    }
    if (skillList.some((item) => item.length > MAX_LIST_ITEM_LENGTH)) {
      setError(
        `Each required skill must be ${MAX_LIST_ITEM_LENGTH} characters or fewer.`,
      );
      return;
    }

    const desired = Number(desiredTeamSize);
    const available = Number(availablePositions);
    if (!Number.isInteger(desired) || desired < 1 || desired > 50) {
      setError('Desired team size must be between 1 and 50.');
      return;
    }
    if (!Number.isInteger(available) || available < 0 || available > 49) {
      setError('Available positions must be between 0 and 49.');
      return;
    }
    if (available >= desired) {
      setError(
        'Available positions must be lower than the desired team size because you occupy one team slot.',
      );
      return;
    }

    const baseInput: CreateProjectInput = {
      title: trimmedTitle,
      summary: trimmedSummary,
      description: trimmedDescription,
      problem: problem.trim() || null,
      goals: goals.trim() || null,
      category,
      technologies: technologyList,
      requiredSkills: skillList,
      expectedDuration: trimmedDuration,
      weeklyCommitment: trimmedCommitment,
      desiredTeamSize: desired,
      availablePositions: available,
    };

    try {
      if (editing) {
        await onSubmit({ ...baseInput, status });
      } else {
        await onSubmit(baseInput);
      }
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Unable to save the project. Please try again.',
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pitch-project-title"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-light-surface border border-border p-6 flex flex-col gap-4 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="pitch-project-title"
              className="font-headline-md text-primary-text"
            >
              {editing ? 'Edit project' : 'Pitch a project'}
            </h2>
            <p className="font-body-sm text-secondary-text">
              {editing
                ? 'Update your opportunity and recruitment settings.'
                : 'Publish a real project opportunity for other developers.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 shrink-0 rounded-full border border-border inline-flex items-center justify-center"
            aria-label="Close project form"
          >
            <span
              className="material-symbols-outlined text-[18px]"
              aria-hidden="true"
            >
              close
            </span>
          </button>
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">
            Project title
          </span>
          <input
            type="text"
            value={title}
            maxLength={TITLE_MAX}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Campus Skill Tracker"
            className={inputClass}
          />
          <span className="self-end font-label-sm text-secondary-text tabular-nums">
            {title.length}/{TITLE_MAX}
          </span>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">
            Short summary
          </span>
          <textarea
            rows={2}
            value={summary}
            maxLength={SUMMARY_MAX}
            onChange={(event) => setSummary(event.target.value)}
            placeholder="One or two lines that explain the opportunity."
            className={textareaClass}
          />
          <span className="self-end font-label-sm text-secondary-text tabular-nums">
            {summary.length}/{SUMMARY_MAX}
          </span>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">
            Full description
          </span>
          <textarea
            rows={4}
            value={description}
            maxLength={DESCRIPTION_MAX}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Describe the project, the users it serves, and what the team will build."
            className={textareaClass}
          />
          <span className="self-end font-label-sm text-secondary-text tabular-nums">
            {description.length}/{DESCRIPTION_MAX}
          </span>
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-label-sm text-secondary-text">
              Problem to solve
            </span>
            <textarea
              rows={3}
              value={problem}
              maxLength={TEXT_MAX}
              onChange={(event) => setProblem(event.target.value)}
              placeholder="What problem does this project address?"
              className={textareaClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label-sm text-secondary-text">
              Project goals
            </span>
            <textarea
              rows={3}
              value={goals}
              maxLength={TEXT_MAX}
              onChange={(event) => setGoals(event.target.value)}
              placeholder="What does success look like?"
              className={textareaClass}
            />
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">Category</span>
          <select
            value={category}
            onChange={(event) =>
              setCategory(event.target.value as ProjectCategory)
            }
            className={inputClass}
          >
            {PROJECT_CATEGORIES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">
            Technologies / tech stack
          </span>
          <input
            type="text"
            value={technologies}
            onChange={(event) => setTechnologies(event.target.value)}
            placeholder="React, FastAPI, PostgreSQL"
            className={inputClass}
          />
          <span className="font-label-sm text-secondary-text">
            Separate entries with commas.
          </span>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-secondary-text">
            Required skills
          </span>
          <input
            type="text"
            value={requiredSkills}
            onChange={(event) => setRequiredSkills(event.target.value)}
            placeholder="TypeScript, Python, UI design"
            className={inputClass}
          />
          <span className="font-label-sm text-secondary-text">
            Separate entries with commas.
          </span>
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-label-sm text-secondary-text">
              Expected duration
            </span>
            <input
              type="text"
              value={expectedDuration}
              maxLength={SHORT_FIELD_MAX}
              onChange={(event) => setExpectedDuration(event.target.value)}
              placeholder="4 weeks"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label-sm text-secondary-text">
              Weekly commitment
            </span>
            <input
              type="text"
              value={weeklyCommitment}
              maxLength={SHORT_FIELD_MAX}
              onChange={(event) => setWeeklyCommitment(event.target.value)}
              placeholder="6-8 hours/week"
              className={inputClass}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-label-sm text-secondary-text">
              Desired team size
            </span>
            <input
              type="number"
              min={1}
              max={50}
              value={desiredTeamSize}
              onChange={(event) => setDesiredTeamSize(event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label-sm text-secondary-text">
              Available positions
            </span>
            <input
              type="number"
              min={0}
              max={49}
              value={availablePositions}
              onChange={(event) => setAvailablePositions(event.target.value)}
              className={inputClass}
            />
          </label>
          {editing && (
            <label className="flex flex-col gap-1">
              <span className="font-label-sm text-secondary-text">
                Recruitment status
              </span>
              <select
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as ProjectStatus)
                }
                className={inputClass}
              >
                {PROJECT_STATUSES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <p className="font-label-sm text-secondary-text">
          You occupy one team slot. Available positions must stay below the
          desired team size.
        </p>

        {error && (
          <p
            role="alert"
            className="rounded-lg bg-red-50 px-3 py-2 font-body-sm text-error"
          >
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="h-9 rounded-full border border-border px-4 font-body-sm text-primary-text disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="h-9 rounded-full bg-dark-card text-white px-5 font-body-sm disabled:opacity-60"
          >
            {isSubmitting
              ? editing
                ? 'Saving…'
                : 'Publishing…'
              : editing
                ? 'Save changes'
                : 'Publish project'}
          </button>
        </div>
      </form>
    </div>
  );
}
