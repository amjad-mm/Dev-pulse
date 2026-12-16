/**
 * Converts Supabase/network failures into short, human-friendly messages.
 * Raw backend error text is never surfaced to users.
 */

interface ErrorShape {
  code?: string;
  message?: string;
  status?: number;
  name?: string;
}

function shapeOf(error: unknown): ErrorShape {
  if (error && typeof error === 'object') {
    const candidate = error as ErrorShape;
    return {
      code: typeof candidate.code === 'string' ? candidate.code : undefined,
      message:
        typeof candidate.message === 'string' ? candidate.message : undefined,
      status:
        typeof candidate.status === 'number' ? candidate.status : undefined,
      name: typeof candidate.name === 'string' ? candidate.name : undefined,
    };
  }
  if (typeof error === 'string') return { message: error };
  return {};
}

const AUTH_CODE_MESSAGES: Record<string, string> = {
  invalid_credentials: 'Incorrect email or password. Please try again.',
  email_not_confirmed:
    'Please confirm your email address before signing in.',
  email_not_confirmed_or_invalid: 'Please confirm your email address before signing in.',
  user_already_exists:
    'An account with this email already exists. Try signing in instead.',
  email_exists:
    'An account with this email already exists. Try signing in instead.',
  weak_password: 'Please choose a stronger password (at least 8 characters).',
  over_email_send_rate_limit:
    'Too many attempts. Please wait a moment and try again.',
  over_request_rate_limit:
    'Too many attempts. Please wait a moment and try again.',
  same_password: 'Please choose a password different from your old one.',
  user_banned:
    'This account is currently unavailable. Please contact support.',
  otp_expired: 'That code has expired. Please request a new one.',
  otp_required: 'Request a 6-digit verification code first.',
  otp_invalid: 'That verification code is incorrect. Check the code and try again.',
  otp_too_many_attempts: 'Too many incorrect codes. Please request a new verification code.',
  otp_rate_limited: 'Please wait a moment before requesting another code.',
  not_found: 'No account was found for this email. Check the address or create an account.',
  provider_disabled:
    'That sign-in provider is not available right now. Please use email instead.',
  oauth_provider_not_supported:
    'That sign-in provider is not available right now. Please use email instead.',
  oauth_local_disabled:
    'Social sign-in is unavailable while local authentication is active. Use email and password instead.',
  local_auth_unavailable:
    'Local sign-in service is unavailable. Start the app with npm run dev and try again.',
  invalid_input: 'Please check the details you entered and try again.',
  network_error:
    'We could not reach the server. Check your connection and try again.',
};

export function friendlyAuthError(error: unknown): string {
  const { code, message, status, name } = shapeOf(error);
  if (code && AUTH_CODE_MESSAGES[code]) return AUTH_CODE_MESSAGES[code];

  const normalized = (message ?? '').toLowerCase();
  if (
    normalized.includes('invalid login credentials') ||
    normalized.includes('invalid_grant')
  ) {
    return 'Incorrect email or password. Please try again.';
  }
  if (normalized.includes('email not confirmed')) {
    return 'Please confirm your email address before signing in.';
  }
  if (normalized.includes('already registered') || normalized.includes('already exists')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (normalized.includes('password') && (normalized.includes('weak') || normalized.includes('at least'))) {
    return 'Please choose a stronger password (at least 8 characters).';
  }
  if (normalized.includes('rate limit') || normalized.includes('too many')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (normalized.includes('provider') && (normalized.includes('disabled') || normalized.includes('not enabled'))) {
    return 'That sign-in provider is not available right now. Please use email instead.';
  }
  if (
    normalized.includes('failed to fetch') ||
    normalized.includes('network') ||
    normalized.includes('load failed') ||
    name === 'AuthRetryableFetchError' ||
    name === 'TypeError'
  ) {
    return 'We could not reach the server. Check your connection and try again.';
  }
  if (normalized.includes('not configured')) {
    return 'Sign-in is not configured yet. Please try again later.';
  }
  if (status === 429) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (status === 400 || status === 401) {
    return 'We could not verify those details. Please check and try again.';
  }
  return 'Something went wrong with authentication. Please try again.';
}

export function friendlySupabaseError(
  error: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  const { code, message, name } = shapeOf(error);
  const normalized = (message ?? '').toLowerCase();

  if (normalized.includes('failed to fetch') || normalized.includes('load failed') || name === 'TypeError') {
    return 'We could not reach the server. Check your connection and try again.';
  }
  if (
    normalized.includes('not configured') ||
    normalized.includes('supabase environment')
  ) {
    return 'Cloud services are not configured yet. Please try again later.';
  }
  if (
    code === '42501' ||
    normalized.includes('row-level security') ||
    normalized.includes('permission denied') ||
    normalized.includes('violates row-level security')
  ) {
    return 'You do not have permission to do that.';
  }
  if (normalized.includes('duplicate key') || code === '23505') {
    return 'That action has already been completed.';
  }
  if (
    normalized.includes('does not exist') ||
    normalized.includes('could not find the table') ||
    normalized.includes('schema cache') ||
    code === '42P01' ||
    code === 'PGRST205'
  ) {
    return 'This feature is not available right now. Please try again later.';
  }
  if (normalized.includes('jwt') || normalized.includes('not authenticated') || normalized.includes('authentication required')) {
    return 'Please sign in to continue.';
  }
  if (normalized.includes('check constraint') || code === '23514') {
    return 'Please review the highlighted fields and try again.';
  }
  if (normalized.includes('character varying') || code === '22001') {
    return 'One of the fields is too long. Please shorten it and try again.';
  }
  return fallback;
}
