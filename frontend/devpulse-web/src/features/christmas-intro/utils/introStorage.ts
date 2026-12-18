export const CHRISTMAS_INTRO_STORAGE_KEY =
  'devpulse:christmas-intro-played:v1';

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
