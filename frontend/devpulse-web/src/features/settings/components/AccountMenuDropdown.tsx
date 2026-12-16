import { useEffect, useMemo, useRef } from 'react';
import {
  Bookmark,
  FileText,
  Moon,
  Settings as SettingsIcon,
  ShieldCheck,
  Sun,
  User,
  type LucideIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/context/AuthContext';
import { useUserSettings } from '../context/SettingsContext';
import { UserAvatar } from './UserAvatar';

interface AccountMenuDropdownProps {
  onClose: () => void;
}

interface QuickLink {
  label: string;
  to: string;
  icon: LucideIcon;
}

/**
 * Mirrors the sidebar utilities exactly once: profile, settings, saved jobs,
 * prep kit. Signing out lives behind Settings → Security so it can never be
 * triggered by a stray click.
 */
const QUICK_LINKS: QuickLink[] = [
  { label: 'My Profile', to: '/profile', icon: User },
  { label: 'Settings', to: '/settings/profile', icon: SettingsIcon },
  { label: 'Saved Jobs', to: '/career-hub?tab=saved', icon: Bookmark },
  { label: 'Prep Kit', to: '/career-hub?tab=prep', icon: FileText },
];

function roleLabel(role: string | undefined): string {
  if (!role) return 'Developer';
  if (role === 'super_admin') return 'Super Admin';
  if (role === 'mentor') return 'Mentor';
  return 'Student';
}

export function AccountMenuDropdown({ onClose }: AccountMenuDropdownProps) {
  const navigate = useNavigate();
  const { profile, user } = useAuth();
  const { settings, profileForm, updateSettings } = useUserSettings();
  const cardRef = useRef<HTMLDivElement>(null);

  const displayName =
    profileForm.fullName || profile?.full_name || user?.email || 'DevPulse Member';
  const email = profile?.email || user?.email || '';
  const username =
    profileForm.username ||
    (email ? email.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '') : '') ||
    'devpulse';
  const role = roleLabel(profileForm.role || profile?.role);
  const avatarUrl = profileForm.avatarUrl || profile?.avatar_url || undefined;

  const isDark = useMemo(() => {
    if (settings.appearance.theme !== 'system') {
      return settings.appearance.theme === 'dark';
    }
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }, [settings.appearance.theme]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Element | null;
      if (!target) return;
      if (target.closest('[data-account-menu-trigger]')) return;
      if (cardRef.current && !cardRef.current.contains(target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    cardRef.current?.focus();
  }, []);

  const goTo = (to: string) => {
    onClose();
    navigate(to);
  };

  const toggleAppearance = () => {
    const nextTheme = isDark ? 'light' : 'dark';
    updateSettings((prev) => ({
      ...prev,
      appearance: { ...prev.appearance, theme: nextTheme },
    }));
  };

  return (
    <div
      ref={cardRef}
      tabIndex={-1}
      role="menu"
      aria-label="Account menu"
      className="settings-glass w-72 overflow-hidden rounded-2xl border border-border text-primary-text shadow-2xl outline-none"
    >
      <div className="flex items-center gap-3 border-b border-border/70 px-4 py-3.5">
        <UserAvatar
          avatarUrl={avatarUrl}
          name={displayName}
          size="lg"
          className="!h-10 !w-10 !text-xs"
          alt={`${displayName} avatar`}
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-primary-text">
            {displayName}
          </p>
          <p className="truncate text-xs text-secondary-text">
            @{username} &middot; {role}
          </p>
        </div>
      </div>

      <div className="py-1.5">
        {QUICK_LINKS.map(({ label, to, icon: Icon }) => (
          <button
            key={label}
            type="button"
            role="menuitem"
            onClick={() => goTo(to)}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-primary-text transition-colors hover:bg-light-surface-subtle"
          >
            <Icon className="h-4 w-4 text-secondary-text" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="mx-3 h-px bg-border/70" />

      <div className="flex items-center justify-between px-4 py-2.5">
        <span className="text-[13px] font-medium text-primary-text">
          Dark appearance
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={isDark}
          aria-label="Dark appearance"
          onClick={toggleAppearance}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 ${
            isDark
              ? 'border-accent bg-accent'
              : 'border-border bg-light-surface-subtle'
          }`}
        >
          <span
            className={`settings-switch-thumb inline-flex h-5 w-5 items-center justify-center rounded-full shadow-sm ${
              isDark
                ? 'translate-x-5 bg-accent-contrast'
                : 'translate-x-0.5 bg-white'
            }`}
          >
            {isDark ? (
              <Moon className="h-3 w-3 text-accent" aria-hidden="true" />
            ) : (
              <Sun className="h-3 w-3 text-warning-text" aria-hidden="true" />
            )}
          </span>
        </button>
      </div>

      <div className="mx-3 h-px bg-border/70" />

      <div className="py-1.5">
        <button
          type="button"
          role="menuitem"
          onClick={() => goTo('/settings/security')}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-semibold text-primary-text transition-colors hover:bg-danger-surface/70"
        >
          <ShieldCheck className="h-4 w-4 text-danger-text" aria-hidden="true" />
          <span>Security &amp; Sign Out</span>
        </button>
      </div>
    </div>
  );
}
