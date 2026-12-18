import { AuthCompanionHero } from './AuthCompanionHero';
import { env } from '@/utils/env';

export function AuthHeroPanel() {
  return (
    <aside className="auth-hero relative hidden h-screen overflow-hidden text-white lg:sticky lg:top-0 lg:flex lg:flex-col px-10 py-9 xl:px-14">
      {/* Brand */}
      <div className="relative z-10 flex shrink-0 items-center gap-3">
        <img
          src="/logo.svg"
          alt=""
          className="h-9 w-9 rounded-xl shadow-[0_6px_18px_-6px_rgba(0,0,0,0.65)] ring-1 ring-white/15"
        />
        <p className="font-display text-lg font-bold leading-tight tracking-tight">
          {env.appName}
        </p>
      </div>

      {/* Lv.1 Circuit Sprout Cube — mouse-tracking sculpted companion */}
      <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center py-4">
        <AuthCompanionHero variant="hero" />
      </div>
    </aside>
  );
}
