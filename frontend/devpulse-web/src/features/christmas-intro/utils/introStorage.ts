export const CHRISTMAS_INTRO_STORAGE_KEY =
  'devpulse:christmas-intro-played:v1';

const PENDING_KEY = 'dp_christmas_intro_pending_v1';
const OAUTH_PENDING_KEY = 'dp_christmas_oauth_login_v1';

let memorySeen = false;

export function getChristmasIntroSessionStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function hasPlayedChristmasIntro(
  storage: Storage | null = getChristmasIntroSessionStorage(),
): boolean {
  if (!storage) return memorySeen;
  try {
    return storage.getItem(CHRISTMAS_INTRO_STORAGE_KEY) === '1';
  } catch {
    return memorySeen;
  }
}

export function markChristmasIntroPlayed(
  storage: Storage | null = getChristmasIntroSessionStorage(),
): void {
  memorySeen = true;
  if (!storage) return;
  try {
    storage.setItem(CHRISTMAS_INTRO_STORAGE_KEY, '1');
  } catch {
    // In-memory fallback still prevents replays during this page lifecycle.
  }
}

export function armChristmasIntroForLogin(): void {
  const storage = getChristmasIntroSessionStorage();
  if (!storage) return;
  try {
    storage.setItem(PENDING_KEY, '1');
  } catch {
    // Ignore storage write errors when sessionStorage is restricted.
  }
}

export function armChristmasIntroForOAuth(): void {
  const storage = getChristmasIntroSessionStorage();
  if (!storage) return;
  try {
    storage.setItem(OAUTH_PENDING_KEY, '1');
  } catch {
    // Ignore storage write errors when sessionStorage is restricted.
  }
}

export function promoteOAuthChristmasIntroIfPending(): void {
  const storage = getChristmasIntroSessionStorage();
  if (!storage) return;
  try {
    if (storage.getItem(OAUTH_PENDING_KEY) === '1') {
      storage.removeItem(OAUTH_PENDING_KEY);
      armChristmasIntroForLogin();
    }
  } catch {
    // Ignore storage access errors when sessionStorage is restricted.
  }
}

export function hasPendingChristmasIntro(): boolean {
  const storage = getChristmasIntroSessionStorage();
  if (!storage) return false;
  try {
    return storage.getItem(PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

export function consumePendingChristmasIntro(): void {
  const storage = getChristmasIntroSessionStorage();
  if (!storage) return;
  try {
    storage.removeItem(PENDING_KEY);
  } catch {
    // Ignore storage remove errors when sessionStorage is restricted.
  }
}

export function clearChristmasIntroSession(): void {
  const storage = getChristmasIntroSessionStorage();
  if (!storage) return;
  try {
    storage.removeItem(PENDING_KEY);
    storage.removeItem(OAUTH_PENDING_KEY);
  } catch {
    // Ignore storage remove errors when sessionStorage is restricted.
  }
}
