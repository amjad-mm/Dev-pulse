import logoUrl from '@/assets/logo.svg';
import { env } from '@/utils/env';
import { LoginCompanionBot } from './LoginCompanionBot';

export function AuthHeroPanel() {
  return (
    <aside className="auth-hero relative hidden h-screen overflow-hidden text-white lg:sticky lg:top-0 lg:flex lg:flex-col px-10 py-9 xl:px-14">
      {/* Brand */}
      <div className="relative z-10 flex items-center gap-3">
        <img src={logoUrl} alt="" className="h-9 w-9 rounded-xl" />
        <p className="font-display text-lg font-bold leading-tight tracking-tight">
          {env.appName}
        </p>
      </div>

      {/* Option 3B companion bot — white + cyan glow, cursor-tracking 3D tilt */}
      <div className="relative z-10 flex flex-1 items-center justify-center py-6">
        <LoginCompanionBot size={260} />
      </div>
    </aside>
  );
}
