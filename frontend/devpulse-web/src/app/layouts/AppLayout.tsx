import { Fragment, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { ArenaSnowfall } from '@/features/arena/components/ArenaSnowfall';
import { useAuth } from '@/features/auth/context/AuthContext';
import { useUnreadNotificationCount } from '@/features/notifications/hooks/useNotifications';
import { AccountMenuDropdown } from '@/features/settings/components/AccountMenuDropdown';
import { getRankTitleForXp } from '@/features/settings/lib/voxel-avatars';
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
  const unreadNotificationsQuery = useUnreadNotificationCount();
  const unreadNotificationCount = unreadNotificationsQuery.data ?? 0;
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
    return role === 'mentor' ? 'Mentor' : 'Student';
  })();
  const displayAvatar = profileForm.avatarUrl || profile?.avatar_url || undefined;
  const displayEmail = profile?.email || user?.email || '';
  const displayRank = getRankTitleForXp(
    Number.isFinite(profile?.total_xp) ? (profile?.total_xp ?? 0) : 0,
  );

  return (
    <div className="flex h-screen overflow-hidden bg-workspace text-primary-text">
      {/* Fixed full-height sidebar — the page itself never scrolls. */}
      <aside data-app-sidebar className="hidden h-screen w-[228px] shrink-0 flex-col justify-between overflow-hidden bg-[#090A0D] px-3.5 py-3 text-white md:flex">
        <div>
          {/* Brand */}
          <div className="mb-3.5 flex items-center gap-2.5 px-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#090A0D]">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">terminal</span>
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
                      'flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] transition-colors active:scale-[0.985]',
                      isActive
                        ? 'bg-[#1F2128] font-semibold text-white'
                        : 'font-medium text-[#A1A5B2] hover:bg-white/[0.06] hover:text-white',
                    )
                  }
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{item.icon}</span>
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

        {/* Bottom Utility Links + Profile */}
        <div className="space-y-2">
          {/* Single source of truth for utility links: one Help, one Settings. */}
          <div className="space-y-0.5">
            <NavLink
              to="/help-support"
              className={({ isActive }) =>
                cn(
                  'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[13px] transition-colors active:scale-[0.985]',
                  isActive
                    ? 'bg-[#1F2128] font-semibold text-white'
                    : 'font-medium text-[#A1A5B2] hover:bg-white/[0.06] hover:text-white',
                )
              }
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">help</span>
              <span>Help &amp; Support</span>
            </NavLink>
            <NavLink
              to="/settings/appearance"
              data-sidebar-settings
              className={cn(
                'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[13px] transition-colors active:scale-[0.985]',
                settingsActive
                  ? 'bg-[#1F2128] font-semibold text-white'
                  : 'font-medium text-[#A1A5B2] hover:bg-white/[0.06] hover:text-white',
              )}
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">settings</span>
              <span>Settings</span>
            </NavLink>
          </div>

          <div className="border-t border-white/10 pt-2.5">
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="flex w-full min-w-0 items-center gap-2.5 rounded-lg px-1.5 py-1 text-left transition-opacity hover:opacity-90 active:scale-[0.985]"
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
                <p className="truncate text-[11px] text-[#8E93A2]">
                  {displayRank} · {displayRole}
                </p>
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
              <span className="material-symbols-outlined pointer-events-none absolute left-3 text-[17px] text-secondary-text" aria-hidden="true">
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
              aria-label={
                unreadNotificationCount > 0
                  ? `Notifications (${unreadNotificationCount} unread)`
                  : 'Notifications'
              }
              className="relative flex h-9 w-9 items-center justify-center rounded-full text-primary-text transition-colors hover:bg-light-surface-subtle"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">notifications</span>
              {unreadNotificationCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-[10px] font-semibold leading-none text-white tabular-nums">
                  {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                </span>
              )}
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
                <span className="material-symbols-outlined text-[16px] text-secondary-text" aria-hidden="true">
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
