import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  Clock,
  Inbox,
  Link2,
  Mail,
  Save,
  Search,
  Send,
  User,
  X,
} from 'lucide-react';
import {
  fetchSupportTicketById,
  fetchSupportTickets,
  updateSupportTicket,
} from '../lib/super-admin-service';
import {
  formatDateTime,
  formatLabel,
  formatRelativeTime,
  formatTicketCode,
  formatUnknownValue,
  getErrorMessage,
} from '../lib/format';
import type { SupportTicketRow } from '../types';
import {
  EmptyState,
  ErrorBanner,
  Spinner,
  ToastView,
  useDebouncedValue,
  useToast,
} from './ui';

type TicketStatus = SupportTicketRow['status'];
type StatusFilter = 'all' | TicketStatus;

interface SupportTicketsTabProps {
  refreshToken: number;
  selectedTicketId: string | null;
  onSelectTicket: (ticketId: string | null) => void;
  onOverviewChanged: () => void;
}

const STATUS_FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'in_review', label: 'In Review' },
  { value: 'resolved', label: 'Resolved' },
];

function statusLabel(status: TicketStatus): string {
  if (status === 'in_review') return 'In Review';
  if (status === 'resolved') return 'Resolved';
  return 'Open';
}

function statusPillClass(status: TicketStatus): string {
  if (status === 'resolved') return 'sa-pill sa-pill-success';
  if (status === 'in_review') return 'sa-pill sa-pill-info';
  return 'sa-pill sa-pill-warning';
}

export function SupportTicketsTab({
  refreshToken,
  selectedTicketId,
  onSelectTicket,
  onOverviewChanged,
}: SupportTicketsTabProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput, 350);

  const [tickets, setTickets] = useState<SupportTicketRow[]>([]);
  const [totalTickets, setTotalTickets] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [listReloadKey, setListReloadKey] = useState(0);

  const [selectedTicket, setSelectedTicket] = useState<SupportTicketRow | null>(
    null,
  );
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailReloadKey, setDetailReloadKey] = useState(0);

  const [draftStatus, setDraftStatus] = useState<TicketStatus>('open');
  const [draftReply, setDraftReply] = useState('');
  const [savingAction, setSavingAction] = useState<'save' | 'resolve' | null>(
    null,
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);

  const { toast, showToast, dismissToast } = useToast();

  // Fetch the ticket list whenever filters, search, sync, or reload changes.
  useEffect(() => {
    let cancelled = false;
    setListLoading(true);
    setListError(null);

    const load = async () => {
      try {
        const result = await fetchSupportTickets({
          status: statusFilter,
          search: debouncedSearch.trim() || undefined,
          limit: 50,
          offset: 0,
        });
        if (cancelled) return;
        setTickets(result.tickets);
        setTotalTickets(result.total);
      } catch (error) {
        if (cancelled) return;
        setListError(
          getErrorMessage(error, 'Unable to load support tickets.'),
        );
      } finally {
        if (!cancelled) setListLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [statusFilter, debouncedSearch, refreshToken, listReloadKey]);

  // Load full detail whenever the selected ticket changes.
  useEffect(() => {
    if (!selectedTicketId) {
      setSelectedTicket(null);
      setDetailError(null);
      setDetailLoading(false);
      return;
    }

    let cancelled = false;
    setSelectedTicket(null);
    setDetailError(null);
    setDetailLoading(true);

    const loadDetail = async () => {
      try {
        const ticket = await fetchSupportTicketById(selectedTicketId);
        if (cancelled) return;
        setSelectedTicket(ticket);
      } catch (error) {
        if (cancelled) return;
        setDetailError(
          getErrorMessage(error, 'Unable to load the selected support ticket.'),
        );
      } finally {
        if (!cancelled) setDetailLoading(false);
      }
    };

    void loadDetail();
    return () => {
      cancelled = true;
    };
  }, [selectedTicketId, detailReloadKey]);

  // Sync editable draft fields whenever a ticket detail loads or updates.
  useEffect(() => {
    if (!selectedTicket) {
      setDraftStatus('open');
      setDraftReply('');
      setFormError(null);
      return;
    }
    setDraftStatus(selectedTicket.status);
    setDraftReply(selectedTicket.admin_reply ?? '');
    setFormError(null);
    setDiagnosticsOpen(false);
  }, [selectedTicket]);

  const handleSave = async (mode: 'save' | 'resolve') => {
    if (!selectedTicket || savingAction) return;
    const nextStatus: TicketStatus = mode === 'resolve' ? 'resolved' : draftStatus;
    const trimmedReply = draftReply.trim();

    if (mode === 'resolve' && !trimmedReply) {
      setFormError('Write a reply before sending it and marking the ticket resolved.');
      return;
    }

    setSavingAction(mode);
    setFormError(null);

    try {
      const updated = await updateSupportTicket(selectedTicket.id, {
        status: nextStatus,
        admin_reply: trimmedReply,
      });
      setSelectedTicket(updated);
      setDraftStatus(updated.status);
      setDraftReply(updated.admin_reply ?? '');
      setListReloadKey((key) => key + 1);
      onOverviewChanged();

      if (mode === 'resolve') {
        showToast(
          `Reply sent and ${formatTicketCode(updated.ticket_code)} marked resolved.`,
        );
      } else {
        showToast(`${formatTicketCode(updated.ticket_code)} updated successfully.`);
      }
    } catch (error) {
      setFormError(
        getErrorMessage(error, 'Unable to save the support ticket update.'),
      );
    } finally {
      setSavingAction(null);
    }
  };

  const diagnosticsEntries = selectedTicket?.diagnostics
    ? Object.entries(selectedTicket.diagnostics)
    : [];
  const hasReporterInfo = Boolean(
    selectedTicket &&
      (selectedTicket.reporter_name ||
        selectedTicket.reporter_email ||
        selectedTicket.user_id),
  );
  const hasLinkedItem = Boolean(
    selectedTicket &&
      (selectedTicket.entity_type ||
        selectedTicket.entity_id ||
        selectedTicket.entity_label),
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Filter / search bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sa-border)] bg-[var(--sa-surface)] px-4 py-3 sm:px-5">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter tickets by status"
        >
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              data-active={statusFilter === filter.value}
              aria-pressed={statusFilter === filter.value}
              onClick={() => setStatusFilter(filter.value)}
              className="sa-filter-pill"
            >
              {filter.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sa-text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search tickets, reporters, modules…"
            aria-label="Search support tickets"
            className="sa-input !py-2 !pl-9 !pr-8"
          />
          {searchInput ? (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              className="sa-icon-btn absolute right-1.5 top-1/2 -translate-y-1/2 !p-1"
              aria-label="Clear ticket search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* List pane */}
        <aside
          aria-label="Support ticket list"
          className={`${
            selectedTicketId ? 'hidden lg:flex' : 'flex'
          } min-h-0 w-full shrink-0 flex-col border-[var(--sa-border)] bg-[var(--sa-surface)] lg:w-[360px] lg:border-r xl:w-[400px]`}
        >
          <div className="flex items-center justify-between border-b border-[var(--sa-border)] px-4 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
              Inbox
            </p>
            <span className="text-[11px] font-medium text-[var(--sa-text-muted)]">
              {listLoading && tickets.length === 0
                ? 'Loading…'
                : `${totalTickets} ticket${totalTickets === 1 ? '' : 's'}`}
            </span>
          </div>

          <div className="sa-scroll min-h-0 flex-1 overflow-y-auto">
            {listError ? (
              <div className="p-4">
                <ErrorBanner
                  message={listError}
                  onRetry={() => setListReloadKey((key) => key + 1)}
                />
              </div>
            ) : listLoading && tickets.length === 0 ? (
              <div className="divide-y divide-[var(--sa-border)]">
                {[0, 1, 2, 3, 4].map((item) => (
                  <div key={item} className="animate-pulse px-4 py-4">
                    <div className="flex justify-between">
                      <div className="h-3 w-16 rounded bg-[var(--sa-surface-2)]" />
                      <div className="h-4 w-14 rounded-full bg-[var(--sa-surface-2)]" />
                    </div>
                    <div className="mt-2.5 h-3.5 w-4/5 rounded bg-[var(--sa-surface-2)]" />
                    <div className="mt-2 h-3 w-1/2 rounded bg-[var(--sa-surface-2)]" />
                  </div>
                ))}
              </div>
            ) : tickets.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title="No tickets found"
                description={
                  debouncedSearch.trim() || statusFilter !== 'all'
                    ? 'Try a different status filter or clear the search query.'
                    : 'New support reports will appear here as soon as users submit them.'
                }
                action={
                  debouncedSearch.trim() || statusFilter !== 'all' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        setStatusFilter('all');
                      }}
                      className="sa-btn sa-btn-secondary !text-xs"
                    >
                      Clear filters
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <ul className="divide-y divide-[var(--sa-border)]">
                {tickets.map((ticket) => {
                  const isSelected = ticket.id === selectedTicketId;
                  return (
                    <li key={ticket.id}>
                      <button
                        type="button"
                        onClick={() => onSelectTicket(ticket.id)}
                        aria-current={isSelected ? 'true' : undefined}
                        className={`w-full border-l-2 px-4 py-3.5 text-left transition-colors ${
                          isSelected
                            ? 'border-l-[var(--sa-primary)] bg-[var(--sa-surface-2)]'
                            : 'border-l-transparent hover:bg-[var(--sa-surface-3)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="sa-mono text-[11px] font-semibold text-[var(--sa-text-secondary)]">
                            {formatTicketCode(ticket.ticket_code)}
                          </span>
                          <span className={statusPillClass(ticket.status)}>
                            {statusLabel(ticket.status)}
                          </span>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span className="sa-pill sa-pill-neutral !px-2 !py-0 !text-[10px]">
                            {formatLabel(ticket.category)}
                          </span>
                          <span className="sa-pill sa-pill-info !px-2 !py-0 !text-[10px]">
                            {formatLabel(ticket.module)}
                          </span>
                        </div>

                        <p className="mt-1.5 line-clamp-2 text-[13px] font-semibold leading-snug text-[var(--sa-text)]">
                          {ticket.subject || 'Untitled support ticket'}
                        </p>

                        <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[var(--sa-text-muted)]">
                          <span className="truncate">
                            {ticket.reporter_name || 'Guest reporter'}
                          </span>
                          <span
                            className="shrink-0"
                            title={formatDateTime(ticket.created_at)}
                          >
                            {formatRelativeTime(ticket.created_at)}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {listLoading && tickets.length > 0 ? (
            <div className="flex items-center justify-center gap-2 border-t border-[var(--sa-border)] px-4 py-2 text-[11px] text-[var(--sa-text-muted)]">
              <Spinner className="h-3 w-3" />
              Refreshing inbox…
            </div>
          ) : null}
        </aside>

        {/* Detail pane */}
        <section
          aria-label="Ticket details"
          className={`${
            selectedTicketId ? 'flex' : 'hidden lg:flex'
          } min-h-0 min-w-0 flex-1 flex-col bg-[var(--sa-bg)]`}
        >
          {!selectedTicketId ? (
            <div className="flex flex-1 items-center justify-center">
              <EmptyState
                icon={Inbox}
                title="Select a ticket to inspect"
                description="Choose a report from the inbox to read the full description, diagnostics, and send a reply."
              />
            </div>
          ) : detailLoading ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2.5 text-[var(--sa-text-muted)]">
              <Spinner className="h-6 w-6" />
              <p className="text-xs font-medium">Loading ticket details…</p>
            </div>
          ) : detailError ? (
            <div className="flex flex-1 flex-col gap-3 p-4 sm:p-6">
              <button
                type="button"
                onClick={() => onSelectTicket(null)}
                className="sa-btn sa-btn-ghost w-fit !px-2 !py-1 !text-xs lg:hidden"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to inbox
              </button>
              <ErrorBanner
                message={detailError}
                onRetry={() => setDetailReloadKey((key) => key + 1)}
              />
            </div>
          ) : selectedTicket ? (
            <div className="sa-scroll min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto w-full max-w-4xl space-y-5 p-4 sm:p-5 lg:p-6">
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectTicket(null)}
                    className="sa-btn sa-btn-ghost mb-3 !px-2 !py-1 !text-xs lg:hidden"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to inbox
                  </button>

                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="sa-mono text-base font-bold tracking-tight text-[var(--sa-text)] sm:text-lg">
                          {formatTicketCode(selectedTicket.ticket_code)}
                        </h2>
                        <span className={statusPillClass(selectedTicket.status)}>
                          {statusLabel(selectedTicket.status)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="sa-pill sa-pill-neutral">
                          {formatLabel(selectedTicket.category)}
                        </span>
                        <span className="sa-pill sa-pill-info">
                          {formatLabel(selectedTicket.module)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--sa-text-muted)]">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          Submitted {formatDateTime(selectedTicket.created_at)}
                        </span>
                      </div>
                    </div>

                    <div className="w-full">
                      <label
                        htmlFor="ticket-status-select"
                        className="sa-label sm:sr-only"
                      >
                        Ticket status
                      </label>
                      <select
                        id="ticket-status-select"
                        value={draftStatus}
                        onChange={(event) =>
                          setDraftStatus(event.target.value as TicketStatus)
                        }
                        disabled={savingAction !== null}
                        className="sa-input !py-2 w-full"
                      >
                        <option value="open">Open</option>
                        <option value="in_review">In Review</option>
                        <option value="resolved">Resolved</option>
                      </select>
                    </div>
                  </div>

                  <h3 className="mt-4 text-lg font-bold leading-snug tracking-tight text-[var(--sa-text)] sm:text-xl">
                    {selectedTicket.subject || 'Untitled support ticket'}
                  </h3>
                  {selectedTicket.updated_at ? (
                    <p
                      className="mt-1 text-[11px] text-[var(--sa-text-muted)]"
                      title={formatDateTime(selectedTicket.updated_at)}
                    >
                      Last updated {formatRelativeTime(selectedTicket.updated_at)}
                      {selectedTicket.resolved_at
                        ? ` · Resolved ${formatDateTime(selectedTicket.resolved_at)}`
                        : ''}
                    </p>
                  ) : null}
                </div>

                {/* Reporter info */}
                <div className="sa-card-subtle p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                    Reporter
                  </p>
                  {hasReporterInfo ? (
                    <div className="mt-2 flex flex-wrap items-start gap-x-5 gap-y-2">
                      <div className="flex min-w-0 items-start gap-2">
                        <User
                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sa-text-muted)]"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--sa-text)]">
                            {selectedTicket.reporter_name || 'Unnamed user'}
                          </p>
                          {selectedTicket.user_id ? (
                            <p className="sa-mono mt-0.5 truncate text-[10px] text-[var(--sa-text-muted)]">
                              ID: {selectedTicket.user_id}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex min-w-0 items-start gap-2">
                        <Mail
                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sa-text-muted)]"
                          aria-hidden="true"
                        />
                        <p className="break-all text-xs text-[var(--sa-text-secondary)]">
                          {selectedTicket.reporter_email || 'No email provided'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1.5 text-xs font-medium text-[var(--sa-text-secondary)]">
                      Anonymous guest
                    </p>
                  )}
                </div>

                {/* Linked item */}
                <div className="sa-card-subtle flex items-start gap-3 p-3.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sa-border)] bg-[var(--sa-surface)] text-[var(--sa-text-muted)]">
                    <Link2 className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                      Linked item
                    </p>
                    {hasLinkedItem ? (
                      <>
                        <p className="mt-1 break-words text-xs font-semibold text-[var(--sa-text)]">
                          {selectedTicket.entity_label ||
                            formatLabel(selectedTicket.entity_type) ||
                            'Linked record'}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {selectedTicket.entity_type ? (
                            <span className="sa-pill sa-pill-violet">
                              {formatLabel(selectedTicket.entity_type)}
                            </span>
                          ) : null}
                          {selectedTicket.entity_id ? (
                            <span className="sa-mono break-all text-[10px] text-[var(--sa-text-muted)]">
                              {selectedTicket.entity_id}
                            </span>
                          ) : null}
                        </div>
                      </>
                    ) : (
                      <p className="mt-1 text-xs text-[var(--sa-text-muted)]">
                        No linked item attached to this ticket.
                      </p>
                    )}
                  </div>
                </div>

                {/* Description */}
                <div>
                  <h4 className="mb-2 text-xs font-semibold text-[var(--sa-text-secondary)]">
                    Description
                  </h4>
                  <div className="sa-card p-4">
                    <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[var(--sa-text)]">
                      {selectedTicket.description ||
                        'No description was provided with this ticket.'}
                    </p>
                  </div>
                </div>

                {/* Auto-attached diagnostics */}
                <div className="sa-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setDiagnosticsOpen((open) => !open)}
                    aria-expanded={diagnosticsOpen}
                    aria-controls="ticket-diagnostics-panel"
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--sa-surface-3)]"
                  >
                    <span className="flex items-center gap-2 text-xs font-semibold text-[var(--sa-text)]">
                      Auto-Attached Diagnostics
                      <span className="sa-pill sa-pill-neutral !px-2 !py-0 !text-[10px]">
                        {diagnosticsEntries.length + (selectedTicket.source_route ? 1 : 0)} field
                        {diagnosticsEntries.length + (selectedTicket.source_route ? 1 : 0) === 1
                          ? ''
                          : 's'}
                      </span>
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[var(--sa-text-muted)] transition-transform duration-150 ${
                        diagnosticsOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {diagnosticsOpen ? (
                    <div
                      id="ticket-diagnostics-panel"
                      className="space-y-3 border-t border-[var(--sa-border)] px-4 py-3.5"
                    >
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                          Source route
                        </p>
                        <p className="sa-mono mt-1 break-all text-[11px] text-[var(--sa-text-secondary)]">
                          {selectedTicket.source_route || 'Not captured'}
                        </p>
                      </div>

                      {diagnosticsEntries.length === 0 ? (
                        <p className="text-xs text-[var(--sa-text-muted)]">
                          No additional diagnostics were attached.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          {diagnosticsEntries.map(([key, value]) => (
                            <div key={key} className="min-w-0">
                              <p className="sa-mono mb-1 break-all text-[10px] font-semibold text-[var(--sa-text-muted)]">
                                {key}
                              </p>
                              <pre className="sa-diag-pre">
                                {formatUnknownValue(value)}
                              </pre>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>

                {/* Reply & actions */}
                <div className="sa-card p-4 sm:p-5">
                  <label
                    htmlFor="admin-reply-textarea"
                    className="text-xs font-semibold text-[var(--sa-text)]"
                  >
                    DevPulse Team Reply
                  </label>
                  <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                    This reply is saved to the ticket record and shown to the reporter.
                  </p>
                  <textarea
                    id="admin-reply-textarea"
                    value={draftReply}
                    onChange={(event) => setDraftReply(event.target.value)}
                    disabled={savingAction !== null}
                    rows={3}
                    placeholder="Write a clear, helpful reply for the reporter…"
                    className="sa-input sa-textarea mt-2.5 min-h-[84px] w-full resize-y"
                  />

                  {formError ? (
                    <div
                      role="alert"
                      className="mt-3 flex items-start gap-2 rounded-lg border border-[var(--sa-danger-border)] bg-[var(--sa-danger-bg)] px-3 py-2 text-xs text-[var(--sa-danger-text)]"
                    >
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{formError}</span>
                    </div>
                  ) : null}

                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSave('save')}
                      disabled={savingAction !== null}
                      className="sa-btn sa-btn-secondary"
                    >
                      {savingAction === 'save' ? (
                        <Spinner className="h-3.5 w-3.5" />
                      ) : (
                        <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {savingAction === 'save' ? 'Saving…' : 'Save Update'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSave('resolve')}
                      disabled={savingAction !== null}
                      className="sa-btn sa-btn-primary"
                    >
                      {savingAction === 'resolve' ? (
                        <Spinner className="h-3.5 w-3.5" />
                      ) : (
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {savingAction === 'resolve'
                        ? 'Sending…'
                        : 'Send Reply & Mark Resolved'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </section>
      </div>

      <ToastView toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
