import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  Code2,
  Lock,
  Palette,
  Search,
  ShieldCheck,
  User,
  Workflow,
  X,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { useUserSettings } from '../context/SettingsContext';
import type { SettingsSectionId } from '../types';
import { ProfileSection } from '../sections/ProfileSection';
import { CareerSection } from '../sections/CareerSection';
import { ArenaSection } from '../sections/ArenaSection';
import { AppearanceSection } from '../sections/AppearanceSection';
import { NotificationsSection } from '../sections/NotificationsSection';
import { PrivacySection } from '../sections/PrivacySection';
import { SecuritySection } from '../sections/SecuritySection';

interface SectionConfig {
  id: SettingsSectionId;
  label: string;
  description: string;
  icon: LucideIcon;
}

const SECTIONS: SectionConfig[] = [
  { id: 'profile', label: 'Profile', description: 'Name, avatar, and links', icon: User },
  { id: 'career', label: 'Career', description: 'Resume, skills, map defaults', icon: Workflow },
  { id: 'arena', label: 'Arena', description: 'Editor and XP goals', icon: Code2 },
  { id: 'appearance', label: 'Appearance', description: 'Theme, map, motion', icon: Palette },
  { id: 'notifications', label: 'Notifications', description: 'Alerts and digests', icon: Archive },
  { id: 'privacy', label: 'Privacy', description: 'Visibility and data', icon: Lock },
  { id: 'security', label: 'Security', description: 'Password and sessions', icon: ShieldCheck },
];

interface SearchEntry {
  label: string;
  section: SettingsSectionId;
  keywords: string;
}

const SEARCH_INDEX: SearchEntry[] = [
  { label: 'Full name', section: 'profile', keywords: 'display name identity' },
  { label: 'Username', section: 'profile', keywords: 'handle social' },
  { label: 'Role', section: 'profile', keywords: 'student mentor admin' },
  { label: 'Home city', section: 'profile', keywords: 'location kerala india' },
  { label: 'Bio', section: 'profile', keywords: 'headline about description' },
  { label: 'Avatar photo', section: 'profile', keywords: 'picture image upload remove' },
  { label: 'GitHub link', section: 'profile', keywords: 'developer links github url' },
  { label: 'LinkedIn link', section: 'profile', keywords: 'developer links linkedin url' },
  { label: 'Portfolio link', section: 'profile', keywords: 'developer links website url' },
  { label: 'Saved resume', section: 'career', keywords: 'pdf upload replace delete prep kit' },
  { label: 'Skills', section: 'career', keywords: 'react typescript node python postgresql java docker aws' },
  { label: 'Default work mode', section: 'career', keywords: 'onsite hybrid remote jobs' },
  { label: 'Map region', section: 'career', keywords: 'kerala south india all india map' },
  { label: 'Radius search', section: 'career', keywords: 'distance km near me opt in slider' },
  { label: 'Quick mail tone', section: 'career', keywords: 'email direct warm formal' },
  { label: 'Editor language', section: 'arena', keywords: 'javascript typescript python java sql code' },
  { label: 'Editor font size', section: 'arena', keywords: '13 14 16 px' },
  { label: 'Tab size', section: 'arena', keywords: 'indent 2 4 spaces' },
  { label: 'Word wrap', section: 'arena', keywords: 'editor line wrap' },
  { label: 'Auto-save drafts', section: 'arena', keywords: 'editor autosave' },
  { label: 'Daily XP goal', section: 'arena', keywords: 'casual steady intensive 50 100 200' },
  { label: 'Learning difficulty', section: 'arena', keywords: 'beginner intermediate advanced' },
  { label: 'Theme', section: 'appearance', keywords: 'light dark system mode' },
  { label: 'Map rendering', section: 'appearance', keywords: 'webgl 3d 2d svg lite' },
  { label: 'Cursor glow', section: 'appearance', keywords: 'effects halo' },
  { label: 'Reduce motion', section: 'appearance', keywords: 'animation accessibility beacon pulse' },
  { label: 'Interface density', section: 'appearance', keywords: 'compact comfortable spacing' },
  { label: 'Closing-soon alerts', section: 'notifications', keywords: 'career deadline saved jobs' },
  { label: 'Matching openings', section: 'notifications', keywords: 'career job alerts skills' },
  { label: 'Daily streak reminder', section: 'notifications', keywords: 'arena streak midnight' },
  { label: 'Weekly cohort rank', section: 'notifications', keywords: 'leaderboard arena' },
  { label: 'Replies and mentions', section: 'notifications', keywords: 'community comments' },
  { label: 'Email digest', section: 'notifications', keywords: 'off weekly email' },
  { label: 'Leaderboard visibility', section: 'privacy', keywords: 'hide show rank' },
  { label: 'Public profile links', section: 'privacy', keywords: 'github linkedin portfolio visibility' },
  { label: 'Export data', section: 'privacy', keywords: 'download json my data' },
  { label: 'Clear cache', section: 'privacy', keywords: 'local storage device data' },
  { label: 'Change password', section: 'security', keywords: 'new password update' },
  { label: 'Send reset email', section: 'security', keywords: 'forgot password reset' },
  { label: 'Active sessions', section: 'security', keywords: 'devices sign out all' },
  { label: 'Delete account', section: 'security', keywords: 'danger zone deletion' },
];

const SECTION_LABELS: Record<SettingsSectionId, string> = {
  profile: 'Profile',
  career: 'Career',
  arena: 'Arena',
  appearance: 'Appearance',
  notifications: 'Notifications',
  privacy: 'Privacy',
  security: 'Security',
};

function isSectionId(value: string | undefined): value is SettingsSectionId {
  return Boolean(value) && SECTIONS.some((section) => section.id === value);
}

function renderSection(section: SettingsSectionId) {
  switch (section) {
    case 'profile':
      return <ProfileSection />;
    case 'career':
      return <CareerSection />;
    case 'arena':
      return <ArenaSection />;
    case 'appearance':
      return <AppearanceSection />;
    case 'notifications':
      return <NotificationsSection />;
    case 'privacy':
      return <PrivacySection />;
    case 'security':
      return <SecuritySection />;
    default:
      return <ProfileSection />;
  }
}

export function SettingsPage() {
  useDocumentTitle('Settings');
  const { section } = useParams<{ section: string }>();
  const navigate = useNavigate();
  const { saveStatus } = useUserSettings();
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const activeSection: SettingsSectionId = isSectionId(section) ? section : 'profile';

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key === 'Escape') setQuery('');
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return [];
    return SEARCH_INDEX.filter(
      (entry) =>
        entry.label.toLowerCase().includes(term) ||
        entry.keywords.toLowerCase().includes(term) ||
        SECTION_LABELS[entry.section].toLowerCase().includes(term),
    ).slice(0, 8);
  }, [query]);

  const jumpTo = (target: SettingsSectionId) => {
    setQuery('');
    if (target !== activeSection) {
      navigate(`/settings/${target}`);
    }
    window.setTimeout(() => {
      document
        .getElementById(`settings-${target}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  if (!isSectionId(section)) {
    return <Navigate to="/settings/profile" replace />;
  }

  return (
    <div className="mx-auto w-full max-w-[1180px]">
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-primary-text">Settings</h1>
          <p className="mt-1 text-sm text-secondary-text">
            Your account, career defaults, and workspace preferences.
          </p>
        </div>
        {saveStatus !== 'idle' && (
          <span
            role="status"
            aria-live="polite"
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold',
              saveStatus === 'saved'
                ? 'border-success-border bg-success-surface text-success-text'
                : saveStatus === 'saving'
                  ? 'border-warning-border bg-warning-surface text-warning-text'
                  : 'border-danger-border bg-danger-surface text-danger-text',
            )}
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                saveStatus === 'saved'
                  ? 'bg-success-muted'
                  : saveStatus === 'saving'
                    ? 'animate-pulse bg-warning-text'
                    : 'bg-danger-strong',
              )}
              aria-hidden="true"
            />
            {saveStatus === 'saved'
              ? 'Saved'
              : saveStatus === 'saving'
                ? 'Saving…'
                : 'Not saved'}
          </span>
        )}
      </header>

      <div className="relative mb-5 max-w-xl">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary-text"
          aria-hidden="true"
        />
        <input
          ref={searchRef}
          id="settings-search"
          name="settingsSearch"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && results[0]) {
              event.preventDefault();
              jumpTo(results[0].section);
            }
          }}
          placeholder="Search settings…  (Ctrl K)"
          aria-label="Search settings"
          className="h-10 w-full rounded-full border border-border bg-light-surface pl-10 pr-10 text-sm text-primary-text placeholder:text-secondary-text outline-none transition-colors focus:border-primary-text"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              searchRef.current?.focus();
            }}
            aria-label="Clear settings search"
            className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-secondary-text transition-colors hover:bg-light-surface-subtle hover:text-primary-text"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sr-only">Clear</span>
          </button>
        )}

        {query.trim() && (
          <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 overflow-hidden rounded-2xl border border-border bg-light-surface shadow-xl">
            {results.length === 0 ? (
              <p className="px-4 py-3 text-sm text-secondary-text">
                No settings match “{query.trim()}”.
              </p>
            ) : (
              <ul className="max-h-80 overflow-y-auto py-1">
                {results.map((entry) => (
                  <li key={`${entry.section}-${entry.label}`}>
                    <button
                      type="button"
                      onClick={() => jumpTo(entry.section)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-light-surface-subtle"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="shrink-0 rounded-full border border-border bg-light-surface-subtle px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-secondary-text">
                          {SECTION_LABELS[entry.section]}
                        </span>
                        <span className="truncate text-sm font-medium text-primary-text">
                          {entry.label}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-primary-text">
                        Jump to section →
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start lg:gap-6">
        <nav
          aria-label="Settings sections"
          className="sticky top-0 hidden flex-col gap-0.5 lg:flex"
        >
          {SECTIONS.map((sectionItem) => {
            const active = activeSection === sectionItem.id;
            const Icon = sectionItem.icon;
            return (
              <button
                key={sectionItem.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => navigate(`/settings/${sectionItem.id}`)}
                className={cn(
                  'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors',
                  active
                    ? 'bg-accent text-accent-contrast shadow-sm'
                    : 'text-secondary-text hover:bg-light-surface-subtle hover:text-primary-text',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold">{sectionItem.label}</span>
                  <span
                    className={cn(
                      'block truncate text-[11px]',
                      active ? 'text-accent-contrast/70' : 'text-secondary-text',
                    )}
                  >
                    {sectionItem.description}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>

        <nav
          aria-label="Settings sections"
          className="no-scrollbar -mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:hidden"
        >
          {SECTIONS.map((sectionItem) => (
            <button
              key={sectionItem.id}
              type="button"
              aria-current={activeSection === sectionItem.id ? 'page' : undefined}
              onClick={() => navigate(`/settings/${sectionItem.id}`)}
              className={cn(
                'shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors',
                activeSection === sectionItem.id
                  ? 'border-accent bg-accent text-accent-contrast'
                  : 'border-border bg-light-surface text-secondary-text',
              )}
            >
              {sectionItem.label}
            </button>
          ))}
        </nav>

        <div className="min-w-0">{renderSection(activeSection)}</div>
      </div>
    </div>
  );
}
