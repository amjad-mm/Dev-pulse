import { env } from '@/utils/env';
import { tokenStorage } from '@/services/auth/token-storage';
import type { ApiErrorPayload } from '@/shared/types/common';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = payload.code;
    this.details = payload.details;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, ...rest } = options;
  const token = tokenStorage.getAccessToken();

  const requestHeaders = new Headers(headers);
  if (body !== undefined && !(body instanceof FormData)) {
    requestHeaders.set('Content-Type', 'application/json');
  }
  if (token) {
    requestHeaders.set('Authorization', `Bearer ${token}`);
  } else if (import.meta.env.DEV) {
    // Development-only bridge while authentication is deferred to a later
    // stage. The backend ignores this unless DEV_AUTH_BYPASS is enabled.
    requestHeaders.set('X-Dev-Auth', '1');
  }

  const response = await fetch(`${env.apiBaseUrl}${path}`, {
    ...rest,
    headers: requestHeaders,
    body:
      body === undefined
        ? undefined
        : body instanceof FormData
          ? body
          : JSON.stringify(body),
  });

  if (!response.ok) {
    let errorPayload: ApiErrorPayload = {
      code: 'HTTP_ERROR',
      message: `Request failed with status ${response.status}`,
    };

    try {
      const parsed = (await response.json()) as { error?: ApiErrorPayload; detail?: string };
      if (parsed.error) {
        errorPayload = parsed.error;
      } else if (parsed.detail) {
        errorPayload = { code: 'API_ERROR', message: parsed.detail };
      }
    } catch {
      // Fallback to default error payload when response body is not JSON.
    }

    throw new ApiClientError(response.status, errorPayload);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const apiClient = {
  get: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'GET' }),

  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'POST', body }),

  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'PUT', body }),

  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'PATCH', body }),

  delete: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'DELETE' }),
};
