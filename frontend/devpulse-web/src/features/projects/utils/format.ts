import type {
  JoinRequestStatus,
  ProjectCategory,
  ProjectStatus,
} from '../types';

export const PROJECT_CATEGORIES: ProjectCategory[] = [
  'Web App',
  'Mobile App',
  'AI & ML',
  'Data & Analytics',
  'DevOps & Cloud',
  'Open Source',
  'Other',
];

export const PROJECT_STATUSES: {
  value: ProjectStatus;
  label: string;
}[] = [
  { value: 'open', label: 'Open' },
  { value: 'paused', label: 'Paused' },
  { value: 'closed', label: 'Closed' },
];

export const PROJECT_TECHNOLOGIES = [
  'React',
  'TypeScript',
  'JavaScript',
  'Next.js',
  'Vue',
  'Angular',
  'Python',
  'FastAPI',
  'Django',
  'Node.js',
  'Express',
  '.NET',
  'C#',
  'Java',
  'Spring',
  'PostgreSQL',
  'MySQL',
  'MongoDB',
  'Redis',
  'Docker',
  'Kubernetes',
  'AWS',
  'Azure',
  'Tailwind CSS',
  'Figma',
  'Flutter',
  'React Native',
  'TensorFlow',
  'PyTorch',
];

const STATUS_STYLES: Record<ProjectStatus, string> = {
  open: 'bg-mint text-on-mint',
  paused: 'bg-yellow text-on-yellow',
  closed: 'bg-light-surface-subtle text-secondary-text border border-border',
};

const JOIN_STATUS_STYLES: Record<JoinRequestStatus, string> = {
  pending: 'bg-yellow text-on-yellow',
  accepted: 'bg-mint text-on-mint',
  rejected: 'bg-pink text-on-pink',
  cancelled: 'bg-light-surface-subtle text-secondary-text border border-border',
};

const CATEGORY_STYLES: Record<ProjectCategory, string> = {
  'Web App': 'bg-soft-blue text-on-soft-blue',
  'Mobile App': 'bg-pink text-on-pink',
  'AI & ML': 'bg-lavender text-on-lavender',
  'Data & Analytics': 'bg-mint text-on-mint',
  'DevOps & Cloud': 'bg-yellow text-on-yellow',
  'Open Source': 'bg-light-surface-subtle text-primary-text border border-border',
  Other: 'bg-light-surface-subtle text-primary-text border border-border',
};

export function statusLabel(status: ProjectStatus): string {
  if (status === 'open') return 'Open for applications';
  if (status === 'paused') return 'Recruitment paused';
  return 'Recruitment closed';
}

export function statusClass(status: ProjectStatus): string {
  return STATUS_STYLES[status];
}

export function joinStatusLabel(status: JoinRequestStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function joinStatusClass(status: JoinRequestStatus): string {
  return JOIN_STATUS_STYLES[status];
}

export function categoryClass(category: ProjectCategory): string {
  return CATEGORY_STYLES[category];
}

export function roleLabel(role: string): string {
  if (!role) return 'Developer';
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export function membershipLabel(role: string | null): string {
  if (!role) return 'Member';
  if (role === 'owner') return 'Owner';
  if (role === 'lead') return 'Team lead';
  if (role === 'contributor') return 'Contributor';
  return 'Member';
}

export function formatRelativeTime(value: string): string {
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return '';

  const diffMs = Math.max(0, Date.now() - timestamp);
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;

  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year:
      new Date(timestamp).getFullYear() === new Date().getFullYear()
        ? undefined
        : 'numeric',
  });
}

export function formatDateTime(value: string): string {
  const timestamp = new Date(value);
  if (Number.isNaN(timestamp.getTime())) return '';
  return timestamp.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function parseCommaList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
