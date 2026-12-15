import { useMemo, useState } from 'react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { ApiClientError } from '@/services/api-client';
import { ProjectCard } from '../components/ProjectCard';
import { ProjectDetailModal } from '../components/ProjectDetailModal';
import { ProjectFilters } from '../components/ProjectFilters';
import { ProjectPitchForm } from '../components/ProjectPitchForm';
import { ProjectSkeleton } from '../components/ProjectSkeleton';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useCreateProject, useUpdateProject } from '../hooks/useProjectMutations';
import { useProjects } from '../hooks/useProjects';
import type {
  CreateProjectInput,
  ProjectCategory,
  ProjectDetail,
  ProjectFilters as ProjectFiltersState,
  ProjectStatus,
  UpdateProjectInput,
} from '../types';

function describeError(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

export function ProjectOpportunitiesView() {
  const { pushToast } = useDevPulse();

  const [searchInput, setSearchInput] = useState('');
  const [category, setCategory] = useState<ProjectCategory | ''>('');
  const [technology, setTechnology] = useState('');
  const [skillInput, setSkillInput] = useState('');
  const [status, setStatus] = useState<ProjectStatus | ''>('');
  const search = useDebouncedValue(searchInput.trim(), 300);
  const skill = useDebouncedValue(skillInput.trim(), 300);

  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [autoJoin, setAutoJoin] = useState(false);
  const [pitchOpen, setPitchOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectDetail | null>(null);

  const createMutation = useCreateProject();
  const updateMutation = useUpdateProject();

  const filters = useMemo<ProjectFiltersState>(
    () => ({
      ...(search ? { search } : {}),
      ...(category ? { category } : {}),
      ...(technology ? { technology } : {}),
      ...(skill ? { skill } : {}),
      ...(status ? { status } : {}),
    }),
    [search, category, technology, skill, status],
  );

  const projectsQuery = useProjects(filters, 9);
  const projects = projectsQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const total = projectsQuery.data?.pages[0]?.total ?? 0;
  const hasFilters = Boolean(search || category || technology || skill || status);

  const openProject = (projectId: string, requestJoin = false) => {
    setAutoJoin(requestJoin);
    setSelectedProjectId(projectId);
  };

  const handleCreate = async (input: CreateProjectInput | UpdateProjectInput) => {
    try {
      const created = await createMutation.mutateAsync(input as CreateProjectInput);
      setPitchOpen(false);
      pushToast('Project published to Opportunities.');
      setSelectedProjectId(created.id);
    } catch (error) {
      throw new Error(describeError(error, 'Unable to publish your project.'));
    }
  };

  const handleUpdate = async (input: CreateProjectInput | UpdateProjectInput) => {
    if (!editingProject) return;
    try {
      const updated = await updateMutation.mutateAsync({
        projectId: editingProject.id,
        input,
      });
      setEditingProject(null);
      pushToast('Project updated.');
      setSelectedProjectId(updated.id);
    } catch (error) {
      throw new Error(describeError(error, 'Unable to update this project.'));
    }
  };

  const clearFilters = () => {
    setSearchInput('');
    setCategory('');
    setTechnology('');
    setSkillInput('');
    setStatus('');
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <p className="font-body-sm text-secondary-text">
            {projectsQuery.isPending
              ? 'Loading opportunities…'
              : `${total} ${total === 1 ? 'project' : 'projects'} found`}
          </p>
          {hasFilters && (
            <span className="font-label-sm rounded-full bg-lavender/60 px-2.5 py-0.5 text-on-lavender">
              Filtered
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setPitchOpen(true)}
          className="h-9 inline-flex items-center justify-center gap-1.5 rounded-full bg-dark-card px-5 font-body-sm text-white hover:bg-[#202124]"
        >
          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
            add
          </span>
          <span>Pitch a project</span>
        </button>
      </div>

      <ProjectFilters
        search={searchInput}
        category={category}
        technology={technology}
        skill={skillInput}
        status={status}
        onSearchChange={setSearchInput}
        onCategoryChange={setCategory}
        onTechnologyChange={setTechnology}
        onSkillChange={setSkillInput}
        onStatusChange={setStatus}
        onClear={clearFilters}
      />

      {projectsQuery.isPending && <ProjectSkeleton />}

      {projectsQuery.isError && (
        <div className="rounded-2xl border border-dashed border-border bg-light-surface p-8 text-center">
          <span
            className="material-symbols-outlined text-[26px] text-secondary-text"
            aria-hidden="true"
          >
            cloud_off
          </span>
          <p className="mt-1 font-title-md text-primary-text">
            We couldn't load project opportunities
          </p>
          <p className="mt-1 font-body-sm text-secondary-text">
            {describeError(projectsQuery.error, 'Check your connection and try again.')}
          </p>
          <button
            type="button"
            onClick={() => projectsQuery.refetch()}
            className="mt-3 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white"
          >
            Retry
          </button>
        </div>
      )}

      {!projectsQuery.isPending && !projectsQuery.isError && projects.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border bg-light-surface p-10 text-center flex flex-col items-center gap-2">
          <span
            className="material-symbols-outlined text-[30px] text-secondary-text"
            aria-hidden="true"
          >
            folder_open
          </span>
          <h2 className="font-title-md text-primary-text">
            {hasFilters ? 'No projects match these filters' : 'No projects yet'}
          </h2>
          <p className="max-w-md font-body-sm text-secondary-text">
            {hasFilters
              ? 'Try a different search term, category, or technology.'
              : 'Be the first to pitch a project and invite other developers to build it with you.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-1 rounded-full border border-border px-4 py-1.5 font-body-sm text-primary-text"
              >
                Clear filters
              </button>
            )}
            <button
              type="button"
              onClick={() => setPitchOpen(true)}
              className="mt-1 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white"
            >
              Pitch a project
            </button>
          </div>
        </div>
      )}

      {projects.length > 0 && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {projects.map((project) => (
              <ProjectCard key={project.id} project={project} onOpen={openProject} />
            ))}
          </div>

          <div className="flex flex-col items-center gap-2">
            {projectsQuery.hasNextPage ? (
              <button
                type="button"
                onClick={() => projectsQuery.fetchNextPage()}
                disabled={projectsQuery.isFetchingNextPage}
                className="rounded-full border border-border bg-light-surface px-5 py-1.5 font-body-sm text-primary-text disabled:opacity-60"
              >
                {projectsQuery.isFetchingNextPage
                  ? 'Loading more…'
                  : 'Load more projects'}
              </button>
            ) : (
              <p className="font-label-sm text-secondary-text">
                You've seen all {total} {total === 1 ? 'project' : 'projects'}.
              </p>
            )}
          </div>
        </>
      )}

      {pitchOpen && (
        <ProjectPitchForm
          onClose={() => setPitchOpen(false)}
          onSubmit={handleCreate}
          isSubmitting={createMutation.isPending}
        />
      )}

      {editingProject && (
        <ProjectPitchForm
          project={editingProject}
          onClose={() => {
            setEditingProject(null);
            setSelectedProjectId(editingProject.id);
          }}
          onSubmit={handleUpdate}
          isSubmitting={updateMutation.isPending}
        />
      )}

      {selectedProjectId && (
        <ProjectDetailModal
          projectId={selectedProjectId}
          autoJoin={autoJoin}
          onClose={() => {
            setSelectedProjectId(null);
            setAutoJoin(false);
          }}
          onToast={pushToast}
          onEdit={(project) => {
            setSelectedProjectId(null);
            setEditingProject(project);
          }}
          onDeleted={() => setSelectedProjectId(null)}
        />
      )}
    </div>
  );
}
