import type { Page, ProjectDetail, ProjectUser } from '@/features/projects/types';

export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'completed';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type MilestoneStatus = 'upcoming' | 'in_progress' | 'completed';

export interface ProjectTask {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assignee: ProjectUser | null;
  createdBy: ProjectUser | null;
  dueDate: string | null;
  milestoneId: string | null;
  milestoneTitle: string | null;
  createdAt: string;
  updatedAt: string;
  isOverdue: boolean;
  canEdit: boolean;
  canUpdateStatus: boolean;
  canDelete: boolean;
}

export interface ProjectMilestone {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  targetDate: string;
  status: MilestoneStatus;
  createdBy: ProjectUser | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  totalTasks: number;
  completedTasks: number;
  progressPercent: number;
  isOverdue: boolean;
  canManage: boolean;
}

export interface MemberContribution {
  membershipId: string;
  user: ProjectUser;
  membershipRole: string;
  joinedAt: string;
  assignedTasks: number;
  completedTasks: number;
}

export interface ProjectStats {
  totalTasks: number;
  todoTasks: number;
  inProgressTasks: number;
  inReviewTasks: number;
  completedTasks: number;
  overdueTasks: number;
  progressPercent: number;
  totalMilestones: number;
  upcomingMilestones: number;
  inProgressMilestones: number;
  completedMilestones: number;
  memberContributions: MemberContribution[];
}

export interface ProjectActivity {
  id: string;
  projectId: string;
  actor: ProjectUser | null;
  action: string;
  entityType: string;
  entityId: string | null;
  description: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ProjectTeamMember {
  id: string;
  user: ProjectUser;
  membershipRole: string;
  joinedAt: string;
  assignedTasks: number;
  completedTasks: number;
  isOwner: boolean;
}

export interface ProjectTeam {
  projectId: string;
  owner: ProjectUser;
  members: ProjectTeamMember[];
}

export interface ProjectMemberDetails {
  userId: string;
  fullName: string | null;
  email: string | null;
  /**
   * The existing `profiles` and `project_members` tables have no phone
   * column, so this stays null until contact snapshot storage exists.
   */
  phone: string | null;
  batch: string | null;
  skills: string[];
  avatarUrl: string | null;
  roleRequested: string | null;
  joinedAt: string | null;
  isOwner: boolean;
}

export interface ProjectWorkspace {
  project: ProjectDetail;
  stats: ProjectStats;
  milestones: ProjectMilestone[];
  recentActivity: ProjectActivity[];
  membershipRole: string;
  isOwner: boolean;
  canManage: boolean;
  viewerId: string;
}

export interface TaskFilters {
  status?: TaskStatus;
  priority?: TaskPriority;
  assigneeId?: string;
  search?: string;
  overdue?: boolean;
  dueBefore?: string;
  dueAfter?: string;
}

export interface TaskListParams extends TaskFilters {
  page: number;
  pageSize: number;
}

export interface CreateTaskInput {
  title: string;
  description?: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId?: string | null;
  dueDate?: string | null;
  milestoneId?: string | null;
}

export type UpdateTaskInput = Partial<CreateTaskInput>;

export interface CreateMilestoneInput {
  title: string;
  description?: string | null;
  targetDate: string;
  status: MilestoneStatus;
}

export type UpdateMilestoneInput = Partial<CreateMilestoneInput>;

export type TaskPage = Page<ProjectTask>;
export type ActivityPage = Page<ProjectActivity>;

export const TASK_STATUSES: { value: TaskStatus; label: string }[] = [
  { value: 'todo', label: 'To Do' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'in_review', label: 'In Review' },
  { value: 'completed', label: 'Completed' },
];

export const TASK_PRIORITIES: { value: TaskPriority; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

export const MILESTONE_STATUSES: {
  value: MilestoneStatus;
  label: string;
}[] = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
];
