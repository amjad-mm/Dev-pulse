import { Outlet } from 'react-router-dom';
import { AuthHeroPanel } from '@/features/auth/components/AuthHeroPanel';
import logoUrl from '@/assets/logo.svg';
import { env } from '@/utils/env';

export function AuthLayout() {
  return (
    <div className="min-h-screen bg-workspace text-primary-text lg:grid lg:grid-cols-[1.05fr_1fr]">
      <AuthHeroPanel />
      <div className="flex min-h-screen flex-col justify-center px-4 py-8 sm:px-8 lg:px-12">
        <div className="mx-auto mb-6 flex items-center gap-3 lg:hidden">
          <img src={logoUrl} alt={env.appName} className="h-9 w-9" />
          <div>
            <h1 className="font-display text-lg font-bold tracking-tight text-primary-text">
              {env.appName}
            </h1>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-secondary-text">
              Bridgeon Skillversity
            </p>
          </div>
        </div>
        <div className="mx-auto w-full max-w-md">
          <Outlet />
        </div>
        <p className="mx-auto mt-6 max-w-md text-center font-label-sm text-secondary-text">
          Secure sign-in for your developer workspace
        </p>
      </div>
    </div>
  );
}
