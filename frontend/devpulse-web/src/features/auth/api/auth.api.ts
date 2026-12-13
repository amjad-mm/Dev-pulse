import { apiClient } from '@/services/api-client';
import type { AuthTokens, AuthUser, LoginCredentials } from '../types';

export const authApi = {
  login: (credentials: LoginCredentials) =>
    apiClient.post<AuthTokens>('/auth/login', credentials),

  getCurrentUser: () => apiClient.get<AuthUser>('/auth/me'),
};
