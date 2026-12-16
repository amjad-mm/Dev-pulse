import { useEffect, useRef } from 'react';
import {
  Bookmark,
  FileText,
  LayoutDashboard,
  Settings as SettingsIcon,
  ShieldCheck,
  User,
  type LucideIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/context/AuthContext';
import { useUserSettings } from '../context/SettingsContext';
import { getRankTitleForXp } from '../lib/voxel-avatars';
import { UserAvatar } from './UserAvatar';

interface AccountMenuDropdownProps {
  onClose: () => void;
}

interface MenuLink {
  label: string;
  to: string;
  icon: LucideIcon;
}

const PRIMARY_LINKS: MenuLink[] = [
  { label: 'My Profile', to: '/profile', icon: User },
  { label: 'Career & Resume', to: '/profile?tab=career', icon: FileText },
  { label: 'Saved Jobs', to: '/career-hub?tab=saved', icon: Bookmark },
  { label: 'Prep Kit', to: '/career-hub?tab=prep', icon: LayoutDashboard },
];

const SYSTEM_LINKS: MenuLink[] = [
  { label: 'Settings', to: '/settings/appearance', icon: SettingsIcon },
  { label: 'Security', to: '/settings/security', icon: ShieldCheck },
];

/**
 * Minimal account menu. Appearance lives only in Settings → Appearance and
 * signing out lives only in Settings → Security.
 */
export function AccountMenuDropdown({ onClose }: AccountMenuDropdownProps) {
  const navigate = useNavigate();
  const { profile, user } = useAuth();
  const { profileForm } = useUserSettings();
  const cardRef = useRef<HTMLDivElement>(null);

  const displayName =
    profileForm.fullName || profile?.full_name || user?.email || 'DevPulse Member';
  const email = profile?.email || user?.email || '';
  const username =
    profileForm.username ||
    (email ? email.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '') : '') ||
    'devpulse';
  const roleSource = profileForm.role || profile?.role || '';
  const roleLabel = roleSource === 'mentor' ? 'Mentor' : 'Student';
  const avatarUrl = profileForm.avatarUrl || profile?.avatar_url || undefined;
  const rank = getRankTitleForXp(
    Number.isFinite(profile?.total_xp) ? (profile?.total_xp ?? 0) : 0,
  );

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

  return (
    <div
      ref={cardRef}
      tabIndex={-1}
      role="menu"
      aria-label="Account menu"
      className="w-56 overflow-hidden rounded-xl border border-border bg-light-surface text-primary-text shadow-xl outline-none"
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => goTo('/profile')}
        className="flex w-full items-center gap-2.5 border-b border-border px-3 py-3 text-left transition-colors hover:bg-light-surface-subtle"
      >
        <UserAvatar
          avatarUrl={avatarUrl}
          name={displayName}
          size="md"
          className="!h-9 !w-9 shrink-0"
          alt={`${displayName} avatar`}
        />
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-semibold text-primary-text">
            {displayName}
          </span>
          <span className="mt-0.5 block truncate text-[11.5px] text-secondary-text">
            @{username} &middot; {rank}
          </span>
          <span className="mt-0.5 block truncate text-[11px] text-secondary-text">
            {roleLabel}
          </span>
        </span>
      </button>

      <div className="py-1.5">
        {PRIMARY_LINKS.map(({ label, to, icon: Icon }) => (
          <button
            key={label}
            type="button"
            role="menuitem"
            onClick={() => goTo(to)}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[12.5px] font-medium text-primary-text transition-colors hover:bg-light-surface-subtle active:scale-[0.985]"
          >
            <Icon className="h-3.5 w-3.5 text-secondary-text" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="mx-3 h-px bg-border" />

      <div className="py-1.5">
        {SYSTEM_LINKS.map(({ label, to, icon: Icon }) => (
          <button
            key={label}
            type="button"
            role="menuitem"
            onClick={() => goTo(to)}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[12.5px] font-medium text-primary-text transition-colors hover:bg-light-surface-subtle active:scale-[0.985]"
          >
            <Icon className="h-3.5 w-3.5 text-secondary-text" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
