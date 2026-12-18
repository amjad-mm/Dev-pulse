import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  Flame,
  HelpCircle,
  LogOut,
  Settings as SettingsIcon,
  User,
  X,
} from 'lucide-react';
import { ArenaSnowfall } from '@/features/arena/components/ArenaSnowfall';
import { useAuth } from '@/features/auth/context/AuthContext';
import { useUnreadNotificationCount } from '@/features/notifications/hooks/useNotifications';
import { BottomProfileMenu } from '@/features/settings/components/BottomProfileMenu';
import { CompanionBot } from '@/features/settings/components/CompanionBot';
import { SafeLogoutModal } from '@/features/settings/components/SafeLogoutModal';
import { useUserSettings } from '@/features/settings/context/SettingsContext';
import {
  getBotAvatar,
  getEquippedBotId,
} from '@/features/settings/lib/bot-avatars';
import type { SettingsBackgroundLocation } from '@/features/settings/types';
import { GlobalPlatformBanner } from '@/features/super-admin/components/GlobalPlatformBanner';
import { UserSearchDropdown } from '@/features/user-search';
import { TopProgressBar } from '@/shared/ui/TopProgressBar';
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
  const { user, profile } = useAuth();
  const { profileForm } = useUserSettings();
  const unreadNotificationsQuery = useUnreadNotificationCount();
  const unreadNotificationCount = unreadNotificationsQuery.data ?? 0;
  const [logoutScope, setLogoutScope] = useState<'local' | 'global' | null>(
    null,
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);

  const streakDays = Number.isFinite(profile?.current_streak)
    ? Math.max(0, Math.round(profile?.current_streak ?? 0))
    : 0;

  const email = profile?.email || user?.email || '';
  const displayName =
    profileForm.fullName || profile?.full_name || email || 'DevPulse Member';
  const username = (
    profileForm.username ||
    (email ? email.split('@')[0] ?? '' : '') ||
    'devpulse'
  )
    .replace(/^@+/, '')
    .replace(/\s+/g, '');
  const totalXp = Number.isFinite(profile?.total_xp)
    ? profile?.total_xp ?? 0
    : 0;
  const avatarUrl = profileForm.avatarUrl || profile?.avatar_url;
  const bot = getBotAvatar(getEquippedBotId(avatarUrl, totalXp));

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

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname, location.search, location.hash]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const focusTimer = window.setTimeout(() => {
      sheetRef.current
        ?.querySelector<HTMLButtonElement>('button')
        ?.focus();
    }, 30);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);

  const mobileProfileSheetItems = [
    {
      label: 'My Profile',
      icon: User,
      onSelect: () => {
        closeMobileMenu();
        navigate('/profile');
      },
    },
    {
      label: 'Settings',
      icon: SettingsIcon,
      onSelect: () => {
        closeMobileMenu();
        openSettings();
      },
    },
    {
      label: 'Help & Support',
      icon: HelpCircle,
      onSelect: () => {
        closeMobileMenu();
        navigate('/help-support');
      },
    },
    {
      label: 'Sign Out',
      icon: LogOut,
      danger: true,
      onSelect: () => {
        closeMobileMenu();
        setLogoutScope('local');
      },
    },
  ] as const;

  return (
    <div
      data-app-shell
      className="dp-canvas flex h-screen overflow-hidden text-primary-text"
    >
      <TopProgressBar />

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
        <header className="dp-glass-overlay flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[color:var(--dp-card-stroke)] px-3.5 sm:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <h1 className="min-w-0 truncate text-[14px] font-semibold tracking-tight text-primary-text">
              {pageTitle}
            </h1>
            <div className="hidden min-w-0 flex-1 sm:flex">
              <UserSearchDropdown />
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => navigate('/profile')}
              aria-label={`${streakDays}-Day Streak — open profile`}
              className="dp-pill-streak hidden h-8 shrink-0 items-center gap-1.5 px-3 text-[12px] leading-none transition-[filter,transform] duration-150 hover:brightness-105 active:scale-[0.98] sm:inline-flex"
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

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open profile menu"
              aria-haspopup="dialog"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-profile-sheet"
              className="dp-inset flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full p-0.5 text-[var(--dp-text)] transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent)] md:hidden"
            >
              <CompanionBot botId={bot.id} size="sm" alt="" />
            </button>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto scroll-smooth px-5 pt-5 pb-20 md:px-6 md:pt-6 md:pb-0">
          <GlobalPlatformBanner />
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom navigation — fixed sculpted dock below 768px. */}
      <nav
        aria-label="Primary mobile navigation"
        className="dp-bottom-nav fixed inset-x-0 bottom-0 z-40 md:hidden"
      >
        <div className="mx-auto grid h-[60px] max-w-lg grid-cols-5 items-stretch px-1.5">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'relative flex min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-medium leading-none transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--dp-accent)]',
                  isActive
                    ? 'text-[var(--dp-accent)]'
                    : 'text-[var(--dp-text-secondary)] hover:text-[var(--dp-text)]',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'absolute top-1 h-1 w-7 rounded-full bg-[var(--dp-accent)] transition-opacity duration-200',
                      isActive ? 'opacity-100' : 'opacity-0',
                    )}
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      'material-symbols-outlined mt-1.5 flex h-7 w-10 items-center justify-center rounded-full text-[20px] transition-colors duration-200',
                      isActive
                        ? 'bg-[var(--dp-accent-soft)] text-[var(--dp-accent)]'
                        : 'text-[var(--dp-text-secondary)]',
                    )}
                  >
                    {item.icon}
                  </span>
                  <span className="max-w-full truncate">{item.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Mobile profile/settings bottom sheet. */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[60] md:hidden" role="presentation">
          <button
            type="button"
            aria-label="Close profile menu"
            onClick={closeMobileMenu}
            className="absolute inset-0 h-full w-full cursor-default bg-black/45"
          />
          <div
            ref={sheetRef}
            id="mobile-profile-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Profile menu"
            className="dp-card dp-avatar-scale-in absolute inset-x-0 bottom-0 max-h-[82dvh] overflow-y-auto rounded-b-none p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
          >
            <span
              aria-hidden="true"
              className="mx-auto mb-3 block h-1.5 w-10 rounded-full bg-[var(--dp-card-stroke)]"
            />
            <div className="flex items-center gap-3">
              <span className="dp-inset flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl p-0.5">
                <CompanionBot botId={bot.id} size="md" alt="" />
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className="truncate text-[14px] font-semibold leading-tight text-[var(--dp-text)]"
                  title={displayName}
                >
                  {displayName}
                </p>
                <p
                  className="mt-0.5 truncate text-[11.5px] text-[var(--dp-text-secondary)]"
                  title={username}
                >
                  @{username}
                </p>
              </div>
              <button
                type="button"
                onClick={closeMobileMenu}
                aria-label="Close profile menu"
                className="dp-inset flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dp-text-secondary)] transition-colors hover:text-[var(--dp-text)] active:scale-95"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 space-y-1">
              {mobileProfileSheetItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onSelect}
                  className={cn(
                    'flex h-12 w-full items-center gap-3 rounded-xl px-2.5 text-left text-[13.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--dp-accent)]',
                    'danger' in item && item.danger
                      ? 'text-danger-text hover:bg-danger-surface'
                      : 'text-[var(--dp-text)] hover:bg-[var(--dp-inset-bg)]',
                  )}
                >
                  <span
                    className={cn(
                      'dp-inset flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                      'danger' in item && item.danger
                        ? 'text-danger-text'
                        : 'text-[var(--dp-text-secondary)]',
                    )}
                  >
                    <item.icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-[var(--dp-text-muted)]"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <SafeLogoutModal
        open={logoutScope !== null}
        scope={logoutScope ?? 'local'}
        onClose={() => setLogoutScope(null)}
      />
    </div>
  );
}
