import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Globe,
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
} from 'lucide-react';
import {
  fetchAccessLogs,
  fetchAiUsageSummary,
  fetchIpLocks,
  fetchPlatformControls,
  fetchWhitelistedEmails,
  manageIpLock,
  updatePlatformControls,
  type PlatformControlsPatch,
} from '../lib/super-admin-service';
import {
  formatDateTime,
  formatRelativeTime,
  getErrorMessage,
} from '../lib/format';
import type {
  AdminAccessLogRow,
  AdminIpLockRow,
  AiUsageSummary,
  PlatformControls,
  WhitelistedAdminRow,
} from '../types';
import {
  EmptyState,
  ErrorBanner,
  Spinner,
  ToastView,
  useToast,
} from './ui';

interface AuditControlsTabProps {
  refreshToken: number;
  onOverviewChanged?: () => void;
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
  if (outcome === 'blocked_ip') return 'Blocked IP';
  if (outcome === 'not_whitelisted') return 'Not whitelisted';
  return 'Wrong password';
}

function ipStatusPillClass(status: AdminIpLockRow['status']): string {
  if (status === 'blocked') return 'sa-pill sa-pill-danger';
  if (status === 'approved') return 'sa-pill sa-pill-success';
  return 'sa-pill sa-pill-warning';
}

function Toggle({
  checked,
  onChange,
  label,
  description,
  danger = false,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description: string;
  danger?: boolean;
  disabled?: boolean;
}) {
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
            ? danger
              ? 'border-[var(--sa-danger-border)] bg-[var(--sa-danger-text)]'
              : 'border-[var(--sa-primary)] bg-[var(--sa-primary)]'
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
  onOverviewChanged,
}: AuditControlsTabProps) {
  const [controls, setControls] = useState<PlatformControls | null>(null);
  const [draft, setDraft] = useState<PlatformControls | null>(null);
  const [controlsLoading, setControlsLoading] = useState(true);
  const [controlsError, setControlsError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [ipLocks, setIpLocks] = useState<AdminIpLockRow[]>([]);
  const [ipLocksError, setIpLocksError] = useState<string | null>(null);
  const [ipLocksLoading, setIpLocksLoading] = useState(true);
  const [ipBusy, setIpBusy] = useState<string | null>(null);

  const [accessLogs, setAccessLogs] = useState<AdminAccessLogRow[]>([]);
  const [accessLogsError, setAccessLogsError] = useState<string | null>(null);
  const [accessLogsLoading, setAccessLogsLoading] = useState(true);

  const [whitelist, setWhitelist] = useState<WhitelistedAdminRow[]>([]);
  const [whitelistError, setWhitelistError] = useState<string | null>(null);
  const [whitelistLoading, setWhitelistLoading] = useState(true);

  const [aiSummary, setAiSummary] = useState<AiUsageSummary | null>(null);
  const [aiLoading, setAiLoading] = useState(true);

  const [reloadKey, setReloadKey] = useState(0);
  const { toast, showToast, dismissToast } = useToast();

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
    setIpLocksError(null);
    setAccessLogsError(null);
    setWhitelistError(null);

    const [locksResult, logsResult, whitelistResult, aiResult] =
      await Promise.allSettled([
        fetchIpLocks(),
        fetchAccessLogs(12),
        fetchWhitelistedEmails(),
        fetchAiUsageSummary(),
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
    } catch (saveError) {
      showToast(
        getErrorMessage(saveError, 'Unable to save the platform controls.'),
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleIpAction = async (
    ip: string,
    action: 'approve' | 'block',
  ) => {
    if (ipBusy) return;
    setIpBusy(ip);
    try {
      await manageIpLock(ip, action);
      showToast(
        action === 'approve'
          ? `IP ${ip} approved. The 3-strike counter is reset.`
          : `IP ${ip} blocked.`,
      );
      setReloadKey((key) => key + 1);
    } catch (actionError) {
      showToast(
        getErrorMessage(actionError, 'Unable to update this IP lock.'),
        'error',
      );
    } finally {
      setIpBusy(null);
    }
  };

  const blockedCount = ipLocks.filter(
    (lock) => lock.status === 'blocked',
  ).length;

  return (
    <div className="sa-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-[1440px] space-y-4 p-4 sm:p-5 lg:p-6">
        {/* Header */}
        <section className="sa-card flex flex-wrap items-start justify-between gap-3 px-4 py-4 sm:px-5">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                Platform Controls &amp; Security
              </h2>
              <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                Live switches backed by public.platform_controls, with IP and
                access telemetry from the 3-strike admin gate.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {blockedCount > 0 ? (
              <span className="sa-pill sa-pill-danger">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                {blockedCount} blocked IP{blockedCount === 1 ? '' : 's'}
              </span>
            ) : (
              <span className="sa-pill sa-pill-success">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                No blocked IPs
              </span>
            )}
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              disabled={
                controlsLoading ||
                ipLocksLoading ||
                accessLogsLoading ||
                whitelistLoading ||
                aiLoading
              }
              className="sa-btn sa-btn-secondary !px-3 !py-1.5 !text-[11px]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  ipLocksLoading || accessLogsLoading ? 'animate-spin' : ''
                }`}
                aria-hidden="true"
              />
              Refresh
            </button>
          </div>
        </section>

        {controlsError ? (
          <ErrorBanner
            message={controlsError}
            onRetry={() => setReloadKey((key) => key + 1)}
          />
        ) : null}

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.15fr_1fr]">
          {/* Global banner + maintenance */}
          <section className="sa-card overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                <Megaphone className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                  Global banner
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
                    className="sa-textarea resize-none"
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

                <div className="border-t border-[var(--sa-border)] pt-1">
                  <Toggle
                    checked={draft.maintenance_mode}
                    onChange={(next) => setField('maintenance_mode', next)}
                    label="Maintenance mode"
                    description="Shows the maintenance message as a warning strip in the app shell. It does not block sign-in or destroy data."
                    danger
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
                      rows={2}
                      maxLength={220}
                      value={draft.maintenance_message}
                      onChange={(event) =>
                        setField('maintenance_message', event.target.value)
                      }
                      className="sa-textarea resize-none"
                    />
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Module kill switches */}
          <section className="sa-card overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                <Wrench className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                  Module kill switches
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                  Safe flags are honored by the affected feature with an inline
                  paused notice.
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
                />
                <Toggle
                  checked={draft.enable_prep_kit_ai}
                  onChange={(next) => setField('enable_prep_kit_ai', next)}
                  label="Prep Kit AI"
                  description="Disables resume analysis, CV tailoring, and HR email generation with a clear notice."
                />
                <Toggle
                  checked={draft.enable_support_submissions}
                  onChange={(next) =>
                    setField('enable_support_submissions', next)
                  }
                  label="Support submissions"
                  description="Pauses new issue reports while keeping the existing ticket history readable."
                />
                <Toggle
                  checked={draft.strict_ai_rate_limit}
                  onChange={(next) => setField('strict_ai_rate_limit', next)}
                  label="Strict AI rate limit"
                  description="Keeps the strict per-user AI request budget in place. Turn off only for a verified traffic incident."
                  danger
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sa-border)] bg-[var(--sa-surface-3)] px-4 py-3.5 sm:px-5">
              <p className="text-[11px] text-[var(--sa-text-muted)]">
                {isDirty
                  ? `${dirtyKeys.length} unsaved change${
                      dirtyKeys.length === 1 ? '' : 's'
                    }`
                  : 'All controls match the live database row.'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraft(controls);
                  }}
                  disabled={!isDirty || saving}
                  className="sa-btn sa-btn-secondary !px-3 !py-1.5 !text-[11px]"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={!isDirty || saving || controlsLoading}
                  className="sa-btn sa-btn-primary !px-3 !py-1.5 !text-[11px]"
                >
                  {saving ? (
                    <Spinner className="h-3.5 w-3.5" />
                  ) : (
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {saving ? 'Saving…' : 'Save Controls'}
                </button>
              </div>
            </div>
          </section>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {/* IP locks */}
          <section className="sa-card overflow-hidden">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
              <div className="flex items-start gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                  <Shield className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                    IP lock registry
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
                            {lock.failed_attempts} strike
                            {lock.failed_attempts === 1 ? '' : 's'}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-[11px] text-[var(--sa-text-muted)]">
                          {lock.last_attempted_email || 'No email captured'} ·{' '}
                          <span title={formatDateTime(lock.updated_at)}>
                            {formatRelativeTime(lock.updated_at)}
                          </span>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {lock.status !== 'blocked' ? (
                          <button
                            type="button"
                            onClick={() =>
                              void handleIpAction(lock.ip_address, 'block')
                            }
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
                            onClick={() =>
                              void handleIpAction(lock.ip_address, 'approve')
                            }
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
                    Super Admin whitelist
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                    private.admin_emails is the server-side source of truth for
                    the access gate.
                  </p>
                </div>
              </div>
              <span className="sa-pill sa-pill-violet">
                {whitelist.length} email{whitelist.length === 1 ? '' : 's'}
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
              <ul className="divide-y divide-[var(--sa-border)]">
                {whitelist.map((entry) => (
                  <li
                    key={entry.email}
                    className="flex items-center gap-2.5 px-4 py-3 sm:px-5"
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
            )}

            <p className="border-t border-[var(--sa-border)] bg-[var(--sa-surface-3)] px-4 py-2.5 text-[10px] leading-relaxed text-[var(--sa-text-muted)] sm:px-5">
              Roles can be granted or revoked from Users &amp; Roles. The RPC
              keeps both the profile and this whitelist in sync.
            </p>
          </section>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.2fr_1fr]">
          {/* Access log */}
          <section className="sa-card overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                <Globe className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                  Recent access attempts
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
              <ul className="divide-y divide-[var(--sa-border)]">
                {accessLogs.slice(0, 8).map((log) => (
                  <li
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5"
                  >
                    <div className="min-w-0">
                      <p className="sa-mono truncate text-[11px] font-semibold text-[var(--sa-text)]">
                        {log.ip_address}
                      </p>
                      <p className="truncate text-[11px] text-[var(--sa-text-muted)]">
                        {log.attempted_email || 'No email captured'} ·{' '}
                        <span title={formatDateTime(log.created_at)}>
                          {formatRelativeTime(log.created_at)}
                        </span>
                      </p>
                    </div>
                    <span className={outcomePillClass(log.outcome)}>
                      {outcomeLabel(log.outcome)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* AI telemetry */}
          <section className="sa-card overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                  AI usage · last 24h
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                  Derived from private.ai_usage_logs via the existing admin RPC.
                </p>
              </div>
            </div>

            {aiLoading ? (
              <div className="space-y-3 p-4 sm:p-5">
                <div className="h-16 animate-pulse rounded-xl bg-[var(--sa-surface-2)]" />
                <div className="h-16 animate-pulse rounded-xl bg-[var(--sa-surface-2)]" />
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
                <div className="grid grid-cols-2 gap-2.5">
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
                      {aiSummary.recent_errors.slice(0, 3).map((item, index) => (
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
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    No failures recorded in the last 24 hours.
                  </p>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      <ToastView toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
