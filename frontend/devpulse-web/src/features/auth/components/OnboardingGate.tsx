import { useCallback, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { ProfileSetupOnboarding } from '@/features/onboarding';
import { useAuth } from '../context/AuthContext';
import type { UserProfile } from '../types';

/**
 * Guard predicate for the mandatory post-auth onboarding gate.
 *
 * - `onboarding_completed === true` always proceeds.
 * - `onboarding_completed === false` always gates.
 * - A missing flag only proceeds for legacy rows that already have both a
 *   `full_name` and a `username`; otherwise the gate is shown.
 */
export function hasCompletedOnboarding(profile: UserProfile | null): boolean {
  if (!profile) return false;
  if (profile.onboarding_completed === true) return true;
  if (profile.onboarding_completed === false) return false;
  return Boolean(profile.full_name.trim() && profile.username?.trim());
}

/**
 * Layout-route gate for every authenticated page.
 *
 * While the live profile is hydrating it shows a neutral full-screen loader so
 * the onboarding gate never flashes for returning accounts. Gated users only
 * see the mandatory setup flow (no shell, no close/escape); once Step 1 and
 * Step 2 (finish or skip) complete, they land on `/dashboard`.
 */
export function OnboardingGate() {
  const { user, profile, profileReady } = useAuth();
  const navigate = useNavigate();
  const [completedUserId, setCompletedUserId] = useState<string | null>(null);

  const handleFinished = useCallback(() => {
    if (user) setCompletedUserId(user.id);
    navigate('/dashboard', { replace: true });
  }, [navigate, user]);

  // RequireAuth above us handles the signed-out redirect.
  if (!user) return null;

  if (!profileReady) {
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

  const releasedLocally = completedUserId === user.id;
  if (!releasedLocally && !hasCompletedOnboarding(profile)) {
    return <ProfileSetupOnboarding onFinished={handleFinished} />;
  }

  return <Outlet />;
}
