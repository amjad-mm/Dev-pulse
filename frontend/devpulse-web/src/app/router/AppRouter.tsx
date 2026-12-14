import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/app/layouts/AppLayout';
import { AuthLayout } from '@/app/layouts/AuthLayout';
import { AdminPage } from '@/features/admin';
import { ArenaPage } from '@/features/arena';
import { LoginPage } from '@/features/auth';
import { CareerHubPage } from '@/features/career-hub';
import { CommunityPage } from '@/features/community';
import { DashboardPage } from '@/features/dashboard';
import { LearningHubPage } from '@/features/learning-hub';
import { NotificationsPage } from '@/features/notifications';
import { ProfilePage } from '@/features/profile';

export function AppRouter() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>

      <Route element={<AppLayout />}>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/learning-hub" element={<LearningHubPage />} />
        <Route path="/arena" element={<ArenaPage />} />
        <Route path="/community" element={<CommunityPage />} />
        <Route path="/career-hub" element={<CareerHubPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/admin" element={<AdminPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
