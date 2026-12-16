import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Globe,
  History,
  KeyRound,
  Mail,
  Megaphone,
  RefreshCw,
  Save,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Unlock,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import {
  fetchAccessLogs,
  fetchAiUsageSummary,
  fetchIpLocks,
  fetchPlatformControls,
  fetchRecentAuditLogs,
  fetchWhitelistedEmails,
  manageIpLock,
  updatePlatformControls,
  type PlatformControlsPatch,
} from '../lib/super-admin-service';
import {
  formatActionLabel,
  formatDateTime,
  formatLabel,
  formatRelativeTime,
  formatUnknownValue,
  getErrorMessage,
} from '../lib/format';
import type {
  AdminAccessLogRow,
  AdminAuditLogRow,
  AdminControlsSubTab,
  AdminIpLockRow,
  AiUsageSummary,
  PlatformControls,
  WhitelistedAdminRow,
} from '../types';
import {
  EmptyState,
  ErrorBanner,
  Modal,
  Spinner,
  ToastView,
  useToast,
} from './ui';

interface AuditControlsTabProps {
  refreshToken: number;
  initialSubTab?: AdminControlsSubTab;
  onOverviewChanged?: () => void;
  onModalOpenChange?: (open: boolean) => void;
}

const EDITABLE_KEYS = [
  'banner_enabled',
  'banner_message',
  'banner_style',
  'maintenance_mode',
  'maintenance_message',
  'enable_career_hub',
  'enable_prep_kit_ai',
  'enable_support_submissions',
  'strict_ai_rate_limit',
] as const;

type EditableKey = (typeof EDITABLE_KEYS)[number];

const BANNER_STYLES: Array<{
  value: PlatformControls['banner_style'];
  label: string;
}> = [
  { value: 'info', label: 'Info' },
  { value: 'success', label: 'Success' },
  { value: 'warning', label: 'Warning' },
];

const SUB_TABS: Array<{
  id: AdminControlsSubTab;
  label: string;
  icon: LucideIcon;
}> = [
  {
    id: 'platform',
    label: 'Platform Controls',
    icon: SlidersHorizontal,
  },
  {
    id: 'access',
    label: 'Access & IP Security',
    icon: Shield,
  },
  {
    id: 'audit',
    label: 'AI Telemetry & Audit Log',
    icon: Sparkles,
  },
];

function bannerPreviewClass(style: PlatformControls['banner_style']): string {
  if (style === 'success') {
    return 'border-[var(--sa-success-border)] bg-[var(--sa-success-bg)] text-[var(--sa-success-text)]';
  }
  if (style === 'warning') {
    return 'border-[var(--sa-warning-border)] bg-[var(--sa-warning-bg)] text-[var(--sa-warning-text)]';
  }
  return 'border-[var(--sa-info-border)] bg-[var(--sa-info-bg)] text-[var(--sa-info-text)]';
}

function outcomePillClass(outcome: AdminAccessLogRow['outcome']): string {
  if (outcome === 'success') return 'sa-pill sa-pill-success';
  if (outcome === 'blocked_ip') return 'sa-pill sa-pill-danger';
  if (outcome === 'not_whitelisted') return 'sa-pill sa-pill-rose';
  return 'sa-pill sa-pill-warning';
}

function outcomeLabel(outcome: AdminAccessLogRow['outcome']): string {
  if (outcome === 'success') return 'Success';
  if (outcome === 'blocked_ip') return 'IP Blocked';
  if (outcome === 'not_whitelisted') return 'Not whitelisted';
  return 'Wrong password';
}

function ipStatusPillClass(status: AdminIpLockRow['status']): string {
  if (status === 'blocked') return 'sa-pill sa-pill-danger';
  if (status === 'approved') return 'sa-pill sa-pill-success';
  return 'sa-pill sa-pill-warning';
}

function auditTargetLabel(log: AdminAuditLogRow): string {
  const metadata = log.metadata ?? {};
  const title = metadata.title;
  if (typeof title === 'string' && title.trim()) return title.trim();
  const ticketCode = metadata.ticket_code;
  const base = formatLabel(log.target_type || 'system');
  if (typeof ticketCode === 'string' && ticketCode.trim()) {
    return `${base} · ${ticketCode.startsWith('#') ? ticketCode : `#${ticketCode}`}`;
  }
  if (log.target_id) {
    const shortId =
      log.target_id.length > 12
        ? `${log.target_id.slice(0, 8)}…`
        : log.target_id;
    return `${base} · ${shortId}`;
  }
  return base;
}

function summarizeAuditDetails(details: Record<string, unknown>): string {
  const entries = Object.entries(details ?? {}).filter(
    ([, value]) => value !== null && value !== undefined && value !== '',
  );
  if (entries.length === 0) return '—';
  return entries
    .slice(0, 3)
    .map(([key, value]) => {
      const label = formatLabel(key);
      if (Array.isArray(value)) {
        return `${label}: ${value.map((item) => String(item)).join(', ')}`;
      }
      if (typeof value === 'object' && value !== null) {
        try {
          return `${label}: ${JSON.stringify(value)}`;
        } catch {
          return `${label}: —`;
        }
      }
      return `${label}: ${String(value)}`;
    })
    .join(' · ');
}

function Toggle({
  checked,
  onChange,
  label,
  description,
  tone = 'primary',
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description: string;
  tone?: 'primary' | 'success' | 'danger';
  disabled?: boolean;
}) {
  const checkedClass =
    tone === 'danger'
      ? 'border-[var(--sa-danger-border)] bg-[var(--sa-danger-text)]'
      : tone === 'success'
        ? 'border-[var(--sa-success-text)] bg-[var(--sa-success-text)]'
        : 'border-[var(--sa-primary)] bg-[var(--sa-primary)]';
  return (
    <div className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[var(--sa-text)]">{label}</p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--sa-text-muted)]">
          {description}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-5.5 w-10 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
          checked
            ? checkedClass
            : 'border-[var(--sa-border-strong)] bg-[var(--sa-surface-2)]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-[1.15rem]' : 'translate-x-[0.15rem]'
          }`}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

export function AuditControlsTab({
  refreshToken,
  initialSubTab = 'platform',
  onOverviewChanged,
  onModalOpenChange,
}: AuditControlsTabProps) {
  const [activeSubTab, setActiveSubTab] =
    useState<AdminControlsSubTab>(initialSubTab);

  const [controls, setControls] = useState<PlatformControls | null>(null);
  const [draft, setDraft] = useState<PlatformControls | null>(null);
  const [controlsLoading, setControlsLoading] = useState(true);
  const [controlsError, setControlsError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [ipLocks, setIpLocks] = useState<AdminIpLockRow[]>([]);
  const [ipLocksError, setIpLocksError] = useState<string | null>(null);
  const [ipLocksLoading, setIpLocksLoading] = useState(true);
  const [ipBusy, setIpBusy] = useState<string | null>(null);
  const [pendingIpAction, setPendingIpAction] = useState<{
    ip: string;
    action: 'approve' | 'block';
  } | null>(null);
  const [ipActionError, setIpActionError] = useState<string | null>(null);

  const [accessLogs, setAccessLogs] = useState<AdminAccessLogRow[]>([]);
  const [accessLogsError, setAccessLogsError] = useState<string | null>(null);
  const [accessLogsLoading, setAccessLogsLoading] = useState(true);

  const [whitelist, setWhitelist] = useState<WhitelistedAdminRow[]>([]);
  const [whitelistError, setWhitelistError] = useState<string | null>(null);
  const [whitelistLoading, setWhitelistLoading] = useState(true);

  const [aiSummary, setAiSummary] = useState<AiUsageSummary | null>(null);
  const [aiLoading, setAiLoading] = useState(true);

  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRow[]>([]);
  const [auditLogsError, setAuditLogsError] = useState<string | null>(null);
  const [auditLogsLoading, setAuditLogsLoading] = useState(true);

  const [reloadKey, setReloadKey] = useState(0);
  const { toast, showToast, dismissToast } = useToast();

  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  const modalOpen = pendingIpAction !== null;
  useEffect(() => {
    onModalOpenChange?.(modalOpen);
    return () => {
      if (modalOpen) onModalOpenChange?.(false);
    };
  }, [modalOpen, onModalOpenChange]);

  const loadControls = useCallback(async () => {
    setControlsLoading(true);
    setControlsError(null);
    try {
      const result = await fetchPlatformControls();
      setControls(result);
      setDraft(result);
    } catch (loadError) {
      setControlsError(
        getErrorMessage(loadError, 'Unable to load the live platform controls.'),
      );
    } finally {
      setControlsLoading(false);
    }
  }, []);

  const loadSecurity = useCallback(async () => {
    setIpLocksLoading(true);
    setAccessLogsLoading(true);
    setWhitelistLoading(true);
    setAiLoading(true);
    setAuditLogsLoading(true);
    setIpLocksError(null);
    setAccessLogsError(null);
    setWhitelistError(null);
    setAuditLogsError(null);

    const [
      locksResult,
      logsResult,
      whitelistResult,
      aiResult,
      auditResult,
    ] = await Promise.allSettled([
      fetchIpLocks(),
      fetchAccessLogs(25),
      fetchWhitelistedEmails(),
      fetchAiUsageSummary(),
      fetchRecentAuditLogs(30),
    ]);

    if (locksResult.status === 'fulfilled') {
      setIpLocks(locksResult.value);
    } else {
      setIpLocksError(
        getErrorMessage(locksResult.reason, 'Unable to load IP locks.'),
      );
    }
    setIpLocksLoading(false);

    if (logsResult.status === 'fulfilled') {
      setAccessLogs(logsResult.value);
    } else {
      setAccessLogsError(
        getErrorMessage(logsResult.reason, 'Unable to load access logs.'),
      );
    }
    setAccessLogsLoading(false);

    if (whitelistResult.status === 'fulfilled') {
      setWhitelist(whitelistResult.value);
    } else {
      setWhitelistError(
        getErrorMessage(
          whitelistResult.reason,
          'Unable to load the whitelist.',
        ),
      );
    }
    setWhitelistLoading(false);

    if (aiResult.status === 'fulfilled') {
      setAiSummary(aiResult.value);
    } else {
      setAiSummary(null);
    }
    setAiLoading(false);

    if (auditResult.status === 'fulfilled') {
      setAuditLogs(auditResult.value);
    } else {
      setAuditLogsError(
        getErrorMessage(
          auditResult.reason,
          'Unable to load the admin audit log.',
        ),
      );
    }
    setAuditLogsLoading(false);
  }, []);

  useEffect(() => {
    void loadControls();
    void loadSecurity();
  }, [loadControls, loadSecurity, refreshToken, reloadKey]);

  const dirtyKeys = useMemo<EditableKey[]>(() => {
    if (!controls || !draft) return [];
    return EDITABLE_KEYS.filter((key) => controls[key] !== draft[key]);
  }, [controls, draft]);

  const isDirty = dirtyKeys.length > 0;

  const setField = <K extends EditableKey>(
    key: K,
    value: PlatformControls[K],
  ) => {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
  };

  const handleSave = async () => {
    if (!draft || !isDirty || saving) return;
    setSaving(true);
    try {
      const patch: PlatformControlsPatch = {};
      for (const key of dirtyKeys) {
        // Each dirty key is one of the editable scalar fields; copying it onto
        // the typed patch keeps the payload minimal and auditable.
        Object.assign(patch, { [key]: draft[key] });
      }
      const saved = await updatePlatformControls(patch);
      setControls(saved);
      setDraft(saved);
      showToast(
        `Platform controls saved${saved.banner_enabled ? ' · global banner live' : ''}.`,
      );
      onOverviewChanged?.();
      setReloadKey((key) => key + 1);
    } catch (saveError) {
      showToast(
        getErrorMessage(saveError, 'Unable to save the platform controls.'),
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleIpAction = async () => {
    if (!pendingIpAction || ipBusy) return;
    const { ip, action } = pendingIpAction;
    setIpBusy(ip);
    setIpActionError(null);
    try {
      await manageIpLock(ip, action);
      showToast(
        action === 'approve'
          ? `IP ${ip} approved. The 3-strike counter is reset.`
          : `IP ${ip} blocked.`,
      );
      setPendingIpAction(null);
      setReloadKey((key) => key + 1);
      onOverviewChanged?.();
    } catch (actionError) {
      setIpActionError(
        getErrorMessage(actionError, 'Unable to update this IP lock.'),
      );
    } finally {
      setIpBusy(null);
    }
  };

  const blockedCount = ipLocks.filter(
    (lock) => lock.status === 'blocked',
  ).length;

  const whitelistedCount = whitelist.length;

  return (
    <div className="sa-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-[1440px] space-y-4 p-4 sm:p-5 lg:p-6">
        {/* Sub-tab bar — the Command Center top bar already carries the title. */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            className="sa-segment flex-wrap"
            role="tablist"
            aria-label="Platform Controls sections"
          >
            {SUB_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeSubTab === tab.id;
              const badge =
                tab.id === 'access' && blockedCount > 0
                  ? blockedCount
                  : null;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-active={active}
                  onClick={() => setActiveSubTab(tab.id)}
                  className="sa-segment-btn"
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {tab.label}
                  {badge !== null ? (
                    <span
                      className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--sa-danger-text)] px-1 text-[9px] font-bold leading-none text-white"
                      title={`${badge} blocked IP${badge === 1 ? '' : 's'}`}
                    >
                      {badge > 99 ? '99+' : badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            disabled={
              controlsLoading ||
              ipLocksLoading ||
              accessLogsLoading ||
              whitelistLoading ||
              aiLoading ||
              auditLogsLoading
            }
            className="sa-btn sa-btn-secondary !px-3 !py-1.5 !text-[11px]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                ipLocksLoading || auditLogsLoading ? 'animate-spin' : ''
              }`}
              aria-hidden="true"
            />
            Refresh
          </button>
        </div>

        {controlsError ? (
          <ErrorBanner
            message={controlsError}
            onRetry={() => setReloadKey((key) => key + 1)}
          />
        ) : null}

        {activeSubTab === 'platform' ? (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            {/* Global student banner + maintenance mode */}
            <section className="sa-card overflow-hidden">
              <div className="flex items-center gap-2.5 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                  <Megaphone className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                    Global Student Banner
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                    Renders once in the app shell for every signed-in page.
                  </p>
                </div>
                {controls ? (
                  <span
                    className="text-[10px] text-[var(--sa-text-muted)]"
                    title={formatDateTime(controls.updated_at)}
                  >
                    Saved {formatRelativeTime(controls.updated_at)}
                  </span>
                ) : null}
              </div>

              {controlsLoading || !draft ? (
                <div className="space-y-3 p-4 sm:p-5">
                  {[0, 1, 2].map((item) => (
                    <div
                      key={item}
                      className="h-14 animate-pulse rounded-xl bg-[var(--sa-surface-2)]"
                    />
                  ))}
                </div>
              ) : (
                <div className="space-y-4 p-4 sm:p-5">
                  <Toggle
                    checked={draft.banner_enabled}
                    onChange={(next) => setField('banner_enabled', next)}
                    label="Show the banner"
                    description="Display the message below at the top of the workspace for every user."
                  />

                  <div>
                    <label
                      htmlFor="admin-banner-message"
                      className="sa-label"
                    >
                      Banner message
                    </label>
                    <textarea
                      id="admin-banner-message"
                      rows={3}
                      maxLength={220}
                      value={draft.banner_message}
                      onChange={(event) =>
                        setField('banner_message', event.target.value)
                      }
                      placeholder="e.g. Scheduled maintenance tonight from 11 PM IST."
                      className="sa-input sa-textarea min-h-[84px] w-full resize-y"
                    />
                    <p className="mt-1 text-right text-[10px] tabular-nums text-[var(--sa-text-muted)]">
                      {draft.banner_message.length}/220
                    </p>
                  </div>

                  <div>
                    <p className="sa-label">Banner style</p>
                    <div
                      className="flex flex-wrap items-center gap-1.5"
                      role="group"
                      aria-label="Banner style"
                    >
                      {BANNER_STYLES.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          data-active={draft.banner_style === option.value}
                          aria-pressed={draft.banner_style === option.value}
                          onClick={() => setField('banner_style', option.value)}
                          className="sa-filter-pill"
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Live preview */}
                  <div>
                    <p className="sa-label">Preview</p>
                    <div
                      className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${bannerPreviewClass(
                        draft.banner_style,
                      )}`}
                    >
                      <Megaphone
                        className="mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 break-words">
                        {draft.banner_message.trim() ||
                          'Your banner message will appear here.'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-1 border-t border-[var(--sa-border)] pt-1">
                    <Toggle
                      checked={draft.maintenance_mode}
                      onChange={(next) => setField('maintenance_mode', next)}
                      label="Maintenance mode"
                      description="Shows the maintenance message as a warning strip in the app shell. It does not block sign-in or destroy data."
                      tone="danger"
                    />
                    <div>
                      <label
                        htmlFor="admin-maintenance-message"
                        className="sa-label"
                      >
                        Maintenance message
                      </label>
                      <textarea
                        id="admin-maintenance-message"
                        rows={3}
                        maxLength={220}
                        value={draft.maintenance_message}
                        onChange={(event) =>
                          setField('maintenance_message', event.target.value)
                        }
                        placeholder="e.g. DevPulse is undergoing quick maintenance. Please check back shortly."
                        className="sa-input sa-textarea min-h-[84px] w-full resize-y"
                      />
                      <p className="mt-1 text-right text-[10px] tabular-nums text-[var(--sa-text-muted)]">
                        {draft.maintenance_message.length}/220
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Module kill switches + sticky save bar */}
            <section className="sa-card flex flex-col overflow-hidden">
              <div className="flex items-center gap-2.5 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                  <Wrench className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                    Module Kill Switches
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                    Safe flags are honored by the affected feature with an
                    inline paused notice.
                  </p>
                </div>
              </div>

              {controlsLoading || !draft ? (
                <div className="space-y-3 p-4 sm:p-5">
                  {[0, 1, 2, 3].map((item) => (
                    <div
                      key={item}
                      className="h-16 animate-pulse rounded-xl bg-[var(--sa-surface-2)]"
                    />
                  ))}
                </div>
              ) : (
                <div className="divide-y divide-[var(--sa-border)] px-4 sm:px-5">
                  <Toggle
                    checked={draft.enable_career_hub}
                    onChange={(next) => setField('enable_career_hub', next)}
                    label="Career Hub"
                    description="Master switch for the Career Hub route and its resume workspace."
                    tone="success"
                  />
                  <Toggle
                    checked={draft.enable_prep_kit_ai}
                    onChange={(next) => setField('enable_prep_kit_ai', next)}
                    label="Prep Kit AI"
                    description="Disables resume analysis, CV tailoring, and HR email generation with a clear notice."
                    tone="success"
                  />
                  <Toggle
                    checked={draft.enable_support_submissions}
                    onChange={(next) =>
                      setField('enable_support_submissions', next)
                    }
                    label="Support Submissions"
                    description="Pauses new issue reports while keeping the existing ticket history readable."
                    tone="success"
                  />
                  <Toggle
                    checked={draft.strict_ai_rate_limit}
                    onChange={(next) => setField('strict_ai_rate_limit', next)}
                    label="Strict AI Rate Limit"
                    description="Keeps the strict per-user AI request budget in place. Turn off only for a verified traffic incident."
                    tone="success"
                  />
                </div>
              )}

              <div className="sticky bottom-0 z-10 mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sa-border)] bg-[var(--sa-surface)]/95 px-4 py-3.5 backdrop-blur sm:px-5">
                <p className="flex items-center gap-1.5 text-[11px] text-[var(--sa-text-muted)]">
                  {isDirty ? (
                    `${dirtyKeys.length} unsaved change${
                      dirtyKeys.length === 1 ? '' : 's'
                    }`
                  ) : (
                    <>
                      <CheckCircle2
                        className="h-3.5 w-3.5 text-[var(--sa-success-text)]"
                        aria-hidden="true"
                      />
                      All controls synced
                    </>
                  )}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDraft(controls)}
                    disabled={!isDirty || saving}
                    className="sa-btn sa-btn-secondary !px-3 !py-1.5 !text-[11px]"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSave()}
                    disabled={!isDirty || saving || controlsLoading}
                    className={`sa-btn !px-3.5 !py-1.5 !text-[11px] ${
                      isDirty ? 'sa-btn-primary' : 'sa-btn-secondary'
                    }`}
                  >
                    {saving ? (
                      <Spinner className="h-3.5 w-3.5" />
                    ) : isDirty ? (
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <CheckCircle2
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    )}
                    {saving
                      ? 'Saving…'
                      : isDirty
                        ? 'Save Controls'
                        : 'All controls synced'}
                  </button>
                </div>
              </div>
            </section>
          </div>
        ) : activeSubTab === 'access' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
              {/* IP lock registry */}
              <section className="sa-card overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
                  <div className="flex items-start gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                      <Shield className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                        IP Lock Registry
                      </h2>
                      <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                        3 failed admin attempts block the IP until a Super Admin
                        approves it.
                      </p>
                    </div>
                  </div>
                  <span className="sa-pill sa-pill-neutral">
                    {ipLocks.length} tracked
                  </span>
                </div>

                {ipLocksError ? (
                  <div className="p-4">
                    <ErrorBanner
                      message={ipLocksError}
                      onRetry={() => setReloadKey((key) => key + 1)}
                    />
                  </div>
                ) : ipLocksLoading && ipLocks.length === 0 ? (
                  <div className="space-y-2.5 p-4 sm:p-5">
                    {[0, 1, 2].map((item) => (
                      <div
                        key={item}
                        className="h-14 animate-pulse rounded-xl bg-[var(--sa-surface-2)]"
                      />
                    ))}
                  </div>
                ) : ipLocks.length === 0 ? (
                  <EmptyState
                    icon={ShieldCheck}
                    title="No admin attempts recorded"
                    description="Every admin-gate attempt is logged. IPs appear here after the first failed or successful attempt."
                  />
                ) : (
                  <ul className="divide-y divide-[var(--sa-border)]">
                    {ipLocks.map((lock) => {
                      const busy = ipBusy === lock.ip_address;
                      return (
                        <li
                          key={lock.ip_address}
                          className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="sa-mono text-xs font-semibold text-[var(--sa-text)]">
                                {lock.ip_address}
                              </p>
                              <span className={ipStatusPillClass(lock.status)}>
                                {lock.status === 'blocked'
                                  ? 'Blocked'
                                  : lock.status === 'approved'
                                    ? 'Approved'
                                    : 'Watching'}
                              </span>
                              <span className="sa-pill sa-pill-neutral !px-2 !py-0 !text-[10px]">
                                {lock.failed_attempts} / 3 strikes
                              </span>
                            </div>
                            <p className="mt-1 truncate text-[11px] text-[var(--sa-text-muted)]">
                              {lock.last_attempted_email || 'No email captured'}{' '}
                              ·{' '}
                              <span title={formatDateTime(lock.updated_at)}>
                                {formatRelativeTime(lock.updated_at)}
                              </span>
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {lock.status !== 'blocked' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setIpActionError(null);
                                  setPendingIpAction({
                                    ip: lock.ip_address,
                                    action: 'block',
                                  });
                                }}
                                disabled={ipBusy !== null}
                                className="sa-btn sa-btn-danger-soft !px-2.5 !py-1.5 !text-[11px]"
                              >
                                {busy ? (
                                  <Spinner className="h-3.5 w-3.5" />
                                ) : (
                                  <Ban
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                )}
                                Block
                              </button>
                            ) : null}
                            {lock.status !== 'approved' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setIpActionError(null);
                                  setPendingIpAction({
                                    ip: lock.ip_address,
                                    action: 'approve',
                                  });
                                }}
                                disabled={ipBusy !== null}
                                className="sa-btn sa-btn-secondary !px-2.5 !py-1.5 !text-[11px]"
                              >
                                {busy ? (
                                  <Spinner className="h-3.5 w-3.5" />
                                ) : (
                                  <Unlock
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                )}
                                Approve
                              </button>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* Whitelist */}
              <section className="sa-card overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
                  <div className="flex items-start gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                        Super Admin Whitelist
                      </h2>
                      <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                        private.admin_emails is the server-side source of truth
                        for the access gate.
                      </p>
                    </div>
                  </div>
                  <span className="sa-pill sa-pill-violet">
                    {whitelistedCount} email
                    {whitelistedCount === 1 ? '' : 's'}
                  </span>
                </div>

                {whitelistError ? (
                  <div className="p-4">
                    <ErrorBanner
                      message={whitelistError}
                      onRetry={() => setReloadKey((key) => key + 1)}
                    />
                  </div>
                ) : whitelistLoading && whitelist.length === 0 ? (
                  <div className="space-y-2.5 p-4 sm:p-5">
                    {[0, 1, 2, 3].map((item) => (
                      <div
                        key={item}
                        className="h-10 animate-pulse rounded-xl bg-[var(--sa-surface-2)]"
                      />
                    ))}
                  </div>
                ) : whitelist.length === 0 ? (
                  <EmptyState
                    icon={KeyRound}
                    title="Whitelist is empty"
                    description="Apply migration 0016 so private.admin_emails exists and the primary Super Admins are seeded."
                  />
                ) : (
                  <div className="sa-scroll max-h-[340px] overflow-y-auto p-1.5">
                    <ul className="divide-y divide-[var(--sa-border)]">
                      {whitelist.map((entry) => (
                        <li
                          key={entry.email}
                          className="flex items-center gap-2.5 rounded-lg px-2.5 py-3"
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-muted)]">
                            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-[var(--sa-text)]">
                              {entry.email}
                            </p>
                            <p className="text-[10px] text-[var(--sa-text-muted)]">
                              {entry.created_at
                                ? `Whitelisted ${formatDateTime(entry.created_at)}`
                                : 'Whitelisted'}
                            </p>
                          </div>
                          <span className="sa-pill sa-pill-success">
                            <ShieldCheck
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                            Active
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="border-t border-[var(--sa-border)] bg-[var(--sa-surface-3)] px-4 py-2.5 text-[10px] leading-relaxed text-[var(--sa-text-muted)] sm:px-5">
                  Roles can be granted or revoked from Users &amp; Roles. The RPC
                  keeps both the profile and this whitelist in sync.
                </p>
              </section>
            </div>

            {/* Recent access attempts */}
            <section className="sa-card overflow-hidden">
              <div className="flex items-center gap-2.5 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                  <Globe className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                    Recent Access Attempts
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                    Live rows from admin_access_logs written by the admin-gate.
                  </p>
                </div>
              </div>

              {accessLogsError ? (
                <div className="p-4">
                  <ErrorBanner
                    message={accessLogsError}
                    onRetry={() => setReloadKey((key) => key + 1)}
                  />
                </div>
              ) : accessLogsLoading && accessLogs.length === 0 ? (
                <div className="space-y-2.5 p-4 sm:p-5">
                  {[0, 1, 2, 3].map((item) => (
                    <div
                      key={item}
                      className="h-12 animate-pulse rounded-xl bg-[var(--sa-surface-2)]"
                    />
                  ))}
                </div>
              ) : accessLogs.length === 0 ? (
                <EmptyState
                  icon={ShieldCheck}
                  title="No access attempts yet"
                  description="The gate records every successful sign-in, wrong password, non-whitelisted email, and blocked IP."
                />
              ) : (
                <div className="sa-scroll overflow-x-auto">
                  <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                    <thead className="sa-table-head">
                      <tr className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                        <th className="px-4 py-2.5 sm:px-5">IP address</th>
                        <th className="px-3 py-2.5">Attempted email</th>
                        <th className="px-3 py-2.5">Outcome</th>
                        <th className="px-4 py-2.5 text-right sm:px-5">
                          When
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {accessLogs.map((log) => (
                        <tr
                          key={log.id}
                          className="sa-table-row border-t border-[var(--sa-border)]"
                        >
                          <td className="px-4 py-2.5 sm:px-5">
                            <p className="sa-mono text-[11px] font-semibold text-[var(--sa-text)]">
                              {log.ip_address}
                            </p>
                          </td>
                          <td className="max-w-[260px] px-3 py-2.5">
                            <p className="truncate text-[11px] text-[var(--sa-text-secondary)]">
                              {log.attempted_email || 'No email captured'}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            <span className={outcomePillClass(log.outcome)}>
                              {outcomeLabel(log.outcome)}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right sm:px-5">
                            <span
                              className="text-[11px] text-[var(--sa-text-muted)]"
                              title={formatDateTime(log.created_at)}
                            >
                              {formatRelativeTime(log.created_at)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        ) : (
          <div className="space-y-4">
            {/* AI telemetry */}
            <section className="sa-card overflow-hidden">
              <div className="flex items-center gap-2.5 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                    AI Usage (Last 24h)
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                    Derived from private.ai_usage_logs via the existing admin
                    RPC.
                  </p>
                </div>
              </div>

              {aiLoading ? (
                <div className="space-y-3 p-4 sm:p-5">
                  <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                    {[0, 1, 2, 3].map((item) => (
                      <div
                        key={item}
                        className="h-16 animate-pulse rounded-xl bg-[var(--sa-surface-2)]"
                      />
                    ))}
                  </div>
                  <div className="h-20 animate-pulse rounded-xl bg-[var(--sa-surface-2)]" />
                </div>
              ) : !aiSummary || !aiSummary.available ? (
                <EmptyState
                  icon={Activity}
                  title="AI telemetry unavailable"
                  description="The admin_get_ai_usage_logs RPC did not return rows. No synthetic traffic is shown."
                />
              ) : aiSummary.total_24h === 0 ? (
                <EmptyState
                  icon={Activity}
                  title="No AI calls in the last 24 hours"
                  description="Requests will appear here as soon as the AI endpoints are used."
                />
              ) : (
                <div className="space-y-4 p-4 sm:p-5">
                  <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                    <div className="sa-card-subtle px-3 py-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                        Requests
                      </p>
                      <p className="mt-1 text-lg font-bold text-[var(--sa-text)]">
                        {aiSummary.total_24h.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="sa-card-subtle px-3 py-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                        Success rate
                      </p>
                      <p className="mt-1 text-lg font-bold text-[var(--sa-text)]">
                        {aiSummary.success_rate === null
                          ? '—'
                          : `${aiSummary.success_rate}%`}
                      </p>
                    </div>
                    <div className="sa-card-subtle px-3 py-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                        Avg latency
                      </p>
                      <p className="mt-1 text-lg font-bold text-[var(--sa-text)]">
                        {aiSummary.avg_latency_ms === null
                          ? '—'
                          : `${aiSummary.avg_latency_ms} ms`}
                      </p>
                    </div>
                    <div className="sa-card-subtle px-3 py-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                        Rate limited
                      </p>
                      <p className="mt-1 text-lg font-bold text-[var(--sa-text)]">
                        {aiSummary.blocked_count.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {aiSummary.by_endpoint.length > 0 ? (
                      <div>
                        <p className="sa-label">Calls by endpoint</p>
                        <ul className="space-y-1.5">
                          {aiSummary.by_endpoint.slice(0, 5).map((item) => (
                            <li
                              key={item.endpoint}
                              className="flex items-center justify-between gap-2 rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-3)] px-2.5 py-1.5 text-[11px]"
                            >
                              <span className="sa-mono truncate text-[var(--sa-text-secondary)]">
                                {item.endpoint}
                              </span>
                              <span className="font-semibold tabular-nums text-[var(--sa-text)]">
                                {item.count.toLocaleString('en-IN')}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {aiSummary.recent_errors.length > 0 ? (
                      <div>
                        <p className="sa-label">Recent failures</p>
                        <ul className="space-y-1.5">
                          {aiSummary.recent_errors
                            .slice(0, 3)
                            .map((item, index) => (
                              <li
                                key={`${item.created_at}-${index}`}
                                className="flex items-start gap-2 rounded-lg border border-[var(--sa-danger-border)] bg-[var(--sa-danger-bg)] px-2.5 py-1.5 text-[11px] text-[var(--sa-danger-text)]"
                              >
                                <AlertTriangle
                                  className="mt-0.5 h-3 w-3 shrink-0"
                                  aria-hidden="true"
                                />
                                <span className="min-w-0 flex-1">
                                  <span className="font-semibold">
                                    {item.endpoint}
                                  </span>{' '}
                                  · {item.status}{' '}
                                  <span
                                    className="text-[var(--sa-text-muted)]"
                                    title={formatDateTime(item.created_at)}
                                  >
                                    {formatRelativeTime(item.created_at)}
                                  </span>
                                </span>
                              </li>
                            ))}
                        </ul>
                      </div>
                    ) : (
                      <p className="flex items-center gap-1.5 text-[11px] text-[var(--sa-success-text)]">
                        <CheckCircle2
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        No failures recorded in the last 24 hours.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Admin audit log */}
            <section className="sa-card overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
                <div className="flex items-start gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                    <History className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                      Admin Audit Log
                    </h2>
                    <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                      Every recorded Super Admin action from
                      public.admin_audit_logs.
                    </p>
                  </div>
                </div>
                <span className="sa-pill sa-pill-neutral">
                  {auditLogs.length} recent
                </span>
              </div>

              {auditLogsError ? (
                <div className="p-4">
                  <ErrorBanner
                    message={auditLogsError}
                    onRetry={() => setReloadKey((key) => key + 1)}
                  />
                </div>
              ) : auditLogsLoading && auditLogs.length === 0 ? (
                <div className="space-y-2.5 p-4 sm:p-5">
                  {[0, 1, 2, 3, 4].map((item) => (
                    <div
                      key={item}
                      className="h-12 animate-pulse rounded-xl bg-[var(--sa-surface-2)]"
                    />
                  ))}
                </div>
              ) : auditLogs.length === 0 ? (
                <EmptyState
                  icon={History}
                  title="No admin audit entries yet"
                  description="Saving controls, resolving tickets, archiving jobs, and IP decisions will appear here."
                />
              ) : (
                <div className="sa-scroll overflow-x-auto">
                  <table className="w-full min-w-[900px] border-collapse text-left text-xs">
                    <thead className="sa-table-head">
                      <tr className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                        <th className="px-4 py-2.5 sm:px-5">Timestamp</th>
                        <th className="px-3 py-2.5">Actor</th>
                        <th className="px-3 py-2.5">Action</th>
                        <th className="px-3 py-2.5">Target</th>
                        <th className="px-4 py-2.5 sm:px-5">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditLogs.map((log) => (
                        <tr
                          key={log.id}
                          className="sa-table-row border-t border-[var(--sa-border)] align-top"
                        >
                          <td className="whitespace-nowrap px-4 py-3 sm:px-5">
                            <p className="text-[11px] font-medium text-[var(--sa-text)]">
                              {formatDateTime(log.created_at)}
                            </p>
                            <p className="text-[10px] text-[var(--sa-text-muted)]">
                              {formatRelativeTime(log.created_at)}
                            </p>
                          </td>
                          <td className="max-w-[220px] px-3 py-3">
                            <p className="truncate text-[11px] font-semibold text-[var(--sa-text)]">
                              {log.admin_email || 'Super Admin'}
                            </p>
                            <p className="truncate text-[10px] text-[var(--sa-text-muted)]">
                              {log.admin_id
                                ? `ID ${log.admin_id.slice(0, 8)}…`
                                : 'System actor'}
                            </p>
                          </td>
                          <td className="px-3 py-3">
                            <span className="sa-pill sa-pill-info">
                              {formatActionLabel(log.action)}
                            </span>
                          </td>
                          <td className="max-w-[220px] px-3 py-3">
                            <p className="truncate text-[11px] text-[var(--sa-text-secondary)]">
                              {auditTargetLabel(log)}
                            </p>
                          </td>
                          <td className="max-w-[320px] px-4 py-3 sm:px-5">
                            <p
                              className="line-clamp-2 text-[11px] leading-relaxed text-[var(--sa-text-muted)]"
                              title={formatUnknownValue(log.metadata)}
                            >
                              {summarizeAuditDetails(log.metadata)}
                            </p>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {pendingIpAction ? (
        <Modal
          title={
            pendingIpAction.action === 'approve'
              ? 'Approve this IP address'
              : 'Block this IP address'
          }
          description={pendingIpAction.ip}
          icon={pendingIpAction.action === 'approve' ? Unlock : ShieldAlert}
          onClose={() => {
            if (!ipBusy) {
              setPendingIpAction(null);
              setIpActionError(null);
            }
          }}
          closeDisabled={ipBusy !== null}
          footer={
            <>
              <button
                type="button"
                onClick={() => {
                  setPendingIpAction(null);
                  setIpActionError(null);
                }}
                disabled={ipBusy !== null}
                className="sa-btn sa-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleIpAction()}
                disabled={ipBusy !== null}
                className={`sa-btn ${
                  pendingIpAction.action === 'approve'
                    ? 'sa-btn-primary'
                    : 'sa-btn-danger'
                }`}
              >
                {ipBusy ? (
                  <Spinner className="h-3.5 w-3.5" />
                ) : pendingIpAction.action === 'approve' ? (
                  <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {ipBusy
                  ? 'Updating…'
                  : pendingIpAction.action === 'approve'
                    ? 'Approve IP'
                    : 'Block IP'}
              </button>
            </>
          }
        >
          <div className="space-y-3 text-xs leading-relaxed">
            {ipActionError ? <ErrorBanner message={ipActionError} /> : null}
            <p className="text-[var(--sa-text-secondary)]">
              {pendingIpAction.action === 'approve'
                ? 'Approving resets the 3-strike counter and lets this IP reach the Super Admin gate again. Only approve a network you recognize.'
                : 'Blocking stops every Super Admin sign-in attempt from this IP until another Super Admin approves it.'}
            </p>
            <div className="rounded-xl border border-[var(--sa-border)] bg-[var(--sa-surface-3)] px-3.5 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--sa-text-muted)]">
                IP address
              </p>
              <p className="sa-mono mt-1 text-xs font-semibold text-[var(--sa-text)]">
                {pendingIpAction.ip}
              </p>
            </div>
            <p className="text-[11px] text-[var(--sa-text-muted)]">
              The decision is recorded in public.admin_audit_logs.
            </p>
          </div>
        </Modal>
      ) : null}

      <ToastView toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
