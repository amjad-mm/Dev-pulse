import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-workspace text-primary-text">
        <span
          className="h-8 w-8 animate-spin rounded-full border-[3px] border-primary-text/15 border-t-primary-text"
          aria-hidden="true"
        />
        <p className="font-body-sm text-secondary-text">Restoring your session…</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
