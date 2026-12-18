import { Outlet } from 'react-router-dom';
import { AuthHeroPanel } from '@/features/auth/components/AuthHeroPanel';
import { env } from '@/utils/env';

export function AuthLayout() {
  return (
    <div className="min-h-screen bg-workspace text-primary-text lg:grid lg:grid-cols-[1.05fr_1fr]">
      <AuthHeroPanel />
      <div className="flex min-h-screen min-w-0 flex-col px-4 py-6 sm:px-8 lg:justify-center lg:px-12 lg:py-8">
        <div className="mx-auto mb-5 flex shrink-0 items-center gap-3 lg:hidden">
          <img
            src="/logo.svg"
            alt=""
            className="h-9 w-9 rounded-xl shadow-[0_4px_12px_-4px_rgba(25,26,29,0.45)]"
          />
          <h1 className="font-display text-lg font-bold tracking-tight text-primary-text">
            {env.appName}
          </h1>
        </div>
        <div className="mx-auto my-auto w-full max-w-md">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
