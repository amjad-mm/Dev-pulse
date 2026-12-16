import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  AlertCircle,
  Briefcase,
  Database,
  LayoutDashboard,
  Lock,
  Menu,
  Monitor,
  Moon,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Ticket,
  User,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import '../super-admin.css';
import {
  fetchOverviewStats,
  signInAsSuperAdmin,
  verifySuperAdminSession,
} from '../lib/super-admin-service';
import { getErrorMessage } from '../lib/format';
import type {
  AdminControlsSubTab,
  AdminGateResult,
  AdminIdentity,
  AdminTab,
  AdminThemeMode,
  OverviewStats,
} from '../types';
import { AuditControlsTab } from './AuditControlsTab';
import { JobsScraperTab } from './JobsScraperTab';
import { OverviewTab } from './OverviewTab';
import { StorageHealthTab } from './StorageHealthTab';
import { SupportTicketsTab } from './SupportTicketsTab';
import { UsersRolesTab } from './UsersRolesTab';
import { Spinner } from './ui';

const THEME_STORAGE_KEY = 'devpulse_admin_theme_v1';
const MOBILE_SIDEBAR_ID = 'super-admin-mobile-sidebar';

type GateStatus = 'checking' | 'locked' | 'blocked' | 'verified';

interface TabMeta {
  label: string;
  title: string;
  subtitle: string;
  icon: LucideIcon;
}

const TAB_META: Record<AdminTab, TabMeta> = {
  overview: {
    label: 'Overview',
    title: 'Command Center',
    subtitle: 'Live platform telemetry and daily Super Admin operations.',
    icon: LayoutDashboard,
  },
  tickets: {
    label: 'Support Tickets',
    title: 'Support Tickets',
    subtitle: 'Review, reply to, and resolve real user reports.',
    icon: Ticket,
  },
  jobs: {
    label: 'Jobs & Scraper',
    title: 'Jobs & Scraper',
    subtitle: 'Audit verified roles and monitor live scraper runs.',
    icon: Briefcase,
  },
  users: {
    label: 'Users',
    title: 'Users',
    subtitle: 'User directory, account health, and deletion requests.',
    icon: Users,
  },
  storage: {
    label: 'Storage',
    title: 'Storage',
    subtitle: 'Database footprint and safe cleanup controls.',
    icon: Database,
  },
  controls: {
    label: 'Controls',
    title: 'Platform Controls',
    subtitle: 'Global banner, maintenance mode, and module kill switches.',
    icon: SlidersHorizontal,
  },
};

const NAV_ITEMS: Array<{ tab: AdminTab; label: string; icon: LucideIcon }> = [
  { tab: 'overview', label: 'Overview', icon: LayoutDashboard },
  { tab: 'tickets', label: 'Support Tickets', icon: Ticket },
  { tab: 'jobs', label: 'Jobs & Scraper', icon: Briefcase },
  { tab: 'users', label: 'Users', icon: Users },
  { tab: 'storage', label: 'Storage', icon: Database },
  { tab: 'controls', label: 'Controls', icon: SlidersHorizontal },
];

const THEME_OPTIONS: Array<{
  value: AdminThemeMode;
  label: string;
  icon: LucideIcon;
}> = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

function readStoredTheme(): AdminThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') {
      return stored;
    }
  } catch {
    // Ignore storage access errors (private mode / blocked storage).
  }
  return 'light';
}

function systemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function SidebarPanel({
  identity,
  activeTab,
  stats,
  onSelectTab,
  onClose,
  onCloseMobile,
}: {
  identity: AdminIdentity;
  activeTab: AdminTab;
  stats: OverviewStats | null;
  onSelectTab: (tab: AdminTab) => void;
  onClose: () => void;
  onCloseMobile?: () => void;
}) {
  const openTickets = stats?.tickets_open ?? 0;
  const pendingDeletions = stats?.deletion_pending ?? 0;

  return (
    <div className="flex h-full w-full flex-col bg-[var(--sa-surface)]">
      <div className="flex items-center justify-between gap-2 px-4 pb-3 pt-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-[15px] font-bold tracking-tight text-[var(--sa-text)]">
            DevPulse
          </span>
          <span className="sa-pill sa-pill-rose !px-2 !py-0.5 !text-[9px] !font-bold !uppercase !tracking-[0.08em]">
            SUPER ADMIN
          </span>
        </div>
        {onCloseMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="sa-icon-btn lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <div className="px-3 pb-2 pt-1">
        <p className="px-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--sa-text-muted)]">
          Command Center
        </p>
      </div>

      <nav
        aria-label="Super Admin sections"
        className="flex-1 space-y-1 overflow-y-auto px-3 py-1"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.tab;
          let badge: ReactNode = null;
          if (item.tab === 'tickets' && openTickets > 0) {
            badge = (
              <span
                className="sa-nav-badge sa-nav-badge-ticket"
                title={`${openTickets} open support ticket${openTickets === 1 ? '' : 's'}`}
              >
                {openTickets > 99 ? '99+' : openTickets}
              </span>
            );
          } else if (item.tab === 'users' && pendingDeletions > 0) {
            badge = (
              <span
                className="sa-nav-badge sa-nav-badge-danger"
                title={`${pendingDeletions} pending deletion request${pendingDeletions === 1 ? '' : 's'}`}
              >
                {pendingDeletions > 99 ? '99+' : pendingDeletions}
              </span>
            );
          }

          return (
            <button
              key={item.tab}
              type="button"
              onClick={() => onSelectTab(item.tab)}
              data-active={isActive}
              aria-current={isActive ? 'page' : undefined}
              className="sa-nav-item"
            >
              <Icon className="sa-nav-icon h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
              {badge}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-[var(--sa-border)] p-3">
        <div className="mb-2.5 flex items-center gap-2 px-1">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
            <User className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p
              className="truncate text-[11px] font-semibold text-[var(--sa-text)]"
              title={identity.email || identity.full_name || 'Super Admin'}
            >
              {identity.email || 'Super Admin'}
            </p>
            <p className="truncate text-[10px] text-[var(--sa-text-muted)]">
              {identity.full_name || 'Server verified'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="sa-btn sa-btn-secondary w-full !justify-start !py-2 !text-xs"
        >
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Lock &amp; Exit (Esc)
        </button>
      </div>
    </div>
  );
}

export default function SuperAdminOverlay({
  onClose,
}: {
  onClose: () => void;
}) {
  // Theme state is strictly scoped to this overlay wrapper.
  const [themeMode, setThemeMode] = useState<AdminThemeMode>(readStoredTheme);
  const [prefersDark, setPrefersDark] = useState<boolean>(systemPrefersDark);

  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    } catch {
      // Ignore storage access errors.
    }
  }, [themeMode]);

  useEffect(() => {
    if (themeMode !== 'system' || typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => setPrefersDark(media.matches);
    handleChange();
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, [themeMode]);

  const resolvedTheme: 'light' | 'dark' =
    themeMode === 'system' ? (prefersDark ? 'dark' : 'light') : themeMode;

  // Lock page scroll while the overlay is mounted; restore cleanly on exit.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Server-verified unlock gate (admin-gate Edge Function + RPC fallback).
  const [gateStatus, setGateStatus] = useState<GateStatus>('checking');
  const [identity, setIdentity] = useState<AdminIdentity | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [gateError, setGateError] = useState<string | null>(null);
  const [attemptsRemaining, setAttemptsRemaining] = useState<number | null>(
    null,
  );
  const [signInBusy, setSignInBusy] = useState(false);

  const applyGateResult = useCallback((result: AdminGateResult) => {
    if (result.ok && result.identity) {
      setIdentity(result.identity);
      setGateError(null);
      setAttemptsRemaining(null);
      setGateStatus('verified');
      return;
    }

    setIdentity(null);
    setGateError(
      result.error || 'This account is not authorized as Super Admin.',
    );
    setAttemptsRemaining(
      typeof result.attemptsRemaining === 'number'
        ? Math.max(0, Math.floor(result.attemptsRemaining))
        : null,
    );
    setGateStatus(result.locked ? 'blocked' : 'locked');
  }, []);

  const checkAccess = useCallback(async () => {
    setGateStatus('checking');
    const result = await verifySuperAdminSession();
    applyGateResult(result);
  }, [applyGateResult]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const result = await verifySuperAdminSession();
      if (!cancelled) applyGateResult(result);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [applyGateResult]);

  const handleSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (signInBusy) return;

    setGateError(null);
    setAttemptsRemaining(null);
    if (!email.trim()) {
      setGateError('Enter your Super Admin email address.');
      return;
    }
    if (!password) {
      setGateError('Enter your Super Admin password.');
      return;
    }

    setSignInBusy(true);
    try {
      const result = await signInAsSuperAdmin(email, password);
      setPassword('');
      applyGateResult(result);
    } catch (error) {
      setGateError(
        getErrorMessage(error, 'Unable to sign in as Super Admin.'),
      );
    } finally {
      setSignInBusy(false);
    }
  };

  // Navigation + shared live counts.
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [controlsSubTab, setControlsSubTab] =
    useState<AdminControlsSubTab>('platform');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [overviewStats, setOverviewStats] = useState<OverviewStats | null>(null);

  const [refreshToken, setRefreshToken] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const syncTimeoutRef = useRef<number | null>(null);

  const refreshOverview = useCallback(async () => {
    try {
      const stats = await fetchOverviewStats();
      setOverviewStats(stats);
    } catch {
      // Badge counts are best-effort; individual tabs surface their own errors.
    }
  }, []);

  useEffect(() => {
    if (gateStatus !== 'verified') return;
    void refreshOverview();
  }, [gateStatus, refreshOverview]);

  useEffect(() => {
    return () => {
      if (syncTimeoutRef.current !== null) {
        window.clearTimeout(syncTimeoutRef.current);
      }
    };
  }, []);

  // Track child dialogs so Esc only closes the overlay when no modal is open.
  const childModalOpenRef = useRef(false);
  const handleChildModalOpenChange = useCallback((open: boolean) => {
    childModalOpenRef.current = open;
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (childModalOpenRef.current) return;
      if (mobileNavOpen) {
        setMobileNavOpen(false);
        return;
      }
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileNavOpen, onClose]);

  const handleSelectTab = useCallback((tab: AdminTab) => {
    if (tab === 'controls') setControlsSubTab('platform');
    setActiveTab(tab);
    setMobileNavOpen(false);
  }, []);

  const handleOpenTicket = useCallback((ticketId: string) => {
    setSelectedTicketId(ticketId);
    setActiveTab('tickets');
    setMobileNavOpen(false);
  }, []);

  const handleOpenTicketQueue = useCallback(() => {
    setSelectedTicketId(null);
    setActiveTab('tickets');
    setMobileNavOpen(false);
  }, []);

  const handleOpenControls = useCallback(() => {
    setControlsSubTab('platform');
    setActiveTab('controls');
    setMobileNavOpen(false);
  }, []);

  const handleOpenSecurity = useCallback(() => {
    setControlsSubTab('access');
    setActiveTab('controls');
    setMobileNavOpen(false);
  }, []);

  const handleSelectTicket = useCallback((ticketId: string | null) => {
    setSelectedTicketId(ticketId);
  }, []);

  const handleStatsLoaded = useCallback((stats: OverviewStats) => {
    setOverviewStats(stats);
  }, []);

  const handleOverviewChanged = useCallback(() => {
    void refreshOverview();
  }, [refreshOverview]);

  const handleSyncNow = () => {
    if (syncing) return;
    setSyncing(true);
    setRefreshToken((token) => token + 1);
    void refreshOverview();
    if (syncTimeoutRef.current !== null) {
      window.clearTimeout(syncTimeoutRef.current);
    }
    syncTimeoutRef.current = window.setTimeout(() => {
      setSyncing(false);
      syncTimeoutRef.current = null;
    }, 800);
  };

  const rootClassName = `super-admin-root fixed inset-0 z-[100] isolate overflow-hidden ${
    resolvedTheme === 'dark' ? 'admin-dark' : ''
  }`;

  return (
    <div
      className={rootClassName}
      data-admin-theme={resolvedTheme}
      role="dialog"
      aria-modal="true"
      aria-label="DevPulse Super Admin Command Center"
    >
      {gateStatus === 'checking' ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-4">
          <Spinner className="h-7 w-7 text-[var(--sa-primary)]" />
          <p className="text-xs font-medium text-[var(--sa-text-muted)]">
            Verifying Super Admin session…
          </p>
        </div>
      ) : gateStatus === 'locked' || gateStatus === 'blocked' ? (
        <div className="flex h-full w-full items-center justify-center overflow-y-auto p-4">
          <div className="sa-rise-in sa-card relative w-full max-w-md overflow-hidden p-6 shadow-[var(--sa-shadow)] sm:p-7">
            <button
              type="button"
              onClick={onClose}
              className="sa-icon-btn absolute right-3 top-3"
              aria-label="Cancel and close Super Admin overlay"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex flex-col items-center text-center">
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${
                  gateStatus === 'blocked'
                    ? 'border-[var(--sa-danger-border)] bg-[var(--sa-danger-bg)] text-[var(--sa-danger-text)]'
                    : 'border-[var(--sa-rose-border)] bg-[var(--sa-rose-bg)] text-[var(--sa-rose-text)]'
                }`}
              >
                {gateStatus === 'blocked' ? (
                  <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <Shield className="h-6 w-6" aria-hidden="true" />
                )}
              </div>
              <span
                className={`sa-pill mt-4 !px-2.5 !py-1 !text-[10px] !font-bold !uppercase !tracking-[0.08em] ${
                  gateStatus === 'blocked'
                    ? 'sa-pill-danger'
                    : 'sa-pill-rose'
                }`}
              >
                {gateStatus === 'blocked'
                  ? 'IP LOCKED · 3 FAILED ATTEMPTS'
                  : 'STEALTH ACCESS · CTRL + SHIFT + A'}
              </span>
              <h1 className="mt-3 text-xl font-bold tracking-tight text-[var(--sa-text)] sm:text-2xl">
                {gateStatus === 'blocked'
                  ? 'Access locked for this IP'
                  : 'DevPulse Super Admin'}
              </h1>
              <p className="mt-2 max-w-sm text-xs leading-relaxed text-[var(--sa-text-muted)]">
                {gateStatus === 'blocked'
                  ? 'Three failed Super Admin attempts were recorded from this network. Another Super Admin must approve this IP in Controls → IP lock registry before access is restored.'
                  : 'Restricted command center for platform operations. Sign in with a server-verified Super Admin account to continue.'}
              </p>
            </div>

            <form onSubmit={(event) => void handleSignIn(event)} className="mt-6 space-y-4" noValidate>
              {gateError ? (
                <div
                  role="alert"
                  className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                    gateStatus === 'blocked'
                      ? 'border-[var(--sa-danger-border)] bg-[var(--sa-danger-bg)] text-[var(--sa-danger-text)]'
                      : 'border-[var(--sa-warning-border)] bg-[var(--sa-warning-bg)] text-[var(--sa-warning-text)]'
                  }`}
                >
                  {gateStatus === 'blocked' ? (
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1 break-words">
                    {gateError}
                    {attemptsRemaining !== null && gateStatus !== 'blocked' ? (
                      <span className="mt-1 block font-semibold">
                        {attemptsRemaining} attempt
                        {attemptsRemaining === 1 ? '' : 's'} remaining before
                        this IP is locked.
                      </span>
                    ) : null}
                  </span>
                </div>
              ) : null}

              <div>
                <label htmlFor="super-admin-email" className="sa-label">
                  Email address
                </label>
                <input
                  id="super-admin-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={signInBusy}
                  placeholder="admin@devpulse.app"
                  className="sa-input !py-2.5"
                  required
                />
              </div>

              <div>
                <label htmlFor="super-admin-password" className="sa-label">
                  Password
                </label>
                <input
                  id="super-admin-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={signInBusy}
                  placeholder="Enter your password"
                  className="sa-input !py-2.5"
                  required
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void checkAccess()}
                  disabled={signInBusy}
                  className="sa-btn sa-btn-ghost !px-2.5 !py-1.5 !text-[11px]"
                  title="Re-run the server-side access check for this IP"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Re-check access
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={signInBusy}
                    className="sa-btn sa-btn-secondary"
                  >
                    Cancel (Esc)
                  </button>
                  <button
                    type="submit"
                    disabled={signInBusy}
                    className="sa-btn sa-btn-primary"
                  >
                    {signInBusy ? (
                      <Spinner className="h-3.5 w-3.5" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {signInBusy ? 'Verifying…' : 'Sign In'}
                  </button>
                </div>
              </div>
            </form>

            <p className="mt-5 border-t border-[var(--sa-border)] pt-4 text-center text-[10px] leading-relaxed text-[var(--sa-text-muted)]">
              Protected by the admin-gate Edge Function: email whitelist check,
              real Supabase password verification, and a server-enforced
              3-strike IP lock. Every attempt is written to admin_access_logs.
            </p>
          </div>
        </div>
      ) : identity ? (
        <div className="flex h-full w-full">
          {/* Desktop sidebar (fixed 232px) */}
          <aside className="hidden w-[232px] shrink-0 border-r border-[var(--sa-border)] lg:block">
            <SidebarPanel
              identity={identity}
              activeTab={activeTab}
              stats={overviewStats}
              onSelectTab={handleSelectTab}
              onClose={onClose}
            />
          </aside>

          {/* Mobile navigation drawer */}
          {mobileNavOpen ? (
            <div className="fixed inset-0 z-40 lg:hidden">
              <div
                className="sa-fade-in absolute inset-0 bg-[var(--sa-overlay-backdrop)] backdrop-blur-[2px]"
                onClick={() => setMobileNavOpen(false)}
                aria-hidden="true"
              />
              <div
                id={MOBILE_SIDEBAR_ID}
                className="sa-rise-in relative z-10 h-full w-[232px] border-r border-[var(--sa-border)] shadow-[var(--sa-shadow)]"
              >
                <SidebarPanel
                  identity={identity}
                  activeTab={activeTab}
                  stats={overviewStats}
                  onSelectTab={handleSelectTab}
                  onClose={onClose}
                  onCloseMobile={() => setMobileNavOpen(false)}
                />
              </div>
            </div>
          ) : null}

          <div className="flex min-w-0 flex-1 flex-col">
            {/* Top bar */}
            <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-b border-[var(--sa-border)] bg-[var(--sa-surface)] px-4 py-3 sm:px-5">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(true)}
                  className="sa-icon-btn -ml-1 shrink-0 lg:hidden"
                  aria-label="Open navigation menu"
                  aria-controls={MOBILE_SIDEBAR_ID}
                  aria-expanded={mobileNavOpen}
                >
                  <Menu className="h-4.5 w-4.5" />
                </button>
                <div className="min-w-0">
                  <h1 className="truncate text-sm font-bold tracking-tight text-[var(--sa-text)] sm:text-[15px]">
                    {TAB_META[activeTab].title}
                  </h1>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--sa-text-muted)]">
                    {TAB_META[activeTab].subtitle}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="sa-segment"
                  role="group"
                  aria-label="Super Admin theme"
                >
                  {THEME_OPTIONS.map((option) => {
                    const Icon = option.icon;
                    const active = themeMode === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setThemeMode(option.value)}
                        data-active={active}
                        aria-pressed={active}
                        title={`${option.label} theme`}
                        className="sa-segment-btn"
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">{option.label}</span>
                        <span className="sr-only sm:hidden">{option.label}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleSyncNow}
                  disabled={syncing}
                  className="sa-btn sa-btn-secondary !px-3 !py-1.5 !text-xs"
                  title="Refresh live data from Supabase"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Sync Now
                </button>

                <span
                  className="sa-pill sa-pill-success !px-2.5 !py-1.5"
                  title="Row Level Security and server-side verification are active"
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  RLS Verified
                </span>
              </div>
            </header>

            {/* Active tab */}
            <main className="min-h-0 flex-1 overflow-hidden">
              {activeTab === 'overview' ? (
                <OverviewTab
                  refreshToken={refreshToken}
                  onOpenTicket={handleOpenTicket}
                  onOpenTicketQueue={handleOpenTicketQueue}
                  onOpenControls={handleOpenControls}
                  onOpenSecurity={handleOpenSecurity}
                  onStatsLoaded={handleStatsLoaded}
                />
              ) : activeTab === 'tickets' ? (
                <SupportTicketsTab
                  refreshToken={refreshToken}
                  selectedTicketId={selectedTicketId}
                  onSelectTicket={handleSelectTicket}
                  onOverviewChanged={handleOverviewChanged}
                />
              ) : activeTab === 'jobs' ? (
                <JobsScraperTab
                  refreshToken={refreshToken}
                  onOverviewChanged={handleOverviewChanged}
                  onModalOpenChange={handleChildModalOpenChange}
                />
              ) : activeTab === 'users' ? (
                <UsersRolesTab
                  refreshToken={refreshToken}
                  currentAdminId={identity.user_id}
                  onOverviewChanged={handleOverviewChanged}
                  onModalOpenChange={handleChildModalOpenChange}
                />
              ) : activeTab === 'storage' ? (
                <StorageHealthTab
                  refreshToken={refreshToken}
                  onOverviewChanged={handleOverviewChanged}
                  onModalOpenChange={handleChildModalOpenChange}
                />
              ) : (
                <AuditControlsTab
                  refreshToken={refreshToken}
                  initialSubTab={controlsSubTab}
                  onOverviewChanged={handleOverviewChanged}
                  onModalOpenChange={handleChildModalOpenChange}
                />
              )}
            </main>
          </div>
        </div>
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-4">
          <Spinner className="h-7 w-7 text-[var(--sa-primary)]" />
          <p className="text-xs font-medium text-[var(--sa-text-muted)]">
            Verifying Super Admin session…
          </p>
        </div>
      )}
    </div>
  );
}
