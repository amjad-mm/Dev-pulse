import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Flame,
  Mail,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  fetchAdminUsers,
  fetchPendingDeletionRequests,
  fetchWhitelistedEmails,
  resolveDeletionRequest,
  setUserRole,
} from '../lib/super-admin-service';
import {
  formatDateTime,
  formatRelativeTime,
  getErrorMessage,
} from '../lib/format';
import type { AdminUserRow, DeletionRequestRow } from '../types';
import {
  EmptyState,
  ErrorBanner,
  Modal,
  Spinner,
  ToastView,
  useDebouncedValue,
  useToast,
} from './ui';

type UserFilter = 'all' | 'students' | 'super_admins' | 'deletions';

const PAGE_SIZE = 25;

const FILTER_OPTIONS: Array<{ id: UserFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'students', label: 'Students' },
  { id: 'super_admins', label: 'Super Admins' },
  { id: 'deletions', label: 'Deletion Requests' },
];

interface UsersRolesTabProps {
  refreshToken: number;
  currentAdminId: string;
  onOverviewChanged?: () => void;
  onModalOpenChange?: (open: boolean) => void;
}

function initialsFor(user: AdminUserRow): string {
  const source = user.full_name || user.username || user.email || '';
  const parts = source
    .replace(/@.*$/, '')
    .split(/[\s._-]+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function displayName(user: AdminUserRow): string {
  return (
    user.full_name ||
    user.username ||
    user.email?.split('@')[0] ||
    'Unnamed user'
  );
}

function roleLabel(role: string | null): string {
  if (role === 'super_admin') return 'Super Admin';
  if (role === 'mentor') return 'Mentor';
  return 'Student';
}

function rolePillClass(role: string | null): string {
  if (role === 'super_admin') return 'sa-pill sa-pill-violet';
  if (role === 'mentor') return 'sa-pill sa-pill-info';
  return 'sa-pill sa-pill-neutral';
}

export function UsersRolesTab({
  refreshToken,
  currentAdminId,
  onOverviewChanged,
  onModalOpenChange,
}: UsersRolesTabProps) {
  const [activeFilter, setActiveFilter] = useState<UserFilter>('all');
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput, 300);

  const [page, setPage] = useState(0);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [deletionRequests, setDeletionRequests] = useState<
    DeletionRequestRow[]
  >([]);
  const [deletionLoading, setDeletionLoading] = useState(true);
  const [deletionError, setDeletionError] = useState<string | null>(null);
  const [dismissingId, setDismissingId] = useState<string | null>(null);

  const [approveTarget, setApproveTarget] =
    useState<DeletionRequestRow | null>(null);
  const [approveBusy, setApproveBusy] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);

  const [inspectUser, setInspectUser] = useState<AdminUserRow | null>(null);
  const [roleBusyId, setRoleBusyId] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [whitelistSet, setWhitelistSet] = useState<Set<string>>(
    () => new Set(),
  );
  const [whitelistError, setWhitelistError] = useState<string | null>(null);

  const { toast, showToast, dismissToast } = useToast();

  const modalOpen = approveTarget !== null || inspectUser !== null;
  useEffect(() => {
    onModalOpenChange?.(modalOpen);
    return () => {
      if (modalOpen) onModalOpenChange?.(false);
    };
  }, [modalOpen, onModalOpenChange]);

  const loadPendingRequests = useCallback(async () => {
    setDeletionLoading(true);
    setDeletionError(null);
    try {
      const rows = await fetchPendingDeletionRequests();
      setDeletionRequests(rows);
    } catch (error) {
      setDeletionError(
        getErrorMessage(
          error,
          'Unable to load pending account deletion requests.',
        ),
      );
    } finally {
      setDeletionLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPendingRequests();
  }, [loadPendingRequests, refreshToken, reloadKey]);

  const loadUsers = useCallback(async () => {
    if (activeFilter === 'deletions') {
      setListLoading(false);
      setListError(null);
      return;
    }

    setListLoading(true);
    setListError(null);
    try {
      const roleFilter =
        activeFilter === 'students'
          ? 'students'
          : activeFilter === 'super_admins'
            ? 'super_admins'
            : 'all';
      const result = await fetchAdminUsers({
        search: debouncedSearch,
        roleFilter,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });

      const maxPage = Math.max(
        0,
        Math.ceil(result.total / PAGE_SIZE) - 1,
      );
      if (page > maxPage) {
        setPage(maxPage);
        return;
      }

      setUsers(result.users);
      setTotalUsers(result.total);
    } catch (error) {
      setUsers([]);
      setTotalUsers(0);
      setListError(
        getErrorMessage(error, 'Unable to load the live user directory.'),
      );
    } finally {
      setListLoading(false);
    }
  }, [activeFilter, debouncedSearch, page, reloadKey]);

  const loadWhitelist = useCallback(async () => {
    setWhitelistError(null);
    try {
      const rows = await fetchWhitelistedEmails();
      setWhitelistSet(
        new Set(
          rows
            .map((row) => row.email.trim().toLowerCase())
            .filter(Boolean),
        ),
      );
    } catch (error) {
      setWhitelistError(
        getErrorMessage(
          error,
          'Unable to load the Super Admin whitelist for role labels.',
        ),
      );
    }
  }, []);

  useEffect(() => {
    void loadUsers();
    void loadWhitelist();
  }, [loadUsers, loadWhitelist, refreshToken]);

  useEffect(() => {
    setPage(0);
  }, [activeFilter, debouncedSearch]);

  const visibleRequests = useMemo(() => {
    const term = debouncedSearch.trim().toLowerCase();
    if (!term) return deletionRequests;
    return deletionRequests.filter((request) => {
      return (
        (request.user_name ?? '').toLowerCase().includes(term) ||
        (request.user_email ?? '').toLowerCase().includes(term) ||
        (request.reason ?? '').toLowerCase().includes(term)
      );
    });
  }, [deletionRequests, debouncedSearch]);

  const handleApprove = async () => {
    if (!approveTarget || approveBusy) return;
    setApproveBusy(true);
    setApproveError(null);
    try {
      await resolveDeletionRequest(approveTarget.id, 'approved');
      showToast(
        `Deletion request for ${approveTarget.user_name || approveTarget.user_email || 'the user'} approved and recorded.`,
      );
      setDeletionRequests((current) =>
        current.filter((item) => item.id !== approveTarget.id),
      );
      setApproveTarget(null);
      setReloadKey((key) => key + 1);
      onOverviewChanged?.();
    } catch (error) {
      setApproveError(
        getErrorMessage(error, 'Unable to approve the deletion request.'),
      );
    } finally {
      setApproveBusy(false);
    }
  };

  const handleDismiss = async (request: DeletionRequestRow) => {
    if (dismissingId) return;
    setDismissingId(request.id);
    try {
      await resolveDeletionRequest(request.id, 'dismissed');
      showToast(
        `Deletion request for ${request.user_name || request.user_email || 'the user'} dismissed.`,
      );
      setDeletionRequests((current) =>
        current.filter((item) => item.id !== request.id),
      );
      setReloadKey((key) => key + 1);
      onOverviewChanged?.();
    } catch (error) {
      showToast(
        getErrorMessage(error, 'Unable to dismiss the deletion request.'),
        'error',
      );
    } finally {
      setDismissingId(null);
    }
  };

  const isSuperAdminUser = (user: AdminUserRow): boolean => {
    const isWhitelisted = user.email
      ? whitelistSet.has(user.email.toLowerCase())
      : false;
    return isWhitelisted || user.role === 'super_admin';
  };

  const handleRoleChange = async (user: AdminUserRow) => {
    if (user.id === currentAdminId) {
      showToast(
        'You cannot demote your own active Super Admin account.',
        'error',
      );
      return;
    }
    if (roleBusyId) return;

    const nextRole = isSuperAdminUser(user) ? 'student' : 'super_admin';
    setRoleBusyId(user.id);
    setRoleError(null);
    try {
      const result = await setUserRole(user.id, nextRole);
      setUsers((current) =>
        current.map((item) =>
          item.id === user.id ? { ...item, role: result.role } : item,
        ),
      );
      await loadWhitelist();
      setReloadKey((key) => key + 1);
      showToast(
        result.role === 'super_admin'
          ? `${displayName(user)} is now a Super Admin and was added to the whitelist.`
          : `${displayName(user)} is now a Student and was removed from the whitelist.`,
      );
      onOverviewChanged?.();
    } catch (error) {
      const message = getErrorMessage(
        error,
        'Unable to update this user role.',
      );
      setRoleError(message);
      showToast(message, 'error');
    } finally {
      setRoleBusyId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalUsers / PAGE_SIZE));
  const canGoPrev = page > 0 && !listLoading;
  const canGoNext = page < totalPages - 1 && !listLoading;

  return (
    <div className="sa-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-[1440px] space-y-4 p-4 sm:p-5 lg:p-6">
        {/* Header + search + filters */}
        <section className="sa-card overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sa-border)] px-4 py-4 sm:px-5">
            <div className="flex items-start gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
                <UserCog className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                  Users &amp; Roles
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                  Live profiles, private resume status, and role controls.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="sa-pill sa-pill-neutral">
                {totalUsers.toLocaleString('en-IN')} users
              </span>
              {deletionRequests.length > 0 ? (
                <span className="sa-pill sa-pill-danger">
                  {deletionRequests.length} pending deletion
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
                className="sa-btn sa-btn-secondary !px-2.5 !py-1.5 !text-[11px]"
                title="Refresh users and deletion requests"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative min-w-0 flex-1 lg:max-w-sm">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sa-text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search name, username, email, or city…"
                aria-label="Search users"
                className="sa-input !pl-8.5"
              />
            </div>

            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="User filters"
            >
              {FILTER_OPTIONS.map((option) => {
                const active = activeFilter === option.id;
                const count =
                  option.id === 'deletions'
                    ? deletionRequests.length
                    : undefined;
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-active={active}
                    aria-pressed={active}
                    onClick={() => setActiveFilter(option.id)}
                    className="sa-filter-pill"
                  >
                    {option.label}
                    {count !== undefined && count > 0 ? (
                      <span
                        className={`inline-flex min-w-[1.15rem] items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                          active
                            ? 'bg-[var(--sa-bg)] text-[var(--sa-text)]'
                            : 'bg-[var(--sa-danger-bg)] text-[var(--sa-danger-text)]'
                        }`}
                      >
                        {count > 99 ? '99+' : count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {roleError ? (
          <ErrorBanner
            message={roleError}
            onRetry={() => setRoleError(null)}
            retryLabel="Dismiss"
          />
        ) : null}

        {whitelistError ? (
          <ErrorBanner
            message={whitelistError}
            onRetry={() => void loadWhitelist()}
          />
        ) : null}

        {/* Pending deletion alert card (compact) */}
        {deletionError ? (
          <ErrorBanner
            message={deletionError}
            onRetry={() => setReloadKey((key) => key + 1)}
          />
        ) : null}

        {deletionLoading && deletionRequests.length === 0 ? (
          <div className="sa-card flex items-center gap-3 px-4 py-3.5 text-xs text-[var(--sa-text-muted)] sm:px-5">
            <Spinner className="h-4 w-4" />
            Checking the pending deletion queue…
          </div>
        ) : null}

        {!deletionLoading &&
        deletionRequests.length > 0 &&
        activeFilter !== 'deletions' ? (
          <section
            role="alert"
            className="sa-card overflow-hidden border-[var(--sa-danger-border)]"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sa-danger-border)] bg-[var(--sa-danger-bg)] px-4 py-3.5 sm:px-5">
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sa-danger-text)]"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-sm font-semibold text-[var(--sa-danger-text)]">
                    Pending deletion requests
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--sa-danger-text)]/80">
                    {deletionRequests.length} user
                    {deletionRequests.length === 1 ? '' : 's'} asked for account
                    deletion. Review each reason before approving.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveFilter('deletions')}
                className="sa-btn sa-btn-secondary !px-3 !py-1.5 !text-[11px]"
              >
                Review queue
              </button>
            </div>

            <ul className="divide-y divide-[var(--sa-border)]">
              {deletionRequests.slice(0, 3).map((request) => (
                <li
                  key={request.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--sa-text)]">
                      {request.user_name || 'Unnamed user'}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--sa-text-muted)]">
                      {request.user_email || 'No email on record'} ·{' '}
                      <span title={formatDateTime(request.created_at)}>
                        {formatRelativeTime(request.created_at)}
                      </span>
                    </p>
                    {request.reason ? (
                      <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-[var(--sa-text-secondary)]">
                        “{request.reason}”
                      </p>
                    ) : (
                      <p className="mt-1.5 text-[11px] italic text-[var(--sa-text-muted)]">
                        No reason provided.
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setApproveError(null);
                        setApproveTarget(request);
                      }}
                      className="sa-btn sa-btn-danger-soft !px-2.5 !py-1.5 !text-[11px]"
                    >
                      <CheckCircle2
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDismiss(request)}
                      disabled={dismissingId === request.id}
                      className="sa-btn sa-btn-secondary !px-2.5 !py-1.5 !text-[11px]"
                    >
                      {dismissingId === request.id ? (
                        <Spinner className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Dismiss
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            {deletionRequests.length > 3 ? (
              <p className="border-t border-[var(--sa-border)] px-4 py-2.5 text-[11px] text-[var(--sa-text-muted)] sm:px-5">
                +{deletionRequests.length - 3} more in the full queue.
              </p>
            ) : null}
          </section>
        ) : null}

        {/* Deletion queue view */}
        {activeFilter === 'deletions' ? (
          <section className="sa-card overflow-hidden">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sa-border)] px-4 py-4 sm:px-5">
              <div className="flex items-start gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--sa-danger-border)] bg-[var(--sa-danger-bg)] text-[var(--sa-danger-text)]">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                    Deletion request queue
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                    Approving records the decision in admin_audit_logs. Account
                    erasure remains an explicit, audited operation.
                  </p>
                </div>
              </div>
              <span className="sa-pill sa-pill-danger">
                {visibleRequests.length} shown
              </span>
            </div>

            {deletionLoading ? (
              <div className="flex items-center gap-3 px-4 py-8 text-xs text-[var(--sa-text-muted)] sm:px-5">
                <Spinner className="h-4 w-4" />
                Loading pending requests…
              </div>
            ) : deletionError ? (
              <div className="p-4">
                <ErrorBanner
                  message={deletionError}
                  onRetry={() => setReloadKey((key) => key + 1)}
                />
              </div>
            ) : visibleRequests.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="No pending deletion requests"
                description={
                  deletionRequests.length > 0
                    ? 'No requests match the current search.'
                    : 'Every request has been reviewed. New requests will appear here immediately.'
                }
              />
            ) : (
              <ul className="divide-y divide-[var(--sa-border)]">
                {visibleRequests.map((request) => (
                  <li
                    key={request.id}
                    className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-semibold text-[var(--sa-text)]">
                          {request.user_name || 'Unnamed user'}
                        </p>
                        <span className="sa-pill sa-pill-warning">
                          Pending
                        </span>
                      </div>
                      <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--sa-text-muted)]">
                        <Mail className="h-3 w-3" aria-hidden="true" />
                        {request.user_email || 'No email on record'}
                      </p>
                      <p className="mt-1 text-[11px] text-[var(--sa-text-muted)]">
                        Requested{' '}
                        <span title={formatDateTime(request.created_at)}>
                          {formatRelativeTime(request.created_at)}
                        </span>{' '}
                        · {formatDateTime(request.created_at)}
                      </p>
                      {request.reason ? (
                        <p className="mt-2 rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-3)] px-3 py-2 text-[11px] leading-relaxed text-[var(--sa-text-secondary)]">
                          “{request.reason}”
                        </p>
                      ) : (
                        <p className="mt-2 text-[11px] italic text-[var(--sa-text-muted)]">
                          No reason provided.
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setApproveError(null);
                          setApproveTarget(request);
                        }}
                        className="sa-btn sa-btn-danger-soft !px-3 !py-1.5 !text-[11px]"
                      >
                        <CheckCircle2
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDismiss(request)}
                        disabled={dismissingId === request.id}
                        className="sa-btn sa-btn-secondary !px-3 !py-1.5 !text-[11px]"
                      >
                        {dismissingId === request.id ? (
                          <Spinner className="h-3.5 w-3.5" />
                        ) : (
                          <XCircle
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        )}
                        Dismiss
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : (
          /* Live users table */
          <section className="sa-card overflow-hidden">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sa-border)] px-4 py-3.5 sm:px-5">
              <div>
                <h2 className="text-sm font-semibold text-[var(--sa-text)]">
                  Live user directory
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                  Explicit safe columns only. Resume text is never requested in
                  this list.
                </p>
              </div>
              <span className="sa-pill sa-pill-neutral">
                {listLoading
                  ? 'Loading…'
                  : `${totalUsers.toLocaleString('en-IN')} matching users`}
              </span>
            </div>

            {listError ? (
              <div className="p-4">
                <ErrorBanner
                  message={listError}
                  onRetry={() => setReloadKey((key) => key + 1)}
                />
              </div>
            ) : listLoading && users.length === 0 ? (
              <div className="space-y-3 p-4 sm:p-5">
                {[0, 1, 2, 3, 4].map((item) => (
                  <div
                    key={item}
                    className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--sa-border)] p-3 sm:grid-cols-[1.5fr_0.7fr_0.8fr_0.8fr_0.8fr]"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 animate-pulse rounded-full bg-[var(--sa-surface-2)]" />
                      <div className="flex-1 space-y-1.5">
                        <div className="h-3 w-2/3 animate-pulse rounded bg-[var(--sa-surface-2)]" />
                        <div className="h-2.5 w-1/2 animate-pulse rounded bg-[var(--sa-surface-2)]" />
                      </div>
                    </div>
                    <div className="h-5 w-20 animate-pulse rounded-full bg-[var(--sa-surface-2)]" />
                    <div className="h-3 w-24 animate-pulse rounded bg-[var(--sa-surface-2)]" />
                    <div className="h-3 w-20 animate-pulse rounded bg-[var(--sa-surface-2)]" />
                    <div className="h-5 w-16 animate-pulse rounded-full bg-[var(--sa-surface-2)]" />
                  </div>
                ))}
              </div>
            ) : users.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No users match this view"
                description="Try a different filter or clear the search to see every live profile."
              />
            ) : (
              <div className="sa-scroll overflow-x-auto">
                <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                  <thead className="sa-table-head">
                    <tr className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                      <th className="px-4 py-2.5 sm:px-5">User</th>
                      <th className="px-3 py-2.5">Role</th>
                      <th className="px-3 py-2.5">Home City</th>
                      <th className="px-3 py-2.5">Streak &amp; XP</th>
                      <th className="px-3 py-2.5">Resume</th>
                      <th className="px-4 py-2.5 text-right sm:px-5">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user) => {
                      const isSelf = user.id === currentAdminId;
                      const isSuperAdmin = isSuperAdminUser(user);
                      const effectiveRole = isSuperAdmin
                        ? 'super_admin'
                        : user.role;
                      const nextRole = isSuperAdmin
                        ? 'student'
                        : 'super_admin';
                      const busy = roleBusyId === user.id;
                      return (
                        <tr
                          key={user.id}
                          className="sa-table-row border-t border-[var(--sa-border)]"
                        >
                          <td className="px-4 py-3 sm:px-5">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[11px] font-bold text-[var(--sa-text-secondary)]"
                                aria-hidden="true"
                              >
                                {initialsFor(user)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-[var(--sa-text)]">
                                  {displayName(user)}
                                  {isSelf ? (
                                    <span className="ml-1.5 text-[10px] font-medium text-[var(--sa-text-muted)]">
                                      (you)
                                    </span>
                                  ) : null}
                                </p>
                                <p className="truncate text-[11px] text-[var(--sa-text-muted)]">
                                  {user.email || 'No email'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <span
                              className={rolePillClass(effectiveRole)}
                              title={
                                whitelistSet.has(
                                  (user.email ?? '').toLowerCase(),
                                )
                                  ? 'Whitelisted in private.admin_emails'
                                  : undefined
                              }
                            >
                              {roleLabel(effectiveRole)}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <span className="inline-flex max-w-[160px] items-center gap-1 truncate text-[11px] text-[var(--sa-text-secondary)]">
                              <MapPin
                                className="h-3 w-3 shrink-0 text-[var(--sa-text-muted)]"
                                aria-hidden="true"
                              />
                              {user.city || '—'}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--sa-text-secondary)]">
                              <span className="inline-flex items-center gap-1">
                                <Flame
                                  className="h-3 w-3 text-[var(--sa-warning-text)]"
                                  aria-hidden="true"
                                />
                                {user.streak_days.toLocaleString('en-IN')}d
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Zap
                                  className="h-3 w-3 text-[var(--sa-primary)]"
                                  aria-hidden="true"
                                />
                                {user.total_xp.toLocaleString('en-IN')} XP
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            {user.has_resume ? (
                              <span
                                className="sa-pill sa-pill-success"
                                title="A private row exists in public.user_resumes. Resume text is never loaded in this view."
                              >
                                <ShieldCheck
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                Private RLS
                              </span>
                            ) : (
                              <span className="sa-pill sa-pill-neutral">
                                None
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 sm:px-5">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setInspectUser(user)}
                                className="sa-btn sa-btn-secondary !px-2.5 !py-1.5 !text-[11px]"
                              >
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                Inspect
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRoleChange(user)}
                                disabled={isSelf || busy || roleBusyId !== null}
                                aria-disabled={isSelf}
                                title={
                                  isSelf
                                    ? 'You cannot demote your own active Super Admin account'
                                    : nextRole === 'student'
                                      ? 'Demote to Student'
                                      : 'Promote to Super Admin'
                                }
                                className={`sa-btn sa-btn-secondary !px-2.5 !py-1.5 !text-[11px] ${
                                  isSelf
                                    ? 'cursor-not-allowed opacity-45 !opacity-45'
                                    : ''
                                }`}
                              >
                                {busy ? (
                                  <Spinner className="h-3.5 w-3.5" />
                                ) : nextRole === 'student' ? (
                                  <ArrowDownCircle
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <ArrowUpCircle
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                )}
                                {nextRole === 'student' ? 'Demote' : 'Promote'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sa-border)] px-4 py-3 sm:px-5">
              <p className="text-[11px] text-[var(--sa-text-muted)]">
                Page {page + 1} of {totalPages} · {PAGE_SIZE} users per page
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setPage((current) => Math.max(0, current - 1))
                  }
                  disabled={!canGoPrev}
                  className="sa-btn sa-btn-secondary !px-2.5 !py-1.5 !text-[11px]"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPage((current) =>
                      Math.min(totalPages - 1, current + 1),
                    )
                  }
                  disabled={!canGoNext}
                  className="sa-btn sa-btn-secondary !px-2.5 !py-1.5 !text-[11px]"
                  aria-label="Next page"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Approve confirmation modal */}
      {approveTarget ? (
        <Modal
          title="Approve account deletion request"
          description="The decision is written to account_deletion_requests and recorded in admin_audit_logs."
          icon={AlertTriangle}
          onClose={() => {
            if (!approveBusy) setApproveTarget(null);
          }}
          closeDisabled={approveBusy}
          footer={
            <>
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                disabled={approveBusy}
                className="sa-btn sa-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleApprove()}
                disabled={approveBusy}
                className="sa-btn sa-btn-danger"
              >
                {approveBusy ? (
                  <Spinner className="h-3.5 w-3.5" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {approveBusy ? 'Approving…' : 'Approve Request'}
              </button>
            </>
          }
        >
          <div className="space-y-3 text-xs">
            {approveError ? <ErrorBanner message={approveError} /> : null}
            <div className="sa-card-subtle p-3.5">
              <p className="font-semibold text-[var(--sa-text)]">
                {approveTarget.user_name || 'Unnamed user'}
              </p>
              <p className="mt-0.5 text-[var(--sa-text-muted)]">
                {approveTarget.user_email || 'No email on record'}
              </p>
              <p className="mt-2 text-[var(--sa-text-muted)]">
                Requested {formatDateTime(approveTarget.created_at)}
              </p>
              {approveTarget.reason ? (
                <p className="mt-2 rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface)] px-3 py-2 leading-relaxed text-[var(--sa-text-secondary)]">
                  “{approveTarget.reason}”
                </p>
              ) : (
                <p className="mt-2 italic text-[var(--sa-text-muted)]">
                  No reason provided.
                </p>
              )}
            </div>
            <p className="leading-relaxed text-[var(--sa-text-muted)]">
              Approval marks this request resolved and keeps a permanent audit
              trail. Make sure the account erasure follows your documented
              data-retention process.
            </p>
          </div>
        </Modal>
      ) : null}

      {/* Inspect modal */}
      {inspectUser ? (
        <Modal
          title="User inspection"
          description="Safe profile fields only — private resume text is never loaded by the Super Admin list."
          icon={FileText}
          onClose={() => setInspectUser(null)}
          footer={
            <button
              type="button"
              onClick={() => setInspectUser(null)}
              className="sa-btn sa-btn-secondary"
            >
              Close
            </button>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-sm font-bold text-[var(--sa-text-secondary)]">
                {initialsFor(inspectUser)}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--sa-text)]">
                  {displayName(inspectUser)}
                </p>
                <p className="truncate text-[11px] text-[var(--sa-text-muted)]">
                  {inspectUser.email || 'No email on record'}
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[
                ['User ID', inspectUser.id],
                ['Username', inspectUser.username || '—'],
                ['Role', isSuperAdminUser(inspectUser) ? 'Super Admin' : roleLabel(inspectUser.role)],
                ['Home city', inspectUser.city || '—'],
                ['Total XP', inspectUser.total_xp.toLocaleString('en-IN')],
                [
                  'Current streak',
                  `${inspectUser.streak_days.toLocaleString('en-IN')} days`,
                ],
                ['Joined', formatDateTime(inspectUser.created_at)],
                [
                  'Private resume',
                  inspectUser.has_resume
                    ? 'Row present (content never loaded here)'
                    : 'No resume row',
                ],
              ].map(([label, value]) => (
                <div key={label} className="sa-card-subtle px-3 py-2.5">
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--sa-text-muted)]">
                    {label}
                  </dt>
                  <dd className="mt-1 break-words text-[11px] font-medium text-[var(--sa-text)]">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>

            <p className="rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface-3)] px-3 py-2.5 text-[11px] leading-relaxed text-[var(--sa-text-muted)]">
              Role changes are enforced by the database RPC, which also
              protects you from demoting your own account.
            </p>
          </div>
        </Modal>
      ) : null}

      <ToastView toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
