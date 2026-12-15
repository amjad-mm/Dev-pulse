import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  FileText,
  LogOut,
  Moon,
  Settings as SettingsIcon,
  Sun,
  User,
  type LucideIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { useAuth } from '@/features/auth/context/AuthContext';
import { SmartImage } from '@/shared/components/SmartImage';
import { getSupabaseClient } from '@/shared/lib/supabase';
import { useUserSettings } from '../context/SettingsContext';

interface AccountMenuDropdownProps {
  onClose: () => void;
}

interface QuickLink {
  label: string;
  to: string;
  icon: LucideIcon;
}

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
  const { profile, user, signOut } = useAuth();
  const { pushToast } = useDevPulse();
  const { settings, profileForm, updateSettings } = useUserSettings();
  const cardRef = useRef<HTMLDivElement>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const displayName =
    profileForm.fullName || profile?.full_name || user?.email || 'DevPulse Member';
  const email = profile?.email || user?.email || '';
  const username =
    profileForm.username ||
    (email ? email.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '') : '') ||
    'devpulse';
  const role = roleLabel(profileForm.role || profile?.role);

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

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const client = getSupabaseClient();
      if (client) {
        await client.auth.signOut();
      }
      await signOut();
      pushToast('Signed out of DevPulse');
      onClose();
      navigate('/login', { replace: true });
    } catch {
      pushToast('Could not sign out right now. Please retry.');
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div
      ref={cardRef}
      tabIndex={-1}
      role="menu"
      aria-label="Account menu"
      className="w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg outline-none"
    >
      <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5">
        <SmartImage
          src={profileForm.avatarUrl || profile?.avatar_url || undefined}
          alt={displayName}
          className="h-10 w-10 shrink-0 rounded-full object-cover"
          fallbackIcon="person"
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">
            {displayName}
          </p>
          <p className="truncate text-xs text-slate-500">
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
            className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <Icon className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5">
        <span className="text-[13px] font-medium text-slate-700">Appearance</span>
        <button
          type="button"
          role="switch"
          aria-checked={isDark}
          aria-label="Dark appearance"
          onClick={toggleAppearance}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
            isDark
              ? 'border-slate-700 bg-slate-900'
              : 'border-slate-200 bg-slate-100'
          }`}
        >
          <span
            className={`inline-flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-sm transition-transform ${
              isDark ? 'translate-x-5' : 'translate-x-0.5'
            }`}
          >
            {isDark ? (
              <Moon className="h-3 w-3 text-slate-700" aria-hidden="true" />
            ) : (
              <Sun className="h-3 w-3 text-amber-500" aria-hidden="true" />
            )}
          </span>
        </button>
      </div>

      <div className="border-t border-slate-100 py-1.5">
        <button
          type="button"
          role="menuitem"
          onClick={() => void handleLogout()}
          disabled={loggingOut}
          className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-[13px] font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:opacity-60"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>{loggingOut ? 'Signing out…' : 'Log Out'}</span>
        </button>
      </div>
    </div>
  );
}
