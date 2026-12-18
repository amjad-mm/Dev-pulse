import { Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppLayout } from '@/app/layouts/AppLayout';
import { AuthLayout } from '@/app/layouts/AuthLayout';
import { ArenaPage } from '@/features/arena';
import {
  AuthCallbackPage,
  CopyOtpPage,
  hasCompletedOnboarding,
  LoginPage,
  OnboardingGate,
  RequireAuth,
  ResetPasswordPage,
  SignupPage,
  useAuth,
} from '@/features/auth';
import { CareerHubPage } from '@/features/career-hub';
import { CommunityPage } from '@/features/community';
import { DashboardPage } from '@/features/dashboard';
import { HelpSupportPage } from '@/features/help-support';
import { LearningHubPage } from '@/features/learning-hub';
import { NotificationsPage } from '@/features/notifications';
import { ProfilePage, PublicProfilePage } from '@/features/profile';
import { SettingsPage } from '@/features/settings';
import type { SettingsLocationState } from '@/features/settings/types';
import { SearchResultsPage } from '@/features/user-search';
import { ProjectWorkspacePage } from '@/features/workspace';
import { PageSkeleton } from '@/shared/ui/LoadingState';

export function AppRouter() {
  const location = useLocation();
  const state = (location.state ?? null) as SettingsLocationState | null;
  const backgroundLocation = state?.backgroundLocation;
  const { profile, profileReady } = useAuth();
  const canShowFloatingSettings =
    Boolean(backgroundLocation) &&
    profileReady &&
    hasCompletedOnboarding(profile);

  return (
    <>
      {/* The app itself. While Settings is open, this keeps rendering the page
          the modal was opened from instead of the /settings route. */}
      <Suspense fallback={<PageSkeleton className="px-5 py-6" />}>
        <Routes location={backgroundLocation ?? location}>
        <Route path="/copy-otp" element={<CopyOtpPage />} />

        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
        </Route>

        <Route element={<RequireAuth />}>
          <Route element={<OnboardingGate />}>
            <Route element={<AppLayout />}>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/learning-hub" element={<LearningHubPage />} />
              <Route path="/arena" element={<ArenaPage />} />
              <Route path="/community" element={<CommunityPage />} />
              <Route
                path="/projects/:projectId/workspace"
                element={<ProjectWorkspacePage />}
              />
              <Route path="/career-hub" element={<CareerHubPage />} />
              <Route path="/help-support" element={<HelpSupportPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/profile/:userId" element={<PublicProfilePage />} />
              <Route path="/search" element={<SearchResultsPage />} />
              <Route
                path="/settings"
                element={<Navigate to="/settings/appearance" replace />}
              />
              <Route
                path="/settings/profile"
                element={<Navigate to="/profile" replace />}
              />
              <Route
                path="/settings/career"
                element={<Navigate to="/profile?tab=career" replace />}
              />
              <Route path="/settings/:section" element={<SettingsPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>

      {/* Floating Settings modal rendered above the preserved background.
          Never render it while the mandatory onboarding gate is active. */}
      {canShowFloatingSettings && (
        <Suspense fallback={<PageSkeleton label="Loading settings" />}>
          <Routes>
          <Route
            path="/settings"
            element={
              <Navigate
                to="/settings/appearance"
                replace
                state={location.state ?? undefined}
              />
            }
          />
          <Route
            path="/settings/profile"
            element={<Navigate to="/profile" replace />}
          />
          <Route
            path="/settings/career"
            element={<Navigate to="/profile?tab=career" replace />}
          />
          <Route path="/settings/:section" element={<SettingsPage />} />
          </Routes>
        </Suspense>
      )}
    </>
  );
}
