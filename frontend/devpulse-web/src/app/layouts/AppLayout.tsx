import { useCallback, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Flame } from 'lucide-react';
import { ArenaSnowfall } from '@/features/arena/components/ArenaSnowfall';
import { useAuth } from '@/features/auth/context/AuthContext';
import { useUnreadNotificationCount } from '@/features/notifications/hooks/useNotifications';
import { BottomProfileMenu } from '@/features/settings/components/BottomProfileMenu';
import { SafeLogoutModal } from '@/features/settings/components/SafeLogoutModal';
import type { SettingsBackgroundLocation } from '@/features/settings/types';
import { GlobalPlatformBanner } from '@/features/super-admin/components/GlobalPlatformBanner';
import { UserSearchDropdown } from '@/features/user-search';
import { cn } from '@/utils/cn';
import { env } from '@/utils/env';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: 'grid_view' },
  { to: '/learning-hub', label: 'Learning Hub', icon: 'school' },
  { to: '/arena', label: 'Arena', icon: 'code' },
  { to: '/community', label: 'Community', icon: 'groups' },
  { to: '/career-hub', label: 'Career Hub', icon: 'work' },
] as const;

function pageTitleFor(pathname: string): string {
  if (pathname.startsWith('/settings')) return 'Settings';
  if (pathname.startsWith('/projects')) return 'Workspace';
  if (pathname.startsWith('/search')) return 'Search';
  if (pathname.startsWith('/profile/')) return 'Profile';
  const match = NAV_ITEMS.find((item) => pathname.startsWith(item.to));
  if (match) return match.label;
  switch (pathname) {
    case '/profile':
      return 'My Profile';
    case '/notifications':
      return 'Notifications';
    case '/help-support':
      return 'Help & Support';
    default:
      return env.appName;
  }
}

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile } = useAuth();
  const unreadNotificationsQuery = useUnreadNotificationCount();
  const unreadNotificationCount = unreadNotificationsQuery.data ?? 0;
  const [logoutScope, setLogoutScope] = useState<'local' | 'global' | null>(
    null,
  );

  const streakDays = Number.isFinite(profile?.current_streak)
    ? Math.max(0, Math.round(profile?.current_streak ?? 0))
    : 0;

  const openSettings = useCallback(() => {
    if (location.pathname.startsWith('/settings')) return;
    const backgroundLocation: SettingsBackgroundLocation = {
      pathname: location.pathname,
      search: location.search,
      hash: location.hash,
    };
    navigate('/settings/appearance', { state: { backgroundLocation } });
  }, [location.hash, location.pathname, location.search, navigate]);

  const pageTitle = pageTitleFor(location.pathname);

  return (
    <div
      data-app-shell
      className="dp-canvas flex h-screen overflow-hidden text-primary-text"
    >
      {/* Fixed full-height sidebar — the page itself never scrolls. */}
      <aside
        data-app-sidebar
        className="dp-sidebar hidden h-full w-[228px] shrink-0 flex-col justify-between overflow-hidden px-3.5 py-3 text-white md:flex"
      >
        <div>
          {/* Brand */}
          <div className="mb-3.5 flex items-center gap-2.5 px-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F7F4EF] text-[#191A1D]">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                terminal
              </span>
            </div>
            <span className="text-[15px] font-bold tracking-tight text-white">
              {env.appName}
            </span>
          </div>

          {/* Primary Navigation — exactly five links. */}
          <nav aria-label="Primary" className="sidebar-primary-nav space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const link = (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center gap-3 rounded-lg border px-3 py-2 text-[13px] transition-colors duration-200 active:scale-[0.985]',
                      isActive
                        ? 'border-white/[0.08] bg-white/[0.08] font-semibold text-white'
                        : 'border-transparent font-medium text-[#9E988F] hover:bg-white/[0.04] hover:text-[#F7F4EF]',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={cn(
                          'material-symbols-outlined text-[18px] transition-colors duration-200',
                          isActive
                            ? 'text-[#E8632B]'
                            : 'text-[#9E988F] group-hover:text-[#F7F4EF]',
                        )}
                        aria-hidden="true"
                      >
                        {item.icon}
                      </span>
                      <span>{item.label}</span>
                      {isActive && (
                        <span
                          className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-[#E8632B]"
                          aria-hidden="true"
                        />
                      )}
                    </>
                  )}
                </NavLink>
              );

              if (item.to !== '/arena') return link;

              return (
                <div key={item.to} className="arena-nav-slot">
                  <ArenaSnowfall />
                  {link}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Bottom-left bot dock + upward account popover. */}
        <BottomProfileMenu
          onOpenSettings={openSettings}
          onLogout={() => setLogoutScope('local')}
        />
      </aside>

      {/* Main Column — only <main> scrolls. */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[color:var(--dp-card-stroke)] bg-[var(--dp-card-bg)] px-4 backdrop-blur-xl sm:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <h1 className="truncate text-[14px] font-semibold tracking-tight text-primary-text">
              {pageTitle}
            </h1>
            <UserSearchDropdown />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/profile')}
              aria-label={`${streakDays}-Day Streak — open profile`}
              className="dp-pill-streak inline-flex h-8 shrink-0 items-center gap-1.5 px-3 text-[12px] leading-none transition-[filter,transform] duration-150 hover:brightness-105 active:scale-[0.98]"
            >
              <Flame className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden="true" />
              <span className="tabular-nums">{streakDays}-Day Streak</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/notifications')}
              aria-label={
                unreadNotificationCount > 0
                  ? `Notifications (${unreadNotificationCount} unread)`
                  : 'Notifications'
              }
              className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-primary-text transition-colors hover:bg-[var(--dp-inset-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent)]"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                notifications
              </span>
              {unreadNotificationCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--dp-accent)] px-1 text-[10px] font-semibold leading-none text-white tabular-nums">
                  {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto scroll-smooth p-5 md:p-6">
          <GlobalPlatformBanner />
          <Outlet />
        </main>
      </div>

      <SafeLogoutModal
        open={logoutScope !== null}
        scope={logoutScope ?? 'local'}
        onClose={() => setLogoutScope(null)}
      />
    </div>
  );
}
