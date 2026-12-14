export type PastelTone = 'mint' | 'soft-blue' | 'pink' | 'yellow' | 'lavender';

export type RouteKey =
  | 'dashboard'
  | 'learning-hub'
  | 'arena'
  | 'community'
  | 'career-hub'
  | 'profile'
  | 'notifications'
  | 'admin';

export type ArenaSubView = 'overview' | 'hub' | 'typing' | 'coding' | 'sql' | 'leaderboard';
export type CommunityTab = 'feed' | 'opportunities' | 'projects' | 'my-projects';
export type CareerTab =
  | 'jobs'
  | 'job-map'
  | 'saved'
  | 'resume-analyzer'
  | 'applications';

export interface ArenaTestCase {
  label: string;
  input: string;
  expected: string;
}

export interface ArenaChallenge {
  id: string;
  title: string;
  subtitle: string;
  category: 'coding' | 'sql' | 'quiz' | 'debugging' | 'logic';
  difficulty: 'Easy' | 'Medium' | 'Hard';
  difficultyTone: 'lavender' | 'mint' | 'pink';
  badgeLabel: string;
  badgeTone: 'mint' | 'soft-blue' | 'pink' | 'yellow';
  xp: number;
  timeLimitLabel: string;
  duration: string;
  language: string;
  featured?: boolean;
  description: string;
  promptDetails: string;
  starterCode: string;
  hint: string;
  solutionHint: string;
  testCases: ArenaTestCase[];
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  track: string;
  batch: string;
  avatar: string;
  xp: number;
  solvedCount: number;
  solved: number;
  streakDays: number;
  streak: number;
  isMe?: boolean;
}

export interface LearningAnswer {
  id: string;
  author: string;
  authorRole: string;
  authorAvatar: string;
  body: string;
  code?: string;
  codeSnippet?: string;
  createdAt: string;
  accepted: boolean;
  upvotes: number;
}

export interface LearningQuestion {
  id: string;
  title: string;
  excerpt: string;
  stack: string;
  stackTone: PastelTone | 'subtle';
  topic: 'architecture' | 'debugging' | 'sql' | 'interview';
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  author: string;
  authorMeta: string;
  authorAvatar: string;
  createdAt: string;
  timeAgo: string;
  body: string;
  codeSnippet?: string;
  solved: boolean;
  upvotes: number;
  upvoted: boolean;
  upvotedByMe: boolean;
  answers: LearningAnswer[];
}

export interface PostComment {
  id: string;
  author: string;
  authorAvatar: string;
  body: string;
  text: string;
  createdAt: string;
  timeAgo: string;
}

export interface CommunityPost {
  id: string;
  author: string;
  authorRole: string;
  authorMeta: string;
  authorAvatar: string;
  createdAt: string;
  title: string;
  body: string;
  code?: string;
  codeSnippet?: string;
  image?: string;
  imageAlt?: string;
  tag: string;
  tagTone: PastelTone;
  likes: number;
  liked: boolean;
  likedByMe: boolean;
  bookmarked: boolean;
  comments: PostComment[];
}

export interface StudentProject {
  id: string;
  title: string;
  description: string;
  leadName: string;
  leadAvatar: string;
  duration: string;
  rolesNeeded: string[];
  rolesText: string;
  openRolesCount: number;
  progress: number;
  statusTone: PastelTone;
  stack: Array<{ label: string; tone: PastelTone }>;
  membersCount: number;
  maxMembers: number;
  joined: boolean;
  isMine: boolean;
}

export interface JobListing {
  id: string;
  title: string;
  company: string;
  companyId?: string;
  logoUrl?: string;
  websiteUrl?: string;
  initials: string;
  companyLine: string;
  avatarText: string;
  avatarTone: PastelTone;
  location: string;
  hubName?: string;
  lat?: number;
  lng?: number;
  remote: boolean;
  workMode: 'Remote' | 'Hybrid' | 'On-site';
  type: 'Internship' | 'Full-Time' | 'Trainee';
  employmentType: 'Internship' | 'Full-Time' | 'Trainee';
  typeTone: 'mint' | 'soft-blue' | 'lavender';
  itDomain?: string;
  salaryRange: string;
  compensation: string;
  postedAgo: string;
  matchScore?: number | null;
  skills: string[];
  requiredSkills: string[];
  summary: string;
  description: string;
  requirements: string[];
  hrEmail?: string;
  hrPhone?: string | null;
  saved: boolean;
  source?: 'seed' | 'map';
  applyUrl?: string;
}

export interface JobApplication {
  id: string;
  jobId: string;
  role: string;
  jobTitle: string;
  company: string;
  appliedAt: string;
  appliedDate: string;
  nextStep: string;
  stage: 'Applied' | 'Shortlisted' | 'Interview' | 'Offer' | 'Rejected';
}

export interface ProfileBadge {
  id: string;
  name: string;
  title: string;
  description: string;
  subtitle: string;
  tone: 'yellow' | 'mint' | 'lavender' | 'pink';
  icon: string;
  placed: boolean;
}

export interface StudentProfileData {
  name: string;
  track: string;
  batch: string;
  bio: string;
  location: string;
  github: string;
  linkedin: string;
  avatar: string;
  xp: number;
  rank: number;
  streakDays: number;
  bestStreakDays: number;
  challengesSolved: number;
  codingHours: number;
  resumeFileName: string;
  resumeUpdated: string;
  resumeText: string;
  skills: string[];
}

export interface DevPulseState {
  profile: StudentProfileData;
  questions: LearningQuestion[];
  posts: CommunityPost[];
  projects: StudentProject[];
  jobs: JobListing[];
  applications: JobApplication[];
  badges: ProfileBadge[];
  solvedChallengeIds: string[];
  joinedEvent: boolean;
  bookmarkedEvent: boolean;
}
