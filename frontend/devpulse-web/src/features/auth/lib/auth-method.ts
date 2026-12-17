/**
 * Remembers how an email account was created on this device.
 *
 * Supabase reports both email+password and email OTP accounts with the
 * `email` provider, so onboarding uses this small marker (plus an optional
 * `signup_method` user-metadata flag) to know when the Set Password field can
 * be hidden for email+password members.
 */
export type StoredAuthMethod = 'password' | 'otp';

const STORAGE_PREFIX = 'devpulse.auth.method.';

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function storageKey(email: string): string {
  return `${STORAGE_PREFIX}${normalizeEmail(email)}`;
}

export function markAuthMethod(email: string, method: StoredAuthMethod): void {
  if (typeof window === 'undefined') return;
  const clean = normalizeEmail(email);
  if (!clean) return;
  try {
    window.localStorage.setItem(storageKey(clean), method);
  } catch {
    // Storage can be blocked (private mode); the metadata flag still helps.
  }
}

export function readAuthMethod(email: string): StoredAuthMethod | null {
  if (typeof window === 'undefined') return null;
  const clean = normalizeEmail(email);
  if (!clean) return null;
  try {
    const value = window.localStorage.getItem(storageKey(clean));
    return value === 'password' || value === 'otp' ? value : null;
  } catch {
    return null;
  }
}

/** An email+OTP sign-in should not hide password setup for a password account. */
export function rememberOtpSignin(email: string): void {
  if (readAuthMethod(email) === 'password') return;
  markAuthMethod(email, 'otp');
}
