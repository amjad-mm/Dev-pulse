import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import {
  Activity,
  AlertCircle,
  Archive,
  Briefcase,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  Mail,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  createVerifiedJob,
  deleteJobById,
  fetchAdminJobs,
  fetchOverviewStats,
  toggleJobArchive,
} from '../lib/super-admin-service';
import {
  formatDateTime,
  formatLabel,
  formatRelativeTime,
  getErrorMessage,
  normalizeHttpUrl,
} from '../lib/format';
import type { AdminJobRow, OverviewStats } from '../types';
import {
  EmptyState,
  ErrorBanner,
  Modal,
  Spinner,
  ToastView,
  useDebouncedValue,
  useToast,
} from './ui';

type JobFilter = 'active' | 'archived' | 'all';
type WorkModeValue = 'onsite' | 'hybrid' | 'remote';
type ExperienceLevelValue = 'fresher_intern' | '1_3_yrs' | '3_plus_yrs';

interface JobFormState {
  title: string;
  company_name: string;
  city: string;
  state: string;
  work_mode: WorkModeValue;
  experience_level: ExperienceLevelValue;
  salary_range: string;
  hr_email: string;
  hr_phone: string;
  apply_url: string;
  description: string;
}

type JobFormErrors = Partial<
  Record<keyof JobFormState | 'contact', string>
>;

const PAGE_SIZE = 25;

const EMPTY_JOB_FORM: JobFormState = {
  title: '',
  company_name: '',
  city: '',
  state: '',
  work_mode: 'onsite',
  experience_level: '1_3_yrs',
  salary_range: '',
  hr_email: '',
  hr_phone: '',
  apply_url: '',
  description: '',
};

const JOB_FILTERS: Array<{ value: JobFilter; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
  { value: 'all', label: 'All' },
];

interface JobsScraperTabProps {
  refreshToken: number;
  onOverviewChanged: () => void;
  onModalOpenChange: (open: boolean) => void;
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

/**
 * Normalizes job location display so a district that is repeated as both city
 * and state (e.g. Malappuram / Malappuram) renders exactly once.
 */
function formatJobLocation(
  city: string | null,
  state: string | null,
): { primary: string; secondary: string | null; full: string } {
  const cleanCity = (city ?? '').trim();
  const cleanState = (state ?? '').trim();

  if (!cleanCity && !cleanState) {
    return { primary: '—', secondary: null, full: 'Location not recorded' };
  }
  if (!cleanCity) {
    return { primary: cleanState, secondary: null, full: cleanState };
  }
  if (!cleanState) {
    return { primary: cleanCity, secondary: null, full: cleanCity };
  }
  if (cleanCity.toLowerCase() === cleanState.toLowerCase()) {
    return { primary: cleanCity, secondary: null, full: cleanCity };
  }
  return {
    primary: cleanCity,
    secondary: cleanState,
    full: `${cleanCity}, ${cleanState}`,
  };
}

function validateJobForm(form: JobFormState): JobFormErrors {
  const errors: JobFormErrors = {};

  if (!form.title.trim()) errors.title = 'Role title is required.';
  if (!form.company_name.trim()) errors.company_name = 'Company name is required.';
  if (!form.city.trim()) errors.city = 'City is required.';
  if (!form.state.trim()) errors.state = 'State is required.';

  const email = form.hr_email.trim();
  const phone = form.hr_phone.trim();
  const applyUrl = form.apply_url.trim();

  if (!email && !phone && !applyUrl) {
    errors.contact =
      'Add at least one verified contact channel: HR email, HR phone, or official apply URL.';
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.hr_email = 'Enter a valid HR email address.';
  }
  if (phone) {
    const compact = phone.replace(/[\s().-]/g, '');
    if (!/^\+?[0-9]{7,15}$/.test(compact)) {
      errors.hr_phone =
        'Enter 7 to 15 digits, with an optional leading + country code.';
    }
  }
  if (applyUrl && !normalizeHttpUrl(applyUrl)) {
    errors.apply_url = 'Enter a valid http:// or https:// URL.';
  }

  return errors;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="mt-1 flex items-start gap-1 text-[11px] leading-snug text-[var(--sa-danger-text)]">
      <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

function ContactBadges({ job }: { job: AdminJobRow }) {
  const safeApplyUrl = normalizeHttpUrl(job.apply_url);
  const hasAny = Boolean(job.hr_email || job.hr_phone || job.apply_url);

  if (!hasAny) {
    return (
      <span className="text-[11px] text-[var(--sa-text-muted)]">
        No contact channel
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {job.hr_email ? (
        <a
          href={`mailto:${job.hr_email}`}
          title={job.hr_email}
          className="sa-pill sa-pill-info !px-2 !py-0.5 transition-opacity hover:opacity-80"
        >
          <Mail className="h-3 w-3" aria-hidden="true" />
          Direct HR
        </a>
      ) : null}
      {job.hr_phone ? (
        <a
          href={`tel:${job.hr_phone.replace(/[^\d+]/g, '')}`}
          title={job.hr_phone}
          className="sa-pill sa-pill-success !px-2 !py-0.5 transition-opacity hover:opacity-80"
        >
          <Phone className="h-3 w-3" aria-hidden="true" />
          HR Phone
        </a>
      ) : null}
      {safeApplyUrl ? (
        <a
          href={safeApplyUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={job.apply_url ?? safeApplyUrl}
          className="sa-pill sa-pill-violet !px-2 !py-0.5 transition-opacity hover:opacity-80"
        >
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
          Official Site
        </a>
      ) : job.apply_url ? (
        <span
          title={job.apply_url}
          className="sa-pill sa-pill-violet !px-2 !py-0.5"
        >
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
          Official Site
        </span>
      ) : null}
    </div>
  );
}

export function JobsScraperTab({
  refreshToken,
  onOverviewChanged,
  onModalOpenChange,
}: JobsScraperTabProps) {
  const [filter, setFilter] = useState<JobFilter>('active');
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput, 350);
  const [page, setPage] = useState(0);

  const [jobs, setJobs] = useState<AdminJobRow[]>([]);
  const [totalJobs, setTotalJobs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [jobForm, setJobForm] = useState<JobFormState>(EMPTY_JOB_FORM);
  const [formErrors, setFormErrors] = useState<JobFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [inspectJob, setInspectJob] = useState<AdminJobRow | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<AdminJobRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const { toast, showToast, dismissToast } = useToast();

  const hasOpenModal =
    addModalOpen || inspectJob !== null || deleteTarget !== null;

  useEffect(() => {
    onModalOpenChange(hasOpenModal);
    return () => {
      if (hasOpenModal) onModalOpenChange(false);
    };
  }, [hasOpenModal, onModalOpenChange]);

  // Load current page of jobs.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setListError(null);

    const load = async () => {
      try {
        const result = await fetchAdminJobs({
          filter,
          search: debouncedSearch.trim() || undefined,
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
        });
        if (cancelled) return;

        const maxPage = Math.max(
          0,
          Math.ceil(result.total / PAGE_SIZE) - 1,
        );
        if (page > maxPage) {
          setPage(maxPage);
          return;
        }

        setJobs(result.jobs);
        setTotalJobs(result.total);
      } catch (error) {
        if (cancelled) return;
        setListError(getErrorMessage(error, 'Unable to load jobs.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [filter, debouncedSearch, page, refreshToken, reloadKey]);

  // Load live overview totals + latest scrape_runs row (through admin RPC).
  useEffect(() => {
    let cancelled = false;
    setStatsLoading(true);
    setStatsError(null);

    const load = async () => {
      try {
        const result = await fetchOverviewStats();
        if (cancelled) return;
        setStats(result);
      } catch (error) {
        if (cancelled) return;
        setStatsError(
          getErrorMessage(error, 'Unable to load live scraper status.'),
        );
      } finally {
        if (!cancelled) setStatsLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [refreshToken, reloadKey]);

  const triggerRefresh = useCallback(() => {
    setReloadKey((key) => key + 1);
    onOverviewChanged();
  }, [onOverviewChanged]);

  const openAddModal = () => {
    setJobForm(EMPTY_JOB_FORM);
    setFormErrors({});
    setSubmitError(null);
    setAddModalOpen(true);
  };

  const closeAddModal = () => {
    if (submitting) return;
    setAddModalOpen(false);
    setFormErrors({});
    setSubmitError(null);
  };

  const updateField = <K extends keyof JobFormState>(
    field: K,
    value: JobFormState[K],
  ) => {
    setJobForm((prev) => ({ ...prev, [field]: value }));
    setFormErrors((prev) => {
      const next: JobFormErrors = { ...prev };
      delete next[field as keyof JobFormErrors];
      if (
        field === 'hr_email' ||
        field === 'hr_phone' ||
        field === 'apply_url'
      ) {
        delete next.contact;
      }
      return next;
    });
    setSubmitError(null);
  };

  const handleSubmitJob = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const errors = validateJobForm(jobForm);
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      const created = await createVerifiedJob({
        title: jobForm.title.trim(),
        company_name: jobForm.company_name.trim(),
        city: jobForm.city.trim(),
        state: jobForm.state.trim(),
        work_mode: jobForm.work_mode,
        experience_level: jobForm.experience_level,
        salary_range: jobForm.salary_range.trim() || undefined,
        hr_email: jobForm.hr_email.trim() || undefined,
        hr_phone: jobForm.hr_phone.trim() || undefined,
        apply_url: jobForm.apply_url.trim() || undefined,
        description: jobForm.description,
      });

      showToast(`Verified job added: ${created.title} at ${created.company_name}.`);
      setAddModalOpen(false);
      setJobForm(EMPTY_JOB_FORM);
      setFormErrors({});
      setFilter('active');
      setSearchInput('');
      setPage(0);
      triggerRefresh();
    } catch (error) {
      setSubmitError(
        getErrorMessage(error, 'Unable to create the verified job.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleArchive = async (job: AdminJobRow) => {
    if (actionBusyId) return;
    const nextActive = !job.is_active;
    setActionBusyId(job.id);
    try {
      await toggleJobArchive(job.id, nextActive);
      showToast(
        nextActive
          ? `"${job.title}" restored to active jobs.`
          : `"${job.title}" archived.`,
      );
      triggerRefresh();
    } catch (error) {
      showToast(
        getErrorMessage(error, 'Unable to update the job status.'),
        'error',
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const openDeleteModal = (job: AdminJobRow) => {
    setDeleteError(null);
    setDeleteTarget(job);
  };

  const closeDeleteModal = () => {
    if (deleteBusy) return;
    setDeleteTarget(null);
    setDeleteError(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleteBusy) return;
    const target = deleteTarget;
    setDeleteBusy(true);
    setDeleteError(null);

    try {
      await deleteJobById(target.id);
      showToast(`"${target.title}" permanently deleted.`);
      setDeleteTarget(null);
      if (jobs.length === 1 && page > 0) {
        setPage((current) => Math.max(0, current - 1));
      }
      triggerRefresh();
    } catch (error) {
      const message = getErrorMessage(error, 'Unable to delete the job.');
      setDeleteError(message);
      showToast(message, 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalJobs / PAGE_SIZE));
  const canGoPrev = page > 0 && !loading;
  const canGoNext = page < totalPages - 1 && !loading;

  const scrape = stats?.last_scrape ?? null;
  const scrapeStatus = readRecordString(scrape, 'status');
  const lastScrapeAt =
    readRecordString(scrape, 'started_at') ??
    readRecordString(scrape, 'finished_at') ??
    readRecordString(scrape, 'created_at');

  const inspectSafeUrl = useMemo(
    () => normalizeHttpUrl(inspectJob?.apply_url),
    [inspectJob],
  );

  return (
    <div className="sa-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-[1440px] space-y-4 p-4 sm:p-5 lg:p-6">
        {statsError ? (
          <ErrorBanner
            message={statsError}
            onRetry={() => setReloadKey((key) => key + 1)}
          />
        ) : null}

        {/* Live status strip */}
        <section
          aria-label="Live scraper status"
          className="sa-card grid grid-cols-1 overflow-hidden sm:grid-cols-3"
        >
          <div className="flex items-center gap-3 border-b border-[var(--sa-border)] p-4 sm:border-b-0 sm:border-r">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-success-text)]">
              <Briefcase className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                Active jobs
              </p>
              {statsLoading && !stats ? (
                <div className="mt-1.5 h-6 w-16 animate-pulse rounded bg-[var(--sa-surface-2)]" />
              ) : (
                <p className="mt-0.5 text-xl font-bold text-[var(--sa-text)]">
                  {(stats?.jobs_active ?? 0).toLocaleString('en-IN')}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 border-b border-[var(--sa-border)] p-4 sm:border-b-0 sm:border-r">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
              <Archive className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                Archived jobs
              </p>
              {statsLoading && !stats ? (
                <div className="mt-1.5 h-6 w-16 animate-pulse rounded bg-[var(--sa-surface-2)]" />
              ) : (
                <p className="mt-0.5 text-xl font-bold text-[var(--sa-text)]">
                  {(stats?.jobs_archived ?? 0).toLocaleString('en-IN')}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 p-4">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--sa-border)] bg-[var(--sa-surface-2)] text-[var(--sa-text-secondary)]">
              <Activity className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                  Latest scrape
                </p>
                {scrapeStatus ? (
                  <span
                    className={`${scrapeStatusClass(scrapeStatus)} !px-2 !py-0 !text-[10px]`}
                  >
                    {formatLabel(scrapeStatus)}
                  </span>
                ) : null}
              </div>
              {statsLoading && !stats ? (
                <div className="mt-1.5 h-5 w-40 animate-pulse rounded bg-[var(--sa-surface-2)]" />
              ) : (
                <>
                  <p
                    className="mt-0.5 truncate text-[13px] font-semibold text-[var(--sa-text)]"
                    title={lastScrapeAt ? formatDateTime(lastScrapeAt) : undefined}
                  >
                    {lastScrapeAt
                      ? formatDateTime(lastScrapeAt)
                      : 'No scrape runs recorded'}
                  </p>
                  <p className="mt-0.5 text-[10px] text-[var(--sa-text-muted)]">
                    {lastScrapeAt
                      ? `${formatRelativeTime(lastScrapeAt)} · scrape_runs`
                      : 'scrape_runs has no runs yet'}
                  </p>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Toolbar */}
        <section
          aria-label="Job filters and actions"
          className="sa-card flex flex-wrap items-center gap-2.5 p-3.5"
        >
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sa-text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value);
                setPage(0);
              }}
              placeholder="Search role, company, city, or contact…"
              aria-label="Search jobs"
              className="sa-input !py-2 !pl-9"
            />
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter jobs by status"
          >
            {JOB_FILTERS.map((item) => (
              <button
                key={item.value}
                type="button"
                data-active={filter === item.value}
                aria-pressed={filter === item.value}
                onClick={() => {
                  setFilter(item.value);
                  setPage(0);
                }}
                className="sa-filter-pill"
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="sa-btn sa-btn-primary"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Verified Job
          </button>

          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(0, current - 1))}
              disabled={!canGoPrev}
              className="sa-btn sa-btn-secondary !px-2.5 !py-1.5 !text-xs"
              aria-label="Previous page"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Prev
            </button>
            <span className="min-w-[92px] text-center text-[11px] font-medium text-[var(--sa-text-muted)]">
              Page {page + 1} of {totalPages}
              <span className="hidden sm:inline"> · {totalJobs} total</span>
            </span>
            <button
              type="button"
              onClick={() =>
                setPage((current) => Math.min(totalPages - 1, current + 1))
              }
              disabled={!canGoNext}
              className="sa-btn sa-btn-secondary !px-2.5 !py-1.5 !text-xs"
              aria-label="Next page"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Jobs table */}
        <section aria-label="Jobs table" className="sa-card overflow-hidden">
          {listError ? (
            <div className="p-4">
              <ErrorBanner
                message={listError}
                onRetry={() => setReloadKey((key) => key + 1)}
              />
            </div>
          ) : loading && jobs.length === 0 ? (
            <div className="overflow-x-auto">
              <div className="min-w-[940px]">
                <div className="sa-table-head flex gap-4 border-b border-[var(--sa-border)] px-4 py-3">
                  {['Role & Company', 'City / State', 'Contact Channels', 'Status', 'Actions'].map(
                    (label) => (
                      <div
                        key={label}
                        className="flex-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]"
                      >
                        {label}
                      </div>
                    ),
                  )}
                </div>
                {[0, 1, 2, 3, 4, 5].map((row) => (
                  <div
                    key={row}
                    className="flex animate-pulse items-center gap-4 border-b border-[var(--sa-border)] px-4 py-4 last:border-b-0"
                  >
                    <div className="flex-1">
                      <div className="h-3.5 w-3/4 rounded bg-[var(--sa-surface-2)]" />
                      <div className="mt-2 h-3 w-1/2 rounded bg-[var(--sa-surface-2)]" />
                    </div>
                    <div className="h-3 flex-1 rounded bg-[var(--sa-surface-2)]" />
                    <div className="flex flex-1 gap-1.5">
                      <div className="h-5 w-16 rounded-full bg-[var(--sa-surface-2)]" />
                      <div className="h-5 w-16 rounded-full bg-[var(--sa-surface-2)]" />
                    </div>
                    <div className="h-5 w-14 flex-1 rounded-full bg-[var(--sa-surface-2)]" />
                    <div className="h-7 w-36 rounded-lg bg-[var(--sa-surface-2)]" />
                  </div>
                ))}
              </div>
            </div>
          ) : jobs.length === 0 ? (
            <EmptyState
              icon={Briefcase}
              title={
                debouncedSearch.trim()
                  ? 'No jobs match your search'
                  : filter === 'archived'
                    ? 'No archived jobs'
                    : filter === 'active'
                      ? 'No active jobs'
                      : 'No jobs found'
              }
              description={
                debouncedSearch.trim()
                  ? 'Try a broader search term or switch the status filter.'
                  : 'Verified jobs added or scraped into Supabase will appear here immediately.'
              }
              action={
                debouncedSearch.trim() || filter !== 'all' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setFilter('all');
                      setPage(0);
                    }}
                    className="sa-btn sa-btn-secondary !text-xs"
                  >
                    Clear filters
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="sa-btn sa-btn-primary !text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Verified Job
                  </button>
                )
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left">
                <thead className="sa-table-head border-b border-[var(--sa-border)]">
                  <tr className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                    <th scope="col" className="px-4 py-3">
                      Role &amp; Company
                    </th>
                    <th scope="col" className="px-4 py-3">
                      City / State
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Contact Channels
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sa-border)]">
                  {jobs.map((job) => {
                    const isBusy = actionBusyId === job.id;
                    const location = formatJobLocation(job.city, job.state);
                    return (
                      <tr key={job.id} className="sa-table-row align-top">
                        <td className="max-w-[320px] px-4 py-3.5">
                          <p className="text-[13px] font-semibold leading-snug text-[var(--sa-text)]">
                            {job.title}
                          </p>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--sa-text-secondary)]">
                            <Building2
                              className="h-3.5 w-3.5 shrink-0 text-[var(--sa-text-muted)]"
                              aria-hidden="true"
                            />
                            <span className="truncate">{job.company_name}</span>
                          </p>
                          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-[var(--sa-text-muted)]">
                            <span className="sa-pill sa-pill-neutral !px-1.5 !py-0 !text-[10px]">
                              {job.source ? formatLabel(job.source) : 'Unknown source'}
                            </span>
                            <span
                              title={formatDateTime(job.created_at)}
                              className="inline-flex items-center gap-1"
                            >
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              {formatRelativeTime(job.created_at)}
                            </span>
                          </p>
                        </td>

                        <td className="px-4 py-3.5">
                          <p className="flex items-start gap-1.5 text-xs text-[var(--sa-text)]">
                            <MapPin
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--sa-text-muted)]"
                              aria-hidden="true"
                            />
                            <span>
                              <span className="block font-medium">
                                {location.primary}
                              </span>
                              {location.secondary ? (
                                <span className="mt-0.5 block text-[11px] text-[var(--sa-text-muted)]">
                                  {location.secondary}
                                </span>
                              ) : null}
                            </span>
                          </p>
                        </td>

                        <td className="px-4 py-3.5">
                          <ContactBadges job={job} />
                        </td>

                        <td className="px-4 py-3.5">
                          <span
                            className={
                              job.is_active
                                ? 'sa-pill sa-pill-success'
                                : 'sa-pill sa-pill-neutral'
                            }
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                job.is_active
                                  ? 'bg-[var(--sa-success-text)]'
                                  : 'bg-[var(--sa-text-muted)]'
                              }`}
                              aria-hidden="true"
                            />
                            {job.is_active ? 'Active' : 'Archived'}
                          </span>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInspectJob(job)}
                              className="sa-btn sa-btn-secondary !px-2.5 !py-1.5 !text-[11px]"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              Inspect
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleArchive(job)}
                              disabled={actionBusyId !== null}
                              className="sa-btn sa-btn-secondary !px-2.5 !py-1.5 !text-[11px]"
                            >
                              {isBusy ? (
                                <Spinner className="h-3.5 w-3.5" />
                              ) : job.is_active ? (
                                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <RotateCcw
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              )}
                              {job.is_active ? 'Archive' : 'Restore'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openDeleteModal(job)}
                              disabled={actionBusyId !== null}
                              className="sa-btn sa-btn-danger-soft !px-2.5 !py-1.5 !text-[11px]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Delete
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

          {loading && jobs.length > 0 ? (
            <div className="flex items-center justify-center gap-2 border-t border-[var(--sa-border)] px-4 py-2.5 text-[11px] text-[var(--sa-text-muted)]">
              <Spinner className="h-3 w-3" />
              Refreshing jobs…
            </div>
          ) : null}
        </section>
      </div>

      {/* Add Verified Job modal */}
      {addModalOpen ? (
        <Modal
          title="Add Verified Job"
          description="Create a real, verified role in Supabase. At least one verified contact channel is required."
          icon={Plus}
          onClose={closeAddModal}
          closeDisabled={submitting}
          maxWidthClass="max-w-2xl"
          footer={
            <>
              <button
                type="button"
                onClick={closeAddModal}
                disabled={submitting}
                className="sa-btn sa-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="add-verified-job-form"
                disabled={submitting}
                className="sa-btn sa-btn-primary"
              >
                {submitting ? (
                  <Spinner className="h-3.5 w-3.5" />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {submitting ? 'Adding Job…' : 'Add Verified Job'}
              </button>
            </>
          }
        >
          <form
            id="add-verified-job-form"
            onSubmit={(event) => void handleSubmitJob(event)}
            noValidate
            className="space-y-4"
          >
            {submitError ? <ErrorBanner message={submitError} /> : null}

            <div>
              <label htmlFor="job-title" className="sa-label">
                Role Title <span className="text-[var(--sa-danger-text)]">*</span>
              </label>
              <input
                id="job-title"
                name="title"
                type="text"
                value={jobForm.title}
                onChange={(event) => updateField('title', event.target.value)}
                disabled={submitting}
                placeholder="e.g. Frontend Engineer (React)"
                aria-invalid={Boolean(formErrors.title)}
                className={`sa-input ${formErrors.title ? 'sa-input-error' : ''}`}
              />
              <FieldError message={formErrors.title} />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="job-company" className="sa-label">
                  Company Name <span className="text-[var(--sa-danger-text)]">*</span>
                </label>
                <input
                  id="job-company"
                  name="company_name"
                  type="text"
                  value={jobForm.company_name}
                  onChange={(event) =>
                    updateField('company_name', event.target.value)
                  }
                  disabled={submitting}
                  placeholder="e.g. Acme Technologies"
                  aria-invalid={Boolean(formErrors.company_name)}
                  className={`sa-input ${formErrors.company_name ? 'sa-input-error' : ''}`}
                />
                <FieldError message={formErrors.company_name} />
              </div>

              <div>
                <label htmlFor="job-work-mode" className="sa-label">
                  Work Mode <span className="text-[var(--sa-danger-text)]">*</span>
                </label>
                <select
                  id="job-work-mode"
                  name="work_mode"
                  value={jobForm.work_mode}
                  onChange={(event) =>
                    updateField(
                      'work_mode',
                      event.target.value as WorkModeValue,
                    )
                  }
                  disabled={submitting}
                  className="sa-input"
                >
                  <option value="onsite">On-site</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="remote">Remote</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="job-city" className="sa-label">
                  City <span className="text-[var(--sa-danger-text)]">*</span>
                </label>
                <input
                  id="job-city"
                  name="city"
                  type="text"
                  value={jobForm.city}
                  onChange={(event) => updateField('city', event.target.value)}
                  disabled={submitting}
                  placeholder="e.g. Kochi"
                  aria-invalid={Boolean(formErrors.city)}
                  className={`sa-input ${formErrors.city ? 'sa-input-error' : ''}`}
                />
                <FieldError message={formErrors.city} />
              </div>

              <div>
                <label htmlFor="job-state" className="sa-label">
                  State <span className="text-[var(--sa-danger-text)]">*</span>
                </label>
                <input
                  id="job-state"
                  name="state"
                  type="text"
                  value={jobForm.state}
                  onChange={(event) => updateField('state', event.target.value)}
                  disabled={submitting}
                  placeholder="e.g. Kerala"
                  aria-invalid={Boolean(formErrors.state)}
                  className={`sa-input ${formErrors.state ? 'sa-input-error' : ''}`}
                />
                <FieldError message={formErrors.state} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="job-experience" className="sa-label">
                  Experience Level
                </label>
                <select
                  id="job-experience"
                  name="experience_level"
                  value={jobForm.experience_level}
                  onChange={(event) =>
                    updateField(
                      'experience_level',
                      event.target.value as ExperienceLevelValue,
                    )
                  }
                  disabled={submitting}
                  className="sa-input"
                >
                  <option value="fresher_intern">Fresher / Intern</option>
                  <option value="1_3_yrs">1–3 years</option>
                  <option value="3_plus_yrs">3+ years</option>
                </select>
              </div>

              <div>
                <label htmlFor="job-salary" className="sa-label">
                  Salary Range
                </label>
                <input
                  id="job-salary"
                  name="salary_range"
                  type="text"
                  value={jobForm.salary_range}
                  onChange={(event) =>
                    updateField('salary_range', event.target.value)
                  }
                  disabled={submitting}
                  placeholder="e.g. ₹6–10 LPA"
                  className="sa-input"
                />
              </div>
            </div>

            <div className="sa-card-subtle space-y-3.5 p-3.5">
              <div>
                <p className="text-xs font-semibold text-[var(--sa-text)]">
                  Verified Contact Channels
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--sa-text-muted)]">
                  Provide at least one of HR email, HR phone, or an official apply URL.
                </p>
              </div>

              {formErrors.contact ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-[var(--sa-danger-border)] bg-[var(--sa-danger-bg)] px-3 py-2 text-[11px] text-[var(--sa-danger-text)]"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{formErrors.contact}</span>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="job-hr-email" className="sa-label">
                    HR Email
                  </label>
                  <input
                    id="job-hr-email"
                    name="hr_email"
                    type="email"
                    value={jobForm.hr_email}
                    onChange={(event) =>
                      updateField('hr_email', event.target.value)
                    }
                    disabled={submitting}
                    placeholder="careers@company.com"
                    aria-invalid={Boolean(formErrors.hr_email)}
                    className={`sa-input ${formErrors.hr_email ? 'sa-input-error' : ''}`}
                  />
                  <FieldError message={formErrors.hr_email} />
                </div>

                <div>
                  <label htmlFor="job-hr-phone" className="sa-label">
                    HR Phone
                  </label>
                  <input
                    id="job-hr-phone"
                    name="hr_phone"
                    type="tel"
                    value={jobForm.hr_phone}
                    onChange={(event) =>
                      updateField('hr_phone', event.target.value)
                    }
                    disabled={submitting}
                    placeholder="+91 98765 43210"
                    aria-invalid={Boolean(formErrors.hr_phone)}
                    className={`sa-input ${formErrors.hr_phone ? 'sa-input-error' : ''}`}
                  />
                  <FieldError message={formErrors.hr_phone} />
                </div>
              </div>

              <div>
                <label htmlFor="job-apply-url" className="sa-label">
                  Official Apply URL
                </label>
                <input
                  id="job-apply-url"
                  name="apply_url"
                  type="url"
                  value={jobForm.apply_url}
                  onChange={(event) =>
                    updateField('apply_url', event.target.value)
                  }
                  disabled={submitting}
                  placeholder="https://company.com/careers/role"
                  aria-invalid={Boolean(formErrors.apply_url)}
                  className={`sa-input ${formErrors.apply_url ? 'sa-input-error' : ''}`}
                />
                <FieldError message={formErrors.apply_url} />
              </div>
            </div>

            <div>
              <label htmlFor="job-description" className="sa-label">
                Role Description / Qualifications
              </label>
              <textarea
                id="job-description"
                name="description"
                value={jobForm.description}
                onChange={(event) =>
                  updateField('description', event.target.value)
                }
                disabled={submitting}
                rows={3}
                placeholder="Responsibilities, qualifications, or application notes (one per line)…"
                className="sa-input sa-textarea min-h-[84px] w-full resize-y"
              />
            </div>
          </form>
        </Modal>
      ) : null}

      {/* Inspect modal */}
      {inspectJob ? (
        <Modal
          title={inspectJob.title}
          description={`${inspectJob.company_name} · ${
            formatJobLocation(inspectJob.city, inspectJob.state).full
          }`}
          icon={Eye}
          onClose={() => setInspectJob(null)}
          maxWidthClass="max-w-xl"
          footer={
            <button
              type="button"
              onClick={() => setInspectJob(null)}
              className="sa-btn sa-btn-secondary"
            >
              Close
            </button>
          }
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={
                  inspectJob.is_active
                    ? 'sa-pill sa-pill-success'
                    : 'sa-pill sa-pill-neutral'
                }
              >
                {inspectJob.is_active ? 'Active' : 'Archived'}
              </span>
              <ContactBadges job={inspectJob} />
            </div>

            <dl className="sa-card-subtle grid grid-cols-1 gap-x-4 gap-y-3 p-3.5 sm:grid-cols-2">
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                  Salary Range
                </dt>
                <dd className="mt-1 text-xs font-medium text-[var(--sa-text)]">
                  {inspectJob.salary_range || 'Not disclosed'}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                  Source
                </dt>
                <dd className="mt-1 text-xs font-medium text-[var(--sa-text)]">
                  {inspectJob.source ? formatLabel(inspectJob.source) : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                  Created
                </dt>
                <dd className="mt-1 text-xs font-medium text-[var(--sa-text)]">
                  {formatDateTime(inspectJob.created_at)}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                  Last Updated
                </dt>
                <dd className="mt-1 text-xs font-medium text-[var(--sa-text)]">
                  {formatDateTime(inspectJob.updated_at)}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                  Job ID
                </dt>
                <dd className="sa-mono mt-1 break-all text-[11px] text-[var(--sa-text-secondary)]">
                  {inspectJob.id}
                </dd>
              </div>
            </dl>

            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                Contact Details
              </p>
              <div className="sa-card space-y-2 p-3.5 text-xs">
                {inspectJob.hr_email ? (
                  <a
                    href={`mailto:${inspectJob.hr_email}`}
                    className="flex items-center gap-2 break-all text-[var(--sa-text)] hover:text-[var(--sa-primary)]"
                  >
                    <Mail
                      className="h-3.5 w-3.5 shrink-0 text-[var(--sa-text-muted)]"
                      aria-hidden="true"
                    />
                    {inspectJob.hr_email}
                  </a>
                ) : null}
                {inspectJob.hr_phone ? (
                  <a
                    href={`tel:${inspectJob.hr_phone.replace(/[^\d+]/g, '')}`}
                    className="flex items-center gap-2 text-[var(--sa-text)] hover:text-[var(--sa-primary)]"
                  >
                    <Phone
                      className="h-3.5 w-3.5 shrink-0 text-[var(--sa-text-muted)]"
                      aria-hidden="true"
                    />
                    {inspectJob.hr_phone}
                  </a>
                ) : null}
                {inspectSafeUrl ? (
                  <a
                    href={inspectSafeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start gap-2 break-all text-[var(--sa-text)] hover:text-[var(--sa-primary)]"
                  >
                    <ExternalLink
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--sa-text-muted)]"
                      aria-hidden="true"
                    />
                    {inspectJob.apply_url}
                  </a>
                ) : inspectJob.apply_url ? (
                  <p className="flex items-start gap-2 break-all text-[var(--sa-text)]">
                    <ExternalLink
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--sa-text-muted)]"
                      aria-hidden="true"
                    />
                    {inspectJob.apply_url}
                  </p>
                ) : null}
                {!inspectJob.hr_email &&
                !inspectJob.hr_phone &&
                !inspectJob.apply_url ? (
                  <p className="text-[var(--sa-text-muted)]">
                    No contact channels recorded for this job.
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </Modal>
      ) : null}

      {/* Delete confirmation modal */}
      {deleteTarget ? (
        <Modal
          title="Delete job permanently?"
          description="This removes the job from Supabase immediately and cannot be undone."
          icon={Trash2}
          onClose={closeDeleteModal}
          closeDisabled={deleteBusy}
          maxWidthClass="max-w-md"
          footer={
            <>
              <button
                type="button"
                onClick={closeDeleteModal}
                disabled={deleteBusy}
                className="sa-btn sa-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleteBusy}
                className="sa-btn sa-btn-danger"
              >
                {deleteBusy ? (
                  <Spinner className="h-3.5 w-3.5" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {deleteBusy ? 'Deleting…' : 'Delete Job'}
              </button>
            </>
          }
        >
          <div className="space-y-3">
            {deleteError ? <ErrorBanner message={deleteError} /> : null}
            <div className="sa-card-subtle p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--sa-text-muted)]">
                Job to delete
              </p>
              <p className="mt-1 text-sm font-semibold text-[var(--sa-text)]">
                {deleteTarget.title}
              </p>
              <p className="mt-0.5 text-xs text-[var(--sa-text-secondary)]">
                {deleteTarget.company_name}
                {deleteTarget.city ? ` · ${deleteTarget.city}` : ''}
                {deleteTarget.state ? `, ${deleteTarget.state}` : ''}
              </p>
            </div>
            <p className="text-xs leading-relaxed text-[var(--sa-text-muted)]">
              The deletion is recorded in the admin audit log. Pending bookmarks
              or application records linked to this job will be affected by the
              database cascade rules.
            </p>
          </div>
        </Modal>
      ) : null}

      <ToastView toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
