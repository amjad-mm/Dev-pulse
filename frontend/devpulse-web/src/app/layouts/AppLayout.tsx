import { Fragment, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { ArenaSnowfall } from '@/features/arena/components/ArenaSnowfall';
import { useAuth } from '@/features/auth/context/AuthContext';
import { AccountMenuDropdown } from '@/features/settings/components/AccountMenuDropdown';
import { UserAvatar } from '@/features/settings/components/UserAvatar';
import { useUserSettings } from '@/features/settings/context/SettingsContext';
import { GlobalPlatformBanner } from '@/features/super-admin/components/GlobalPlatformBanner';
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
  const location = useLocation();
  const { pushToast } = useDevPulse();
  const { user, profile } = useAuth();
  const { profileForm } = useUserSettings();
  const [searchQuery, setSearchQuery] = useState('');
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const settingsActive = location.pathname.startsWith('/settings');

  useEffect(() => {
    setAccountMenuOpen(false);
  }, [location.pathname]);

  const displayName =
    profileForm.fullName ||
    profile?.full_name ||
    user?.email ||
    'DevPulse Member';
  const displayRole = (() => {
    const role = profileForm.role || profile?.role || '';
    if (role === 'super_admin') return 'Super Admin';
    if (role === 'mentor') return 'Mentor';
    if (role) return 'Student';
    return 'Developer';
  })();
  const displayAvatar = profileForm.avatarUrl || profile?.avatar_url || undefined;
  const displayEmail = profile?.email || user?.email || '';

  return (
    <div className="flex h-screen overflow-hidden bg-workspace text-primary-text">
      {/* Fixed full-height sidebar — the page itself never scrolls. */}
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
          <nav className="sidebar-primary-nav space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const link = (
                <NavLink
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
              );

              if (item.to !== '/arena') {
                return <Fragment key={item.to}>{link}</Fragment>;
              }

              return (
                <div key={item.to} className="arena-nav-slot">
                  <ArenaSnowfall />
                  {link}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Bottom Streak Card + Utility Links + Profile */}
        <div className="space-y-2">
          <div className="rounded-2xl bg-yellow p-3 text-[#18191D]">
            <div className="mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-lg bg-white/80">
              <span className="material-symbols-outlined text-[15px] text-[#B45309]">
                groups
              </span>
            </div>
            <p className="text-center text-[12.5px] font-bold leading-tight">
              Projects &amp; team workspaces
            </p>
            <p className="mt-0.5 text-center text-[11px] text-[#5F5528]">
              Track tasks, milestones, and team progress in one shared space.
            </p>
            <div className="mt-1.5 flex justify-center">
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#18191D]">
                <span className="material-symbols-outlined text-[12px] text-[#EA580C]">
                  verified
                </span>
                Phase 3
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/community')}
              className="mt-2 h-7 w-full rounded-full bg-[#111216] text-[11.5px] font-semibold text-white transition-opacity hover:opacity-90"
            >
              Open Feed
            </button>
          </div>

          {/* Single source of truth for utility links: one Help, one Settings. */}
          <div className="space-y-0.5">
            <NavLink
              to="/help-support"
              className={({ isActive }) =>
                cn(
                  'flex w-full items-center gap-3 rounded-xl px-3 py-1.5 text-[12.5px] transition-colors',
                  isActive
                    ? 'bg-white font-semibold text-[#111216]'
                    : 'font-medium text-[#A1A5B2] hover:bg-white/10 hover:text-white',
                )
              }
            >
              <span className="material-symbols-outlined text-[17px]">help</span>
              <span>Help &amp; Support</span>
            </NavLink>
            <NavLink
              to="/settings/profile"
              className={cn(
                'flex w-full items-center gap-3 rounded-xl px-3 py-1.5 text-[12.5px] transition-colors',
                settingsActive
                  ? 'bg-white font-semibold text-[#111216]'
                  : 'font-medium text-[#A1A5B2] hover:bg-white/10 hover:text-white',
              )}
            >
              <span className="material-symbols-outlined text-[17px]">settings</span>
              <span>Settings</span>
            </NavLink>
          </div>

          <div className="border-t border-white/10 pt-2.5">
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="flex w-full min-w-0 items-center gap-2.5 rounded-xl px-1.5 py-1 text-left transition-opacity hover:opacity-90"
            >
              <UserAvatar
                avatarUrl={displayAvatar}
                name={displayName}
                size="sm"
                alt={`${displayName} avatar`}
              />
              <div className="min-w-0">
                <p className="truncate text-[12.5px] font-semibold text-white">
                  {displayName}
                </p>
                <p className="truncate text-[11px] text-[#8E93A2]">{displayRole}</p>
              </div>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column — only <main> scrolls. */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top White Header */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-light-surface px-4 sm:px-5">
          <div className="flex flex-1 min-w-0 items-center gap-2.5">
            <div className="relative flex flex-1 max-w-64 sm:max-w-80 min-w-0 items-center">
              <span className="material-symbols-outlined pointer-events-none absolute left-3 text-[17px] text-secondary-text">
                search
              </span>
              <input
                id="global-header-search"
                name="globalSearch"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchQuery.trim()) {
                    pushToast(`Searching DevPulse for "${searchQuery.trim()}"`);
                  }
                }}
                placeholder="Search questions, challenges, jobs..."
                className="h-9 w-full flex-1 max-w-64 min-w-0 rounded-full border border-border bg-light-surface-subtle pl-9 pr-4 text-[12.5px] text-primary-text placeholder:text-secondary-text focus:border-primary-text focus:outline-none sm:max-w-80"
              />
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/notifications')}
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-full text-primary-text transition-colors hover:bg-light-surface-subtle"
            >
              <span className="material-symbols-outlined text-[19px]">notifications</span>
            </button>

            <div className="relative">
              <button
                type="button"
                data-account-menu-trigger
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                aria-label="Open account menu"
                aria-haspopup="menu"
                aria-expanded={accountMenuOpen}
                title={displayEmail || displayName}
                className="flex items-center gap-1 rounded-full p-0.5 transition-colors hover:bg-light-surface-subtle"
              >
                <UserAvatar
                  avatarUrl={displayAvatar}
                  name={displayName}
                  size="md"
                  alt={`${displayName} avatar`}
                />
                <span className="material-symbols-outlined text-[16px] text-secondary-text">
                  keyboard_arrow_down
                </span>
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 top-full z-50 mt-2">
                  <AccountMenuDropdown onClose={() => setAccountMenuOpen(false)} />
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto scroll-smooth p-5 md:p-6">
          <GlobalPlatformBanner />
          <Outlet />
        </main>
      </div>
    </div>
  );
}
