import { Outlet } from 'react-router-dom';
import { AuthHeroPanel } from '@/features/auth/components/AuthHeroPanel';
import { Logo } from '@/shared/components/Logo';

export function AuthLayout() {
  return (
    <div className="min-h-screen bg-workspace text-primary-text lg:grid lg:grid-cols-[1.05fr_1fr]">
      <AuthHeroPanel />
      <div className="flex min-h-screen min-w-0 flex-col px-4 py-6 sm:px-8 lg:justify-center lg:px-12 lg:py-8">
        <div className="mx-auto mb-5 flex shrink-0 items-center gap-3 lg:hidden">
          <Logo height={34} />
        </div>
        <div className="mx-auto my-auto w-full max-w-md">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
