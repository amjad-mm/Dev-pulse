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
import { useQueryClient } from '@tanstack/react-query';
import type { Session, User as SupabaseUser } from '@supabase/supabase-js';
import { getSupabaseClient } from '@/shared/lib/supabase';
import {
  armChristmasIntroForOAuth,
  clearChristmasIntroSession,
  promoteOAuthChristmasIntroIfPending,
} from '@/features/christmas-intro';
import { readAuthMethod } from '../lib/auth-method';
import type {
  AuthUser,
  ProfileRole,
  UserProfile,
} from '../types';

export type OAuthProvider = 'google' | 'github';
export type SignInProvider = OAuthProvider | 'email' | null;
export type SignupMethod = 'password' | 'otp' | null;

export interface AuthContextValue {
  user: AuthUser | null;
  profile: UserProfile | null;
  loading: boolean;
  profileLoading: boolean;
  /** True once the live `profiles` row for the signed-in user has settled. */
  profileReady: boolean;
  /** Identity provider backing the current Supabase session. */
  signInProvider: SignInProvider;
  /** How an email account was created/signed in (`password` vs email OTP). */
  signupMethod: SignupMethod;
  callbackError: string | null;
  clearCallbackError: () => void;
  reportCallbackError: (message: string) => void;
  signInWithOAuth: (provider: OAuthProvider) => Promise<void>;
  signOut: (scope?: 'local' | 'global') => Promise<void>;
  forceLocalSignOutAndRedirect: () => Promise<void>;
  verifyAccountStillExists: () => Promise<boolean>;
  refreshProfile: () => Promise<UserProfile | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const VALID_ROLES: ProfileRole[] = ['student', 'mentor', 'super_admin'];

const DELETED_USER_MSG_RE =
  /user.*not.*exist|does not exist|jwt|invalid.*token|session.*missing|sub claim/i;
const NETWORK_ERROR_MSG_RE =
  /failed to fetch|networkerror|network request failed|load failed/i;

function isTransientNetworkError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const message =
    typeof (error as { message?: unknown }).message === 'string'
      ? (error as { message: string }).message
      : '';
  return NETWORK_ERROR_MSG_RE.test(message);
}

function isDeletedOrInvalidAuthError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const record = error as { status?: unknown; message?: unknown };
  const status = typeof record.status === 'number' ? record.status : null;
  if (status === 401 || status === 403 || status === 404) return true;
  const message = typeof record.message === 'string' ? record.message : '';
  return DELETED_USER_MSG_RE.test(message);
}

const PROFILE_COLUMNS =
  'id, email, full_name, username, avatar_url, batch_code, domain, bio, skills, city, portfolio_url, github_url, linkedin_url, leetcode_url, role, is_banned, total_xp, current_streak, last_active_date, onboarding_completed, created_at, updated_at';

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizeSkills(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function metadataName(authUser: SupabaseUser): string {
  const metadata = (authUser.user_metadata ?? {}) as Record<string, unknown>;
  const raw =
    typeof metadata.full_name === 'string'
      ? metadata.full_name
      : typeof metadata.name === 'string'
        ? metadata.name
        : '';
  return raw.replace(/\s+/g, ' ').trim();
}

function metadataAvatar(authUser: SupabaseUser): string | null {
  const metadata = (authUser.user_metadata ?? {}) as Record<string, unknown>;
  const raw =
    typeof metadata.avatar_url === 'string'
      ? metadata.avatar_url
      : typeof metadata.picture === 'string'
        ? metadata.picture
        : '';
  const trimmed = raw.trim();
  return trimmed || null;
}

function detectSignInProvider(authUser: SupabaseUser): SignInProvider {
  const appMetadata = (authUser.app_metadata ?? {}) as Record<string, unknown>;
  const rawProvider =
    typeof appMetadata.provider === 'string'
      ? appMetadata.provider.toLowerCase()
      : '';
  if (rawProvider === 'google' || rawProvider === 'github') return rawProvider;
  if (rawProvider === 'email') return 'email';

  const identities = Array.isArray(authUser.identities)
    ? authUser.identities
    : [];
  for (const identity of identities) {
    const provider = (identity as { provider?: unknown }).provider;
    if (provider === 'google' || provider === 'github') return provider;
    if (provider === 'email') return 'email';
  }
  return null;
}

function detectSignupMethod(authUser: SupabaseUser): SignupMethod {
  const metadata = (authUser.user_metadata ?? {}) as Record<string, unknown>;
  const rawMethod =
    typeof metadata.signup_method === 'string'
      ? metadata.signup_method.toLowerCase()
      : '';
  if (rawMethod === 'password' || rawMethod === 'otp') return rawMethod;
  const email = typeof authUser.email === 'string' ? authUser.email : '';
  return email ? readAuthMethod(email) : null;
}

function fallbackProfile(authUser: SupabaseUser): UserProfile {
  const email = typeof authUser.email === 'string' ? authUser.email.trim() : '';
  const now = new Date().toISOString();
  const fullName =
    metadataName(authUser) ||
    (email ? email.split('@')[0] : '') ||
    'DevPulse Member';

  return {
    id: authUser.id,
    email,
    full_name: fullName,
    username: null,
    avatar_url: metadataAvatar(authUser),
    batch_code: null,
    domain: null,
    bio: '',
    skills: [],
    city: null,
    portfolio_url: '',
    github_url: '',
    linkedin_url: '',
    leetcode_url: '',
    role: 'student',
    is_banned: false,
    total_xp: 0,
    current_streak: 0,
    last_active_date: null,
    onboarding_completed: null,
    created_at: now,
    updated_at: now,
  };
}

function mapProfileRow(
  row: Record<string, unknown>,
  authUser: SupabaseUser,
): UserProfile {
  const base = fallbackProfile(authUser);
  const rawRole = asString(row.role, 'student').trim();
  const role: ProfileRole = VALID_ROLES.includes(rawRole as ProfileRole)
    ? (rawRole as ProfileRole)
    : 'student';
  const rowEmail = asString(row.email).trim();
  const username = asString(row.username).trim().replace(/^@+/, '').toLowerCase();

  return {
    id: authUser.id,
    email: rowEmail || base.email,
    full_name: asString(row.full_name).trim() || base.full_name,
    username: username || null,
    avatar_url: asNullableString(row.avatar_url) ?? base.avatar_url,
    batch_code: asNullableString(row.batch_code),
    domain: asNullableString(row.domain),
    bio: asString(row.bio),
    skills: normalizeSkills(row.skills),
    city: asNullableString(row.city),
    portfolio_url: asString(row.portfolio_url),
    github_url: asString(row.github_url),
    linkedin_url: asString(row.linkedin_url),
    leetcode_url: asString(row.leetcode_url),
    role,
    is_banned: row.is_banned === true,
    total_xp: asNumber(row.total_xp),
    current_streak: asNumber(row.current_streak),
    last_active_date: asNullableString(row.last_active_date),
    onboarding_completed:
      typeof row.onboarding_completed === 'boolean'
        ? row.onboarding_completed
        : null,
    created_at: asString(row.created_at, base.created_at),
    updated_at: asString(row.updated_at, base.updated_at),
  };
}

function toAuthUser(authUser: SupabaseUser, profile: UserProfile): AuthUser {
  return {
    id: authUser.id,
    email: profile.email || authUser.email || '',
    fullName: profile.full_name,
    role: profile.role,
  };
}

/**
 * Authentication provider backed by Supabase Auth.
 *
 * Tracks the live Supabase session (`onAuthStateChange`) and loads the
 * signed-in user's row from `public.profiles` so every feature reads the real
 * account identity instead of any local/device placeholder.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [signInProvider, setSignInProvider] = useState<SignInProvider>(null);
  const [signupMethod, setSignupMethod] = useState<SignupMethod>(null);
  const [callbackError, setCallbackError] = useState<string | null>(null);

  const rawUserRef = useRef<SupabaseUser | null>(null);
  const userIdRef = useRef<string | null>(null);
  const profileRequestRef = useRef(0);
  const mountedRef = useRef(true);
  const forcingSignOutRef = useRef(false);

  const applySignedInUser = useCallback(
    (authUser: SupabaseUser) => {
      promoteOAuthChristmasIntroIfPending();
      rawUserRef.current = authUser;
      const nextId = authUser.id;
      const prevId = userIdRef.current;
      const fallback = fallbackProfile(authUser);
      setSignInProvider(detectSignInProvider(authUser));
      setSignupMethod(detectSignupMethod(authUser));

      if (prevId !== nextId) {
        queryClient.clear();
        userIdRef.current = nextId;
        setProfileReady(false);
        setProfileLoading(true);
        setProfile(fallback);
      } else {
        setProfile((prev) => prev ?? fallback);
      }

      setUser((prev) => {
        if (prev && prev.id === nextId) {
          return {
            ...prev,
            email: authUser.email ?? prev.email,
          };
        }
        return {
          id: nextId,
          email: authUser.email ?? '',
          fullName: fallback.full_name,
          role: fallback.role,
        };
      });
    },
    [queryClient],
  );

  const clearAuthState = useCallback(() => {
    rawUserRef.current = null;
    profileRequestRef.current += 1;
    if (userIdRef.current !== null) {
      userIdRef.current = null;
      queryClient.clear();
    }
    setUser(null);
    setProfile(null);
    setProfileLoading(false);
    setProfileReady(false);
    setSignInProvider(null);
    setSignupMethod(null);
  }, [queryClient]);

  const forceLocalSignOutAndRedirect = useCallback(async () => {
    if (forcingSignOutRef.current) return;
    forcingSignOutRef.current = true;
    const client = getSupabaseClient();
    try {
      if (client) {
        await client.auth.signOut({ scope: 'local' });
      }
    } catch {
      // Ignore network/storage errors while forcing local sign-out.
    } finally {
      clearChristmasIntroSession();
      clearAuthState();
      if (
        typeof window !== 'undefined' &&
        window.location.pathname !== '/login'
      ) {
        window.location.replace('/login');
      }
    }
  }, [clearAuthState]);

  const verifyAccountStillExists = useCallback(async (): Promise<boolean> => {
    const client = getSupabaseClient();
    if (!client) return false;
    try {
      const { data, error } = await client.auth.getUser();
      if (error) {
        if (isTransientNetworkError(error)) return true;
        if (isDeletedOrInvalidAuthError(error) || !data?.user) {
          await forceLocalSignOutAndRedirect();
          return false;
        }
      }
      if (!data?.user) {
        await forceLocalSignOutAndRedirect();
        return false;
      }
      return true;
    } catch (err) {
      if (isTransientNetworkError(err)) return true;
      return true;
    }
  }, [forceLocalSignOutAndRedirect]);

  const loadProfileForUser = useCallback(
    async (authUser: SupabaseUser, showLoading = true): Promise<UserProfile> => {
      const requestId = ++profileRequestRef.current;
      if (showLoading) setProfileLoading(true);

      let nextProfile = fallbackProfile(authUser);
      const client = getSupabaseClient();

      if (client) {
        try {
          const { data, error } = await client
            .from('profiles')
            .select(PROFILE_COLUMNS)
            .eq('id', authUser.id)
            .maybeSingle();

          if (!error && data) {
            nextProfile = mapProfileRow(
              data as Record<string, unknown>,
              authUser,
            );
          }
        } catch {
          // Keep the metadata-derived fallback profile if the read fails.
        }
      }

      if (
        mountedRef.current &&
        requestId === profileRequestRef.current &&
        rawUserRef.current?.id === authUser.id
      ) {
        setProfile(nextProfile);
        setUser(toAuthUser(authUser, nextProfile));
        setProfileReady(true);
        if (showLoading) setProfileLoading(false);
      }

      return nextProfile;
    },
    [],
  );

  useEffect(() => {
    mountedRef.current = true;
    const client = getSupabaseClient();

    if (!client) {
      setLoading(false);
      return () => {
        mountedRef.current = false;
      };
    }

    let active = true;

    const init = async () => {
      try {
        const { data, error } = await client.auth.getSession();
        if (!active) return;
        if (!error && data.session?.user) {
          forcingSignOutRef.current = false;
          applySignedInUser(data.session.user);
          const stillExists = await verifyAccountStillExists();
          if (!active || !stillExists) return;
          await loadProfileForUser(data.session.user, true);
        } else {
          clearAuthState();
        }
      } catch {
        if (active) clearAuthState();
      } finally {
        if (active) setLoading(false);
      }
    };

    void init();

    const { data: listener } = client.auth.onAuthStateChange(
      (_event, session: Session | null) => {
        if (!active) return;

        if (!session?.user) {
          clearAuthState();
          setLoading(false);
          return;
        }

        const authUser = session.user;
        forcingSignOutRef.current = false;
        applySignedInUser(authUser);
        setLoading(false);

        // Defer Supabase reads out of the auth callback to avoid re-entrancy.
        globalThis.setTimeout(() => {
          if (!active) return;
          void loadProfileForUser(authUser, true);
        }, 0);
      },
    );

    return () => {
      active = false;
      mountedRef.current = false;
      profileRequestRef.current += 1;
      listener.subscription.unsubscribe();
    };
  }, [
    applySignedInUser,
    clearAuthState,
    loadProfileForUser,
    verifyAccountStillExists,
  ]);

  // Verify account existence on focus, visibility restore, 30s interval,
  // and Realtime profile DELETE while signed in.
  useEffect(() => {
    const activeUserId = user?.id ?? null;
    if (!activeUserId) return undefined;

    const client = getSupabaseClient();
    const runCheck = () => {
      void verifyAccountStillExists();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        runCheck();
      }
    };

    window.addEventListener('focus', runCheck);
    document.addEventListener('visibilitychange', handleVisibility);
    const intervalId = window.setInterval(runCheck, 30_000);

    const channel = client
      ? client
          .channel(`dp-profile-delete-${activeUserId}`)
          .on(
            'postgres_changes',
            {
              event: 'DELETE',
              schema: 'public',
              table: 'profiles',
              filter: `id=eq.${activeUserId}`,
            },
            () => {
              void forceLocalSignOutAndRedirect();
            },
          )
          .subscribe()
      : null;

    return () => {
      window.removeEventListener('focus', runCheck);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
      if (client && channel) {
        void client.removeChannel(channel);
      }
    };
  }, [forceLocalSignOutAndRedirect, user?.id, verifyAccountStillExists]);

  const refreshProfile = useCallback(async (): Promise<UserProfile | null> => {
    const authUser = rawUserRef.current;
    if (!authUser) {
      setProfile(null);
      return null;
    }
    return loadProfileForUser(authUser, true);
  }, [loadProfileForUser]);

  const signInWithOAuth = useCallback(async (provider: OAuthProvider) => {
    const client = getSupabaseClient();
    if (!client) {
      throw new Error('Cloud services are not configured yet. Please try again later.');
    }
    armChristmasIntroForOAuth();
    const { error } = await client.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) {
      clearChristmasIntroSession();
      throw error;
    }
  }, []);

  const signOut = useCallback(
    async (scope: 'local' | 'global' = 'local') => {
      const client = getSupabaseClient();
      try {
        if (client) {
          await client.auth.signOut({ scope });
        }
      } catch {
        // Clear the local auth state even if the network sign-out fails.
      } finally {
        clearChristmasIntroSession();
        clearAuthState();
      }
    },
    [clearAuthState],
  );

  const clearCallbackError = useCallback(() => {
    setCallbackError(null);
  }, []);

  const reportCallbackError = useCallback((message: string) => {
    setCallbackError(message);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      loading,
      profileLoading,
      profileReady,
      signInProvider,
      signupMethod,
      callbackError,
      clearCallbackError,
      reportCallbackError,
      signInWithOAuth,
      signOut,
      forceLocalSignOutAndRedirect,
      verifyAccountStillExists,
      refreshProfile,
    }),
    [
      user,
      profile,
      loading,
      profileLoading,
      profileReady,
      signInProvider,
      signupMethod,
      callbackError,
      clearCallbackError,
      reportCallbackError,
      signInWithOAuth,
      signOut,
      forceLocalSignOutAndRedirect,
      verifyAccountStillExists,
      refreshProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
