import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { SmartImage } from '@/shared/components/SmartImage';
import { cn } from '@/utils/cn';
import { env } from '@/utils/env';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: 'grid_view' },
  { to: '/learning-hub', label: 'Learning Hub', icon: 'school' },
  { to: '/arena', label: 'Arena', icon: 'code' },
  { to: '/community', label: 'Community', icon: 'groups' },
  { to: '/career-hub', label: 'Career Hub', icon: 'work' },
  { to: '/profile', label: 'My Profile', icon: 'person' },
] as const;

export function AppLayout() {
  const navigate = useNavigate();
  const { state, pushToast } = useDevPulse();
  const [searchQuery, setSearchQuery] = useState('');

  return (
    <div className="flex h-screen overflow-hidden bg-workspace text-primary-text">
      {/* Left Black Sidebar */}
      <aside className="hidden h-screen w-[228px] shrink-0 flex-col justify-between overflow-hidden bg-[#090A0D] px-3.5 py-3 text-white md:flex">
        <div>
          {/* Brand */}
          <div className="mb-3.5 flex items-center gap-2.5 px-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#090A0D]">
              <span className="material-symbols-outlined text-[18px]">terminal</span>
            </div>
            <span className="text-[15px] font-bold tracking-tight text-white">
              {env.appName}
            </span>
          </div>

          {/* Primary Navigation */}
          <nav className="space-y-0.5">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] transition-colors',
                    isActive
                      ? 'bg-white font-semibold text-[#111216] shadow-xs'
                      : 'font-medium text-[#A1A5B2] hover:bg-white/10 hover:text-white',
                  )
                }
              >
                <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        {/* Bottom Streak Card + Utility Links + Profile */}
        <div className="space-y-2">
          <div className="rounded-2xl bg-yellow p-3 text-[#18191D]">
            <div className="mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-lg bg-white/80">
              <span className="material-symbols-outlined text-[15px] text-[#B45309]">
                workspace_premium
              </span>
            </div>
            <p className="text-center text-[12.5px] font-bold leading-tight">
              {state.profile.streakDays}-Day Streak
            </p>
            <p className="mt-0.5 text-center text-[11px] text-[#5F5528]">
              Rank #{state.profile.rank} • {state.profile.xp.toLocaleString()} XP
            </p>
            <div className="mt-1.5 flex justify-center">
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#18191D]">
                <span className="material-symbols-outlined text-[12px] text-[#EA580C]">
                  local_fire_department
                </span>
                Top 5% Cohort
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/arena')}
              className="mt-2 h-7 w-full rounded-full bg-[#111216] text-[11.5px] font-semibold text-white transition-opacity hover:opacity-90"
            >
              Enter Arena
            </button>
          </div>

          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => pushToast('Help & Support center coming soon')}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-1.5 text-[12.5px] font-medium text-[#A1A5B2] transition-colors hover:bg-white/10 hover:text-white"
            >
              <span className="material-symbols-outlined text-[17px]">help</span>
              <span>Help &amp; Support</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-1.5 text-[12.5px] font-medium text-[#A1A5B2] transition-colors hover:bg-white/10 hover:text-white"
            >
              <span className="material-symbols-outlined text-[17px]">settings</span>
              <span>Settings</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => navigate('/profile')}
            className="flex w-full items-center gap-2.5 rounded-xl border-t border-white/10 px-2 pt-2.5 text-left transition-opacity hover:opacity-90"
          >
            <SmartImage
              src={state.profile.avatar}
              alt={state.profile.name}
              className="h-8 w-8 rounded-full object-cover"
            />
            <div className="min-w-0">
              <p className="truncate text-[12.5px] font-semibold text-white">
                {state.profile.name}
              </p>
              <p className="truncate text-[11px] text-[#8E93A2]">Bridgeon Intern</p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top White Header */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-light-surface px-5">
          <div className="flex items-center gap-2.5">
            <div className="relative flex items-center">
              <span className="material-symbols-outlined pointer-events-none absolute left-3 text-[17px] text-secondary-text">
                search
              </span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchQuery.trim()) {
                    pushToast(`Searching DevPulse for "${searchQuery.trim()}"`);
                  }
                }}
                placeholder="Search questions, challenges, jobs..."
                className="h-9 w-64 rounded-full border border-border bg-light-surface-subtle pl-9 pr-4 text-[12.5px] text-primary-text placeholder:text-secondary-text focus:border-primary-text focus:outline-none sm:w-80"
              />
            </div>

            <button
              type="button"
              onClick={() => navigate('/career-hub')}
              className="hidden h-9 items-center gap-1.5 rounded-full border border-border bg-light-surface px-3.5 text-[12.5px] font-medium text-primary-text transition-colors hover:bg-light-surface-subtle sm:inline-flex"
            >
              <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
              <span>AI Assistant</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => pushToast('Light workspace theme active')}
              aria-label="Theme"
              className="flex h-9 w-9 items-center justify-center rounded-full text-primary-text transition-colors hover:bg-light-surface-subtle"
            >
              <span className="material-symbols-outlined text-[19px]">light_mode</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/notifications')}
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-full text-primary-text transition-colors hover:bg-light-surface-subtle"
            >
              <span className="material-symbols-outlined text-[19px]">notifications</span>
              <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-dark-card px-1 text-[10px] font-semibold text-white">
                12
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="flex items-center gap-1 rounded-full p-0.5 transition-colors hover:bg-light-surface-subtle"
            >
              <SmartImage
                src={state.profile.avatar}
                alt={state.profile.name}
                className="h-8 w-8 rounded-full object-cover"
              />
              <span className="material-symbols-outlined text-[16px] text-secondary-text">
                keyboard_arrow_down
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-5 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
