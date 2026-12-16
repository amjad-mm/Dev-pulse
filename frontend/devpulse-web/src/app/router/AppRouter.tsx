import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/app/layouts/AppLayout';
import { AuthLayout } from '@/app/layouts/AuthLayout';
import { ArenaPage } from '@/features/arena';
import {
  AuthCallbackPage,
  LoginPage,
  RequireAuth,
  ResetPasswordPage,
  SignupPage,
} from '@/features/auth';
import { CareerHubPage } from '@/features/career-hub';
import { CommunityPage } from '@/features/community';
import { DashboardPage } from '@/features/dashboard';
import { HelpSupportPage } from '@/features/help-support';
import { LearningHubPage } from '@/features/learning-hub';
import { NotificationsPage } from '@/features/notifications';
import { ProfilePage } from '@/features/profile';
import { SettingsPage } from '@/features/settings';
import { ProjectWorkspacePage } from '@/features/workspace';

export function AppRouter() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
      </Route>

      <Route element={<RequireAuth />}>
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

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
