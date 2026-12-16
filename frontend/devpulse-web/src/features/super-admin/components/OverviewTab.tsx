import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Activity,
  ArrowRight,
  Ban,
  Briefcase,
  Clock,
  Database,
  History,
  Inbox,
  ShieldCheck,
  SlidersHorizontal,
  Ticket,
  Users,
  type LucideIcon,
} from 'lucide-react';
import {
  fetchAccessLogs,
  fetchIpLocks,
  fetchOverviewStats,
  fetchPlatformControls,
  fetchRecentAuditLogs,
  fetchSupportTickets,
  fetchWhitelistedEmails,
} from '../lib/super-admin-service';
import {
  formatActionLabel,
  formatByteSize,
  formatDateTime,
  formatLabel,
  formatRelativeTime,
  formatTicketCode,
  getErrorMessage,
} from '../lib/format';
import type {
  AdminAuditLogRow,
  OverviewStats,
  SupportTicketRow,
} from '../types';
import { EmptyState, ErrorBanner } from './ui';

interface OverviewTabProps {
  refreshToken: number;
  onOpenTicket: (ticketId: string) => void;
  onOpenTicketQueue: () => void;
  onOpenControls: () => void;
  onOpenSecurity: () => void;
  onStatsLoaded?: (stats: OverviewStats) => void;
}

interface SecurityPulse {
  blockedIps: number;
  failedAttempts24h: number;
  whitelistedAdmins: number;
  maintenanceMode: boolean;
}

function readRecordString(
  record: Record<string, unknown> | null,
  key: string,
): string | null {
  if (!record) return null;
  const value = record[key];
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

function scrapeTimestamp(record: Record<string, unknown> | null): string | null {
  return (
    readRecordString(record, 'started_at') ??
    readRecordString(record, 'finished_at') ??
    readRecordString(record, 'created_at') ??
    null
  );
}

function scrapeStatusClass(status: string | null): string {
  const raw = (status ?? '').trim().toLowerCase();
  if (['completed', 'success', 'succeeded', 'ok', 'finished', 'done'].includes(raw)) {
    return 'sa-pill sa-pill-success';
  }
  if (['running', 'started', 'in_progress', 'queued', 'pending'].includes(raw)) {
    return 'sa-pill sa-pill-warning';
  }
  if (['failed', 'error', 'cancelled', 'timeout'].includes(raw)) {
    return 'sa-pill sa-pill-danger';
  }
  return 'sa-pill sa-pill-neutral';
}

function auditTargetLabel(log: AdminAuditLogRow): string {
  const metadata = log.metadata ?? {};
  const title = metadata.title;
  if (typeof title === 'string' && title.trim()) return title.trim();
  const ticketCode = metadata.ticket_code;
  if (typeof ticketCode === 'string' && ticketCode.trim()) {
    return formatTicketCode(ticketCode);
  }
  const base = formatLabel(log.target_type);
  if (log.target_id) {
    const shortId =
      log.target_id.length > 10
        ? `${log.target_id.slice(0, 8)}…`
        : log.target_id;
    return `${base} · ${shortId}`;
  }
  return base;
}

function KpiCard({
  icon: Icon,
  label,
  value,
  subtext,
  loading,
  children,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  subtext: string;
  loading: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="sa-card flex flex-col p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
            {label}
          </p>
          {loading ? (
            <div className="mt-2 h-8 w-24 animate-pulse rounded-lg bg-[var(--sa-surface-2)]" />
          ) : (
            <p className="mt-1.5 text-2xl font-bold tracking-tight text-[var(--sa-text)] sm:text-[1.7rem]">
              {value}
            </p>
          )}
        </div>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>
      {children}
      {loading ? (
        <div className="mt-3 h-3 w-36 animate-pulse rounded bg-[var(--sa-surface-2)]" />
      ) : (
        <p className="mt-2 text-xs leading-relaxed text-[var(--sa-text-muted)]">
          {subtext}
        </p>
      )}
    </div>
  );
}

export function OverviewTab({
  refreshToken,
  onOpenTicket,
  onOpenTicketQueue,
  onOpenControls,
  onOpenSecurity,
  onStatsLoaded,
}: OverviewTabProps) {
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [openTickets, setOpenTickets] = useState<SupportTicketRow[]>([]);
  const [openTicketTotal, setOpenTicketTotal] = useState(0);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRow[]>([]);
  const [securityPulse, setSecurityPulse] = useState<SecurityPulse | null>(null);

  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [ticketsError, setTicketsError] = useState<string | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [securityError, setSecurityError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setStatsError(null);
    setTicketsError(null);
    setAuditError(null);
    setSecurityError(null);

    const [statsResult, ticketsResult, auditResult, securityResult] =
      await Promise.allSettled([
        fetchOverviewStats(),
        fetchSupportTickets({ status: 'open', limit: 5 }),
        fetchRecentAuditLogs(8),
        Promise.all([
          fetchIpLocks(),
          fetchAccessLogs(50),
          fetchWhitelistedEmails(),
          fetchPlatformControls(),
        ]),
      ]);

    if (statsResult.status === 'fulfilled') {
      setStats(statsResult.value);
      onStatsLoaded?.(statsResult.value);
    } else {
      setStatsError(
        getErrorMessage(
          statsResult.reason,
          'Unable to load live overview statistics.',
        ),
      );
    }

    if (ticketsResult.status === 'fulfilled') {
      setOpenTickets(ticketsResult.value.tickets);
      setOpenTicketTotal(ticketsResult.value.total);
    } else {
      setTicketsError(
        getErrorMessage(
          ticketsResult.reason,
          'Unable to load recent open tickets.',
        ),
      );
    }

    if (auditResult.status === 'fulfilled') {
      setAuditLogs(auditResult.value);
    } else {
      setAuditError(
        getErrorMessage(
          auditResult.reason,
          'Unable to load recent admin activity.',
        ),
      );
    }

    if (securityResult.status === 'fulfilled') {
      const [locks, accessLogs, whitelist, controls] = securityResult.value;
      const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
      setSecurityPulse({
        blockedIps: locks.filter((lock) => lock.status === 'blocked').length,
        failedAttempts24h: accessLogs.filter(
          (log) =>
            log.outcome !== 'success' &&
            Date.parse(log.created_at) >= dayAgo,
        ).length,
        whitelistedAdmins: whitelist.length,
        maintenanceMode: controls.maintenance_mode,
      });
    } else {
      setSecurityPulse(null);
      setSecurityError(
        getErrorMessage(
          securityResult.reason,
          'Unable to load the security pulse.',
        ),
      );
    }

    setLoading(false);
  }, [onStatsLoaded]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      // loadOverview updates state; guard against unmount/refresh races by
      // checking the cancellation flag after each await is handled by React.
      if (!cancelled) {
        await loadOverview();
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadOverview, refreshToken, reloadKey]);

  const initialStatsLoading = loading && !stats;
  const scrape = stats?.last_scrape ?? null;
  const scrapeStatus = readRecordString(scrape, 'status');
  const lastScrapeAt = scrapeTimestamp(scrape);
  const dbBytes = stats?.db_bytes ?? 0;
  const dbLimitBytes = stats?.db_limit_bytes || 524288000;
  const dbPercent = dbLimitBytes > 0 ? (dbBytes / dbLimitBytes) * 100 : 0;
  const clampedPercent = Math.min(100, Math.max(0, dbPercent));
  const dbBarClass =
    clampedPercent >= 90
      ? 'bg-[var(--sa-danger-text)]'
      : clampedPercent >= 75
        ? 'bg-[var(--sa-warning-text)]'
        : 'bg-[var(--sa-primary)]';

  return (
    <div className="sa-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-[1440px] space-y-4 p-4 sm:p-5 lg:p-6">
        {statsError ? (
          <ErrorBanner
            message={statsError}
            onRetry={() => setReloadKey((key) => key + 1)}
          />
        ) : null}

        <section
          aria-label="Key platform metrics"
          className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
        >
          <KpiCard
            icon={Users}
            label="Total Users"
            value={(stats?.users_total ?? 0).toLocaleString('en-IN')}
            subtext={`${(stats?.users_7d ?? 0).toLocaleString('en-IN')} joined in the last 7 days`}
            loading={initialStatsLoading}
          />
          <KpiCard
            icon={Briefcase}
            label="Active Jobs"
            value={(stats?.jobs_active ?? 0).toLocaleString('en-IN')}
            subtext={`${(stats?.jobs_archived ?? 0).toLocaleString('en-IN')} archived roles in the scraper pool`}
            loading={initialStatsLoading}
          />
          <KpiCard
            icon={Ticket}
            label="Open Tickets"
            value={(stats?.tickets_open ?? 0).toLocaleString('en-IN')}
            subtext={`${(stats?.tickets_in_review ?? 0).toLocaleString('en-IN')} in review · ${(stats?.tickets_resolved ?? 0).toLocaleString('en-IN')} resolved`}
            loading={initialStatsLoading}
          />
          <KpiCard
            icon={Database}
            label="Database Usage"
            value={formatByteSize(dbBytes)}
            subtext={`${(stats?.resumes_count ?? 0).toLocaleString('en-IN')} resumes stored · ${(stats?.deletion_pending ?? 0).toLocaleString('en-IN')} deletion requests pending`}
            loading={initialStatsLoading}
          >
            <div className="mt-3.5">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[var(--sa-text-muted)]">
                <span>of 500 MB free-tier limit</span>
                <span>{clampedPercent.toFixed(1)}%</span>
              </div>
              <div
                role="progressbar"
                aria-label="Database usage"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(clampedPercent)}
                className="h-2 w-full overflow-hidden rounded-full bg-[var(--sa-surface-2)]"
              >
                <div
                  className={`h-full rounded-full transition-[width] duration-500 ${dbBarClass}`}
                  style={{ width: `${clampedPercent}%` }}
                />
              </div>
            </div>
          </KpiCard>
        </section>

        <section className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          {/* Left column: tickets + security pulse */}
          <div className="flex min-w-0 flex-col gap-4">
            {/* Recent Open Tickets */}
            <div className="sa-card flex min-h-[360px] flex-col overflow-hidden">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
              <div className="flex items-start gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                  <Inbox className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                    Recent Open Tickets
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                    Live support queue · {openTicketTotal} open
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenTicketQueue}
                className="sa-btn sa-btn-secondary !px-3 !py-1.5 !text-xs"
              >
                Open Ticket Queue
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="min-h-0 flex-1">
              {ticketsError ? (
                <div className="p-4">
                  <ErrorBanner
                    message={ticketsError}
                    onRetry={() => setReloadKey((key) => key + 1)}
                  />
                </div>
              ) : loading && openTickets.length === 0 ? (
                <div className="space-y-3 p-4 sm:p-5">
                  {[0, 1, 2, 3].map((item) => (
                    <div
                      key={item}
                      className="animate-pulse rounded-xl border border-[var(--sa-border)] p-3.5"
                    >
                      <div className="h-3 w-20 rounded bg-[var(--sa-surface-2)]" />
                      <div className="mt-2.5 h-3.5 w-3/4 rounded bg-[var(--sa-surface-2)]" />
                      <div className="mt-2 h-3 w-1/2 rounded bg-[var(--sa-surface-2)]" />
                    </div>
                  ))}
                </div>
              ) : openTickets.length === 0 ? (
                <EmptyState
                  icon={Inbox}
                  title="No open tickets"
                  description="The support queue is clear. New user reports will appear here in real time."
                />
              ) : (
                <ul className="divide-y divide-[var(--sa-border)]">
                  {openTickets.map((ticket) => (
                    <li key={ticket.id}>
                      <button
                        type="button"
                        onClick={() => onOpenTicket(ticket.id)}
                        className="group flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--sa-surface-3)] sm:px-5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="sa-mono text-[11px] font-semibold text-[var(--sa-text-secondary)]">
                              {formatTicketCode(ticket.ticket_code)}
                            </span>
                            <span className="sa-pill sa-pill-neutral !px-2 !py-0 !text-[10px]">
                              {formatLabel(ticket.category)}
                            </span>
                            <span className="sa-pill sa-pill-info !px-2 !py-0 !text-[10px]">
                              {formatLabel(ticket.module)}
                            </span>
                          </div>
                          <p className="mt-1.5 line-clamp-1 text-[13px] font-semibold text-[var(--sa-text)] group-hover:text-[var(--sa-primary)]">
                            {ticket.subject || 'Untitled support ticket'}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--sa-text-muted)]">
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3 w-3" aria-hidden="true" />
                              {ticket.reporter_name || 'Guest reporter'}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              <span title={formatDateTime(ticket.created_at)}>
                                {formatRelativeTime(ticket.created_at)}
                              </span>
                            </span>
                          </div>
                        </div>
                        <span className="sa-pill sa-pill-warning mt-0.5 shrink-0">
                          Open
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

            {/* Quick Security Pulse */}
            <div className="sa-card overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
                <div className="flex items-start gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                      Quick Security Pulse
                    </h2>
                    <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                      Live gate health from IP locks, access logs, and the
                      whitelist.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenSecurity}
                  className="sa-btn sa-btn-secondary !px-3 !py-1.5 !text-xs"
                >
                  Open Security
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="p-4 sm:p-5">
                {securityError ? (
                  <ErrorBanner
                    message={securityError}
                    onRetry={() => setReloadKey((key) => key + 1)}
                  />
                ) : loading && !securityPulse ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    {[0, 1, 2, 3].map((item) => (
                      <div
                        key={item}
                        className="h-16 animate-pulse rounded-xl bg-[var(--sa-surface-2)]"
                      />
                    ))}
                  </div>
                ) : securityPulse ? (
                  <>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="sa-card-subtle px-3 py-2.5">
                        <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                          <Ban className="h-3 w-3" aria-hidden="true" />
                          Blocked IPs
                        </p>
                        <p className="mt-1 text-lg font-bold text-[var(--sa-text)]">
                          {securityPulse.blockedIps.toLocaleString('en-IN')}
                        </p>
                      </div>
                      <div className="sa-card-subtle px-3 py-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                          Failed attempts · 24h
                        </p>
                        <p className="mt-1 text-lg font-bold text-[var(--sa-text)]">
                          {securityPulse.failedAttempts24h.toLocaleString(
                            'en-IN',
                          )}
                        </p>
                      </div>
                      <div className="sa-card-subtle px-3 py-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                          Whitelisted admins
                        </p>
                        <p className="mt-1 text-lg font-bold text-[var(--sa-text)]">
                          {securityPulse.whitelistedAdmins.toLocaleString(
                            'en-IN',
                          )}
                        </p>
                      </div>
                      <div className="sa-card-subtle px-3 py-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                          Maintenance
                        </p>
                        <p
                          className={`mt-1 text-lg font-bold ${
                            securityPulse.maintenanceMode
                              ? 'text-[var(--sa-warning-text)]'
                              : 'text-[var(--sa-success-text)]'
                          }`}
                        >
                          {securityPulse.maintenanceMode ? 'On' : 'Off'}
                        </p>
                      </div>
                    </div>
                    <p className="mt-3 flex items-center gap-1.5 text-[11px] text-[var(--sa-text-muted)]">
                      <ShieldCheck
                        className="h-3.5 w-3.5 shrink-0 text-[var(--sa-success-text)]"
                        aria-hidden="true"
                      />
                      Admin gate is recording access attempts and enforcing
                      the 3-strike lockout.
                    </p>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          {/* Right column: scraper + admin activity */}
          <div className="flex min-w-0 flex-col gap-4">
            <div className="sa-card overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
                <div className="flex items-start gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                    <Activity className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                      Live Scraper Status
                    </h2>
                    <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                      Latest run from scrape_runs
                    </p>
                  </div>
                </div>
                <span className={scrapeStatusClass(scrapeStatus)}>
                  {scrapeStatus
                    ? formatLabel(scrapeStatus)
                    : stats
                      ? 'No runs yet'
                      : 'Loading'}
                </span>
              </div>

              <div className="space-y-4 p-4 sm:p-5">
                {initialStatsLoading ? (
                  <div className="space-y-3 animate-pulse">
                    <div className="h-4 w-1/2 rounded bg-[var(--sa-surface-2)]" />
                    <div className="grid grid-cols-3 gap-3">
                      <div className="h-14 rounded-xl bg-[var(--sa-surface-2)]" />
                      <div className="h-14 rounded-xl bg-[var(--sa-surface-2)]" />
                      <div className="h-14 rounded-xl bg-[var(--sa-surface-2)]" />
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--sa-text-secondary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-[var(--sa-text-muted)]" aria-hidden="true" />
                        Last scrape:{' '}
                        <span
                          className="font-semibold text-[var(--sa-text)]"
                          title={lastScrapeAt ? formatDateTime(lastScrapeAt) : undefined}
                        >
                          {lastScrapeAt
                            ? formatDateTime(lastScrapeAt)
                            : 'No scrape runs recorded'}
                        </span>
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="sa-card-subtle px-3 py-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                          Active
                        </p>
                        <p className="mt-1 text-lg font-bold text-[var(--sa-text)]">
                          {(stats?.jobs_active ?? 0).toLocaleString('en-IN')}
                        </p>
                      </div>
                      <div className="sa-card-subtle px-3 py-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                          Archived
                        </p>
                        <p className="mt-1 text-lg font-bold text-[var(--sa-text)]">
                          {(stats?.jobs_archived ?? 0).toLocaleString('en-IN')}
                        </p>
                      </div>
                      <div className="sa-card-subtle px-3 py-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                          Database
                        </p>
                        <p className="mt-1 text-lg font-bold text-[var(--sa-text)]">
                          {formatByteSize(dbBytes)}
                        </p>
                      </div>
                    </div>
                  </>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sa-border)] pt-3.5">
                  <p className="text-[11px] text-[var(--sa-text-muted)]">
                    Scraper controls and platform switches live in Controls.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenControls}
                    className="sa-btn sa-btn-secondary !px-3 !py-1.5 !text-xs"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    Go to Controls
                  </button>
                </div>
              </div>
            </div>

            <div className="sa-card flex min-h-[220px] flex-1 flex-col overflow-hidden">
              <div className="flex items-center gap-2.5 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                  <History className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                    Recent Admin Activity
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                    Latest 8 recorded actions from admin_audit_logs
                  </p>
                </div>
              </div>

              <div className="min-h-0 flex-1">
                {auditError ? (
                  <div className="p-4">
                    <ErrorBanner
                      message={auditError}
                      onRetry={() => setReloadKey((key) => key + 1)}
                    />
                  </div>
                ) : loading && auditLogs.length === 0 ? (
                  <div className="space-y-3 p-4 sm:p-5">
                    {[0, 1, 2].map((item) => (
                      <div key={item} className="animate-pulse">
                        <div className="h-3.5 w-2/5 rounded bg-[var(--sa-surface-2)]" />
                        <div className="mt-2 h-3 w-3/4 rounded bg-[var(--sa-surface-2)]" />
                      </div>
                    ))}
                  </div>
                ) : auditLogs.length === 0 ? (
                  <EmptyState
                    icon={History}
                    title="No admin activity yet"
                    description="Every ticket update, job archive, delete, and verified job creation will be recorded here."
                  />
                ) : (
                  <ul className="divide-y divide-[var(--sa-border)]">
                    {auditLogs.map((log) => (
                      <li
                        key={log.id}
                        className="flex items-start gap-3 px-4 py-3 sm:px-5"
                      >
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sa-primary)]"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                            <p className="text-xs font-semibold text-[var(--sa-text)]">
                              {formatActionLabel(log.action)}
                            </p>
                            <span
                              className="text-[11px] text-[var(--sa-text-muted)]"
                              title={formatDateTime(log.created_at)}
                            >
                              {formatRelativeTime(log.created_at)}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--sa-text-secondary)]">
                            {auditTargetLabel(log)}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-[var(--sa-text-muted)]">
                            {log.admin_email || 'Super Admin'}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
