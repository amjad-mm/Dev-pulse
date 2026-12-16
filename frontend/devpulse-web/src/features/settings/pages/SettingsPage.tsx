import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  Bell,
  Check,
  Code2,
  Lock,
  Palette,
  Search,
  ShieldCheck,
  X,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { useUserSettings } from '../context/SettingsContext';
import type { SettingsSectionId } from '../types';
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
  {
    id: 'appearance',
    label: 'Appearance',
    description: 'Theme, map rendering, motion',
    icon: Palette,
  },
  {
    id: 'arena',
    label: 'Arena',
    description: 'Editor defaults and XP goal',
    icon: Code2,
  },
  {
    id: 'notifications',
    label: 'Notifications',
    description: 'Alerts and email digest',
    icon: Bell,
  },
  {
    id: 'privacy',
    label: 'Privacy',
    description: 'Visibility and your data',
    icon: Lock,
  },
  {
    id: 'security',
    label: 'Security',
    description: 'Email, password, sessions',
    icon: ShieldCheck,
  },
];

type SearchTarget = SettingsSectionId | 'profile' | 'profile-career';

interface SearchEntry {
  label: string;
  target: SearchTarget;
  group: string;
  keywords: string;
}

const SEARCH_INDEX: SearchEntry[] = [
  // Profile jumps (identity + career live on /profile)
  {
    label: 'Avatar Vault',
    target: 'profile',
    group: 'Profile',
    keywords: 'avatar photo picture pixel vault illustrator',
  },
  {
    label: 'Bio & Personal Details',
    target: 'profile',
    group: 'Profile',
    keywords: 'bio about headline name username city personal details',
  },
  {
    label: 'Saved Resume',
    target: 'profile-career',
    group: 'Career',
    keywords: 'resume pdf upload preview edit delete career',
  },
  {
    label: 'Core Tech Stack',
    target: 'profile-career',
    group: 'Career',
    keywords: 'skills react typescript node python postgresql java docker aws',
  },
  {
    label: 'Job Discovery & Map Defaults',
    target: 'profile-career',
    group: 'Career',
    keywords: 'work mode map region radius quick mail tone jobs',
  },
  // Appearance
  {
    label: 'Theme',
    target: 'appearance',
    group: 'Appearance',
    keywords: 'light dark system mode appearance',
  },
  {
    label: 'Map rendering',
    target: 'appearance',
    group: 'Appearance',
    keywords: 'auto 3d lite 2d svg map',
  },
  {
    label: 'Cursor glow',
    target: 'appearance',
    group: 'Appearance',
    keywords: 'effects halo sheen pointer',
  },
  {
    label: 'Reduce motion',
    target: 'appearance',
    group: 'Appearance',
    keywords: 'animation accessibility motion',
  },
  {
    label: 'Layout density',
    target: 'appearance',
    group: 'Appearance',
    keywords: 'compact comfortable spacing density',
  },
  // Arena
  {
    label: 'Editor language',
    target: 'arena',
    group: 'Arena',
    keywords: 'javascript typescript python java sql code editor',
  },
  {
    label: 'Editor font size',
    target: 'arena',
    group: 'Arena',
    keywords: '13 14 16 px editor',
  },
  {
    label: 'Indentation',
    target: 'arena',
    group: 'Arena',
    keywords: 'tab size indent 2 4 spaces editor',
  },
  {
    label: 'Word wrap',
    target: 'arena',
    group: 'Arena',
    keywords: 'editor line wrap',
  },
  {
    label: 'Auto-save drafts',
    target: 'arena',
    group: 'Arena',
    keywords: 'editor autosave',
  },
  {
    label: 'Daily XP goal',
    target: 'arena',
    group: 'Arena',
    keywords: 'casual steady intensive 50 100 200 xp goal',
  },
  {
    label: 'Learning difficulty',
    target: 'arena',
    group: 'Arena',
    keywords: 'beginner intermediate advanced',
  },
  // Notifications
  {
    label: 'Closing-soon alerts',
    target: 'notifications',
    group: 'Notifications',
    keywords: 'career deadline saved jobs alerts',
  },
  {
    label: 'Matching openings',
    target: 'notifications',
    group: 'Notifications',
    keywords: 'career job alerts skills',
  },
  {
    label: 'Daily streak reminder',
    target: 'notifications',
    group: 'Notifications',
    keywords: 'arena streak midnight reminder',
  },
  {
    label: 'Weekly cohort rank',
    target: 'notifications',
    group: 'Notifications',
    keywords: 'leaderboard arena weekly',
  },
  {
    label: 'Replies and mentions',
    target: 'notifications',
    group: 'Notifications',
    keywords: 'community comments replies mentions',
  },
  {
    label: 'Email digest',
    target: 'notifications',
    group: 'Notifications',
    keywords: 'off weekly email digest',
  },
  // Privacy
  {
    label: 'Leaderboard visibility',
    target: 'privacy',
    group: 'Privacy',
    keywords: 'hide show rank leaderboard',
  },
  {
    label: 'Public profile links',
    target: 'privacy',
    group: 'Privacy',
    keywords: 'github linkedin portfolio visibility links',
  },
  {
    label: 'Private by default',
    target: 'privacy',
    group: 'Privacy',
    keywords: 'privacy data default private',
  },
  {
    label: 'Export data',
    target: 'privacy',
    group: 'Privacy',
    keywords: 'download json my data export',
  },
  {
    label: 'Clear device cache',
    target: 'privacy',
    group: 'Privacy',
    keywords: 'local storage device data cache clear',
  },
  // Security
  {
    label: 'Account email',
    target: 'security',
    group: 'Security',
    keywords: 'email change address account',
  },
  {
    label: 'Change password',
    target: 'security',
    group: 'Security',
    keywords: 'new password update current',
  },
  {
    label: 'Send reset email',
    target: 'security',
    group: 'Security',
    keywords: 'forgot password reset email',
  },
  {
    label: 'Active sessions',
    target: 'security',
    group: 'Security',
    keywords: 'devices sign out all sessions',
  },
  {
    label: 'Danger zone',
    target: 'security',
    group: 'Security',
    keywords: 'clear tracked applications reset preferences delete account',
  },
];

function isSectionId(value: string | undefined): value is SettingsSectionId {
  return Boolean(value) && SECTIONS.some((section) => section.id === value);
}

function renderSection(section: SettingsSectionId) {
  switch (section) {
    case 'appearance':
      return <AppearanceSection />;
    case 'arena':
      return <ArenaSection />;
    case 'notifications':
      return <NotificationsSection />;
    case 'privacy':
      return <PrivacySection />;
    case 'security':
      return <SecuritySection />;
    default:
      return <AppearanceSection />;
  }
}

export function SettingsPage() {
  useDocumentTitle('Settings');
  const { section } = useParams<{ section: string }>();
  const navigate = useNavigate();
  const { saveStatus } = useUserSettings();
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });
  const activeSection: SettingsSectionId = isSectionId(section)
    ? section
    : 'appearance';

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

  useLayoutEffect(() => {
    const container = tabsRef.current;
    if (!container) return undefined;
    let cancelled = false;
    const measure = () => {
      const active = container.querySelector<HTMLElement>(
        `[data-section-tab="${activeSection}"]`,
      );
      if (!active) return;
      setIndicator((prev) =>
        prev.left === active.offsetLeft && prev.width === active.offsetWidth
          ? prev
          : { left: active.offsetLeft, width: active.offsetWidth },
      );
    };
    measure();
    const frame = window.requestAnimationFrame(measure);
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(measure)
        : null;
    observer?.observe(container);
    // Re-measure when labels change width (e.g. once the web font lands).
    container
      .querySelectorAll<HTMLElement>('[data-section-tab]')
      .forEach((tab) => observer?.observe(tab));
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    void fonts?.ready.then(() => {
      if (!cancelled) measure();
    });
    window.addEventListener('resize', measure);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [activeSection]);

  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return [];
    return SEARCH_INDEX.filter(
      (entry) =>
        entry.label.toLowerCase().includes(term) ||
        entry.keywords.toLowerCase().includes(term) ||
        entry.group.toLowerCase().includes(term),
    ).slice(0, 8);
  }, [query]);

  const jumpTo = useCallback(
    (target: SearchTarget) => {
      setQuery('');
      if (target === 'profile') {
        navigate('/profile');
        return;
      }
      if (target === 'profile-career') {
        navigate('/profile?tab=career');
        return;
      }
      if (target !== activeSection) {
        navigate(`/settings/${target}`);
      }
      window.setTimeout(() => {
        document
          .getElementById(`settings-${target}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    },
    [activeSection, navigate],
  );

  if (!isSectionId(section)) {
    return <Navigate to="/settings/appearance" replace />;
  }

  return (
    <div className="mx-auto w-full max-w-[1180px] pb-10">
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold leading-tight tracking-tight text-primary-text">
            Settings
          </h1>
          <p className="mt-1 text-[12.5px] leading-relaxed text-secondary-text">
            Appearance, Arena defaults, notifications, privacy, and security.
          </p>
        </div>
        {saveStatus !== 'idle' && (
          <span
            role="status"
            aria-live="polite"
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
              saveStatus === 'saved'
                ? 'border-success-border bg-success-surface text-success-text'
                : saveStatus === 'saving'
                  ? 'border-border bg-light-surface-subtle text-secondary-text'
                  : 'border-danger-border bg-danger-surface text-danger-text',
            )}
          >
            {saveStatus === 'saved' ? (
              <Check className="h-3 w-3" aria-hidden="true" />
            ) : (
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  saveStatus === 'saving'
                    ? 'animate-pulse bg-secondary-text'
                    : 'bg-danger-strong',
                )}
                aria-hidden="true"
              />
            )}
            {saveStatus === 'saved'
              ? 'Saved'
              : saveStatus === 'saving'
                ? 'Saving…'
                : 'Not saved'}
          </span>
        )}
      </header>

      {/* One sticky surface: Ctrl+K search plus the gliding tab pill bar. */}
      <div className="sticky top-0 z-30 -mx-1 mb-5 px-1 pt-1">
        <div className="settings-glass rounded-2xl border border-border p-2 shadow-[0_18px_44px_-32px_rgba(0,0,0,0.35)]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary-text"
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
                  jumpTo(results[0].target);
                }
              }}
              placeholder="Search settings…"
              aria-label="Search settings (Ctrl+K)"
              className="h-9 w-full rounded-xl border border-border bg-light-surface pl-9 pr-16 text-[13px] text-primary-text placeholder:text-secondary-text outline-none transition-colors duration-150 focus:border-primary-text"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1">
              <kbd className="settings-search-kbd">Ctrl</kbd>
              <kbd className="settings-search-kbd">K</kbd>
            </span>
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  searchRef.current?.focus();
                }}
                aria-label="Clear settings search"
                className="absolute right-14 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-lg text-secondary-text transition-colors duration-150 hover:bg-light-surface-subtle hover:text-primary-text"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            {query.trim() && (
              <div className="settings-glass absolute left-0 right-0 top-[calc(100%+8px)] z-40 overflow-hidden rounded-xl border border-border shadow-xl">
                {results.length === 0 ? (
                  <p className="px-4 py-3 text-[12.5px] text-secondary-text">
                    No settings match &ldquo;{query.trim()}&rdquo;.
                  </p>
                ) : (
                  <ul className="max-h-80 overflow-y-auto py-1">
                    {results.map((entry) => (
                      <li key={`${entry.group}-${entry.label}`}>
                        <button
                          type="button"
                          onClick={() => jumpTo(entry.target)}
                          className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors duration-150 hover:bg-light-surface-subtle active:scale-[0.985]"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="shrink-0 rounded-full border border-border bg-light-surface-subtle px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-secondary-text">
                              {entry.group}
                            </span>
                            <span className="truncate text-[13px] font-medium text-primary-text">
                              {entry.label}
                            </span>
                          </span>
                          <span className="shrink-0 text-[11.5px] font-semibold text-secondary-text">
                            Jump →
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div
            ref={tabsRef}
            role="tablist"
            aria-label="Settings sections"
            className="no-scrollbar relative mt-2 flex gap-1 overflow-x-auto rounded-xl bg-light-surface-subtle/70 p-1"
          >
            <span
              className="settings-tab-indicator pointer-events-none absolute bottom-1 left-0 top-1 rounded-[9px] bg-accent shadow-sm"
              style={{
                width: indicator.width,
                transform: `translate3d(${indicator.left}px, 0, 0)`,
              }}
              aria-hidden="true"
            />
            {SECTIONS.map((sectionItem) => {
              const active = activeSection === sectionItem.id;
              return (
                <button
                  key={sectionItem.id}
                  type="button"
                  role="tab"
                  data-section-tab={sectionItem.id}
                  aria-selected={active}
                  aria-controls={`settings-${sectionItem.id}`}
                  title={sectionItem.description}
                  onClick={() => {
                    if (!active) navigate(`/settings/${sectionItem.id}`);
                  }}
                  className={cn(
                    'relative z-10 inline-flex shrink-0 items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-[12.5px] font-semibold transition-colors duration-200 active:scale-[0.985]',
                    active
                      ? 'text-accent-contrast'
                      : 'text-secondary-text hover:text-primary-text',
                  )}
                >
                  <sectionItem.icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {sectionItem.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div
        id={`settings-${activeSection}`}
        className="settings-anchor min-w-0 bento-enter"
        role="tabpanel"
      >
        {renderSection(activeSection)}
      </div>
    </div>
  );
}
