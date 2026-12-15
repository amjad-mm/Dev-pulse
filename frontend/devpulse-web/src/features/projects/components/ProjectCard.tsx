import type { ProjectSummary } from '../types';
import {
  categoryClass,
  formatRelativeTime,
  membershipLabel,
  statusClass,
  statusLabel,
} from '../utils/format';
import { ProjectAvatar } from './ProjectAvatar';

interface ProjectCardProps {
  project: ProjectSummary;
  onOpen: (projectId: string, autoJoin?: boolean) => void;
}

function primaryActionLabel(project: ProjectSummary): string {
  if (project.isOwner) return 'Manage project';
  if (project.isMember) return 'View project';
  if (project.myRequestStatus === 'pending') return 'Request pending';
  if (project.canRequest) return 'Request to join';
  return 'View details';
}

export function ProjectCard({ project, onOpen }: ProjectCardProps) {
  const isRequestAction = project.canRequest && !project.isOwner;
  const visibleTechnologies = project.technologies.slice(0, 4);
  const extraTechnologies = project.technologies.length - visibleTechnologies.length;

  return (
    <article className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-3.5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`font-label-sm rounded-full px-2.5 py-0.5 ${categoryClass(project.category)}`}
        >
          {project.category}
        </span>
        <span
          className={`font-label-sm rounded-full px-2.5 py-0.5 ${statusClass(project.status)}`}
        >
          {statusLabel(project.status)}
        </span>
      </header>

      <button
        type="button"
        onClick={() => onOpen(project.id)}
        className="text-left"
      >
        <h3 className="font-headline-md text-primary-text hover:underline">
          {project.title}
        </h3>
      </button>

      <p className="font-body-sm text-secondary-text text-pretty line-clamp-3">
        {project.summary}
      </p>

      <div className="flex flex-wrap gap-1.5">
        {visibleTechnologies.map((technology) => (
          <span
            key={technology}
            className="font-label-sm rounded-full border border-border bg-light-surface px-2.5 py-0.5 text-primary-text"
          >
            {technology}
          </span>
        ))}
        {extraTechnologies > 0 && (
          <span className="font-label-sm rounded-full bg-light-surface-subtle px-2.5 py-0.5 text-secondary-text">
            +{extraTechnologies}
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {project.requiredSkills.slice(0, 3).map((skill) => (
          <span
            key={skill}
            className="font-label-sm rounded-full bg-soft-blue/70 px-2.5 py-0.5 text-on-soft-blue"
          >
            {skill}
          </span>
        ))}
        {project.requiredSkills.length > 3 && (
          <span className="font-label-sm rounded-full bg-light-surface-subtle px-2.5 py-0.5 text-secondary-text">
            +{project.requiredSkills.length - 3} skills
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-xl bg-light-surface-subtle px-3 py-2">
        <div>
          <p className="font-label-sm text-secondary-text">Team</p>
          <p className="font-body-sm text-primary-text tabular-nums">
            {project.memberCount} / {project.desiredTeamSize} filled
          </p>
        </div>
        <div>
          <p className="font-label-sm text-secondary-text">Open slots</p>
          <p className="font-body-sm text-primary-text tabular-nums">
            {project.availablePositions}
          </p>
        </div>
      </div>

      <footer className="flex items-center justify-between gap-2 border-t border-border pt-3">
        <div className="flex items-center gap-2 min-w-0">
          <ProjectAvatar user={project.owner} className="h-8 w-8 text-[11px]" />
          <div className="min-w-0">
            <p className="font-body-sm text-primary-text truncate">
              {project.owner.fullName}
            </p>
            <p className="font-label-sm text-secondary-text truncate">
              {membershipLabel(
                project.isOwner ? 'owner' : project.membershipRole,
              )}{' '}
              • {formatRelativeTime(project.createdAt)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpen(project.id, isRequestAction)}
          className={`shrink-0 rounded-full px-4 py-1.5 font-body-sm transition-colors ${
            isRequestAction
              ? 'bg-dark-card text-white hover:bg-[#202124]'
              : 'border border-border bg-light-surface text-primary-text hover:bg-light-surface-subtle'
          }`}
        >
          {primaryActionLabel(project)}
        </button>
      </footer>
    </article>
  );
}
