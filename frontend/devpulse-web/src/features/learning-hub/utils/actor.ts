import type { AuthUser, UserProfile } from '@/features/auth';
import type { LearningActor } from '../types';

const ROLE_LABELS: Record<string, string> = {
  student: 'Student',
  mentor: 'Mentor',
  super_admin: 'Super Admin',
};

/**
 * AuthProvider uses this placeholder when metadata, profile, and email have no
 * usable name. Learning Hub treats it as unavailable and uses its own neutral
 * fallback instead of storing the placeholder on user-created content.
 */
const AUTH_PLACEHOLDER_NAME = 'devpulse member';

function normalizeText(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function normalizeName(value: unknown): string {
  const name = normalizeText(value);
  return name && name.toLowerCase() !== AUTH_PLACEHOLDER_NAME ? name : '';
}

function formatRole(value: string): string {
  if (!value) return 'Member';
  const normalized = value.toLowerCase();
  if (ROLE_LABELS[normalized]) return ROLE_LABELS[normalized];
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Builds the Learning Hub actor from the existing authenticated session.
 * Never returns a demo identity; when no auth user exists the result is null.
 */
export function buildLearningActor(
  user: AuthUser | null | undefined,
  profile: UserProfile | null | undefined,
): LearningActor | null {
  if (!user) return null;
  const userId = normalizeText(user.id);
  if (!userId) return null;

  const matchedProfile =
    profile && normalizeText(profile.id) === userId ? profile : null;
  const displayName =
    normalizeName(matchedProfile?.full_name) ||
    normalizeName(user.fullName) ||
    'User';
  const rawRole =
    normalizeText(matchedProfile?.role) || normalizeText(user.role);

  return {
    userId,
    displayName,
    role: formatRole(rawRole),
    batch: normalizeText(matchedProfile?.batch_code),
    avatarUrl: normalizeText(matchedProfile?.avatar_url),
    isSuperAdmin: rawRole.toLowerCase() === 'super_admin',
  };
}
