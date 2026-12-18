import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CHRISTMAS_INTRO_STORAGE_KEY,
  getChristmasIntroSessionStorage,
  hasPlayedChristmasIntro,
  markChristmasIntroPlayed,
} from '../utils/introStorage';

function createMemoryStorage(
  initial: Record<string, string> = {},
): Storage {
  const values = new Map(Object.entries(initial));
  return {
    get length() {
      return values.size;
    },
    clear() {
      values.clear();
    },
    getItem(key: string) {
      return values.has(key) ? values.get(key)! : null;
    },
    key(index: number) {
      return Array.from(values.keys())[index] ?? null;
    },
    removeItem(key: string) {
      values.delete(key);
    },
    setItem(key: string, value: string) {
      values.set(key, String(value));
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Christmas intro storage gate', () => {
  it('plays on a fresh session and never replays once marked', () => {
    const storage = createMemoryStorage();

    expect(hasPlayedChristmasIntro(storage)).toBe(false);

    markChristmasIntroPlayed(storage);

    expect(storage.getItem(CHRISTMAS_INTRO_STORAGE_KEY)).toBe('1');
    expect(hasPlayedChristmasIntro(storage)).toBe(true);
  });

  it('does not replay on in-app remounts within the same session storage', () => {
    const storage = createMemoryStorage();
    expect(hasPlayedChristmasIntro(storage)).toBe(false);
    markChristmasIntroPlayed(storage);

    // A remounted intro (for example navigating away from Dashboard and back)
    // reads the same session storage and stays skipped.
    expect(hasPlayedChristmasIntro(storage)).toBe(true);
    expect(hasPlayedChristmasIntro(storage)).toBe(true);
  });

  it('replays for a fresh browser session with empty sessionStorage', () => {
    const firstSession = createMemoryStorage();
    markChristmasIntroPlayed(firstSession);
    expect(hasPlayedChristmasIntro(firstSession)).toBe(true);

    const reopenedSession = createMemoryStorage();
    expect(hasPlayedChristmasIntro(reopenedSession)).toBe(false);
  });

  it('uses sessionStorage from the window and never reads localStorage', () => {
    const sessionStorage = createMemoryStorage();
    const localStorage = createMemoryStorage({
      [CHRISTMAS_INTRO_STORAGE_KEY]: '1',
    });
    const localStorageGetItem = vi.spyOn(localStorage, 'getItem');
    const localStorageSetItem = vi.spyOn(localStorage, 'setItem');

    vi.stubGlobal('window', { sessionStorage, localStorage });

    expect(getChristmasIntroSessionStorage()).toBe(sessionStorage);
    expect(hasPlayedChristmasIntro()).toBe(false);
    markChristmasIntroPlayed();
    expect(sessionStorage.getItem(CHRISTMAS_INTRO_STORAGE_KEY)).toBe('1');
    expect(localStorageGetItem).not.toHaveBeenCalled();
    expect(localStorageSetItem).not.toHaveBeenCalled();
  });

  it('survives blocked storage access without throwing', () => {
    vi.stubGlobal('window', {
      get sessionStorage() {
        throw new Error('storage blocked');
      },
    });

    expect(getChristmasIntroSessionStorage()).toBeNull();
    expect(() => markChristmasIntroPlayed(createMemoryStorage())).not.toThrow();

    const throwingStorage = {
      ...createMemoryStorage(),
      getItem() {
        throw new Error('denied');
      },
      setItem() {
        throw new Error('denied');
      },
    } as Storage;
    expect(() => hasPlayedChristmasIntro(throwingStorage)).not.toThrow();
  });

  it('falls back to in-memory tracking when storage is unavailable', async () => {
    vi.resetModules();
    const freshModule = await import('../utils/introStorage');

    expect(freshModule.hasPlayedChristmasIntro(null)).toBe(false);
    freshModule.markChristmasIntroPlayed(null);
    expect(freshModule.hasPlayedChristmasIntro(null)).toBe(true);
  });
});
