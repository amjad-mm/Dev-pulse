export type ProjectStatus = 'open' | 'paused' | 'closed';

export type JoinRequestStatus =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'cancelled';

export type ProjectCategory =
  | 'Web App'
  | 'Mobile App'
  | 'AI & ML'
  | 'Data & Analytics'
  | 'DevOps & Cloud'
  | 'Open Source'
  | 'Other';

export interface ProjectUser {
  id: string;
  fullName: string;
  role: string;
  avatarUrl: string | null;
}

export interface ProjectMember {
  id: string;
  user: ProjectUser;
  membershipRole: string;
  joinedAt: string;
}

export interface ProjectSummary {
  id: string;
  owner: ProjectUser;
  title: string;
  summary: string;
  category: ProjectCategory;
  technologies: string[];
  requiredSkills: string[];
  expectedDuration: string;
  weeklyCommitment: string;
  desiredTeamSize: number;
  availablePositions: number;
  status: ProjectStatus;
  memberCount: number;
  pendingRequestCount: number;
  createdAt: string;
  updatedAt: string;
  isOwner: boolean;
  isMember: boolean;
  canRequest: boolean;
  myRequestStatus: JoinRequestStatus | null;
  membershipRole: string | null;
  joinedAt: string | null;
}

export interface ProjectDetail extends ProjectSummary {
  description: string;
  problem: string | null;
  goals: string | null;
  members: ProjectMember[];
}

export interface JoinRequest {
  id: string;
  projectId: string;
  projectTitle: string;
  projectSummary: string;
  projectStatus: ProjectStatus;
  projectOwner: ProjectUser;
  applicant: ProjectUser;
  introduction: string | null;
  status: JoinRequestStatus;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  availablePositions: number;
  canReview: boolean;
  canCancel: boolean;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  hasNext: boolean;
}

export type ProjectPage = Page<ProjectSummary>;
export type JoinRequestPage = Page<JoinRequest>;

export interface ProjectFilters {
  search?: string;
  category?: ProjectCategory;
  technology?: string;
  skill?: string;
  status?: ProjectStatus;
}

export interface ProjectListParams extends ProjectFilters {
  page: number;
  pageSize: number;
}

export interface JoinRequestListParams {
  page: number;
  pageSize: number;
  status?: JoinRequestStatus;
}

export interface CreateProjectInput {
  title: string;
  summary: string;
  description: string;
  problem?: string | null;
  goals?: string | null;
  category: ProjectCategory;
  technologies: string[];
  requiredSkills: string[];
  expectedDuration: string;
  weeklyCommitment: string;
  desiredTeamSize: number;
  availablePositions: number;
}

export interface UpdateProjectInput extends Partial<CreateProjectInput> {
  status?: ProjectStatus;
}

export interface CreateJoinRequestInput {
  introduction?: string;
}
