import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  FileText,
  HelpCircle,
  LogOut,
  Settings as SettingsIcon,
  User,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { cn } from '@/utils/cn';
import { useUserSettings } from '../context/SettingsContext';
import {
  getBotAvatar,
  getBotLevelLabel,
  getEquippedBotId,
} from '../lib/bot-avatars';
import { CompanionBot } from './CompanionBot';

interface MenuItem {
  label: string;
  icon: LucideIcon;
  to?: string;
  action?: 'settings' | 'logout';
  danger?: boolean;
}

const MENU_ITEMS: MenuItem[] = [
  { label: 'My Profile', icon: User, to: '/profile' },
  { label: 'Career & Resume', icon: FileText, to: '/profile?tab=career' },
  { label: 'Settings', icon: SettingsIcon, action: 'settings' },
];

const SUPPORT_ITEMS: MenuItem[] = [
  { label: 'Help & Support', icon: HelpCircle, to: '/help-support' },
  { label: 'Log out', icon: LogOut, action: 'logout', danger: true },
];

export interface BottomProfileMenuProps {
  onOpenSettings: () => void;
  onLogout: () => void;
}

/**
 * Bottom-left bot dock. The left zone opens the upward account popover; the
 * gear on the right opens the floating Settings modal directly.
 */
export function BottomProfileMenu({
  onOpenSettings,
  onLogout,
}: BottomProfileMenuProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, profile } = useAuth();
  const { profileForm } = useUserSettings();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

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
  const totalXp = Number.isFinite(profile?.total_xp) ? (profile?.total_xp ?? 0) : 0;
  const avatarUrl = profileForm.avatarUrl || profile?.avatar_url;
  const bot = getBotAvatar(getEquippedBotId(avatarUrl, totalXp));
  const levelLabel = getBotLevelLabel(bot);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (target && rootRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      menuRef.current
        ?.querySelector<HTMLButtonElement>('[role="menuitem"]')
        ?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [open]);

  const runItem = (item: MenuItem) => {
    setOpen(false);
    if (item.action === 'settings') {
      onOpenSettings();
      return;
    }
    if (item.action === 'logout') {
      onLogout();
      return;
    }
    if (item.to) navigate(item.to);
  };

  return (
    <div ref={rootRef} className="relative mt-3">
      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Account menu"
          aria-orientation="vertical"
          className="dp-popover-rise absolute bottom-[calc(100%+10px)] left-0 right-0 z-40 overflow-hidden rounded-2xl border border-white/[0.08] bg-[var(--dp-obsidian-2)] text-[#F7F4EF] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)] backdrop-blur-xl"
        >
          <div className="flex items-center gap-2.5 border-b border-white/[0.08] px-3.5 py-3">
            <CompanionBot botId={bot.id} size="sm" alt="" />
            <div className="min-w-0 flex-1">
              <p
                className="truncate text-[12.5px] font-semibold leading-tight text-white"
                title={displayName}
              >
                {displayName}
              </p>
              <p
                className="truncate text-[10.5px] leading-tight text-[#9E988F]"
                title={username}
              >
                {username}
              </p>
              <span className="mt-1 inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-white/[0.08] bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[#F7F4EF]">
                {levelLabel}
              </span>
            </div>
            <ChevronRight
              className="ml-auto h-3.5 w-3.5 shrink-0 text-[#7F7971]"
              aria-hidden="true"
            />
          </div>

          <div className="py-1.5">
            {MENU_ITEMS.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                onClick={() => runItem(item)}
                className="group flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[#E7E2D9] transition-colors hover:bg-[var(--dp-accent-soft)] hover:text-white focus-visible:bg-[var(--dp-accent-soft)] focus-visible:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--dp-accent)]"
              >
                <item.icon
                  className="h-3.5 w-3.5 text-[#9E988F] transition-colors group-hover:text-[var(--dp-accent-hover)] group-focus-visible:text-[var(--dp-accent-hover)]"
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="mx-3.5 h-px bg-white/[0.08]" />

          <div className="py-1.5">
            {SUPPORT_ITEMS.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                onClick={() => runItem(item)}
                className={cn(
                  'group flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--dp-accent)]',
                  item.danger
                    ? 'text-[#F87171] hover:bg-red-500/10 hover:text-[#FCA5A5] focus-visible:bg-red-500/10'
                    : 'text-[#E7E2D9] hover:bg-[var(--dp-accent-soft)] hover:text-white focus-visible:bg-[var(--dp-accent-soft)] focus-visible:text-white',
                )}
              >
                <item.icon
                  className={cn(
                    'h-3.5 w-3.5 transition-colors',
                    item.danger
                      ? 'text-[#F87171]'
                      : 'text-[#9E988F] group-hover:text-[var(--dp-accent-hover)] group-focus-visible:text-[var(--dp-accent-hover)]',
                  )}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-1 rounded-2xl border border-white/[0.08] bg-[var(--dp-obsidian-2)] p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-haspopup="menu"
          aria-expanded={open}
          className={cn(
            'flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent)]',
            open ? 'bg-white/[0.07]' : 'hover:bg-white/[0.05]',
          )}
        >
          <CompanionBot botId={bot.id} size="sm" alt="" priority />
          <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 leading-tight">
            <span
              className="block max-w-full truncate text-[12.5px] font-semibold text-white"
              title={displayName}
            >
              {displayName}
            </span>
            <span
              className="block max-w-full truncate text-[10.5px] text-[#9E988F]"
              title={username}
            >
              {username}
            </span>
            <span className="mt-0.5 inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-white/[0.08] bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[#F7F4EF]">
              {levelLabel}
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          title="Settings"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#9E988F] transition-all duration-300 hover:rotate-90 hover:bg-white/[0.06] hover:text-[var(--dp-accent-hover)] focus-visible:rotate-90 focus-visible:bg-white/[0.06] focus-visible:text-[var(--dp-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent)]"
        >
          <SettingsIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
