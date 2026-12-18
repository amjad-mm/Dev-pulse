import { useCallback, useEffect, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { ProfileSetupOnboarding } from '@/features/onboarding';
import { useAuth } from '../context/AuthContext';
import type { UserProfile } from '../types';

/**
 * Guard predicate for the mandatory post-auth onboarding gate.
 *
 * The gate is strictly driven by `profiles.onboarding_completed === true`.
 * Every other state (missing row, null flag, false flag, legacy profile with a
 * name and username only) resolves to "not completed" so that Google, GitHub,
 * Email+Password and Email OTP members all finish Profile Setup Step 1.
 */
export function hasCompletedOnboarding(profile: UserProfile | null): boolean {
  return Boolean(profile && profile.onboarding_completed === true);
}

/**
 * Layout-route gate for every authenticated page.
 *
 * While the live profile is hydrating it shows a neutral full-screen loader so
 * the onboarding gate never flashes for returning accounts. Gated users only
 * see the mandatory setup flow (no shell, no close/escape); once Step 1 and
 * Step 2 (finish or skip) complete, they land on `/dashboard`.
 *
 * The gate latches once a user is admitted to onboarding and only releases via
 * `onFinished`, so background profile refreshes (e.g. after the auth password
 * update on Step 1) cannot eject the member while they are on Step 2.
 */
export function OnboardingGate() {
  const { user, profile, profileReady, verifyAccountStillExists } = useAuth();
  const navigate = useNavigate();
  const [completedUserId, setCompletedUserId] = useState<string | null>(null);
  const [gatedUserId, setGatedUserId] = useState<string | null>(null);
  const [verifiedUserId, setVerifiedUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !profileReady) return;
    if (!hasCompletedOnboarding(profile)) {
      setGatedUserId(user.id);
    }
  }, [user, profileReady, profile]);

  const needsOnboarding =
    Boolean(user) &&
    profileReady &&
    completedUserId !== user?.id &&
    (gatedUserId === user?.id || !hasCompletedOnboarding(profile));

  useEffect(() => {
    if (!user || !needsOnboarding || verifiedUserId === user.id) return;
    let active = true;
    void verifyAccountStillExists().then((exists) => {
      if (active && exists) {
        setVerifiedUserId(user.id);
      }
    });
    return () => {
      active = false;
    };
  }, [needsOnboarding, user, verifiedUserId, verifyAccountStillExists]);

  const handleFinished = useCallback(() => {
    if (user) setCompletedUserId(user.id);
    navigate('/dashboard', { replace: true });
  }, [navigate, user]);

  // RequireAuth above us handles the signed-out redirect.
  if (!user) return null;

  if (!profileReady || (needsOnboarding && verifiedUserId !== user.id)) {
    return (
      <div
        data-onboarding-hydrating
        className="flex min-h-screen flex-col items-center justify-center gap-3 bg-workspace text-primary-text"
      >
        <span
          className="h-8 w-8 animate-spin rounded-full border-[3px] border-primary-text/15 border-t-primary-text"
          aria-hidden="true"
        />
        <p className="font-body-sm text-secondary-text">
          Preparing your workspace…
        </p>
      </div>
    );
  }

  if (needsOnboarding) {
    return <ProfileSetupOnboarding onFinished={handleFinished} />;
  }

  return <Outlet />;
}
