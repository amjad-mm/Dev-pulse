import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  Check,
  Code2,
  Cpu,
  GraduationCap,
  Lock,
  Palette,
  Search,
  ShieldCheck,
  X,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { useUserSettings } from '../context/SettingsContext';
import type { LearningHubSettingsSectionId } from '../lib/settings-service';
import { AppearanceSection } from '../sections/AppearanceSection';
import { ArenaSection } from '../sections/ArenaSection';
import { AIEngineSection } from '../sections/AIEngineSection';
import { LearningHubSection } from '../sections/LearningHubSection';
import { NotificationsSection } from '../sections/NotificationsSection';
import { PrivacySection } from '../sections/PrivacySection';
import { SecuritySection } from '../sections/SecuritySection';

interface SettingsTab {
  id: LearningHubSettingsSectionId;
  label: string;
  icon: LucideIcon;
}

const TABS: SettingsTab[] = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'arena', label: 'Arena', icon: Code2 },
  { id: 'learning-hub', label: 'Learning Hub', icon: GraduationCap },
  { id: 'ai-engine', label: 'AI Engine', icon: Cpu },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'privacy', label: 'Privacy', icon: Lock },
  { id: 'security', label: 'Security', icon: ShieldCheck },
];

type SearchTarget = LearningHubSettingsSectionId | 'profile' | 'profile-career';

interface SearchEntry {
  label: string;
  target: SearchTarget;
  group: string;
  keywords: string;
}

const SEARCH_INDEX: SearchEntry[] = [
  { label: 'My Profile', target: 'profile', group: 'Profile', keywords: 'profile account identity' },
  { label: 'Career & Resume', target: 'profile-career', group: 'Profile', keywords: 'career resume cv skills' },
  { label: 'Interface Theme', target: 'appearance', group: 'Appearance', keywords: 'light dark system theme' },
  { label: 'Map 2D Lite', target: 'appearance', group: 'Appearance', keywords: 'map render graphics webgl' },
  { label: 'Hover Glow', target: 'appearance', group: 'Appearance', keywords: 'glow cursor effects' },
  { label: 'Motion Effects', target: 'appearance', group: 'Appearance', keywords: 'motion animation reduce' },
  { label: 'Layout Density', target: 'appearance', group: 'Appearance', keywords: 'comfortable compact spacing' },
  { label: 'Text Size', target: 'appearance', group: 'Appearance', keywords: 'default medium large font' },
  { label: 'Code Editor', target: 'arena', group: 'Arena', keywords: 'language font indentation wrap autosave' },
  { label: 'Study Goals', target: 'arena', group: 'Arena', keywords: 'xp goal 50 100 200' },
  { label: 'Difficulty', target: 'arena', group: 'Arena', keywords: 'beginner intermediate advanced' },
  { label: 'Default Track', target: 'learning-hub', group: 'Learning Hub', keywords: 'track frontend fullstack backend dsa filter' },
  { label: 'Default Sort', target: 'learning-hub', group: 'Learning Hub', keywords: 'sort recent popular unanswered' },
  { label: 'Guided Hints', target: 'learning-hub', group: 'Learning Hub', keywords: 'hints guidance tips' },
  { label: 'Compact Feed', target: 'learning-hub', group: 'Learning Hub', keywords: 'compact density feed cards' },
  { label: 'Active AI Provider', target: 'ai-engine', group: 'AI Engine', keywords: 'built-in free personal key' },
  { label: 'Personal API Key', target: 'ai-engine', group: 'AI Engine', keywords: 'gemini groq openrouter key' },
  { label: 'Test & Verify Key', target: 'ai-engine', group: 'AI Engine', keywords: 'verify validate api key' },
  { label: 'Closing Soon', target: 'notifications', group: 'Notifications', keywords: 'deadline saved roles alerts' },
  { label: 'Matching Roles', target: 'notifications', group: 'Notifications', keywords: 'jobs skills alerts' },
  { label: 'Daily Streak', target: 'notifications', group: 'Notifications', keywords: 'streak reminder' },
  { label: 'Replies & Mentions', target: 'notifications', group: 'Notifications', keywords: 'community comments' },
  { label: 'Show on Leaderboard', target: 'privacy', group: 'Privacy', keywords: 'visibility rank hide' },
  { label: 'Show Public Links', target: 'privacy', group: 'Privacy', keywords: 'github linkedin portfolio' },
  { label: 'Download My Data', target: 'privacy', group: 'Privacy', keywords: 'export json data' },
  { label: 'Clear Browser Cache', target: 'privacy', group: 'Privacy', keywords: 'cache local device' },
  { label: 'Account Email', target: 'security', group: 'Security', keywords: 'change email address' },
  { label: 'Password', target: 'security', group: 'Security', keywords: 'change password strength' },
  { label: 'Log Out & Devices', target: 'security', group: 'Security', keywords: 'logout all devices' },
  { label: 'Clear Tracked Applications', target: 'security', group: 'Security', keywords: 'danger applications' },
  { label: 'Reset Settings', target: 'security', group: 'Security', keywords: 'defaults preferences' },
  { label: 'Delete Account', target: 'security', group: 'Security', keywords: 'delete otp email' },
];

export interface SettingsModalProps {
  open: boolean;
  activeTab: LearningHubSettingsSectionId;
  onTabChange: (tab: LearningHubSettingsSectionId) => void;
  onClose: () => void;
  onNavigate?: (target: 'profile' | 'profile-career') => void;
}

function renderTab(tab: LearningHubSettingsSectionId) {
  switch (tab) {
    case 'appearance':
      return <AppearanceSection />;
    case 'arena':
      return <ArenaSection />;
    case 'learning-hub':
      return <LearningHubSection />;
    case 'ai-engine':
      return <AIEngineSection />;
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

/**
 * Expanded wide floating Settings sheet. The header (title, search, tabs) and
 * footer stay pinned; only the tab body scrolls. The active tab pill is
 * measured from the live DOM so it always lands on the correct tab.
 */
export function SettingsModal({
  open,
  activeTab,
  onTabChange,
  onClose,
  onNavigate,
}: SettingsModalProps) {
  const { saveStatus } = useUserSettings();
  const [query, setQuery] = useState('');
  const [pill, setPill] = useState({ left: 0, width: 0, ready: false });
  const railRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef(
    new Map<LearningHubSettingsSectionId, HTMLButtonElement>(),
  );
  const searchRef = useRef<HTMLInputElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const rail = railRef.current;
    if (!rail) return undefined;

    let frame = 0;
    const measure = () => {
      const active = tabRefs.current.get(activeTab);
      if (!active) return;
      if (rail.scrollWidth > rail.clientWidth + 1) {
        const targetLeft =
          active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2;
        rail.scrollLeft = Math.max(0, targetLeft);
      }
      setPill((prev) => {
        const next = {
          left: active.offsetLeft,
          width: active.offsetWidth,
          ready: true,
        };
        if (
          prev.ready &&
          prev.left === next.left &&
          prev.width === next.width
        ) {
          return prev;
        }
        return next;
      });
    };

    measure();
    frame = window.requestAnimationFrame(measure);

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(rail);
    rail
      .querySelectorAll<HTMLElement>('[data-settings-tab]')
      .forEach((tab) => observer?.observe(tab));

    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    let cancelled = false;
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
  }, [activeTab, open]);

  useEffect(() => {
    if (!open) return undefined;
    setQuery('');
    const timer = window.setTimeout(() => sectionRef.current?.focus(), 30);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (event.key !== 'Escape') return;
      const submodal = document.querySelector(
        '[data-safe-logout-open="true"], [data-dp-submodal="true"]',
      );
      if (submodal) return;
      if (query) {
        setQuery('');
        return;
      }
      onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, open, query]);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (target && searchWrapRef.current?.contains(target)) return;
      setQuery('');
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.scrollTo({ top: 0 });
  }, [activeTab, open]);

  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return [];
    return SEARCH_INDEX.filter(
      (entry) =>
        entry.label.toLowerCase().includes(term) ||
        entry.group.toLowerCase().includes(term) ||
        entry.keywords.includes(term),
    ).slice(0, 8);
  }, [query]);

  const jumpTo = useCallback(
    (target: SearchTarget) => {
      setQuery('');
      if (target === 'profile') {
        onNavigate?.('profile');
        return;
      }
      if (target === 'profile-career') {
        onNavigate?.('profile-career');
        return;
      }
      onTabChange(target);
    },
    [onNavigate, onTabChange],
  );

  if (!open) return null;

  return createPortal(
    <div className="dp-settings-overlay fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6">
      <div
        className="absolute inset-0"
        aria-hidden="true"
        onClick={onClose}
      />
      <section
        ref={sectionRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className="dp-settings-modal relative flex h-[86dvh] max-h-[calc(100dvh-1.5rem)] w-[92vw] max-w-[1160px] flex-col overflow-hidden rounded-[24px] border border-[color:var(--dp-card-border)] text-[var(--dp-text)] outline-none"
      >
        <header className="shrink-0 px-4 pt-4 sm:px-6 sm:pt-5">
          <div className="flex items-center gap-2 sm:items-start sm:gap-3">
            <h1
              id="settings-modal-title"
              className="min-w-0 shrink-0 truncate text-[21px] font-bold leading-none tracking-tight text-[var(--dp-text)] sm:text-[26px]"
            >
              Settings
            </h1>

            <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:flex-none sm:gap-2">
              <div
                ref={searchWrapRef}
                className="relative min-w-0 flex-1 sm:w-60 sm:flex-none"
              >
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-3.5 w-3.5 -translate-y-1/2 text-[var(--dp-text-secondary)]"
                  aria-hidden="true"
                />
                <input
                  ref={searchRef}
                  id="settings-modal-search"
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
                  placeholder="Search settings..."
                  aria-label="Search settings (Ctrl+K)"
                  className="h-9 w-full min-w-0 rounded-full border border-[color:var(--dp-inset-border)] bg-[var(--dp-input-bg)] pl-9 pr-3 text-[12.5px] text-[var(--dp-text)] outline-none transition-colors placeholder:text-[var(--dp-text-secondary)] focus:border-[color:var(--dp-accent)] focus:ring-2 focus:ring-[var(--dp-accent-soft)] sm:h-10 sm:w-60 sm:pr-16"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 items-center gap-1 sm:flex">
                  <kbd className="rounded-md border border-[color:var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-[0.3rem] py-[0.05rem] font-mono text-[10px] font-semibold leading-[1.4] text-[var(--dp-text-secondary)]">Ctrl</kbd>
                  <kbd className="rounded-md border border-[color:var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-[0.3rem] py-[0.05rem] font-mono text-[10px] font-semibold leading-[1.4] text-[var(--dp-text-secondary)]">K</kbd>
                </span>

                {query.trim() && (
                  <div className="absolute right-[-2.625rem] top-[calc(100%+8px)] z-40 w-[min(82vw,340px)] overflow-hidden rounded-2xl border border-[color:var(--dp-card-border)] bg-[var(--dp-card-bg-solid)] shadow-[var(--dp-shadow-card)] sm:right-0">
                    {results.length === 0 ? (
                      <p className="px-4 py-3 text-[12px] text-[var(--dp-text-secondary)]">
                        No settings match &ldquo;{query.trim()}&rdquo;.
                      </p>
                    ) : (
                      <ul className="max-h-72 overflow-y-auto py-1">
                        {results.map((entry) => (
                          <li key={`${entry.group}-${entry.label}`}>
                            <button
                              type="button"
                              onClick={() => jumpTo(entry.target)}
                              className="flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors hover:bg-[var(--dp-accent-soft)] focus-visible:bg-[var(--dp-accent-soft)] focus-visible:outline-none"
                            >
                              <span className="min-w-0">
                                <span className="block truncate text-[12.5px] font-semibold text-[var(--dp-text)]">
                                  {entry.label}
                                </span>
                                <span className="block text-[10.5px] text-[var(--dp-text-secondary)]">
                                  {entry.group}
                                </span>
                              </span>
                              <span className="shrink-0 text-[10.5px] font-semibold text-[var(--dp-text-secondary)]">
                                Jump
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close settings"
                className="dp-inset flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dp-text-secondary)] transition-colors hover:text-[var(--dp-accent)] active:scale-95 sm:h-10 sm:w-10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="relative mt-3 sm:mt-4">
            <div
              ref={railRef}
              role="tablist"
              aria-label="Settings sections"
              className="no-scrollbar dp-settings-rail dp-inset relative flex snap-x gap-1 overflow-x-auto rounded-full p-1.5"
            >
              <span
                aria-hidden="true"
                className="dp-settings-tab-pill pointer-events-none absolute bottom-1.5 left-0 top-1.5 rounded-full"
                style={{
                  width: pill.width,
                  transform: `translate3d(${pill.left}px, 0, 0)`,
                  opacity: pill.ready ? 1 : 0,
                  background: 'var(--dp-accent-grad)',
                  boxShadow: 'var(--dp-accent-glow)',
                }}
              />
              {TABS.map((tab) => {
                const active = tab.id === activeTab;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    ref={(node) => {
                      if (node) tabRefs.current.set(tab.id, node);
                      else tabRefs.current.delete(tab.id);
                    }}
                    type="button"
                    role="tab"
                    id={`settings-tab-${tab.id}`}
                    data-settings-tab={tab.id}
                    aria-selected={active}
                    aria-controls={`settings-panel-${tab.id}`}
                    onClick={() => {
                      if (!active) onTabChange(tab.id);
                    }}
                    className={cn(
                      'relative z-10 inline-flex min-h-11 min-w-[6.75rem] grow shrink-0 basis-0 snap-center items-center justify-center gap-2 whitespace-nowrap rounded-full px-3.5 py-2.5 text-[12.5px] font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent)] sm:min-h-10 sm:min-w-[7.25rem] sm:px-3 sm:py-2',
                      active
                        ? 'text-white'
                        : 'text-[var(--dp-text-secondary)] hover:text-[var(--dp-text)]',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-1 left-0 w-5 rounded-l-full bg-gradient-to-r from-[var(--dp-inset-bg)] to-transparent"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-1 right-0 w-5 rounded-r-full bg-gradient-to-l from-[var(--dp-inset-bg)] to-transparent"
            />
          </div>
        </header>

        <div
          ref={panelRef}
          id={`settings-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`settings-tab-${activeTab}`}
          className="dp-settings-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-5 pt-4 sm:px-6 sm:pb-6"
        >
          {renderTab(activeTab)}
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-[color:var(--dp-card-stroke)] px-4 py-3 sm:px-6">
          <span
            role="status"
            aria-live="polite"
            className={cn(
              'inline-flex items-center gap-1.5 text-[11.5px]',
              saveStatus === 'error'
                ? 'text-danger-text'
                : 'text-[var(--dp-text-secondary)]',
            )}
          >
            {saveStatus === 'error' ? (
              <span className="h-1.5 w-1.5 rounded-full bg-danger-strong" aria-hidden="true" />
            ) : (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {saveStatus === 'saving'
              ? 'Saving…'
              : saveStatus === 'error'
                ? 'Not saved'
                : 'Changes auto-saved'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="dp-btn-primary inline-flex h-9 items-center px-5 text-[12.5px] font-semibold active:scale-[0.985]"
          >
            Done
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
