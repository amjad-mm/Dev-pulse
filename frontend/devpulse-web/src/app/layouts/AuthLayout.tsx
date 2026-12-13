import { Outlet } from 'react-router-dom';
import logoUrl from '@/assets/logo.svg';
import { env } from '@/utils/env';

export function AuthLayout() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-4 text-slate-100">
      <div className="mb-6 flex items-center gap-3">
        <img src={logoUrl} alt={env.appName} className="h-9 w-9" />
        <div>
          <h1 className="text-xl font-bold tracking-tight">{env.appName}</h1>
          <p className="text-xs text-slate-400">Bridgeon Skillversity</p>
        </div>
      </div>
      <div className="w-full max-w-md">
        <Outlet />
      </div>
    </div>
  );
}
