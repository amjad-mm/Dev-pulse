import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '@/features/auth/context/AuthContext';
import {
  loadUserSettingsAndProfile,
  normalizeSettings,
  readStoredSettings,
  saveUserPrivacyColumns,
  saveUserProfile,
  saveUserProfileSkills,
  saveUserSettings,
  writeAiSettings,
  type ExtendedDevPulseSettings,
} from '../lib/settings-service';
import {
  DEFAULT_DEVPULSE_SETTINGS,
  DEFAULT_USER_PROFILE_FORM,
  type PrivacySettings,
  type UserProfileForm,
} from '../types';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface SaveProfileOutcome {
  ok: boolean;
  error?: string;
}

interface SettingsContextValue {
  settings: ExtendedDevPulseSettings;
  profileForm: UserProfileForm;
  loading: boolean;
  saveStatus: SaveStatus;
  profileDirty: boolean;
  updateSettings: (
    recipe: (prev: ExtendedDevPulseSettings) => ExtendedDevPulseSettings,
  ) => void;
  updatePrivacy: (patch: Partial<PrivacySettings>) => void;
  updateProfileForm: (patch: Partial<UserProfileForm>) => void;
  saveProfileChanges: () => Promise<SaveProfileOutcome>;
  discardProfileChanges: () => void;
  syncProfileSkills: (skills: string[]) => Promise<void>;
  resetAllSettings: () => Promise<void>;
  reloadSettings: () => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

const SETTINGS_SAVE_DEBOUNCE_MS = 550;
const SAVED_PILL_MS = 2200;

export function SettingsProvider({ children }: { children: ReactNode }) {
  const {
    user,
    loading: authLoading,
    refreshProfile,
  } = useAuth();
  const authUserId = user?.id ?? null;
  const [settings, setSettings] = useState<ExtendedDevPulseSettings>(() =>
    readStoredSettings(),
  );
  const [profileForm, setProfileForm] = useState<UserProfileForm>(
    DEFAULT_USER_PROFILE_FORM,
  );
  const [profileBaseline, setProfileBaseline] = useState(() =>
    JSON.stringify(DEFAULT_USER_PROFILE_FORM),
  );
  const [profileOwnerId, setProfileOwnerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const profileFormRef = useRef(profileForm);
  profileFormRef.current = profileForm;
  const profileBaselineRef = useRef(profileBaseline);
  profileBaselineRef.current = profileBaseline;

  const saveTimerRef = useRef<number | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const saveSeqRef = useRef(0);
  const loadSeqRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  const scheduleStatusIdle = useCallback(() => {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    statusTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setSaveStatus('idle');
    }, SAVED_PILL_MS);
  }, []);

  const persistSettings = useCallback(
    async (next: ExtendedDevPulseSettings) => {
      const seq = ++saveSeqRef.current;
      setSaveStatus('saving');
      try {
        await saveUserSettings(next);
        if (!mountedRef.current || seq !== saveSeqRef.current) return;
        setSaveStatus('saved');
        scheduleStatusIdle();
      } catch {
        if (!mountedRef.current || seq !== saveSeqRef.current) return;
        setSaveStatus('error');
        scheduleStatusIdle();
      }
    },
    [scheduleStatusIdle],
  );

  const load = useCallback(async () => {
    const requestSeq = ++loadSeqRef.current;
    setLoading(true);
    try {
      const loaded = await loadUserSettingsAndProfile();
      if (!mountedRef.current || requestSeq !== loadSeqRef.current) return;
      setSettings(loaded.settings);
      settingsRef.current = loaded.settings;
      setProfileForm(loaded.profile);
      profileFormRef.current = loaded.profile;
      const serialized = JSON.stringify(loaded.profile);
      setProfileBaseline(serialized);
      profileBaselineRef.current = serialized;
    } catch {
      // Defaults remain usable if storage/cloud reads fail.
    } finally {
      if (mountedRef.current && requestSeq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    // Reset user-scoped form state before loading so a previous account can
    // never flash while the live Supabase profile request is in flight.
    setProfileOwnerId(authUserId);
    const baseline = { ...DEFAULT_USER_PROFILE_FORM };
    profileFormRef.current = baseline;
    setProfileForm(baseline);
    const serialized = JSON.stringify(baseline);
    profileBaselineRef.current = serialized;
    setProfileBaseline(serialized);
    void load();
  }, [authLoading, authUserId, load]);

  // Hide a previous account's form values during the render before the auth
  // change effect resets them.
  const visibleProfileForm =
    profileOwnerId === authUserId ? profileForm : DEFAULT_USER_PROFILE_FORM;

  const updateSettings = useCallback(
    (
      recipe: (prev: ExtendedDevPulseSettings) => ExtendedDevPulseSettings,
    ) => {
      const next = normalizeSettings(recipe(settingsRef.current));
      settingsRef.current = next;
      setSettings(next);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        void persistSettings(settingsRef.current);
      }, SETTINGS_SAVE_DEBOUNCE_MS);
    },
    [persistSettings],
  );

  const updatePrivacy = useCallback(
    (patch: Partial<PrivacySettings>) => {
      updateSettings((prev) => ({
        ...prev,
        privacy: { ...prev.privacy, ...patch },
      }));
      // Optimistic local state is already applied; mirror the two flags onto
      // `profiles` immediately so leaderboard/public profile readers agree.
      void saveUserPrivacyColumns({ ...settingsRef.current.privacy }).catch(
        () => {
          // Local state stays authoritative if the cloud columns are missing.
        },
      );
    },
    [updateSettings],
  );

  const updateProfileForm = useCallback((patch: Partial<UserProfileForm>) => {
    setProfileForm((prev) => {
      const next = { ...prev, ...patch };
      profileFormRef.current = next;
      return next;
    });
  }, []);

  const discardProfileChanges = useCallback(() => {
    const restored = JSON.parse(profileBaselineRef.current) as UserProfileForm;
    profileFormRef.current = restored;
    setProfileForm(restored);
  }, []);

  const saveProfileChanges = useCallback(async (): Promise<SaveProfileOutcome> => {
    try {
      const result = await saveUserProfile(profileFormRef.current);
      const next = result.profile;
      profileFormRef.current = next;
      setProfileForm(next);
      const serialized = JSON.stringify(next);
      profileBaselineRef.current = serialized;
      setProfileBaseline(serialized);
      if (result.synced) {
        void refreshProfile();
      }
      return { ok: true, error: result.error };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error ? err.message : 'Unable to save your profile.',
      };
    }
  }, [refreshProfile]);

  const syncProfileSkills = useCallback(async (skills: string[]) => {
    const next = { ...profileFormRef.current, skills };
    profileFormRef.current = next;
    setProfileForm(next);
    try {
      const baseline = JSON.parse(profileBaselineRef.current) as UserProfileForm;
      const nextBaseline = { ...baseline, skills };
      const serialized = JSON.stringify(nextBaseline);
      profileBaselineRef.current = serialized;
      setProfileBaseline(serialized);
    } catch {
      // A malformed baseline simply leaves the normal dirty check in charge.
    }
    try {
      await saveUserProfileSkills(skills);
      void refreshProfile();
    } catch {
      // The skill pills stay usable locally even if the cloud mirror fails.
    }
  }, [refreshProfile]);

  const resetAllSettings = useCallback(async () => {
    const defaults = normalizeSettings(DEFAULT_DEVPULSE_SETTINGS);
    settingsRef.current = defaults;
    setSettings(defaults);
    await persistSettings(defaults);
  }, [persistSettings]);

  const reloadSettings = useCallback(async () => {
    await load();
  }, [load]);

  const profileDirty = useMemo(
    () =>
      profileOwnerId === authUserId &&
      JSON.stringify(profileForm) !== profileBaseline,
    [profileOwnerId, authUserId, profileForm, profileBaseline],
  );

  // Apply appearance preferences to the document root so every feature — and
  // the login screen — inherits the same theme, motion and density flags.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const apply = () => {
      const { theme, cursorGlow, reduceMotion, density, textSize } =
        settings.appearance;
      const isDark = theme === 'dark' || (theme === 'system' && media.matches);
      root.classList.toggle('dark', isDark);
      root.dataset.theme = isDark ? 'dark' : 'light';
      root.dataset.cursorGlow = cursorGlow ? 'on' : 'off';
      root.dataset.reduceMotion = reduceMotion ? 'true' : 'false';
      root.dataset.density = density;
      root.dataset.textSize = textSize;
    };

    apply();
    if (settings.appearance.theme === 'system') {
      media.addEventListener('change', apply);
      return () => media.removeEventListener('change', apply);
    }
    return undefined;
  }, [settings.appearance]);

  // Mirror the AI engine mode/provider to the device-local legacy keys so the
  // shared AI router and older builds always read the same active engine.
  // API keys are never part of settings and never touch Supabase.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    writeAiSettings(settings.ai);
  }, [settings.ai]);

  const value = useMemo<SettingsContextValue>(
    () => ({
      settings,
      profileForm: visibleProfileForm,
      loading,
      saveStatus,
      profileDirty,
      updateSettings,
      updatePrivacy,
      updateProfileForm,
      saveProfileChanges,
      discardProfileChanges,
      syncProfileSkills,
      resetAllSettings,
      reloadSettings,
    }),
    [
      settings,
      visibleProfileForm,
      loading,
      saveStatus,
      profileDirty,
      updateSettings,
      updatePrivacy,
      updateProfileForm,
      saveProfileChanges,
      discardProfileChanges,
      syncProfileSkills,
      resetAllSettings,
      reloadSettings,
    ],
  );

  return (
    <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
  );
}

export function useUserSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useUserSettings must be used within a SettingsProvider');
  }
  return context;
}

/**
 * Safe variant for isolated components/tests that may render outside the
 * provider; callers fall back to defaults when it returns null.
 */
export function useOptionalUserSettings(): SettingsContextValue | null {
  return useContext(SettingsContext);
}

export type { SettingsContextValue };
