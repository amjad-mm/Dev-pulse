import type { ProjectCategory, ProjectStatus } from '../types';
import {
  PROJECT_CATEGORIES,
  PROJECT_STATUSES,
  PROJECT_TECHNOLOGIES,
} from '../utils/format';

interface ProjectFiltersProps {
  search: string;
  category: ProjectCategory | '';
  technology: string;
  skill: string;
  status: ProjectStatus | '';
  onSearchChange: (value: string) => void;
  onCategoryChange: (value: ProjectCategory | '') => void;
  onTechnologyChange: (value: string) => void;
  onSkillChange: (value: string) => void;
  onStatusChange: (value: ProjectStatus | '') => void;
  onClear: () => void;
}

const selectClass =
  'h-9 w-full rounded-full border border-border bg-light-surface px-3 font-body-sm text-primary-text focus:outline-none focus:ring-2 focus:ring-lavender';

export function ProjectFilters({
  search,
  category,
  technology,
  skill,
  status,
  onSearchChange,
  onCategoryChange,
  onTechnologyChange,
  onSkillChange,
  onStatusChange,
  onClear,
}: ProjectFiltersProps) {
  const hasFilters = Boolean(search || category || technology || skill || status);

  return (
    <section className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2.5">
        <label className="relative flex items-center sm:col-span-2 xl:col-span-1">
          <span className="sr-only">Search projects</span>
          <span
            className="material-symbols-outlined pointer-events-none absolute left-3 text-[17px] text-secondary-text"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="search"
            value={search}
            maxLength={100}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search projects..."
            className="h-9 w-full rounded-full border border-border bg-light-surface-subtle pl-9 pr-3 font-body-sm text-primary-text placeholder:text-secondary-text focus:outline-none focus:ring-2 focus:ring-lavender"
          />
        </label>

        <label>
          <span className="sr-only">Filter by category</span>
          <select
            value={category}
            onChange={(event) =>
              onCategoryChange(event.target.value as ProjectCategory | '')
            }
            className={selectClass}
          >
            <option value="">All categories</option>
            {PROJECT_CATEGORIES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span className="sr-only">Filter by technology</span>
          <select
            value={technology}
            onChange={(event) => onTechnologyChange(event.target.value)}
            className={selectClass}
          >
            <option value="">All technologies</option>
            {PROJECT_TECHNOLOGIES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span className="sr-only">Filter by required skill</span>
          <input
            type="search"
            value={skill}
            maxLength={40}
            onChange={(event) => onSkillChange(event.target.value)}
            placeholder="Required skill"
            className="h-9 w-full rounded-full border border-border bg-light-surface px-3 font-body-sm text-primary-text placeholder:text-secondary-text focus:outline-none focus:ring-2 focus:ring-lavender"
          />
        </label>

        <label>
          <span className="sr-only">Filter by status</span>
          <select
            value={status}
            onChange={(event) =>
              onStatusChange(event.target.value as ProjectStatus | '')
            }
            className={selectClass}
          >
            <option value="">Any status</option>
            {PROJECT_STATUSES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {hasFilters && (
        <div className="flex items-center justify-between gap-2">
          <p className="font-label-sm text-secondary-text">
            Filters are applied to the live project directory.
          </p>
          <button
            type="button"
            onClick={onClear}
            className="font-label-sm rounded-full border border-border px-3 py-1 text-primary-text hover:bg-light-surface-subtle"
          >
            Clear filters
          </button>
        </div>
      )}
    </section>
  );
}
