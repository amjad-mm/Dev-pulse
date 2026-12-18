import { AuthCompanionHero } from './AuthCompanionHero';
import { Logo } from '@/shared/components/Logo';

export function AuthHeroPanel() {
  return (
    <aside className="auth-hero relative hidden h-screen overflow-hidden text-white lg:sticky lg:top-0 lg:flex lg:flex-col px-10 py-9 xl:px-14">
      {/* Cursor-following ambient light (positioned by AuthCompanionHero) */}
      <span className="auth-hero-spotlight" aria-hidden="true" />

      {/* Brand */}
      <div className="relative z-10 flex shrink-0 items-center gap-3">
        <Logo height={32} surface="dark" />
      </div>

      {/* DevPulse robot — mouse-tracking companion */}
      <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center py-4">
        <AuthCompanionHero variant="hero" />
      </div>
    </aside>
  );
}
