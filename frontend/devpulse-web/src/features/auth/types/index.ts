import type { UserRole } from '@/shared/types/common';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: 'bearer';
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
}
