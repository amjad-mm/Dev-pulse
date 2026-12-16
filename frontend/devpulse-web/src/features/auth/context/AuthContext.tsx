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
import {
  localRefreshProfile,
  localSignIn,
  requestLocalOtp,
  restoreLocalSession,
  localSignInWithOAuth,
  localSignOut,
  localSignUp,
  type LocalAuthUser,
  type LocalOAuthProvider,
  type OtpPurpose,
  type OtpRequestResult,
} from '../lib/local-auth';
import type { SignUpCredentials, UserProfile } from '../types';

export type OAuthProvider = LocalOAuthProvider;

export interface AuthContextValue {
  user: LocalAuthUser | null;
  profile: UserProfile | null;
  loading: boolean;
  profileLoading: boolean;
  callbackError: string | null;
  clearCallbackError: () => void;
  requestOtp: (email: string, purpose: OtpPurpose) => Promise<OtpRequestResult>;
  signIn: (email: string, password: string, otp: string) => Promise<void>;
  signUp: (
    credentials: SignUpCredentials,
    otp: string,
  ) => Promise<{ needsEmailConfirmation: boolean }>;
  signInWithOAuth: (provider: OAuthProvider) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<UserProfile | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Authentication provider.
 *
 * Temporarily uses the local db.json authentication backend (see
 * src/features/auth/lib/local-auth.ts and db.json) instead of Supabase Auth.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<LocalAuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [callbackError] = useState<string | null>(null);

  const userRef = useRef<LocalAuthUser | null>(null);
  const userIdRef = useRef<string | null>(null);
  const profileRequestRef = useRef(0);

  const applyUser = useCallback(
    (nextUser: LocalAuthUser | null) => {
      const prevId = userIdRef.current;
      const nextId = nextUser?.id ?? null;
      if (prevId !== nextId) {
        queryClient.clear();
        userIdRef.current = nextId;
        setProfile(null);
      }
      userRef.current = nextUser;
      setUser(nextUser);
    },
    [queryClient],
  );

  // Restore the saved local session once on startup.
  useEffect(() => {
    const restored = restoreLocalSession();
    if (restored) {
      userIdRef.current = restored.user.id;
      userRef.current = restored.user;
      setUser(restored.user);
      setProfile(restored.profile);
    }
    setLoading(false);
  }, []);

  const refreshProfile = useCallback(async (): Promise<UserProfile | null> => {
    const currentUser = userRef.current;
    if (!currentUser) {
      setProfile(null);
      return null;
    }
    const requestId = ++profileRequestRef.current;
    setProfileLoading(true);
    try {
      const nextProfile = await localRefreshProfile(currentUser.id);
      if (requestId === profileRequestRef.current) {
        setProfile(nextProfile);
      }
      return nextProfile;
    } catch {
      if (requestId === profileRequestRef.current) {
        setProfile(null);
      }
      return null;
    } finally {
      if (requestId === profileRequestRef.current) {
        setProfileLoading(false);
      }
    }
  }, []);

  const requestOtp = useCallback(
    (email: string, purpose: OtpPurpose) => requestLocalOtp(email, purpose),
    [],
  );

  const signIn = useCallback(
    async (email: string, password: string, otp: string) => {
      const result = await localSignIn(email, password, otp);
      applyUser(result.user);
      setProfile(result.profile);
    },
    [applyUser],
  );

  const signUp = useCallback(
    async (
      credentials: SignUpCredentials,
      otp: string,
    ): Promise<{ needsEmailConfirmation: boolean }> => {
      const result = await localSignUp(credentials, otp);
      applyUser(result.user);
      setProfile(result.profile);
      return { needsEmailConfirmation: false };
    },
    [applyUser],
  );

  const signInWithOAuth = useCallback(
    async (provider: OAuthProvider) => {
      await localSignInWithOAuth(provider);
    },
    [],
  );

  const signOut = useCallback(async () => {
    localSignOut();
    profileRequestRef.current += 1;
    applyUser(null);
    setProfile(null);
    setProfileLoading(false);
    queryClient.clear();
  }, [applyUser, queryClient]);

  const clearCallbackError = useCallback(() => undefined, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      loading,
      profileLoading,
      callbackError,
      clearCallbackError,
      requestOtp,
      signIn,
      signUp,
      signInWithOAuth,
      signOut,
      refreshProfile,
    }),
    [
      user,
      profile,
      loading,
      profileLoading,
      callbackError,
      clearCallbackError,
      requestOtp,
      signIn,
      signUp,
      signInWithOAuth,
      signOut,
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
