import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Clock,
  Code2,
  Compass,
  Flag,
  Inbox,
  Info,
  LifeBuoy,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Terminal,
  Ticket,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { useUserSettings } from '@/features/settings/context/SettingsContext';
import { usePlatformControls } from '@/features/super-admin/lib/platform-controls-public';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { cn } from '@/utils/cn';
import {
  FAQS,
  FAQ_CATEGORIES,
  getFaqCategoryMeta,
  type FaqAction,
  type FaqCategoryId,
} from '../data/faqs';
import {
  buildReportIssueUrl,
  getSupportCategoryLabel,
  getSupportModuleLabel,
  parseReportParams,
  SUPPORT_CATEGORIES,
  SUPPORT_CATEGORY_LABELS,
  type ReportIssueParams,
  type SupportCategory,
  type SupportModule,
} from '../lib/report-link';
import {
  fetchMySupportTickets,
  normalizeTicketStatus,
  submitSupportTicket,
  SUPPORT_DESCRIPTION_MAX,
  SUPPORT_DESCRIPTION_MIN,
  SUPPORT_SUBJECT_MAX,
  SUPPORT_SUBJECT_MIN,
  SUPPORT_SUBMIT_ERROR_MESSAGE,
  type SupportDiagnostics,
  type SupportTicket,
  type SupportTicketStatus,
} from '../lib/support-service';

type HelpTab = 'help' | 'report' | 'tickets';
type TicketFilter = 'all' | SupportTicketStatus;
type FormModule = Extract<
  SupportModule,
  | 'career_hub'
  | 'arena'
  | 'learning_hub'
  | 'community'
  | 'settings'
  | 'general'
>;

interface ReportFormErrors {
  subject?: string;
  description?: string;
}

interface ClientContext {
  route: string;
  browser: string;
  viewport: string;
}

const TAB_OPTIONS: ReadonlyArray<{ id: HelpTab; label: string }> = [
  { id: 'help', label: 'Help Center' },
  { id: 'report', label: 'Report an Issue' },
  { id: 'tickets', label: 'My Tickets' },
];

const CATEGORY_OPTIONS: ReadonlyArray<{ id: SupportCategory; label: string }> =
  SUPPORT_CATEGORIES.map((id) => ({
    id,
    label: SUPPORT_CATEGORY_LABELS[id],
  }));

const MODULE_OPTIONS: ReadonlyArray<{ value: FormModule; label: string }> = [
  { value: 'career_hub', label: 'Career Hub & Map' },
  { value: 'arena', label: 'Arena & Streaks' },
  { value: 'learning_hub', label: 'Learning Hub' },
  { value: 'community', label: 'Community' },
  { value: 'settings', label: 'Profile & Settings' },
  { value: 'general', label: 'General' },
];

const STATUS_FILTERS: ReadonlyArray<{ value: TicketFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'in_review', label: 'In Review' },
  { value: 'resolved', label: 'Resolved' },
];

const STATUS_META: Record<
  SupportTicketStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  open: {
    label: 'Open',
    badgeClass:
      'border-[var(--dp-accent-border)] bg-[var(--dp-accent-soft)] text-[var(--dp-accent)]',
    dotClass: 'bg-[var(--dp-accent)]',
  },
  in_review: {
    label: 'In Review',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-700 [.dark_&]:border-amber-500/30 [.dark_&]:bg-amber-500/10 [.dark_&]:text-amber-300',
    dotClass: 'bg-[var(--dp-warning)]',
  },
  resolved: {
    label: 'Resolved',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 [.dark_&]:border-emerald-500/30 [.dark_&]:bg-emerald-500/10 [.dark_&]:text-emerald-300',
    dotClass: 'bg-[var(--dp-success)]',
  },
};

const CATEGORY_ICONS: Record<FaqCategoryId, LucideIcon> = {
  career_map: Compass,
  arena_streaks: Terminal,
  account_privacy: ShieldCheck,
  learning_community: BookOpen,
};

const FAQ_CATEGORY_MODULE_MAP: Record<FaqCategoryId, FormModule> = {
  career_map: 'career_hub',
  arena_streaks: 'arena',
  account_privacy: 'settings',
  learning_community: 'community',
};

const FOCUS_OUTLINE =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--dp-accent)]';

const CHIP_INACTIVE =
  'rounded-full border border-[var(--dp-inset-border)] bg-[var(--dp-input-bg)] font-medium text-[var(--dp-text-secondary)] hover:border-[var(--dp-accent-border)] hover:text-[var(--dp-text)]';

function parseTab(value: string | null): HelpTab {
  return value === 'report' || value === 'tickets' ? value : 'help';
}

function normalizeFormModule(
  module: SupportModule | undefined,
  category: SupportCategory | undefined,
): FormModule {
  switch (module) {
    case 'career_hub':
    case 'job_map':
    case 'prep_kit':
      return 'career_hub';
    case 'arena':
      return 'arena';
    case 'learning_hub':
      return 'learning_hub';
    case 'community':
      return 'community';
    case 'settings':
    case 'profile':
      return 'settings';
    case 'general':
      return 'general';
    default:
      return category === 'job_listing' ? 'career_hub' : 'general';
  }
}

function detectBrowserLabel(): string {
  if (typeof navigator === 'undefined') return 'Unknown browser';
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'Browser';
  const os = /Windows/i.test(ua)
    ? 'Windows'
    : /Android/i.test(ua)
      ? 'Android'
      : /iPhone|iPad|iPod/i.test(ua)
        ? 'iOS'
        : /Mac OS X|Macintosh/i.test(ua)
          ? 'macOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : '';
  return os ? `${browser} on ${os}` : browser;
}

function readClientContext(): ClientContext {
  if (typeof window === 'undefined') {
    return {
      route: '/help-support',
      browser: 'Unknown browser',
      viewport: 'Unknown viewport',
    };
  }
  return {
    route: `${window.location.pathname}${window.location.search}`.slice(0, 300),
    browser: detectBrowserLabel(),
    viewport: `${window.innerWidth} × ${window.innerHeight}`,
  };
}

function buildDiagnostics(context: ClientContext): SupportDiagnostics {
  return {
    route: context.route,
    browser: context.browser,
    viewport: context.viewport,
    submittedAt: new Date().toISOString(),
  };
}

function validateReportForm(
  subject: string,
  description: string,
): ReportFormErrors {
  const errors: ReportFormErrors = {};
  const cleanSubject = subject.replace(/\s+/g, ' ').trim();
  if (cleanSubject.length < SUPPORT_SUBJECT_MIN) {
    errors.subject = `Subject must be at least ${SUPPORT_SUBJECT_MIN} characters.`;
  } else if (cleanSubject.length > SUPPORT_SUBJECT_MAX) {
    errors.subject = `Subject must be ${SUPPORT_SUBJECT_MAX} characters or fewer.`;
  }

  const cleanDescription = description.replace(/\r\n/g, '\n').trim();
  if (cleanDescription.length < SUPPORT_DESCRIPTION_MIN) {
    errors.description = `Details must be at least ${SUPPORT_DESCRIPTION_MIN} characters.`;
  } else if (cleanDescription.length > SUPPORT_DESCRIPTION_MAX) {
    errors.description = `Details must be ${SUPPORT_DESCRIPTION_MAX} characters or fewer.`;
  }
  return errors;
}

function formatTicketDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Submitted recently';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'recently';

  const diffMs = Date.now() - date.getTime();
  const future = diffMs < 0;
  const absolute = Math.abs(diffMs);
  const minutes = Math.floor(absolute / 60_000);

  if (minutes < 1) return 'just now';
  if (minutes < 60) return future ? `in ${minutes}m` : `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return future ? `in ${hours}h` : `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return future ? `in ${days}d` : `${days}d ago`;

  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

function mergeOptimisticTicket(
  current: SupportTicket[],
  incoming: SupportTicket,
): SupportTicket[] {
  const next = [
    incoming,
    ...current.filter(
      (ticket) =>
        ticket.id !== incoming.id &&
        ticket.ticket_code.toUpperCase() !== incoming.ticket_code.toUpperCase(),
    ),
  ];
  return next.sort(
    (a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0),
  );
}

export function HelpSupportPage() {
  useDocumentTitle('Help & Support');

  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { profileForm } = useUserSettings();
  const platformControls = usePlatformControls();
  const supportSubmissionsPaused = !platformControls.enable_support_submissions;
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseTab(searchParams.get('tab'));

  const [initialReportParams] = useState<ReportIssueParams>(() =>
    parseReportParams(searchParams),
  );

  // Help Center state
  const [faqQuery, setFaqQuery] = useState('');
  const [selectedFaqCategory, setSelectedFaqCategory] =
    useState<FaqCategoryId | null>(null);
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);

  // Report an Issue form state
  const [category, setCategory] = useState<SupportCategory>(
    () => initialReportParams.category ?? 'bug',
  );
  const [moduleValue, setModuleValue] = useState<FormModule>(() =>
    normalizeFormModule(initialReportParams.module, initialReportParams.category),
  );
  const [subject, setSubject] = useState(
    () => initialReportParams.subject ?? '',
  );
  const [description, setDescription] = useState('');
  const [entityType, setEntityType] = useState<string | null>(
    () => initialReportParams.entityType ?? null,
  );
  const [entityId, setEntityId] = useState<string | null>(
    () => initialReportParams.entityId ?? null,
  );
  const [entityLabel, setEntityLabel] = useState<string | null>(
    () => initialReportParams.entityLabel ?? null,
  );
  const [sourceRoute, setSourceRoute] = useState<string | null>(
    () => initialReportParams.sourceRoute ?? null,
  );
  const [attachDiagnostics, setAttachDiagnostics] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<ReportFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<SupportTicket | null>(
    null,
  );
  const [reporterName, setReporterName] = useState('');
  const [reporterEmail, setReporterEmail] = useState('');
  const reporterNameTouchedRef = useRef(false);
  const reporterEmailTouchedRef = useRef(false);
  const subjectPrefillRef = useRef(initialReportParams.subject ?? '');
  const formRef = useRef<HTMLFormElement>(null);

  // My Tickets state
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(true);
  const [ticketsError, setTicketsError] = useState<string | null>(null);
  const [ticketFilter, setTicketFilter] = useState<TicketFilter>('all');
  const [cloudSignedIn, setCloudSignedIn] = useState<boolean | null>(null);
  const [highlightedTicketId, setHighlightedTicketId] = useState<string | null>(
    null,
  );
  const hasLoadedTicketsRef = useRef(false);

  // Toast state
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const urlSnapshot = searchParams.toString();
  const lastUrlRef = useRef(urlSnapshot);

  const savedProfileName = (profileForm.fullName || profile?.full_name || '')
    .replace(/\s+/g, ' ')
    .trim();
  const savedProfileEmail = (profile?.email || user?.email || '').trim();

  // Pre-fill guest reporter identity from Settings without ever overwriting
  // a value the user has already edited.
  useEffect(() => {
    if (!reporterNameTouchedRef.current && savedProfileName) {
      setReporterName((current) => current || savedProfileName);
    }
  }, [savedProfileName]);

  useEffect(() => {
    if (!reporterEmailTouchedRef.current && savedProfileEmail) {
      setReporterEmail((current) => current || savedProfileEmail);
    }
  }, [savedProfileEmail]);

  const loadTickets = useCallback(async () => {
    setTicketsLoading(true);
    setTicketsError(null);
    try {
      const snapshot = await fetchMySupportTickets();
      setTickets(snapshot.tickets);
      setCloudSignedIn(snapshot.cloudSignedIn);
    } catch (error) {
      setTicketsError(
        error instanceof Error && error.message.trim()
          ? error.message.trim()
          : 'Unable to load your support requests right now.',
      );
    } finally {
      setTicketsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'tickets' || !hasLoadedTicketsRef.current) {
      hasLoadedTicketsRef.current = true;
      void loadTickets();
    }
  }, [activeTab, loadTickets]);

  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    },
    [],
  );

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  }, []);

  const applyReportParams = useCallback((parsed: ReportIssueParams) => {
    setCategory(parsed.category ?? 'bug');
    setModuleValue(normalizeFormModule(parsed.module, parsed.category));
    setSubject(parsed.subject ?? '');
    subjectPrefillRef.current = parsed.subject ?? '';
    setDescription('');
    setEntityType(parsed.entityType ?? null);
    setEntityId(parsed.entityId ?? null);
    setEntityLabel(parsed.entityLabel ?? null);
    setSourceRoute(parsed.sourceRoute ?? null);
    setFieldErrors({});
    setSubmitError(null);
  }, []);

  const buildTabUrl = useCallback((tab: HelpTab) => {
    const next = new URLSearchParams({ tab });
    lastUrlRef.current = next.toString();
    return next;
  }, []);

  const clearReportPrefill = useCallback(() => {
    setEntityType(null);
    setEntityId(null);
    setEntityLabel(null);
    setSourceRoute(null);
    // Capture before clearing: state updaters run later and would otherwise
    // compare against the already-reset ref.
    const prefill = subjectPrefillRef.current;
    subjectPrefillRef.current = '';
    if (prefill) {
      setSubject((current) => (current === prefill ? '' : current));
    }
  }, []);

  // Apply deep-link context when URL params change (FAQ actions, browser nav,
  // or routing from Career Hub / Job Map).
  useEffect(() => {
    if (lastUrlRef.current === urlSnapshot) return;
    lastUrlRef.current = urlSnapshot;
    if (activeTab !== 'report') return;
    const parsed = parseReportParams(searchParams);
    if (Object.keys(parsed).length === 0) return;
    applyReportParams(parsed);
  }, [urlSnapshot, activeTab, searchParams, applyReportParams]);

  useEffect(() => {
    if (activeTab !== 'tickets' || !highlightedTicketId) return;
    const frame = window.requestAnimationFrame(() => {
      document
        .getElementById(`ticket-${highlightedTicketId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeTab, highlightedTicketId, tickets.length]);

  const handleTabChange = (tab: HelpTab) => {
    if (tab === activeTab) return;
    const leavingReport = activeTab === 'report';
    if (leavingReport) {
      // Drop stale deep-link context so returning to the tab starts fresh
      // unless a new external trigger arrives.
      clearReportPrefill();
      setFieldErrors({});
      setSubmitError(null);
      setSubmittedTicket(null);
    }
    setSearchParams(buildTabUrl(tab), { replace: leavingReport });
  };

  const handleNewRequest = () => {
    applyReportParams({});
    setAttachDiagnostics(true);
    setSubmittedTicket(null);
    setSearchParams(buildTabUrl('report'));
  };

  const handleClearEntity = () => {
    clearReportPrefill();
    setSearchParams(buildTabUrl('report'), { replace: true });
  };

  const handleClearForm = () => {
    applyReportParams({});
    setAttachDiagnostics(true);
    setSubmittedTicket(null);
    setSearchParams(buildTabUrl('report'), { replace: true });
  };

  const handleToggleFaqCategory = (categoryId: FaqCategoryId) => {
    setSelectedFaqCategory((previous) =>
      previous === categoryId ? null : categoryId,
    );
    setOpenFaqId(null);
  };

  const handleClearFaqCategory = () => {
    setSelectedFaqCategory(null);
    setOpenFaqId(null);
  };

  const handleClearFaqFilters = () => {
    setSelectedFaqCategory(null);
    setFaqQuery('');
    setOpenFaqId(null);
  };

  const handleFaqAction = (action: FaqAction) => {
    navigate(
      buildReportIssueUrl({
        category: action.category,
        module: action.module,
        subject: action.subject,
      }),
    );
  };

  const handleReportFromSearch = () => {
    const cleanQuery = faqQuery.replace(/\s+/g, ' ').trim();
    const categoryMeta = selectedFaqCategory
      ? getFaqCategoryMeta(selectedFaqCategory)
      : null;
    const fallbackSubject = categoryMeta
      ? `Question about ${categoryMeta.label}`
      : 'Help request';
    const subjectText = (cleanQuery || fallbackSubject).slice(
      0,
      SUPPORT_SUBJECT_MAX,
    );
    navigate(
      buildReportIssueUrl({
        category: 'other',
        subject: subjectText,
        ...(selectedFaqCategory
          ? { module: FAQ_CATEGORY_MODULE_MAP[selectedFaqCategory] }
          : {}),
      }),
    );
  };

  const handleOpenRecentTicket = (ticket: SupportTicket) => {
    setTicketFilter('all');
    setHighlightedTicketId(ticket.id);
    setSearchParams(buildTabUrl('tickets'));
  };

  const handleViewSubmittedTicket = () => {
    if (!submittedTicket) return;
    const ticketId = submittedTicket.id;
    setSubmittedTicket(null);
    setTicketFilter('all');
    setHighlightedTicketId(ticketId);
    setSearchParams(buildTabUrl('tickets'));
  };

  const filteredFaqs = useMemo(() => {
    const tokens = faqQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    return FAQS.filter((faq) => {
      if (selectedFaqCategory && faq.category !== selectedFaqCategory) {
        return false;
      }
      if (tokens.length === 0) return true;
      const categoryMeta = getFaqCategoryMeta(faq.category);
      const haystack = [
        faq.question,
        faq.answer,
        faq.keywords.join(' '),
        categoryMeta.label,
      ]
        .join(' ')
        .toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
  }, [faqQuery, selectedFaqCategory]);

  const filteredTickets = useMemo(() => {
    if (ticketFilter === 'all') return tickets;
    return tickets.filter(
      (ticket) => normalizeTicketStatus(ticket.status) === ticketFilter,
    );
  }, [tickets, ticketFilter]);

  const clientContext = useMemo(
    () => readClientContext(),
    // Refresh the displayed route when tab/search context changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeTab, searchParams],
  );

  const handleSubmitReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    setSubmitError(null);
    if (supportSubmissionsPaused) {
      setSubmitError(
        'New support submissions are temporarily paused by a Super Admin. Please try again shortly.',
      );
      return;
    }
    const errors = validateReportForm(subject, description);
    setFieldErrors(errors);
    if (errors.subject || errors.description) return;

    setSubmitting(true);
    try {
      const result = await submitSupportTicket({
        category,
        module: moduleValue,
        subject: subject.replace(/\s+/g, ' ').trim(),
        description: description.replace(/\r\n/g, '\n').trim(),
        entityType,
        entityId,
        entityLabel,
        sourceRoute:
          sourceRoute ??
          (typeof window !== 'undefined' ? window.location.pathname : null),
        reporterName: reporterName.trim() || null,
        reporterEmail: reporterEmail.trim() || null,
        diagnostics: attachDiagnostics ? buildDiagnostics(clientContext) : null,
      });

      // Supabase rejected the insert: keep every typed field, show the honest
      // inline error, and never claim a ticket was submitted.
      if (!result.ok) {
        setSubmitError(result.error);
        return;
      }

      showToast(`Ticket #${result.ticket_code} submitted`);
      setTickets((previous) => mergeOptimisticTicket(previous, result.ticket));
      setSubmittedTicket(result.ticket);
      applyReportParams({});
      setAttachDiagnostics(true);
      setSearchParams(buildTabUrl('report'), { replace: true });
      void loadTickets();
    } catch (error) {
      setSubmitError(
        error instanceof Error && error.message.trim()
          ? error.message.trim()
          : SUPPORT_SUBMIT_ERROR_MESSAGE,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCategoryMeta = selectedFaqCategory
    ? getFaqCategoryMeta(selectedFaqCategory)
    : null;
  const hasFaqFilters = Boolean(selectedFaqCategory || faqQuery.trim());
  const recentTickets = tickets.slice(0, 3);
  const showTabCount = !ticketsLoading && !ticketsError;

  return (
    <div className="dp-canvas -m-5 min-h-full p-5 md:-m-6 md:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Obsidian Hero */}
        <section
          aria-labelledby="help-support-title"
          className="dp-card-obsidian relative overflow-hidden p-5 sm:p-7"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(232,99,43,0.28)_0%,transparent_70%)]"
          />
          <div className="relative">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--dp-obsidian-border)] bg-[var(--dp-accent-soft)] text-[var(--dp-accent)]">
                <LifeBuoy className="h-5 w-5" aria-hidden="true" />
              </span>
              <h1
                id="help-support-title"
                className="text-2xl font-bold tracking-tight text-[var(--dp-obsidian-text)] sm:text-3xl"
              >
                Help &amp; Support
              </h1>
            </div>
            <p className="mt-1.5 text-sm text-[var(--dp-obsidian-muted)]">
              Quick answers, bug reports, and live ticket tracking
            </p>

            <div className="relative mt-5">
              <Search
                className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--dp-text-muted)]"
                aria-hidden="true"
              />
              <input
                type="text"
                inputMode="search"
                value={faqQuery}
                onChange={(event) => setFaqQuery(event.target.value)}
                placeholder="Search FAQs: map, streaks, account, community..."
                aria-label="Search frequently asked questions"
                autoComplete="off"
                className="dp-input h-12 w-full pl-11 pr-11 text-sm placeholder:text-[var(--dp-text-muted)]"
              />
              {faqQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFaqQuery('');
                    setOpenFaqId(null);
                  }}
                  aria-label="Clear search"
                  className={cn(
                    'absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[var(--dp-text-muted)] transition-colors hover:bg-[var(--dp-accent-soft)] hover:text-[var(--dp-text)] cursor-pointer',
                    FOCUS_OUTLINE,
                  )}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Tab Rail */}
        <div className="w-full overflow-x-auto pb-1 no-scrollbar">
          <div
            role="tablist"
            aria-label="Help and support sections"
            className="dp-inset inline-flex min-w-full items-center gap-1.5 rounded-full p-1.5 sm:min-w-0"
          >
            {TAB_OPTIONS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`help-tab-${tab.id}`}
                  aria-selected={isActive}
                  aria-controls={`help-panel-${tab.id}`}
                  onClick={() => handleTabChange(tab.id)}
                  className={cn(
                    'inline-flex min-w-0 flex-1 items-center justify-center gap-2 whitespace-nowrap px-3 py-2 text-xs font-semibold transition-colors sm:flex-none sm:px-4 sm:text-sm cursor-pointer',
                    FOCUS_OUTLINE,
                    isActive
                      ? 'dp-btn-primary'
                      : 'rounded-full text-[var(--dp-text-secondary)] hover:bg-[var(--dp-accent-soft)] hover:text-[var(--dp-text)]',
                  )}
                >
                  <span>{tab.label}</span>
                  {tab.id === 'tickets' && showTabCount && (
                    <span
                      className={cn(
                        'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold',
                        isActive
                          ? 'bg-[rgba(255,255,255,0.22)] text-white'
                          : 'bg-[var(--dp-accent-soft)] text-[var(--dp-accent)]',
                      )}
                    >
                      {tickets.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab 1: Help Center */}
        {activeTab === 'help' && (
          <div
            id="help-panel-help"
            role="tabpanel"
            aria-labelledby="help-tab-help"
            className="grid grid-cols-1 gap-6 lg:grid-cols-12"
          >
            <div className="space-y-6 lg:col-span-8">
              <section aria-labelledby="browse-topics-title">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h2
                    id="browse-topics-title"
                    className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--dp-text-muted)]"
                  >
                    Browse topics
                  </h2>
                  {selectedFaqCategory && (
                    <button
                      type="button"
                      onClick={handleClearFaqCategory}
                      className={cn(
                        'inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--dp-text-secondary)] transition-colors hover:text-[var(--dp-accent)] cursor-pointer',
                        FOCUS_OUTLINE,
                      )}
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      <span>Show all topics</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {FAQ_CATEGORIES.map((categoryMeta) => {
                    const Icon = CATEGORY_ICONS[categoryMeta.id];
                    const isActive =
                      selectedFaqCategory === categoryMeta.id;
                    return (
                      <button
                        key={categoryMeta.id}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => handleToggleFaqCategory(categoryMeta.id)}
                        style={
                          isActive
                            ? {
                                borderColor: 'var(--dp-accent)',
                                boxShadow:
                                  '0 0 0 2px var(--dp-accent-border), var(--dp-shadow-card)',
                              }
                            : undefined
                        }
                        className={cn(
                          'dp-card dp-card-interactive group flex flex-col items-start gap-4 p-5 text-left cursor-pointer',
                          FOCUS_OUTLINE,
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-10 w-10 items-center justify-center rounded-xl transition-transform group-hover:scale-105',
                            isActive
                              ? 'bg-[var(--dp-accent)] text-white'
                              : 'bg-[var(--dp-accent-soft)] text-[var(--dp-accent)]',
                          )}
                        >
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-[var(--dp-text)]">
                            {categoryMeta.label}
                          </span>
                          <span className="mt-1 block text-xs leading-relaxed text-[var(--dp-text-secondary)]">
                            {categoryMeta.description}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section
                aria-labelledby="top-questions-title"
                className="dp-card p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2
                      id="top-questions-title"
                      className="text-base font-semibold text-[var(--dp-text)]"
                    >
                      Top Questions
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--dp-text-muted)]">
                      {filteredFaqs.length} of {FAQS.length} answers
                      {selectedCategoryMeta
                        ? ` · ${selectedCategoryMeta.label}`
                        : ''}
                      {faqQuery.trim() ? ` · “${faqQuery.trim()}”` : ''}
                    </p>
                  </div>
                  {hasFaqFilters && (
                    <button
                      type="button"
                      onClick={handleClearFaqFilters}
                      className={cn(
                        'text-xs font-semibold text-[var(--dp-text-secondary)] underline-offset-2 transition-colors hover:text-[var(--dp-accent)] hover:underline cursor-pointer',
                        FOCUS_OUTLINE,
                      )}
                    >
                      Clear filter
                    </button>
                  )}
                </div>

                <div className="mt-4">
                  {filteredFaqs.length === 0 ? (
                    <div className="flex flex-col items-center px-2 py-10 text-center">
                      <div className="dp-inset flex h-11 w-11 items-center justify-center rounded-2xl text-[var(--dp-text-secondary)]">
                        <Search className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <h3 className="mt-3 text-sm font-semibold text-[var(--dp-text)]">
                        No matching answers found
                      </h3>
                      <p className="mt-1 max-w-sm text-xs text-[var(--dp-text-secondary)]">
                        Try another keyword, or send this search to our team.
                      </p>
                      <button
                        type="button"
                        onClick={handleReportFromSearch}
                        className={cn(
                          'dp-btn-primary mt-4 inline-flex h-9 items-center gap-1.5 px-4 text-xs font-semibold cursor-pointer',
                          FOCUS_OUTLINE,
                        )}
                      >
                        <span>Report this as an issue</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--dp-inset-border)]">
                      {filteredFaqs.map((faq) => {
                        const isOpen = openFaqId === faq.id;
                        const action = faq.action;
                        const buttonId = `faq-button-${faq.id}`;
                        const panelId = `faq-panel-${faq.id}`;
                        return (
                          <div key={faq.id}>
                            <button
                              id={buttonId}
                              type="button"
                              aria-expanded={isOpen}
                              aria-controls={panelId}
                              onClick={() =>
                                setOpenFaqId((previous) =>
                                  previous === faq.id ? null : faq.id,
                                )
                              }
                              className={cn(
                                'group flex w-full items-start justify-between gap-4 rounded-lg py-3.5 text-left cursor-pointer',
                                FOCUS_OUTLINE,
                              )}
                            >
                              <span className="text-sm font-medium text-[var(--dp-text)] transition-colors group-hover:text-[var(--dp-accent)]">
                                {faq.question}
                              </span>
                              <ChevronDown
                                className={cn(
                                  'mt-0.5 h-4 w-4 shrink-0 text-[var(--dp-text-muted)] transition-transform duration-200',
                                  isOpen &&
                                    'rotate-180 text-[var(--dp-accent)]',
                                )}
                                aria-hidden="true"
                              />
                            </button>
                            <div
                              id={panelId}
                              role="region"
                              aria-labelledby={buttonId}
                              aria-hidden={!isOpen}
                              className={cn(
                                'grid transition-[grid-template-rows] duration-200 ease-out',
                                isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
                              )}
                            >
                              <div className="overflow-hidden">
                                <div className="pb-4 pr-2">
                                  <div
                                    className="dp-inset rounded-r-xl py-3 pl-4 pr-4 text-sm leading-relaxed text-[var(--dp-text-secondary)]"
                                    style={{
                                      borderLeft: '3px solid var(--dp-accent)',
                                    }}
                                  >
                                    <p className="whitespace-pre-line">
                                      {faq.answer}
                                    </p>
                                    {action && (
                                      <button
                                        type="button"
                                        tabIndex={isOpen ? 0 : -1}
                                        onClick={() => handleFaqAction(action)}
                                        className={cn(
                                          'dp-btn-primary mt-3 inline-flex h-8 items-center gap-1.5 px-3.5 text-xs font-semibold cursor-pointer',
                                          FOCUS_OUTLINE,
                                        )}
                                      >
                                        <span>{action.label}</span>
                                        <ArrowRight
                                          className="h-3.5 w-3.5"
                                          aria-hidden="true"
                                        />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            </div>

            <aside className="space-y-6 lg:col-span-4">
              <section
                aria-labelledby="direct-help-title"
                className="dp-card p-6"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--dp-accent-soft)] text-[var(--dp-accent)]">
                  <LifeBuoy className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2
                  id="direct-help-title"
                  className="mt-4 text-base font-semibold text-[var(--dp-text)]"
                >
                  Need Direct Help?
                </h2>
                <p className="mt-1 text-sm text-[var(--dp-text-secondary)]">
                  Can&apos;t find an answer? Report it directly to the team.
                </p>
                <button
                  type="button"
                  onClick={() => handleTabChange('report')}
                  className={cn(
                    'dp-btn-primary mt-4 inline-flex h-10 w-full items-center justify-center gap-1.5 px-4 text-sm font-semibold cursor-pointer',
                    FOCUS_OUTLINE,
                  )}
                >
                  <span>Report an Issue</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </section>

              <section
                aria-labelledby="recent-tickets-title"
                className="dp-card p-6"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2
                    id="recent-tickets-title"
                    className="text-base font-semibold text-[var(--dp-text)]"
                  >
                    Recent Tickets
                  </h2>
                  {tickets.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleTabChange('tickets')}
                      className={cn(
                        'text-[11px] font-semibold text-[var(--dp-accent)] transition-colors hover:text-[var(--dp-accent-hover)] cursor-pointer',
                        FOCUS_OUTLINE,
                      )}
                    >
                      View all
                    </button>
                  )}
                </div>

                {ticketsError && tickets.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-800 [.dark_&]:border-amber-500/30 [.dark_&]:bg-amber-500/10 [.dark_&]:text-amber-200">
                    <p>{ticketsError}</p>
                    <button
                      type="button"
                      onClick={() => void loadTickets()}
                      className="mt-2 font-semibold underline underline-offset-2 transition-colors hover:text-amber-950 [.dark_&]:hover:text-amber-100 cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : ticketsLoading && tickets.length === 0 ? (
                  <div className="mt-4 space-y-2" aria-busy="true">
                    <span className="sr-only">
                      Loading your recent support tickets...
                    </span>
                    {[0, 1, 2].map((key) => (
                      <div
                        key={key}
                        className="dp-inset h-16 animate-pulse rounded-xl"
                      />
                    ))}
                  </div>
                ) : tickets.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] p-4 text-center">
                    <Inbox
                      className="mx-auto h-5 w-5 text-[var(--dp-text-muted)]"
                      aria-hidden="true"
                    />
                    <p className="mt-2 text-xs text-[var(--dp-text-secondary)]">
                      No tickets yet — submitted reports appear here.
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-2">
                    {recentTickets.map((ticket) => {
                      const status = normalizeTicketStatus(ticket.status);
                      const statusMeta = STATUS_META[status];
                      return (
                        <button
                          key={ticket.id}
                          type="button"
                          onClick={() => handleOpenRecentTicket(ticket)}
                          className={cn(
                            'group w-full rounded-xl border border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] p-3 text-left transition-colors hover:border-[var(--dp-accent-border)] hover:bg-[var(--dp-accent-soft)] cursor-pointer',
                            FOCUS_OUTLINE,
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold text-[var(--dp-text-secondary)]">
                              #{ticket.ticket_code}
                            </span>
                            <span
                              className={cn(
                                'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                                statusMeta.badgeClass,
                              )}
                            >
                              <span
                                className={cn(
                                  'h-1.5 w-1.5 rounded-full',
                                  statusMeta.dotClass,
                                )}
                                aria-hidden="true"
                              />
                              {statusMeta.label}
                            </span>
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-xs font-semibold leading-snug text-[var(--dp-text)]">
                            {ticket.subject}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--dp-text-muted)]">
                            <span>{formatRelativeTime(ticket.created_at)}</span>
                            {ticket.admin_reply && (
                              <span className="inline-flex items-center gap-1 font-semibold text-[var(--dp-accent)]">
                                <MessageSquare
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                Team replied
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </aside>
          </div>
        )}

        {/* Tab 2: Report an Issue */}
        {activeTab === 'report' && (
          <div
            id="help-panel-report"
            role="tabpanel"
            aria-labelledby="help-tab-report"
            className="mx-auto max-w-3xl space-y-5"
          >
            {submittedTicket && (
              <div
                role="status"
                className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 shadow-xs [.dark_&]:border-emerald-500/30 [.dark_&]:bg-emerald-500/10 sm:p-6"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 [.dark_&]:bg-emerald-500/15 [.dark_&]:text-emerald-300">
                    <CheckCircle2
                      className="h-5 w-5"
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-emerald-950 [.dark_&]:text-emerald-100">
                      Ticket submitted
                    </h2>
                    <p className="mt-1 text-sm text-emerald-800 [.dark_&]:text-emerald-200">
                      Saved as{' '}
                      <span className="font-mono font-bold">
                        #{submittedTicket.ticket_code}
                      </span>{' '}
                      — track status and replies in My Tickets.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleViewSubmittedTicket}
                        className={cn(
                          'dp-btn-primary inline-flex h-9 items-center gap-1.5 px-4 text-xs font-semibold cursor-pointer',
                          FOCUS_OUTLINE,
                        )}
                      >
                        <span>View in My Tickets</span>
                        <ArrowRight
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => setSubmittedTicket(null)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-emerald-300 bg-[var(--dp-card-bg-solid)] px-4 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 [.dark_&]:border-emerald-500/30 [.dark_&]:bg-transparent [.dark_&]:text-emerald-200 [.dark_&]:hover:bg-emerald-500/15 cursor-pointer"
                      >
                        Submit another request
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <form
              ref={formRef}
              onSubmit={handleSubmitReport}
              noValidate
              className="dp-card p-5 sm:p-7"
            >
              <div className="mb-6 flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--dp-accent-soft)] text-[var(--dp-accent)]">
                  <Flag className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-[var(--dp-text)]">
                    Report an Issue
                  </h2>
                  <p className="mt-0.5 text-sm text-[var(--dp-text-secondary)]">
                    Report a bug or problem and track the reply under My
                    Tickets.
                  </p>
                </div>
              </div>

              {supportSubmissionsPaused && (
                <div
                  role="status"
                  className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[13px] text-amber-800 [.dark_&]:border-amber-500/30 [.dark_&]:bg-amber-500/10 [.dark_&]:text-amber-200"
                >
                  <Info
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Submissions are paused by a Super Admin — existing tickets
                    remain under My Tickets.
                  </span>
                </div>
              )}

              {(entityLabel || entityId) && (
                <div className="dp-inset mb-5 flex items-start justify-between gap-3 rounded-xl px-3.5 py-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[var(--dp-text)]">
                      <span className="text-[var(--dp-accent)]">
                        Reporting item:
                      </span>{' '}
                      <span className="break-words">
                        {entityLabel || entityId}
                      </span>
                    </p>
                    {entityLabel && entityId && (
                      <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--dp-text-muted)]">
                        ID: {entityId}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleClearEntity}
                    aria-label="Clear reported item"
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--dp-text-muted)] transition-colors hover:bg-[var(--dp-accent-soft)] hover:text-[var(--dp-accent)] cursor-pointer',
                      FOCUS_OUTLINE,
                    )}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="mb-5 flex flex-col gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] text-rose-700 [.dark_&]:border-rose-500/30 [.dark_&]:bg-rose-500/10 [.dark_&]:text-rose-200 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="flex items-start gap-2">
                    <CircleAlert
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{submitError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => formRef.current?.requestSubmit()}
                    disabled={submitting}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1 self-start rounded-lg border border-rose-300 bg-transparent px-2.5 py-1 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60 [.dark_&]:border-rose-500/30 [.dark_&]:text-rose-200 [.dark_&]:hover:bg-rose-500/15 cursor-pointer',
                      FOCUS_OUTLINE,
                    )}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                </div>
              )}

              <fieldset className="mb-5">
                <legend className="mb-2 text-xs font-semibold text-[var(--dp-text-secondary)]">
                  Category
                </legend>
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_OPTIONS.map((option) => {
                    const isActive = category === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => setCategory(option.id)}
                        className={cn(
                          'px-3.5 py-1.5 text-xs transition-colors cursor-pointer',
                          FOCUS_OUTLINE,
                          isActive ? 'dp-pill-xp' : CHIP_INACTIVE,
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="mb-5">
                <label
                  htmlFor="support-module"
                  className="mb-2 block text-xs font-semibold text-[var(--dp-text-secondary)]"
                >
                  Related Module
                </label>
                <div className="relative">
                  <select
                    id="support-module"
                    value={moduleValue}
                    onChange={(event) =>
                      setModuleValue(event.target.value as FormModule)
                    }
                    className="dp-input h-11 w-full appearance-none pl-3.5 pr-10 text-sm cursor-pointer [&_option]:bg-[var(--dp-card-bg-solid)] [&_option]:text-[var(--dp-text)]"
                  >
                    {MODULE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--dp-text-muted)]"
                    aria-hidden="true"
                  />
                </div>
              </div>

              {cloudSignedIn === true && (
                <div className="dp-inset mb-5 flex items-start gap-3 rounded-xl px-4 py-3">
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--dp-accent)]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--dp-text)]">
                      Reporting as {savedProfileName || 'your DevPulse account'}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--dp-text-secondary)]">
                      {savedProfileEmail || 'Signed-in account'} · ID and
                      diagnostics attach automatically.
                    </p>
                  </div>
                </div>
              )}

              {cloudSignedIn === false && (
                <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="support-reporter-name"
                      className="mb-2 block text-xs font-semibold text-[var(--dp-text-secondary)]"
                    >
                      Your Name (optional)
                    </label>
                    <input
                      id="support-reporter-name"
                      name="reporterName"
                      type="text"
                      autoComplete="name"
                      value={reporterName}
                      maxLength={120}
                      onChange={(event) => {
                        reporterNameTouchedRef.current = true;
                        setReporterName(event.target.value);
                      }}
                      placeholder="Name for follow-up"
                      className="dp-input h-11 w-full px-3.5 text-sm placeholder:text-[var(--dp-text-muted)]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="support-reporter-email"
                      className="mb-2 block text-xs font-semibold text-[var(--dp-text-secondary)]"
                    >
                      Contact Email (optional)
                    </label>
                    <input
                      id="support-reporter-email"
                      name="reporterEmail"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={reporterEmail}
                      maxLength={160}
                      onChange={(event) => {
                        reporterEmailTouchedRef.current = true;
                        setReporterEmail(event.target.value);
                      }}
                      placeholder="you@example.com"
                      className="dp-input h-11 w-full px-3.5 text-sm placeholder:text-[var(--dp-text-muted)]"
                    />
                  </div>
                  <p className="text-[11px] text-[var(--dp-text-muted)] sm:col-span-2">
                    Pre-filled from Settings for follow-up.
                  </p>
                </div>
              )}

              <div className="mb-5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label
                    htmlFor="support-subject"
                    className="text-xs font-semibold text-[var(--dp-text-secondary)]"
                  >
                    Subject
                  </label>
                  <span className="text-[11px] text-[var(--dp-text-muted)]">
                    {subject.length}/{SUPPORT_SUBJECT_MAX}
                  </span>
                </div>
                <input
                  id="support-subject"
                  name="subject"
                  type="text"
                  value={subject}
                  maxLength={SUPPORT_SUBJECT_MAX}
                  onChange={(event) => {
                    setSubject(event.target.value);
                    if (fieldErrors.subject) {
                      setFieldErrors((previous) => ({
                        ...previous,
                        subject: undefined,
                      }));
                    }
                  }}
                  placeholder="Brief summary of the issue"
                  aria-invalid={Boolean(fieldErrors.subject)}
                  aria-describedby={
                    fieldErrors.subject ? 'support-subject-error' : undefined
                  }
                  style={
                    fieldErrors.subject
                      ? { borderColor: 'var(--dp-danger)' }
                      : undefined
                  }
                  className="dp-input h-11 w-full px-3.5 text-sm placeholder:text-[var(--dp-text-muted)]"
                />
                {fieldErrors.subject ? (
                  <p
                    id="support-subject-error"
                    role="alert"
                    className="mt-1.5 text-xs text-rose-600 [.dark_&]:text-rose-300"
                  >
                    {fieldErrors.subject}
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] text-[var(--dp-text-muted)]">
                    {SUPPORT_SUBJECT_MIN}–{SUPPORT_SUBJECT_MAX} characters.
                  </p>
                )}
              </div>

              <div className="mb-5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label
                    htmlFor="support-description"
                    className="text-xs font-semibold text-[var(--dp-text-secondary)]"
                  >
                    Details
                  </label>
                  <span className="text-[11px] text-[var(--dp-text-muted)]">
                    {description.length}/{SUPPORT_DESCRIPTION_MAX}
                  </span>
                </div>
                <textarea
                  id="support-description"
                  name="description"
                  rows={5}
                  value={description}
                  maxLength={SUPPORT_DESCRIPTION_MAX}
                  onChange={(event) => {
                    setDescription(event.target.value);
                    if (fieldErrors.description) {
                      setFieldErrors((previous) => ({
                        ...previous,
                        description: undefined,
                      }));
                    }
                  }}
                  placeholder="What happened? Add steps or error messages..."
                  aria-invalid={Boolean(fieldErrors.description)}
                  aria-describedby={
                    fieldErrors.description
                      ? 'support-description-error'
                      : undefined
                  }
                  style={
                    fieldErrors.description
                      ? { borderColor: 'var(--dp-danger)' }
                      : undefined
                  }
                  className="dp-input min-h-[120px] w-full resize-y p-3.5 text-sm leading-relaxed placeholder:text-[var(--dp-text-muted)]"
                />
                {fieldErrors.description ? (
                  <p
                    id="support-description-error"
                    role="alert"
                    className="mt-1.5 text-xs text-rose-600 [.dark_&]:text-rose-300"
                  >
                    {fieldErrors.description}
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] text-[var(--dp-text-muted)]">
                    {SUPPORT_DESCRIPTION_MIN}–{SUPPORT_DESCRIPTION_MAX}{' '}
                    characters.
                  </p>
                )}
              </div>

              {/* Opt-In Auto-Attached Context Bar */}
              <div className="dp-inset mb-6 rounded-xl p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-[var(--dp-text)]">
                      Auto-attached context
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--dp-text-secondary)]">
                      {attachDiagnostics
                        ? 'Shared to help reproduce the issue.'
                        : 'Not attached to this request.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={attachDiagnostics}
                    aria-label="Attach diagnostics"
                    onClick={() => setAttachDiagnostics((previous) => !previous)}
                    className={cn(
                      'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer',
                      FOCUS_OUTLINE,
                      attachDiagnostics
                        ? 'bg-[var(--dp-accent)]'
                        : 'bg-[color-mix(in_srgb,var(--dp-text-muted)_45%,transparent)]',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-block h-3.5 w-3.5 rounded-full bg-[#ffffff] shadow-xs transition-transform',
                        attachDiagnostics
                          ? 'translate-x-[18px]'
                          : 'translate-x-[3px]',
                      )}
                    />
                  </button>
                </div>
                <dl
                  className={cn(
                    'mt-3 grid grid-cols-1 gap-2 border-t border-[var(--dp-inset-border)] pt-3 text-[11px] sm:grid-cols-3',
                    !attachDiagnostics && 'opacity-50',
                  )}
                >
                  <div className="min-w-0">
                    <dt className="font-medium text-[var(--dp-text-secondary)]">
                      Route
                    </dt>
                    <dd
                      className="mt-0.5 truncate font-mono text-[var(--dp-text)]"
                      title={clientContext.route}
                    >
                      {clientContext.route}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="font-medium text-[var(--dp-text-secondary)]">
                      Browser
                    </dt>
                    <dd
                      className="mt-0.5 truncate text-[var(--dp-text)]"
                      title={clientContext.browser}
                    >
                      {clientContext.browser}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="font-medium text-[var(--dp-text-secondary)]">
                      Viewport
                    </dt>
                    <dd className="mt-0.5 truncate text-[var(--dp-text)]">
                      {clientContext.viewport}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={handleClearForm}
                  disabled={submitting}
                  className={cn(
                    'dp-btn-dark inline-flex h-11 items-center justify-center gap-2 px-5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer',
                    FOCUS_OUTLINE,
                  )}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Clear Form</span>
                </button>
                <button
                  type="submit"
                  disabled={submitting || supportSubmissionsPaused}
                  className={cn(
                    'dp-btn-primary inline-flex h-11 items-center justify-center gap-2 px-6 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer',
                    FOCUS_OUTLINE,
                  )}
                >
                  {submitting ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Submitting...</span>
                    </>
                  ) : supportSubmissionsPaused ? (
                    <>
                      <Clock className="h-4 w-4" aria-hidden="true" />
                      <span>Submissions Paused</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" aria-hidden="true" />
                      <span>Submit Request</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Tab 3: My Tickets */}
        {activeTab === 'tickets' && (
          <div
            id="help-panel-tickets"
            role="tabpanel"
            aria-labelledby="help-tab-tickets"
            className="space-y-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--dp-accent-soft)] text-[var(--dp-accent)]">
                  <Ticket className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-[var(--dp-text)]">
                    My Tickets
                  </h2>
                  <p className="mt-0.5 text-sm text-[var(--dp-text-secondary)]">
                    Live status and replies from the DevPulse Team.
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadTickets()}
                  disabled={ticketsLoading}
                  className={cn(
                    'dp-btn-dark inline-flex h-9 items-center justify-center gap-1.5 px-3.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer',
                    FOCUS_OUTLINE,
                  )}
                >
                  <RefreshCw
                    className={cn('h-3.5 w-3.5', ticketsLoading && 'animate-spin')}
                    aria-hidden="true"
                  />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={handleNewRequest}
                  className={cn(
                    'dp-btn-primary inline-flex h-9 items-center justify-center gap-1.5 px-3.5 text-xs font-semibold cursor-pointer',
                    FOCUS_OUTLINE,
                  )}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>New Request</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Filter tickets by status"
              >
                {STATUS_FILTERS.map((filter) => {
                  const isActive = ticketFilter === filter.value;
                  return (
                    <button
                      key={filter.value}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setTicketFilter(filter.value)}
                      className={cn(
                        'px-3.5 py-1.5 text-xs transition-colors cursor-pointer',
                        FOCUS_OUTLINE,
                        isActive ? 'dp-pill-xp' : CHIP_INACTIVE,
                      )}
                    >
                      {filter.label}
                    </button>
                  );
                })}
              </div>
              {!ticketsLoading && tickets.length > 0 && (
                <p className="text-[11px] text-[var(--dp-text-muted)]">
                  Showing {filteredTickets.length} of {tickets.length} tickets
                </p>
              )}
            </div>

            {cloudSignedIn === false && (
              <div className="dp-inset flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-xs text-[var(--dp-text-secondary)]">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--dp-accent)]"
                  aria-hidden="true"
                />
                <p>
                  Showing tickets saved on this device. Sign in to sync across
                  devices.
                </p>
              </div>
            )}

            {ticketsError && (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-800 [.dark_&]:border-amber-500/30 [.dark_&]:bg-amber-500/10 [.dark_&]:text-amber-200"
              >
                <span>{ticketsError}</span>
                <button
                  type="button"
                  onClick={() => void loadTickets()}
                  className="shrink-0 font-semibold underline underline-offset-2 transition-colors hover:text-amber-950 [.dark_&]:hover:text-amber-100 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {ticketsLoading && tickets.length === 0 ? (
              <div className="space-y-3" aria-busy="true">
                <span className="sr-only">
                  Loading your support requests...
                </span>
                {[0, 1].map((key) => (
                  <div
                    key={key}
                    className="dp-inset h-32 animate-pulse rounded-2xl"
                  />
                ))}
              </div>
            ) : tickets.length === 0 ? (
              <div className="dp-card px-6 py-12 text-center">
                <div className="dp-inset mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-[var(--dp-text-secondary)]">
                  <Inbox className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-[var(--dp-text)]">
                  No support tickets yet
                </h2>
                <p className="mx-auto mt-1 max-w-sm text-sm text-[var(--dp-text-secondary)]">
                  Report an issue and track status and replies here.
                </p>
                <button
                  type="button"
                  onClick={handleNewRequest}
                  className={cn(
                    'dp-btn-primary mt-5 inline-flex h-10 items-center justify-center gap-1.5 px-5 text-sm font-semibold cursor-pointer',
                    FOCUS_OUTLINE,
                  )}
                >
                  <Flag className="h-4 w-4" aria-hidden="true" />
                  <span>Report an Issue</span>
                </button>
              </div>
            ) : filteredTickets.length === 0 ? (
              <div className="dp-card px-6 py-10 text-center">
                <p className="text-sm font-medium text-[var(--dp-text)]">
                  No{' '}
                  {ticketFilter === 'all'
                    ? 'matching'
                    : STATUS_META[ticketFilter].label.toLowerCase()}{' '}
                  tickets
                </p>
                <p className="mt-1 text-xs text-[var(--dp-text-secondary)]">
                  Try another status filter to see your other requests.
                </p>
                <button
                  type="button"
                  onClick={() => setTicketFilter('all')}
                  className={cn(
                    'mt-4 text-xs font-semibold text-[var(--dp-accent)] underline underline-offset-2 transition-colors hover:text-[var(--dp-accent-hover)] cursor-pointer',
                    FOCUS_OUTLINE,
                  )}
                >
                  Show all tickets
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredTickets.map((ticket) => {
                  const status = normalizeTicketStatus(ticket.status);
                  const statusMeta = STATUS_META[status];
                  const hasDiagnostics = Boolean(
                    ticket.diagnostics.route ||
                      ticket.diagnostics.browser ||
                      ticket.diagnostics.viewport,
                  );
                  const isHighlighted = highlightedTicketId === ticket.id;
                  return (
                    <article
                      key={ticket.id}
                      id={`ticket-${ticket.id}`}
                      style={
                        isHighlighted
                          ? {
                              borderColor: 'var(--dp-accent)',
                              boxShadow:
                                '0 0 0 2px var(--dp-accent-border), var(--dp-shadow-card)',
                            }
                          : undefined
                      }
                      className="dp-card scroll-mt-6 p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-mono text-xs font-semibold text-[var(--dp-accent)]">
                            #{ticket.ticket_code}
                          </span>
                          <span className="text-[11px] text-[var(--dp-text-muted)]">
                            {getSupportCategoryLabel(ticket.category)} ·{' '}
                            {getSupportModuleLabel(ticket.module)}
                          </span>
                        </div>
                        <span
                          className={cn(
                            'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
                            statusMeta.badgeClass,
                          )}
                        >
                          <span
                            className={cn(
                              'h-1.5 w-1.5 rounded-full',
                              statusMeta.dotClass,
                            )}
                            aria-hidden="true"
                          />
                          {statusMeta.label}
                        </span>
                      </div>

                      <h3 className="mt-3 text-sm font-semibold text-[var(--dp-text)]">
                        {ticket.subject}
                      </h3>

                      <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-[var(--dp-text-secondary)]">
                        {ticket.description ||
                          'No additional details were provided.'}
                      </p>

                      {ticket.entity_label && (
                        <p className="mt-2 break-words text-[11px] text-[var(--dp-text-muted)]">
                          Linked item:{' '}
                          <span className="font-medium text-[var(--dp-text-secondary)]">
                            {ticket.entity_label}
                          </span>
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--dp-text-muted)]">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>
                            Submitted {formatTicketDate(ticket.created_at)}
                          </span>
                        </span>
                        {ticket.updated_at &&
                          ticket.updated_at !== ticket.created_at && (
                            <span>
                              Updated {formatTicketDate(ticket.updated_at)}
                            </span>
                          )}
                      </div>

                      {ticket.admin_reply ? (
                        <div
                          className="dp-inset mt-4 rounded-xl p-4"
                          style={{
                            borderLeft: '3px solid var(--dp-accent)',
                          }}
                        >
                          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--dp-text)]">
                            <MessageSquare
                              className="h-3.5 w-3.5 text-[var(--dp-accent)]"
                              aria-hidden="true"
                            />
                            <span>Official Reply from DevPulse Team</span>
                          </div>
                          <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-[var(--dp-text)]">
                            {ticket.admin_reply}
                          </p>
                        </div>
                      ) : (
                        <p className="mt-4 rounded-xl border border-dashed border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-3.5 py-3 text-xs text-[var(--dp-text-secondary)]">
                          {status === 'open'
                            ? 'Awaiting team review — replies appear here.'
                            : status === 'in_review'
                              ? 'The team is reviewing this ticket.'
                              : 'Marked resolved by the team.'}
                        </p>
                      )}

                      {hasDiagnostics && (
                        <details className="group mt-4 rounded-xl border border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-3.5 py-3">
                          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-[var(--dp-text-secondary)] [&::-webkit-details-marker]:hidden">
                            <span className="inline-flex items-center gap-1.5">
                              <Code2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Attached diagnostics</span>
                            </span>
                            <ChevronDown
                              className="h-3.5 w-3.5 transition-transform duration-200 group-open:rotate-180"
                              aria-hidden="true"
                            />
                          </summary>
                          <dl className="mt-2 grid grid-cols-1 gap-2 border-t border-[var(--dp-inset-border)] pt-2 text-[11px] sm:grid-cols-3">
                            <div className="min-w-0">
                              <dt className="font-medium text-[var(--dp-text-secondary)]">
                                Route
                              </dt>
                              <dd className="mt-0.5 break-all font-mono text-[var(--dp-text)]">
                                {ticket.diagnostics.route ?? '—'}
                              </dd>
                            </div>
                            <div className="min-w-0">
                              <dt className="font-medium text-[var(--dp-text-secondary)]">
                                Browser
                              </dt>
                              <dd className="mt-0.5 break-words text-[var(--dp-text)]">
                                {ticket.diagnostics.browser ?? '—'}
                              </dd>
                            </div>
                            <div className="min-w-0">
                              <dt className="font-medium text-[var(--dp-text-secondary)]">
                                Viewport
                              </dt>
                              <dd className="mt-0.5 text-[var(--dp-text)]">
                                {ticket.diagnostics.viewport ?? '—'}
                              </dd>
                            </div>
                          </dl>
                        </details>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full border border-[var(--dp-obsidian-border)] bg-[var(--dp-obsidian)] px-4 py-2.5 text-sm font-medium text-[var(--dp-obsidian-text)] shadow-lg"
        >
          <CheckCircle2
            className="h-4 w-4 text-emerald-400"
            aria-hidden="true"
          />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
