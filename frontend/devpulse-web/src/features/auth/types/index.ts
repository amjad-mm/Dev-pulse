export interface LoginCredentials {
  email: string;
  password: string;
}

export interface SignUpCredentials {
  email: string;
  password: string;
  fullName: string;
}

export interface AuthTokens {
  accessToken: string;
  tokenType: 'bearer';
}

export type ProfileRole = 'student' | 'mentor' | 'super_admin';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: ProfileRole;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  username: string | null;
  avatar_url: string | null;
  batch_code: string | null;
  domain: string | null;
  bio: string;
  skills: string[];
  city: string | null;
  portfolio_url: string;
  github_url: string;
  linkedin_url: string;
  leetcode_url: string;
  role: ProfileRole;
  is_banned: boolean;
  total_xp: number;
  current_streak: number;
  last_active_date: string | null;
  onboarding_completed: boolean | null;
  created_at: string;
  updated_at: string;
}

export type EditableProfilePatch = Pick<
  UserProfile,
  | 'full_name'
  | 'avatar_url'
  | 'batch_code'
  | 'domain'
  | 'bio'
  | 'skills'
  | 'city'
  | 'github_url'
  | 'linkedin_url'
  | 'leetcode_url'
>;
