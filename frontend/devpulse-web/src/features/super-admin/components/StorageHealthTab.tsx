import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Database,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  fetchRecentAuditLogs,
  fetchStorageBreakdown,
  runStoragePrune,
  type StoragePruneResult,
} from '../lib/super-admin-service';
import {
  formatActionLabel,
  formatByteSize,
  formatRelativeTime,
  getErrorMessage,
} from '../lib/format';
import type { AdminAuditLogRow, StorageBreakdown } from '../types';
import {
  EmptyState,
  ErrorBanner,
  Modal,
  Spinner,
  ToastView,
  useToast,
} from './ui';

type PruneAction =
  | 'prune_archived_jobs'
  | 'purge_all_archived_jobs'
  | 'clear_resolved_tickets'
  | 'trim_audit_logs';

interface StorageHealthTabProps {
  refreshToken: number;
  onOverviewChanged?: () => void;
  onModalOpenChange?: (open: boolean) => void;
}

interface PruneActionMeta {
  action: PruneAction;
  label: string;
  description: string;
  detail: string;
  danger: boolean;
}

const PRUNE_ACTIONS: PruneActionMeta[] = [
  {
    action: 'prune_archived_jobs',
    label: 'Prune old archived jobs',
    description:
      'Permanently deletes jobs that are not active and have not changed in 30 days.',
    detail: 'Archived jobs · older than 30 days',
    danger: false,
  },
  {
    action: 'clear_resolved_tickets',
    label: 'Clear resolved tickets',
    description:
      'Permanently deletes support tickets already resolved more than 60 days ago.',
    detail: 'Resolved tickets · older than 60 days',
    danger: false,
  },
  {
    action: 'trim_audit_logs',
    label: 'Trim audit logs',
    description:
      'Permanently deletes admin audit entries older than 30 days. The cleanup itself is recorded first.',
    detail: 'admin_audit_logs · older than 30 days',
    danger: false,
  },
  {
    action: 'purge_all_archived_jobs',
    label: 'Purge ALL archived jobs',
    description:
      'Permanently deletes every job that is not active, regardless of age. This cannot be undone.',
    detail: 'Every archived job · irreversible',
    danger: true,
  },
];

function usageBarClass(percent: number): string {
  if (percent >= 90) return 'bg-[var(--sa-danger-text)]';
  if (percent >= 75) return 'bg-[var(--sa-warning-text)]';
  return 'bg-[var(--sa-primary)]';
}

export function StorageHealthTab({
  refreshToken,
  onOverviewChanged,
  onModalOpenChange,
}: StorageHealthTabProps) {
  const [breakdown, setBreakdown] = useState<StorageBreakdown | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [pendingAction, setPendingAction] =
    useState<PruneActionMeta | null>(null);
  const [runningAction, setRunningAction] = useState<PruneAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<StoragePruneResult | null>(null);
  const [persistedCleanup, setPersistedCleanup] =
    useState<AdminAuditLogRow | null>(null);

  const { toast, showToast, dismissToast } = useToast();

  const modalOpen = pendingAction !== null;
  useEffect(() => {
    onModalOpenChange?.(modalOpen);
    return () => {
      if (modalOpen) onModalOpenChange?.(false);
    };
  }, [modalOpen, onModalOpenChange]);

  const loadBreakdown = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchStorageBreakdown();
      setBreakdown(result);
    } catch (loadError) {
      setBreakdown(null);
      setError(
        getErrorMessage(loadError, 'Unable to load the live storage breakdown.'),
      );
    } finally {
      setLoading(false);
    }

    // Persisted cleanup history comes from the audit log, so LAST CLEANUP
    // survives a page reload instead of only reflecting this session.
    try {
      const logs = await fetchRecentAuditLogs(50);
      setPersistedCleanup(
        logs.find((log) => log.target_type === 'storage_cleanup') ?? null,
      );
    } catch {
      setPersistedCleanup(null);
    }
  }, []);

  useEffect(() => {
    void loadBreakdown();
  }, [loadBreakdown, refreshToken, reloadKey]);

  const sortedTables = useMemo(() => {
    if (!breakdown) return [];
    return [...breakdown.tables].sort((a, b) => b.bytes - a.bytes);
  }, [breakdown]);

  const maxTableBytes = sortedTables[0]?.bytes ?? 0;
  const dbLimit = breakdown?.db_limit_bytes || 524288000;
  const dbBytes = breakdown?.db_bytes ?? 0;
  const usedPercent = dbLimit > 0 ? (dbBytes / dbLimit) * 100 : 0;
  const clampedPercent = Math.min(100, Math.max(0, usedPercent));
  const freeBytes = Math.max(0, dbLimit - dbBytes);

  const persistedRows = persistedCleanup
    ? Number(persistedCleanup.metadata?.deleted_rows)
    : Number.NaN;
  const cleanupRows = lastResult
    ? lastResult.deleted_rows
    : Number.isFinite(persistedRows)
      ? persistedRows
      : null;
  const cleanupAction = lastResult?.action ?? persistedCleanup?.action ?? null;
  const cleanupWhen = persistedCleanup?.created_at ?? null;

  const closeActionModal = () => {
    if (runningAction) return;
    setPendingAction(null);
    setActionError(null);
  };

  const executeAction = async () => {
    if (!pendingAction || runningAction) return;
    setRunningAction(pendingAction.action);
    setActionError(null);
    try {
      const result = await runStoragePrune(pendingAction.action);
      setLastResult(result);
      showToast(
        `${result.deleted_rows.toLocaleString('en-IN')} row${
          result.deleted_rows === 1 ? '' : 's'
        } removed and recorded in the audit log.`,
      );
      setPendingAction(null);
      setReloadKey((key) => key + 1);
      onOverviewChanged?.();
    } catch (pruneError) {
      setActionError(
        getErrorMessage(pruneError, 'Unable to run this cleanup action.'),
      );
    } finally {
      setRunningAction(null);
    }
  };

  return (
    <div className="sa-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-[1440px] space-y-4 p-4 sm:p-5 lg:p-6">
        {error ? (
          <ErrorBanner
            message={error}
            onRetry={() => setReloadKey((key) => key + 1)}
          />
        ) : null}

        {/* Live database usage */}
        <section
          aria-label="Live database usage"
          className="sa-card overflow-hidden"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sa-border)] px-4 py-4 sm:px-5">
            <div className="flex items-start gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                <Database className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                  Database footprint
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                  Real sizes from pg_database_size and pg_total_relation_size.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              disabled={loading}
              className="sa-btn sa-btn-secondary !px-3 !py-1.5 !text-[11px]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div className="min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-2xl font-bold tracking-tight text-[var(--sa-text)] sm:text-[1.7rem]">
                  {formatByteSize(dbBytes)}
                </p>
                <span className="text-[11px] font-semibold text-[var(--sa-text-muted)]">
                  {clampedPercent.toFixed(1)}% of 500 MB
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Database usage against the free-tier limit"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(clampedPercent)}
                className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[var(--sa-surface-2)]"
              >
                <div
                  className={`h-full rounded-full transition-[width] duration-500 ${usageBarClass(
                    clampedPercent,
                  )}`}
                  style={{ width: `${clampedPercent}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-[var(--sa-text-muted)]">
                {formatByteSize(freeBytes)} free before the 500 MB free-tier
                limit. Sizes include indexes, TOAST, and PostgreSQL overhead,
                so the live row data alone may be smaller.
              </p>
            </div>

            <div className="sa-card-subtle px-3.5 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                Tracked tables
              </p>
              <p className="mt-1 text-lg font-bold text-[var(--sa-text)]">
                {sortedTables.length.toLocaleString('en-IN')}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                Live relations measured
              </p>
            </div>

            <div className="sa-card-subtle px-3.5 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                Largest table
              </p>
              <p className="mt-1 truncate text-lg font-bold text-[var(--sa-text)]">
                {sortedTables[0]?.table_name?.replace(/^public\./, '') ??
                  'No data'}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                {sortedTables[0]
                  ? formatByteSize(sortedTables[0].bytes)
                  : 'Awaiting live sizes'}
              </p>
            </div>

            <div className="sa-card-subtle px-3.5 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                Last cleanup
              </p>
              <p className="mt-1 text-lg font-bold text-[var(--sa-text)]">
                {cleanupRows !== null
                  ? `${cleanupRows.toLocaleString('en-IN')} rows`
                  : 'None yet'}
              </p>
              <p
                className="mt-0.5 truncate text-[11px] text-[var(--sa-text-muted)]"
                title={cleanupWhen ?? undefined}
              >
                {cleanupAction
                  ? `${formatActionLabel(cleanupAction)}${
                      cleanupWhen ? ` · ${formatRelativeTime(cleanupWhen)}` : ''
                    }`
                  : 'Audited in admin_audit_logs'}
              </p>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.3fr_1fr]">
          {/* Table breakdown */}
          <section className="sa-card overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                <HardDrive className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                  Per-table breakdown
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                  Live row counts and on-disk size for tracked relations.
                </p>
              </div>
            </div>

            {loading && !breakdown ? (
              <div className="space-y-3 p-4 sm:p-5">
                {[0, 1, 2, 3, 4, 5].map((item) => (
                  <div key={item} className="animate-pulse space-y-1.5">
                    <div className="h-3 w-1/3 rounded bg-[var(--sa-surface-2)]" />
                    <div className="h-2 w-full rounded bg-[var(--sa-surface-2)]" />
                  </div>
                ))}
              </div>
            ) : sortedTables.length === 0 ? (
              <EmptyState
                icon={Database}
                title="No tracked tables returned"
                description="The storage RPC ran but returned no measurable relations. Refresh after the next migration is applied."
              />
            ) : (
              <ul className="divide-y divide-[var(--sa-border)]">
                {sortedTables.map((table) => {
                  const share =
                    maxTableBytes > 0 ? (table.bytes / maxTableBytes) * 100 : 0;
                  const displayName = table.table_name.replace(/^public\./, '');
                  return (
                    <li key={table.table_name} className="px-4 py-3 sm:px-5">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <p className="sa-mono truncate text-xs font-semibold text-[var(--sa-text)]">
                          {displayName}
                        </p>
                        <p className="text-[11px] tabular-nums text-[var(--sa-text-muted)]">
                          {table.row_count.toLocaleString('en-IN')} rows ·{' '}
                          <span className="font-semibold text-[var(--sa-text-secondary)]">
                            {formatByteSize(table.bytes)}
                          </span>
                        </p>
                      </div>
                      <div
                        className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--sa-surface-2)]"
                        role="presentation"
                      >
                        <div
                          className="h-full rounded-full bg-[var(--sa-primary)]"
                          style={{ width: `${Math.max(1, share)}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {sortedTables.length > 0 ? (
              <p className="border-t border-[var(--sa-border)] bg-[var(--sa-surface-3)] px-4 py-2.5 text-[10px] leading-relaxed text-[var(--sa-text-muted)] sm:px-5">
                Bars are scaled relative to the largest tracked table (largest =
                100%), not to the 500 MB database limit.
              </p>
            ) : null}
          </section>

          {/* Safe cleanup actions */}
          <section className="sa-card overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                  Safe cleanup actions
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                  Every action is confirmed first and recorded in the audit log.
                </p>
              </div>
            </div>

            <ul className="divide-y divide-[var(--sa-border)]">
              {PRUNE_ACTIONS.map((meta) => (
                <li
                  key={meta.action}
                  className="flex flex-col gap-2.5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-semibold text-[var(--sa-text)]">
                        {meta.label}
                      </p>
                      {meta.danger ? (
                        <span className="sa-pill sa-pill-danger !px-2 !py-0 !text-[10px]">
                          Danger
                        </span>
                      ) : (
                        <span className="sa-pill sa-pill-neutral !px-2 !py-0 !text-[10px]">
                          Safe window
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[var(--sa-text-muted)]">
                      {meta.detail}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActionError(null);
                      setPendingAction(meta);
                    }}
                    disabled={runningAction !== null}
                    className={`sa-btn shrink-0 !px-3 !py-1.5 !text-[11px] ${
                      meta.danger
                        ? 'sa-btn-danger-soft'
                        : 'sa-btn-secondary'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Run
                  </button>
                </li>
              ))}
            </ul>

            <div className="flex items-start gap-2 border-t border-[var(--sa-border)] bg-[var(--sa-surface-3)] px-4 py-3 text-[11px] leading-relaxed text-[var(--sa-text-muted)] sm:px-5">
              <ShieldCheck
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--sa-success-text)]"
                aria-hidden="true"
              />
              Deletions run inside a SECURITY DEFINER RPC that first verifies the
              caller is a real Super Admin, then writes the deleted row count to
              admin_audit_logs.
            </div>
          </section>
        </div>
      </div>

      {/* Confirmation modal */}
      {pendingAction ? (
        <Modal
          title={pendingAction.label}
          description={pendingAction.detail}
          icon={pendingAction.danger ? AlertTriangle : Trash2}
          onClose={closeActionModal}
          closeDisabled={runningAction !== null}
          footer={
            <>
              <button
                type="button"
                onClick={closeActionModal}
                disabled={runningAction !== null}
                className="sa-btn sa-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeAction()}
                disabled={runningAction !== null}
                className={`sa-btn ${
                  pendingAction.danger ? 'sa-btn-danger' : 'sa-btn-primary'
                }`}
              >
                {runningAction ? (
                  <Spinner className="h-3.5 w-3.5" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {runningAction ? 'Running cleanup…' : 'Confirm Cleanup'}
              </button>
            </>
          }
        >
          <div className="space-y-3 text-xs leading-relaxed">
            {actionError ? <ErrorBanner message={actionError} /> : null}
            <p className="text-[var(--sa-text-secondary)]">
              {pendingAction.description}
            </p>
            <div className="rounded-xl border border-[var(--sa-border)] bg-[var(--sa-surface-3)] px-3.5 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--sa-text-muted)]">
                Scope
              </p>
              <p className="mt-1 font-medium text-[var(--sa-text)]">
                {pendingAction.detail}
              </p>
            </div>
            <p className="text-[11px] text-[var(--sa-text-muted)]">
              This action cannot be undone. The database will return the exact
              number of deleted rows and record this operation in the audit log.
            </p>
          </div>
        </Modal>
      ) : null}

      <ToastView toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
