import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import { ProjectAvatar } from '@/features/projects/components/ProjectAvatar';
import { useDebouncedValue } from '@/features/projects/hooks/useDebouncedValue';
import {
  roleLabel,
  statusClass,
} from '@/features/projects/utils/format';
import { WorkspaceAccessError } from '../api/workspace.api';
import { ActivityTimeline } from '../components/ActivityTimeline';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { MilestoneFormModal } from '../components/MilestoneFormModal';
import { MilestonesPanel } from '../components/MilestonesPanel';
import { ProgressBar } from '../components/ProgressBar';
import { TaskBoard } from '../components/TaskBoard';
import { TaskFormModal } from '../components/TaskFormModal';
import { TeamPanel } from '../components/TeamPanel';
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceSkeleton,
} from '../components/WorkspaceStates';
import { TaskStatusPill } from '../components/WorkspacePills';
import {
  useMilestones,
  useWorkspace,
  useWorkspaceActivity,
  useWorkspaceTasks,
  useWorkspaceTeam,
} from '../hooks/useWorkspace';
import {
  useCreateMilestone,
  useCreateTask,
  useDeleteMilestone,
  useDeleteTask,
  useLeaveProject,
  useRemoveMember,
  useTransferOwnership,
  useUpdateMilestone,
  useUpdateTask,
} from '../hooks/useWorkspaceMutations';
import type {
  CreateMilestoneInput,
  CreateTaskInput,
  MilestoneStatus,
  ProjectMilestone,
  ProjectTask,
  ProjectTeamMember,
  TaskPriority,
  TaskStatus,
  UpdateMilestoneInput,
  UpdateTaskInput,
} from '../types';
import { TASK_PRIORITIES, TASK_STATUSES } from '../types';
import { formatRelativeTime } from '@/features/projects/utils/format';

type WorkspaceTab = 'overview' | 'tasks' | 'milestones' | 'team' | 'activity';

const TABS: { id: WorkspaceTab; label: string; icon: string }[] = [
  { id: 'overview', label: 'Overview', icon: 'space_dashboard' },
  { id: 'tasks', label: 'Tasks', icon: 'task_alt' },
  { id: 'milestones', label: 'Milestones', icon: 'flag' },
  { id: 'team', label: 'Team', icon: 'group' },
  { id: 'activity', label: 'Activity', icon: 'history' },
];

const WORKSPACE_STATUS_LABELS = {
  open: 'Active',
  paused: 'Paused',
  closed: 'Closed',
} as const;

const inputClass =
  'h-9 rounded-full border border-border bg-light-surface px-3 font-label-sm text-primary-text focus:border-primary-text focus:outline-none';

function describeError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function ProjectWorkspacePage() {
  const { projectId = '' } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { pushToast, setCommunityTab } = useDevPulse();

  const [tab, setTab] = useState<WorkspaceTab>('overview');
  const [taskStatusFilter, setTaskStatusFilter] = useState<
    TaskStatus | undefined
  >(undefined);
  const [taskPriorityFilter, setTaskPriorityFilter] = useState<
    TaskPriority | undefined
  >(undefined);
  const [taskAssigneeFilter, setTaskAssigneeFilter] = useState('');
  const [taskSearch, setTaskSearch] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const debouncedSearch = useDebouncedValue(taskSearch, 300);

  const [taskModal, setTaskModal] = useState<
    | { mode: 'create'; initialStatus?: TaskStatus }
    | { mode: 'edit'; task: ProjectTask }
    | null
  >(null);
  const [milestoneModal, setMilestoneModal] = useState<
    | { mode: 'create' }
    | { mode: 'edit'; milestone: ProjectMilestone }
    | null
  >(null);
  const [deletingTask, setDeletingTask] = useState<ProjectTask | null>(null);
  const [deletingMilestone, setDeletingMilestone] =
    useState<ProjectMilestone | null>(null);
  const [pendingTaskId, setPendingTaskId] = useState<string | null>(null);
  const [pendingMilestoneId, setPendingMilestoneId] = useState<string | null>(
    null,
  );

  const workspaceQuery = useWorkspace(projectId || null);
  const teamQuery = useWorkspaceTeam(projectId || null);
  const milestonesQuery = useMilestones(projectId || null);
  const activityQuery = useWorkspaceActivity(projectId || null, 20);
  const tasksQuery = useWorkspaceTasks(
    projectId || null,
    {
      status: taskStatusFilter,
      priority: taskPriorityFilter,
      assigneeId: taskAssigneeFilter || undefined,
      search: debouncedSearch.trim() || undefined,
      overdue: overdueOnly ? true : undefined,
    },
    50,
  );

  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const createMilestone = useCreateMilestone();
  const updateMilestone = useUpdateMilestone();
  const deleteMilestone = useDeleteMilestone();
  const removeMember = useRemoveMember();
  const transferOwnership = useTransferOwnership();
  const leaveProject = useLeaveProject();

  const backToProjects = () => {
    setCommunityTab('my-projects');
    navigate('/community');
  };

  if (workspaceQuery.isPending) {
    return <WorkspaceSkeleton />;
  }

  if (workspaceQuery.isError) {
    const accessCode =
      workspaceQuery.error instanceof WorkspaceAccessError
        ? workspaceQuery.error.code
        : null;
    return (
      <WorkspaceError
        title={
          accessCode === 'forbidden'
            ? 'Workspace access required'
            : accessCode === 'not_found'
              ? 'Project not found'
              : 'Unable to load this workspace'
        }
        message={
          accessCode === 'forbidden'
            ? 'Only the project owner and accepted team members can open this workspace. Ask the owner for an invitation.'
            : describeError(
                workspaceQuery.error,
                'Check your connection and try again.',
              )
        }
        onRetry={
          accessCode === 'forbidden' ? undefined : () => workspaceQuery.refetch()
        }
        onBack={backToProjects}
      />
    );
  }

  const workspace = workspaceQuery.data;
  const project = workspace.project;
  const isOwner = workspace.isOwner;
  const isOpen = project.status === 'open';
  const canManageWorkspace = isOwner && isOpen;

  const tasks = tasksQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const milestones = milestonesQuery.data ?? workspace.milestones;
  const activities =
    activityQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const team = teamQuery.data ?? null;

  const hasTaskFilters = Boolean(
    taskStatusFilter ||
      taskPriorityFilter ||
      taskAssigneeFilter ||
      debouncedSearch.trim() ||
      overdueOnly,
  );

  const openCreateTask = (initialStatus?: TaskStatus) =>
    setTaskModal({ mode: 'create', initialStatus });

  const handleTaskSubmit = async (
    input: CreateTaskInput | UpdateTaskInput,
  ) => {
    if (!taskModal) return;
    try {
      if (taskModal.mode === 'edit') {
        await updateTask.mutateAsync({
          projectId,
          taskId: taskModal.task.id,
          input,
        });
        pushToast('Task updated.');
      } else {
        await createTask.mutateAsync({
          projectId,
          input: input as CreateTaskInput,
        });
        pushToast('Task created.');
      }
      setTaskModal(null);
    } catch (error) {
      throw new Error(describeError(error, 'Unable to save this task.'));
    }
  };

  const handleTaskStatus = async (task: ProjectTask, status: TaskStatus) => {
    if (status === task.status) return;
    setPendingTaskId(task.id);
    try {
      await updateTask.mutateAsync({
        projectId,
        taskId: task.id,
        input: { status },
      });
      pushToast(`Task moved to ${status.replace('_', ' ')}.`);
    } catch (error) {
      pushToast(describeError(error, 'Unable to update this task.'));
    } finally {
      setPendingTaskId(null);
    }
  };

  const handleDeleteTask = async () => {
    if (!deletingTask) return;
    try {
      await deleteTask.mutateAsync({
        projectId,
        taskId: deletingTask.id,
      });
      pushToast('Task deleted.');
      setDeletingTask(null);
    } catch (error) {
      pushToast(describeError(error, 'Unable to delete this task.'));
    }
  };

  const handleMilestoneSubmit = async (
    input: CreateMilestoneInput | UpdateMilestoneInput,
  ) => {
    if (!milestoneModal) return;
    try {
      if (milestoneModal.mode === 'edit') {
        await updateMilestone.mutateAsync({
          projectId,
          milestoneId: milestoneModal.milestone.id,
          input,
        });
        pushToast('Milestone updated.');
      } else {
        await createMilestone.mutateAsync({
          projectId,
          input: input as CreateMilestoneInput,
        });
        pushToast('Milestone created.');
      }
      setMilestoneModal(null);
    } catch (error) {
      throw new Error(describeError(error, 'Unable to save this milestone.'));
    }
  };

  const handleMilestoneStatus = async (
    milestone: ProjectMilestone,
    status: MilestoneStatus,
  ) => {
    if (status === milestone.status) return;
    setPendingMilestoneId(milestone.id);
    try {
      await updateMilestone.mutateAsync({
        projectId,
        milestoneId: milestone.id,
        input: { status },
      });
      pushToast(
        status === 'completed'
          ? 'Milestone completed.'
          : `Milestone moved to ${status.replace('_', ' ')}.`,
      );
    } catch (error) {
      pushToast(describeError(error, 'Unable to update this milestone.'));
    } finally {
      setPendingMilestoneId(null);
    }
  };

  const handleDeleteMilestone = async () => {
    if (!deletingMilestone) return;
    try {
      await deleteMilestone.mutateAsync({
        projectId,
        milestoneId: deletingMilestone.id,
      });
      pushToast('Milestone deleted. Linked tasks were kept.');
      setDeletingMilestone(null);
    } catch (error) {
      pushToast(describeError(error, 'Unable to delete this milestone.'));
    }
  };

  const handleRemoveMember = async (member: ProjectTeamMember) => {
    try {
      await removeMember.mutateAsync({
        projectId,
        memberId: member.id,
      });
      pushToast(`${member.user.fullName} was removed from the team.`);
    } catch (error) {
      pushToast(describeError(error, 'Unable to remove this member.'));
    }
  };

  const handleTransfer = async (member: ProjectTeamMember) => {
    try {
      await transferOwnership.mutateAsync({
        projectId,
        memberId: member.id,
      });
      pushToast(`Ownership transferred to ${member.user.fullName}.`);
    } catch (error) {
      pushToast(describeError(error, 'Unable to transfer ownership.'));
    }
  };

  const handleLeave = async () => {
    try {
      await leaveProject.mutateAsync(projectId);
      pushToast('You left the project.');
      backToProjects();
    } catch (error) {
      pushToast(describeError(error, 'Unable to leave this project.'));
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex flex-col gap-2">
          <button
            type="button"
            onClick={backToProjects}
            className="inline-flex w-fit items-center gap-1 font-label-sm text-secondary-text hover:text-primary-text"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              arrow_back
            </span>
            My Projects
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-label-sm rounded-full bg-light-surface-subtle px-2.5 py-0.5 text-secondary-text">
              {project.category}
            </span>
            <span
              className={`font-label-sm rounded-full px-2.5 py-0.5 ${statusClass(project.status)}`}
            >
              {WORKSPACE_STATUS_LABELS[project.status]}
            </span>
            <span className="font-label-sm rounded-full bg-lavender px-2.5 py-0.5 text-on-lavender">
              {isOwner ? 'Owner' : 'Team member'}
            </span>
          </div>

          <h1 className="font-headline-lg text-primary-text text-pretty">
            {project.title}
          </h1>
          <p className="max-w-2xl font-body-sm text-secondary-text text-pretty">
            {project.summary}
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <ProjectAvatar
                user={project.owner}
                className="h-6 w-6 text-[9px]"
              />
              <span className="font-label-sm text-secondary-text">
                <UserProfileLink
                  userId={project.owner.id}
                  content={
                    <span className="transition-colors hover:text-primary-text">
                      {project.owner.fullName}
                    </span>
                  }
                  className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                />{' '}
                • {roleLabel(project.owner.role)}
              </span>
            </span>
            <span className="font-label-sm text-secondary-text">
              {project.memberCount}/{project.desiredTeamSize} team members
            </span>
            <span className="font-label-sm text-secondary-text">
              Updated {formatRelativeTime(project.updatedAt)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'tasks' && canManageWorkspace && (
            <button
              type="button"
              onClick={() => openCreateTask()}
              className="h-9 inline-flex items-center gap-1.5 rounded-full bg-dark-card px-4 font-body-sm text-white"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                add_task
              </span>
              New task
            </button>
          )}
          {tab === 'milestones' && canManageWorkspace && (
            <button
              type="button"
              onClick={() => setMilestoneModal({ mode: 'create' })}
              className="h-9 inline-flex items-center gap-1.5 rounded-full bg-dark-card px-4 font-body-sm text-white"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                flag
              </span>
              New milestone
            </button>
          )}
        </div>
      </div>

      {!isOpen && (
        <div className="rounded-xl bg-yellow/50 px-4 py-2.5 flex items-start gap-2">
          <span
            className="material-symbols-outlined text-[18px] text-on-yellow"
            aria-hidden="true"
          >
            info
          </span>
          <p className="font-body-sm text-on-yellow">
            {project.status === 'paused'
              ? 'This project is paused. You can still view the workspace and members can update the status of their assigned tasks, but new tasks and milestones are locked.'
              : 'This project is closed and read-only. Reopen it from the project details page to resume work.'}
          </p>
        </div>
      )}

      <nav
        aria-label="Project workspace sections"
        className="flex flex-wrap items-center gap-1.5 border-b border-border pb-3"
      >
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-label-sm transition-colors ${
                active
                  ? 'bg-dark-card text-white'
                  : 'border border-border bg-light-surface text-secondary-text hover:text-primary-text'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                {item.icon}
              </span>
              {item.label}
            </button>
          );
        })}
      </nav>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          <div className="xl:col-span-8 flex flex-col gap-4">
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <StatCard
                label="Total tasks"
                value={workspace.stats.totalTasks}
                icon="task_alt"
                tone="bg-soft-blue text-on-soft-blue"
              />
              <StatCard
                label="In progress"
                value={workspace.stats.inProgressTasks}
                icon="pending"
                tone="bg-yellow text-on-yellow"
              />
              <StatCard
                label="Completed"
                value={workspace.stats.completedTasks}
                icon="check_circle"
                tone="bg-mint text-on-mint"
              />
              <StatCard
                label="Overdue"
                value={workspace.stats.overdueTasks}
                icon="schedule"
                tone="bg-pink text-on-pink"
              />
            </section>

            <section className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="font-title-md text-primary-text">
                    Project progress
                  </h2>
                  <p className="font-label-sm text-secondary-text">
                    {workspace.stats.completedTasks} of{' '}
                    {workspace.stats.totalTasks} tasks complete
                  </p>
                </div>
                <span className="font-stat-lg text-primary-text tabular-nums">
                  {Math.round(workspace.stats.progressPercent)}%
                </span>
              </div>
              <ProgressBar
                value={workspace.stats.progressPercent}
                tone={
                  workspace.stats.progressPercent >= 100 ? 'mint' : 'dark'
                }
              />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {TASK_STATUSES.map((status) => (
                  <div
                    key={status.value}
                    className="rounded-xl bg-light-surface-subtle px-2.5 py-2"
                  >
                    <TaskStatusPill status={status.value} />
                    <p className="mt-1 font-title-md text-primary-text tabular-nums">
                      {status.value === 'todo'
                        ? workspace.stats.todoTasks
                        : status.value === 'in_progress'
                          ? workspace.stats.inProgressTasks
                          : status.value === 'in_review'
                            ? workspace.stats.inReviewTasks
                            : workspace.stats.completedTasks}
                    </p>
                  </div>
                ))}
              </div>
              {workspace.stats.totalTasks === 0 && (
                <p className="font-body-sm text-secondary-text">
                  {canManageWorkspace
                    ? 'Create the first task to start tracking project progress.'
                    : 'The owner has not added any tasks yet.'}
                </p>
              )}
              <button
                type="button"
                onClick={() => setTab('tasks')}
                className="self-start rounded-full border border-border px-4 py-1.5 font-body-sm text-primary-text hover:bg-light-surface-subtle"
              >
                Open task board
              </button>
            </section>

            <section className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-title-md text-primary-text">
                    Milestones
                  </h2>
                  <p className="font-label-sm text-secondary-text">
                    {workspace.stats.completedMilestones} completed •{' '}
                    {workspace.stats.inProgressMilestones} in progress •{' '}
                    {workspace.stats.upcomingMilestones} upcoming
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('milestones')}
                  className="rounded-full border border-border px-3.5 py-1 font-label-sm text-primary-text hover:bg-light-surface-subtle"
                >
                  View all
                </button>
              </div>

              {workspace.milestones.length === 0 ? (
                <p className="rounded-xl bg-light-surface-subtle px-3 py-4 font-body-sm text-secondary-text">
                  No milestones yet.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {workspace.milestones.slice(0, 4).map((milestone) => (
                    <div
                      key={milestone.id}
                      className="rounded-xl bg-light-surface-subtle px-3 py-2.5 flex flex-col gap-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-body-sm text-primary-text">
                          {milestone.title}
                        </p>
                        <span className="font-label-sm text-secondary-text">
                          {milestone.completedTasks}/{milestone.totalTasks} tasks
                        </span>
                      </div>
                      <ProgressBar
                        value={milestone.progressPercent}
                        tone={
                          milestone.status === 'completed' ? 'mint' : 'dark'
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-title-md text-primary-text">
                  Recent activity
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('activity')}
                  className="rounded-full border border-border px-3.5 py-1 font-label-sm text-primary-text hover:bg-light-surface-subtle"
                >
                  Full timeline
                </button>
              </div>
              {workspace.recentActivity.length === 0 ? (
                <p className="rounded-xl bg-light-surface-subtle px-3 py-4 font-body-sm text-secondary-text">
                  No activity yet. Changes to tasks, milestones, and the team
                  will appear here.
                </p>
              ) : (
                <ActivityTimeline
                  activities={workspace.recentActivity}
                  compact
                />
              )}
            </section>
          </div>

          <aside className="xl:col-span-4 flex flex-col gap-4">
            <section className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-title-md text-primary-text">Team</h2>
                <button
                  type="button"
                  onClick={() => setTab('team')}
                  className="font-label-sm text-secondary-text hover:text-primary-text"
                >
                  Manage
                </button>
              </div>
              <div className="flex flex-col gap-2">
                {(team?.members ?? project.members.map((member) => ({
                  id: member.id,
                  user: member.user,
                  membershipRole: member.membershipRole,
                  joinedAt: member.joinedAt,
                  assignedTasks: 0,
                  completedTasks: 0,
                  isOwner: member.user.id === project.owner.id,
                }))).map((member) => (
                  <div key={member.id} className="flex items-center gap-2 min-w-0">
                    <ProjectAvatar
                      user={member.user}
                      className="h-8 w-8 text-[10px]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-body-sm text-primary-text truncate">
                        <UserProfileLink
                          userId={member.user.id}
                          content={
                            <span className="transition-colors hover:text-primary-text/80">
                              {member.user.fullName}
                            </span>
                          }
                          className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                        />
                      </p>
                      <p className="font-label-sm text-secondary-text truncate">
                        {member.isOwner
                          ? 'Project owner'
                          : roleLabel(member.user.role)}
                      </p>
                    </div>
                    <span className="font-label-sm text-secondary-text tabular-nums shrink-0">
                      {member.completedTasks}/{member.assignedTasks}
                    </span>
                  </div>
                ))}
              </div>
              <p className="font-label-sm text-secondary-text">
                {project.availablePositions > 0
                  ? `${project.availablePositions} open ${
                      project.availablePositions === 1 ? 'position' : 'positions'
                    } for recruitment.`
                  : 'The team is at its desired size.'}
              </p>
            </section>

            <section className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-2">
              <h2 className="font-title-md text-primary-text">Task breakdown</h2>
              {[
                { label: 'To Do', value: workspace.stats.todoTasks },
                { label: 'In Progress', value: workspace.stats.inProgressTasks },
                { label: 'In Review', value: workspace.stats.inReviewTasks },
                { label: 'Completed', value: workspace.stats.completedTasks },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between gap-2 rounded-lg bg-light-surface-subtle px-2.5 py-1.5"
                >
                  <span className="font-body-sm text-secondary-text">
                    {row.label}
                  </span>
                  <span className="font-title-md text-primary-text tabular-nums">
                    {row.value}
                  </span>
                </div>
              ))}
              {workspace.stats.overdueTasks > 0 && (
                <p className="rounded-lg bg-pink/60 px-2.5 py-1.5 font-label-sm text-on-pink">
                  {workspace.stats.overdueTasks} overdue{' '}
                  {workspace.stats.overdueTasks === 1 ? 'task needs' : 'tasks need'}{' '}
                  attention.
                </p>
              )}
            </section>
          </aside>
        </div>
      )}

      {tab === 'tasks' && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex min-w-48 flex-1 items-center">
              <span
                className="material-symbols-outlined pointer-events-none absolute left-3 text-[16px] text-secondary-text"
                aria-hidden="true"
              >
                search
              </span>
              <input
                value={taskSearch}
                onChange={(event) => setTaskSearch(event.target.value)}
                placeholder="Search tasks…"
                aria-label="Search tasks"
                className="h-9 w-full rounded-full border border-border bg-light-surface pl-8 pr-3 font-body-sm text-primary-text placeholder:text-secondary-text focus:border-primary-text focus:outline-none"
              />
            </div>

            <select
              value={taskStatusFilter ?? ''}
              onChange={(event) =>
                setTaskStatusFilter(
                  (event.target.value || undefined) as TaskStatus | undefined,
                )
              }
              aria-label="Filter by status"
              className={inputClass}
            >
              <option value="">All statuses</option>
              {TASK_STATUSES.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </select>

            <select
              value={taskPriorityFilter ?? ''}
              onChange={(event) =>
                setTaskPriorityFilter(
                  (event.target.value || undefined) as
                    | TaskPriority
                    | undefined,
                )
              }
              aria-label="Filter by priority"
              className={inputClass}
            >
              <option value="">All priorities</option>
              {TASK_PRIORITIES.map((priority) => (
                <option key={priority.value} value={priority.value}>
                  {priority.label}
                </option>
              ))}
            </select>

            <select
              value={taskAssigneeFilter}
              onChange={(event) => setTaskAssigneeFilter(event.target.value)}
              aria-label="Filter by assignee"
              className={inputClass}
            >
              <option value="">Anyone</option>
              {team?.members.map((member) => (
                <option key={member.id} value={member.user.id}>
                  {member.user.fullName}
                </option>
              ))}
            </select>

            <button
              type="button"
              aria-pressed={overdueOnly}
              onClick={() => setOverdueOnly((value) => !value)}
              className={`h-9 rounded-full px-3.5 font-label-sm transition-colors ${
                overdueOnly
                  ? 'bg-pink text-on-pink'
                  : 'border border-border bg-light-surface text-secondary-text hover:text-primary-text'
              }`}
            >
              Overdue only
            </button>

            {hasTaskFilters && (
              <button
                type="button"
                onClick={() => {
                  setTaskStatusFilter(undefined);
                  setTaskPriorityFilter(undefined);
                  setTaskAssigneeFilter('');
                  setTaskSearch('');
                  setOverdueOnly(false);
                }}
                className="h-9 rounded-full px-3 font-label-sm text-secondary-text hover:text-primary-text"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-label-sm text-secondary-text">
              {tasksQuery.data
                ? `${tasksQuery.data.pages[0]?.total ?? 0} ${
                    (tasksQuery.data.pages[0]?.total ?? 0) === 1
                      ? 'task'
                      : 'tasks'
                  }`
                : 'Loading tasks…'}
              {hasTaskFilters ? ' matching your filters' : ''}
            </p>
            {canManageWorkspace && (
              <button
                type="button"
                onClick={() => openCreateTask()}
                className="inline-flex items-center gap-1 font-label-sm text-primary-text hover:underline"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  add
                </span>
                Add task
              </button>
            )}
          </div>

          {tasksQuery.isPending && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={index}
                  className="h-48 rounded-2xl bg-light-surface-subtle animate-pulse"
                />
              ))}
            </div>
          )}

          {tasksQuery.isError && (
            <WorkspaceError
              title="Unable to load tasks"
              message={describeError(
                tasksQuery.error,
                'Check your connection and try again.',
              )}
              onRetry={() => tasksQuery.refetch()}
            />
          )}

          {!tasksQuery.isPending && !tasksQuery.isError && (
            <>
              {tasks.length === 0 && !hasTaskFilters ? (
                <WorkspaceEmpty
                  icon="task_alt"
                  title="No tasks yet"
                  body={
                    canManageWorkspace
                      ? 'Break the project into tasks, assign owners, and track progress on the board.'
                      : 'The project owner has not added any tasks yet.'
                  }
                  actionLabel={
                    canManageWorkspace ? 'Create the first task' : undefined
                  }
                  onAction={
                    canManageWorkspace
                      ? () => openCreateTask()
                      : undefined
                  }
                />
              ) : tasks.length === 0 ? (
                <WorkspaceEmpty
                  icon="filter_alt_off"
                  title="No matching tasks"
                  body="Try a different status, priority, assignee, or search term."
                />
              ) : (
                <TaskBoard
                  tasks={tasks}
                  pendingTaskId={pendingTaskId}
                  onEdit={(task) => setTaskModal({ mode: 'edit', task })}
                  onDelete={setDeletingTask}
                  onStatusChange={handleTaskStatus}
                  onCreate={() => openCreateTask()}
                  canCreate={canManageWorkspace}
                  hasFilters={hasTaskFilters}
                />
              )}

              {tasksQuery.hasNextPage && (
                <button
                  type="button"
                  onClick={() => tasksQuery.fetchNextPage()}
                  disabled={tasksQuery.isFetchingNextPage}
                  className="mx-auto rounded-full border border-border bg-light-surface px-5 py-1.5 font-body-sm text-primary-text disabled:opacity-60"
                >
                  {tasksQuery.isFetchingNextPage
                    ? 'Loading more…'
                    : 'Load more tasks'}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'milestones' && (
        <>
          {milestonesQuery.isPending ? (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
              {Array.from({ length: 2 }).map((_, index) => (
                <div
                  key={index}
                  className="h-44 rounded-2xl bg-light-surface-subtle animate-pulse"
                />
              ))}
            </div>
          ) : milestonesQuery.isError ? (
            <WorkspaceError
              title="Unable to load milestones"
              message={describeError(
                milestonesQuery.error,
                'Check your connection and try again.',
              )}
              onRetry={() => milestonesQuery.refetch()}
            />
          ) : (
            <MilestonesPanel
              milestones={milestones}
              canManage={canManageWorkspace}
              pendingMilestoneId={pendingMilestoneId}
              onCreate={() => setMilestoneModal({ mode: 'create' })}
              onEdit={(milestone) =>
                setMilestoneModal({ mode: 'edit', milestone })
              }
              onDelete={setDeletingMilestone}
              onStatusChange={handleMilestoneStatus}
            />
          )}
        </>
      )}

      {tab === 'team' && (
        <>
          {teamQuery.isPending ? (
            <div className="h-60 rounded-2xl bg-light-surface-subtle animate-pulse" />
          ) : teamQuery.isError ? (
            <WorkspaceError
              title="Unable to load the team"
              message={describeError(
                teamQuery.error,
                'Check your connection and try again.',
              )}
              onRetry={() => teamQuery.refetch()}
            />
          ) : team ? (
            <TeamPanel
              team={team}
              currentUserId={workspace.viewerId}
              isOwner={isOwner}
              canManage={workspace.canManage && isOpen}
              isOpen={isOpen}
              removePendingId={
                removeMember.isPending
                  ? removeMember.variables?.memberId ?? null
                  : null
              }
              transferPendingId={
                transferOwnership.isPending
                  ? transferOwnership.variables?.memberId ?? null
                  : null
              }
              leavePending={leaveProject.isPending}
              onRemove={handleRemoveMember}
              onTransfer={handleTransfer}
              onLeave={handleLeave}
            />
          ) : null}
        </>
      )}

      {tab === 'activity' && (
        <div className="flex flex-col gap-3">
          <div>
            <h2 className="font-title-md text-primary-text">
              Project activity
            </h2>
            <p className="font-label-sm text-secondary-text">
              Every task, milestone, and team change is recorded automatically.
            </p>
          </div>

          {activityQuery.isPending ? (
            <div className="flex flex-col gap-2 animate-pulse">
              {Array.from({ length: 5 }).map((_, index) => (
                <div
                  key={index}
                  className="h-16 rounded-xl bg-light-surface-subtle"
                />
              ))}
            </div>
          ) : activityQuery.isError ? (
            <WorkspaceError
              title="Unable to load activity"
              message={describeError(
                activityQuery.error,
                'Check your connection and try again.',
              )}
              onRetry={() => activityQuery.refetch()}
            />
          ) : activities.length === 0 ? (
            <WorkspaceEmpty
              icon="history"
              title="No activity yet"
              body="Changes to tasks, milestones, and the team will appear here."
            />
          ) : (
            <ActivityTimeline
              activities={activities}
              hasNextPage={activityQuery.hasNextPage}
              isFetchingNextPage={activityQuery.isFetchingNextPage}
              onLoadMore={() => activityQuery.fetchNextPage()}
            />
          )}
        </div>
      )}

      {taskModal && (
        <TaskFormModal
          mode={taskModal.mode}
          task={taskModal.mode === 'edit' ? taskModal.task : undefined}
          initialStatus={
            taskModal.mode === 'create' ? taskModal.initialStatus : undefined
          }
          team={team}
          milestones={milestones}
          isSubmitting={createTask.isPending || updateTask.isPending}
          onClose={() => setTaskModal(null)}
          onSubmit={handleTaskSubmit}
        />
      )}

      {milestoneModal && (
        <MilestoneFormModal
          mode={milestoneModal.mode}
          milestone={
            milestoneModal.mode === 'edit'
              ? milestoneModal.milestone
              : undefined
          }
          isSubmitting={
            createMilestone.isPending || updateMilestone.isPending
          }
          onClose={() => setMilestoneModal(null)}
          onSubmit={handleMilestoneSubmit}
        />
      )}

      {deletingTask && (
        <ConfirmDialog
          title={`Delete “${deletingTask.title}”?`}
          body="This permanently removes the task and its activity history."
          confirmLabel="Delete task"
          pending={deleteTask.isPending}
          onCancel={() => setDeletingTask(null)}
          onConfirm={handleDeleteTask}
        />
      )}

      {deletingMilestone && (
        <ConfirmDialog
          title={`Delete “${deletingMilestone.title}”?`}
          body="Linked tasks are kept but will no longer belong to a milestone."
          confirmLabel="Delete milestone"
          pending={deleteMilestone.isPending}
          onCancel={() => setDeletingMilestone(null)}
          onConfirm={handleDeleteMilestone}
        />
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: number;
  icon: string;
  tone: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-light-surface p-3.5 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="font-label-sm text-secondary-text">{label}</p>
        <span
          className={`h-7 w-7 inline-flex items-center justify-center rounded-lg ${tone}`}
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            {icon}
          </span>
        </span>
      </div>
      <p className="font-stat-lg-mobile text-primary-text tabular-nums">
        {value}
      </p>
    </div>
  );
}
