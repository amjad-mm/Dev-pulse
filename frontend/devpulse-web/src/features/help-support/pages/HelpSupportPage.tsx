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

interface CategoryStyle {
  icon: LucideIcon;
  accentClass: string;
  iconClass: string;
  ringClass: string;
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
      'border-sky-200 bg-sky-50 text-sky-700 [.dark_&]:border-sky-500/30 [.dark_&]:bg-sky-500/10 [.dark_&]:text-sky-300',
    dotClass: 'bg-sky-500',
  },
  in_review: {
    label: 'In Review',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-700 [.dark_&]:border-amber-500/30 [.dark_&]:bg-amber-500/10 [.dark_&]:text-amber-300',
    dotClass: 'bg-amber-500',
  },
  resolved: {
    label: 'Resolved',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 [.dark_&]:border-emerald-500/30 [.dark_&]:bg-emerald-500/10 [.dark_&]:text-emerald-300',
    dotClass: 'bg-emerald-500',
  },
};

const CATEGORY_STYLES: Record<FaqCategoryId, CategoryStyle> = {
  career_map: {
    icon: Compass,
    accentClass: 'border-l-blue-500',
    iconClass:
      'bg-blue-50 text-blue-600 [.dark_&]:bg-blue-500/10 [.dark_&]:text-blue-400',
    ringClass: 'ring-blue-500/30',
  },
  arena_streaks: {
    icon: Terminal,
    accentClass: 'border-l-amber-500',
    iconClass:
      'bg-amber-50 text-amber-600 [.dark_&]:bg-amber-500/10 [.dark_&]:text-amber-400',
    ringClass: 'ring-amber-500/30',
  },
  account_privacy: {
    icon: ShieldCheck,
    accentClass: 'border-l-emerald-500',
    iconClass:
      'bg-emerald-50 text-emerald-600 [.dark_&]:bg-emerald-500/10 [.dark_&]:text-emerald-400',
    ringClass: 'ring-emerald-500/30',
  },
  learning_community: {
    icon: BookOpen,
    accentClass: 'border-l-purple-500',
    iconClass:
      'bg-purple-50 text-purple-600 [.dark_&]:bg-purple-500/10 [.dark_&]:text-purple-400',
    ringClass: 'ring-purple-500/30',
  },
};

const FAQ_CATEGORY_MODULE_MAP: Record<FaqCategoryId, FormModule> = {
  career_map: 'career_hub',
  arena_streaks: 'arena',
  account_privacy: 'settings',
  learning_community: 'community',
};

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
    <div className="help-support-root -m-5 min-h-full bg-[#F8FAFC] p-5 [.dark_&]:bg-[#0b0c10] md:-m-6 md:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Deep Indigo Hero */}
        <section
          aria-labelledby="help-support-title"
          className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#1E1B4B] via-[#3730A3] to-[#4F46E5] p-5 shadow-sm sm:p-7"
        >
          <div className="relative">
            <h1
              id="help-support-title"
              className="text-2xl font-bold tracking-tight text-white sm:text-3xl"
            >
              Help &amp; Support
            </h1>
            <p className="mt-1 text-sm text-indigo-100/90">
              Quick answers, bug reports, and live ticket tracking
            </p>

            <div className="relative mt-5">
              <Search
                className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                inputMode="search"
                value={faqQuery}
                onChange={(event) => setFaqQuery(event.target.value)}
                placeholder="Search FAQs, map issues, streaks, or account help..."
                aria-label="Search frequently asked questions"
                autoComplete="off"
                className="h-12 w-full rounded-xl border border-white/10 bg-white px-4 py-3 pl-11 pr-11 text-sm text-slate-900 shadow-sm outline-none transition-shadow placeholder:text-slate-400 focus:ring-2 focus:ring-white/40 [.dark_&]:bg-slate-900/95 [.dark_&]:text-slate-100 [.dark_&]:placeholder:text-slate-500"
              />
              {faqQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFaqQuery('');
                    setOpenFaqId(null);
                  }}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 [.dark_&]:hover:bg-slate-800 [.dark_&]:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Pill Navigation */}
        <div className="w-full overflow-x-auto pb-1 no-scrollbar">
          <div
            role="tablist"
            aria-label="Help and support sections"
            className="inline-flex min-w-full items-center gap-1.5 rounded-full border border-slate-200/80 bg-white p-1.5 shadow-xs sm:min-w-0 [.dark_&]:border-slate-800 [.dark_&]:bg-slate-900"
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
                    'inline-flex min-w-0 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 sm:flex-none sm:px-4 sm:text-sm cursor-pointer',
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 [.dark_&]:text-slate-300 [.dark_&]:hover:bg-slate-800 [.dark_&]:hover:text-white',
                  )}
                >
                  <span>{tab.label}</span>
                  {tab.id === 'tickets' && showTabCount && (
                    <span
                      className={cn(
                        'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold',
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-100 text-slate-700 [.dark_&]:bg-slate-800 [.dark_&]:text-slate-200',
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
                    className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400 [.dark_&]:text-slate-500"
                  >
                    Browse topics
                  </h2>
                  {selectedFaqCategory && (
                    <button
                      type="button"
                      onClick={handleClearFaqCategory}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 [.dark_&]:border-slate-700 [.dark_&]:bg-slate-900 [.dark_&]:text-slate-300 [.dark_&]:hover:border-slate-600 [.dark_&]:hover:text-white cursor-pointer"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      <span>Show all</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {FAQ_CATEGORIES.map((categoryMeta) => {
                    const style = CATEGORY_STYLES[categoryMeta.id];
                    const Icon = style.icon;
                    const isActive =
                      selectedFaqCategory === categoryMeta.id;
                    return (
                      <button
                        key={categoryMeta.id}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => handleToggleFaqCategory(categoryMeta.id)}
                        className={cn(
                          'group flex flex-col items-start gap-4 rounded-2xl border-y border-r border-slate-200/80 border-l-4 bg-white p-5 text-left shadow-xs transition-all hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 [.dark_&]:border-y-slate-800 [.dark_&]:border-r-slate-800 [.dark_&]:bg-slate-900 cursor-pointer',
                          style.accentClass,
                          isActive &&
                            cn(
                              'ring-2 ring-offset-2 ring-offset-[#F8FAFC] [.dark_&]:ring-offset-[#0b0c10]',
                              style.ringClass,
                            ),
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-10 w-10 items-center justify-center rounded-xl transition-transform group-hover:scale-105',
                            style.iconClass,
                          )}
                        >
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-slate-900 [.dark_&]:text-white">
                            {categoryMeta.label}
                          </span>
                          <span className="mt-1 block text-xs leading-relaxed text-slate-500 [.dark_&]:text-slate-400">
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
                className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs [.dark_&]:border-slate-800 [.dark_&]:bg-slate-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2
                      id="top-questions-title"
                      className="text-base font-semibold text-slate-900 [.dark_&]:text-white"
                    >
                      Top Questions
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 [.dark_&]:text-slate-400">
                      {filteredFaqs.length} of {FAQS.length} answers
                      {selectedCategoryMeta
                        ? ` · ${selectedCategoryMeta.label}`
                        : ''}
                      {faqQuery.trim() ? ` · “${faqQuery.trim()}”` : ''}
                    </p>
                  </div>
                  {hasFaqFilters && (
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedCategoryMeta && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-100 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 [.dark_&]:border-indigo-500/30 [.dark_&]:bg-indigo-500/10 [.dark_&]:text-indigo-300">
                          {selectedCategoryMeta.label}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleClearFaqFilters}
                        className="text-xs font-semibold text-slate-500 underline-offset-2 transition-colors hover:text-slate-900 hover:underline [.dark_&]:text-slate-400 [.dark_&]:hover:text-white cursor-pointer"
                      >
                        Clear filter
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-4">
                  {filteredFaqs.length === 0 ? (
                    <div className="flex flex-col items-center px-2 py-10 text-center">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 [.dark_&]:bg-slate-800 [.dark_&]:text-slate-300">
                        <Search className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <h3 className="mt-3 text-sm font-semibold text-slate-900 [.dark_&]:text-white">
                        No matching answers found
                      </h3>
                      <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500 [.dark_&]:text-slate-400">
                        Try a different keyword, or send the search text
                        straight to the DevPulse team as a support request.
                      </p>
                      <button
                        type="button"
                        onClick={handleReportFromSearch}
                        className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-full bg-indigo-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 [.dark_&]:hover:bg-indigo-500 cursor-pointer"
                      >
                        <span>Report this as an issue</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 [.dark_&]:divide-slate-800">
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
                              className="flex w-full items-start justify-between gap-4 rounded-lg py-3.5 text-left transition-colors hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 [.dark_&]:hover:text-indigo-300 cursor-pointer"
                            >
                              <span className="text-sm font-medium text-slate-900 [.dark_&]:text-slate-100">
                                {faq.question}
                              </span>
                              <ChevronDown
                                className={cn(
                                  'mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200',
                                  isOpen &&
                                    'rotate-180 text-indigo-600 [.dark_&]:text-indigo-300',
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
                                  <div className="rounded-r-xl border-l-[3px] border-indigo-500 bg-indigo-50/50 py-3 pl-4 pr-4 text-sm leading-relaxed text-slate-600 [.dark_&]:bg-indigo-950/30 [.dark_&]:text-slate-300">
                                    <p className="whitespace-pre-line">
                                      {faq.answer}
                                    </p>
                                    {action && (
                                      <button
                                        type="button"
                                        tabIndex={isOpen ? 0 : -1}
                                        onClick={() => handleFaqAction(action)}
                                        className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-indigo-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 [.dark_&]:hover:bg-indigo-500 cursor-pointer"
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
                className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs [.dark_&]:border-slate-800 [.dark_&]:bg-slate-900"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 [.dark_&]:bg-indigo-500/10 [.dark_&]:text-indigo-300">
                  <LifeBuoy className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2
                  id="direct-help-title"
                  className="mt-4 text-base font-semibold text-slate-900 [.dark_&]:text-white"
                >
                  Need Direct Help?
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-slate-500 [.dark_&]:text-slate-400">
                  Can&apos;t find what you need? Report a bug, broken listing,
                  or account issue directly to the team.
                </p>
                <button
                  type="button"
                  onClick={() => handleTabChange('report')}
                  className="mt-4 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 [.dark_&]:hover:bg-indigo-500 cursor-pointer"
                >
                  <span>Report an Issue</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </section>

              <section
                aria-labelledby="recent-tickets-title"
                className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs [.dark_&]:border-slate-800 [.dark_&]:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2
                    id="recent-tickets-title"
                    className="text-base font-semibold text-slate-900 [.dark_&]:text-white"
                  >
                    Recent Tickets
                  </h2>
                  {tickets.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleTabChange('tickets')}
                      className="text-[11px] font-semibold text-indigo-600 transition-colors hover:text-indigo-800 [.dark_&]:text-indigo-300 [.dark_&]:hover:text-indigo-200 cursor-pointer"
                    >
                      View all
                    </button>
                  )}
                </div>

                {ticketsError && tickets.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-800 [.dark_&]:border-amber-500/30 [.dark_&]:bg-amber-500/10 [.dark_&]:text-amber-200">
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
                        className="h-16 animate-pulse rounded-xl bg-slate-100 [.dark_&]:bg-slate-800"
                      />
                    ))}
                  </div>
                ) : tickets.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-center [.dark_&]:border-slate-700 [.dark_&]:bg-slate-950/30">
                    <Inbox
                      className="mx-auto h-5 w-5 text-slate-400"
                      aria-hidden="true"
                    />
                    <p className="mt-2 text-xs leading-relaxed text-slate-500 [.dark_&]:text-slate-400">
                      No tickets yet. Submitted reports will appear here with
                      live status updates.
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
                          className="group w-full rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-left transition-colors hover:border-indigo-200 hover:bg-indigo-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 [.dark_&]:border-slate-800 [.dark_&]:bg-slate-950/40 [.dark_&]:hover:border-indigo-500/30 [.dark_&]:hover:bg-indigo-500/10 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold text-slate-500 [.dark_&]:text-slate-400">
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
                          <p className="mt-1.5 line-clamp-2 text-xs font-semibold leading-snug text-slate-800 [.dark_&]:text-slate-200">
                            {ticket.subject}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400 [.dark_&]:text-slate-500">
                            <span>{formatRelativeTime(ticket.created_at)}</span>
                            {ticket.admin_reply && (
                              <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 [.dark_&]:text-indigo-300">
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
                    <p className="mt-1 text-sm leading-relaxed text-emerald-800 [.dark_&]:text-emerald-200">
                      Your request was saved to DevPulse Support with code{' '}
                      <span className="font-mono font-bold">
                        #{submittedTicket.ticket_code}
                      </span>
                      .
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-emerald-700/80 [.dark_&]:text-emerald-300/80">
                      Track status and read the DevPulse Team reply under My
                      Tickets.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleViewSubmittedTicket}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 [.dark_&]:hover:bg-emerald-500 cursor-pointer"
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
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-4 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 [.dark_&]:border-emerald-500/30 [.dark_&]:bg-transparent [.dark_&]:text-emerald-200 [.dark_&]:hover:bg-emerald-500/15 cursor-pointer"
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
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs [.dark_&]:border-slate-800 [.dark_&]:bg-slate-900 sm:p-7"
            >
              <div className="mb-6 flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 [.dark_&]:bg-indigo-500/10 [.dark_&]:text-indigo-300">
                  <Flag className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-slate-900 [.dark_&]:text-white">
                    Report an Issue
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-500 [.dark_&]:text-slate-400">
                    Tell us what happened and track our reply under My Tickets.
                  </p>
                </div>
              </div>

              {supportSubmissionsPaused && (
                <div
                  role="status"
                  className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[13px] leading-relaxed text-amber-800 [.dark_&]:border-amber-500/30 [.dark_&]:bg-amber-500/10 [.dark_&]:text-amber-200"
                >
                  <Info
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    New support submissions are temporarily paused by a Super
                    Admin. Your existing tickets are still available under My
                    Tickets.
                  </span>
                </div>
              )}

              {(entityLabel || entityId) && (
                <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50/80 px-3.5 py-3 [.dark_&]:border-indigo-500/30 [.dark_&]:bg-indigo-500/10">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-indigo-950 [.dark_&]:text-indigo-100">
                      Reporting item:{' '}
                      <span className="break-words">
                        {entityLabel || entityId}
                      </span>
                    </p>
                    {entityLabel && entityId && (
                      <p className="mt-0.5 truncate font-mono text-[11px] text-indigo-500/80 [.dark_&]:text-indigo-300/80">
                        ID: {entityId}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleClearEntity}
                    aria-label="Clear reported item"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-indigo-500 transition-colors hover:bg-indigo-100 hover:text-indigo-900 [.dark_&]:text-indigo-300 [.dark_&]:hover:bg-indigo-500/20 [.dark_&]:hover:text-indigo-100 cursor-pointer"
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
                    className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60 [.dark_&]:border-rose-500/30 [.dark_&]:bg-transparent [.dark_&]:text-rose-200 [.dark_&]:hover:bg-rose-500/15 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                </div>
              )}

              <fieldset className="mb-5">
                <legend className="mb-2 text-xs font-semibold text-slate-700 [.dark_&]:text-slate-300">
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
                          'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 cursor-pointer',
                          isActive
                            ? 'border-transparent bg-indigo-600 text-white shadow-sm'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 [.dark_&]:border-slate-700 [.dark_&]:bg-slate-900 [.dark_&]:text-slate-300 [.dark_&]:hover:border-slate-600 [.dark_&]:hover:text-white',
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
                  className="mb-2 block text-xs font-semibold text-slate-700 [.dark_&]:text-slate-300"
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
                    className="hs-input h-11 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-3.5 pr-10 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 [.dark_&]:border-slate-700 [.dark_&]:bg-slate-900 [.dark_&]:text-slate-100 cursor-pointer"
                  >
                    {MODULE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                </div>
              </div>

              {cloudSignedIn === true && (
                <div className="mb-5 flex items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 px-4 py-3 [.dark_&]:border-slate-800 [.dark_&]:bg-slate-950/40">
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500 [.dark_&]:text-indigo-400"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800 [.dark_&]:text-slate-200">
                      Reporting as {savedProfileName || 'your DevPulse account'}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 [.dark_&]:text-slate-400">
                      {savedProfileEmail || 'Signed-in account'} · user ID and
                      safe route diagnostics attach automatically.
                    </p>
                  </div>
                </div>
              )}

              {cloudSignedIn === false && (
                <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="support-reporter-name"
                      className="mb-2 block text-xs font-semibold text-slate-700 [.dark_&]:text-slate-300"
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
                      className="hs-input h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 [.dark_&]:border-slate-700 [.dark_&]:bg-slate-900 [.dark_&]:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="support-reporter-email"
                      className="mb-2 block text-xs font-semibold text-slate-700 [.dark_&]:text-slate-300"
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
                      className="hs-input h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 [.dark_&]:border-slate-700 [.dark_&]:bg-slate-900 [.dark_&]:text-slate-100"
                    />
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-400 [.dark_&]:text-slate-500 sm:col-span-2">
                    Pre-filled from Settings so the DevPulse Team can follow up
                    on this ticket.
                  </p>
                </div>
              )}

              <div className="mb-5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label
                    htmlFor="support-subject"
                    className="text-xs font-semibold text-slate-700 [.dark_&]:text-slate-300"
                  >
                    Subject
                  </label>
                  <span className="text-[11px] text-slate-400 [.dark_&]:text-slate-500">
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
                  className={cn(
                    'hs-input h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 [.dark_&]:bg-slate-900 [.dark_&]:text-slate-100',
                    fieldErrors.subject
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/10 [.dark_&]:border-rose-500/40'
                      : 'border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/15 [.dark_&]:border-slate-700',
                  )}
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
                  <p className="mt-1.5 text-[11px] text-slate-400 [.dark_&]:text-slate-500">
                    {SUPPORT_SUBJECT_MIN}–{SUPPORT_SUBJECT_MAX} characters.
                  </p>
                )}
              </div>

              <div className="mb-5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label
                    htmlFor="support-description"
                    className="text-xs font-semibold text-slate-700 [.dark_&]:text-slate-300"
                  >
                    Details
                  </label>
                  <span className="text-[11px] text-slate-400 [.dark_&]:text-slate-500">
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
                  placeholder="What happened? Include steps, error messages, or the listing details..."
                  aria-invalid={Boolean(fieldErrors.description)}
                  aria-describedby={
                    fieldErrors.description
                      ? 'support-description-error'
                      : undefined
                  }
                  className={cn(
                    'hs-input min-h-[120px] w-full resize-y rounded-xl border bg-white p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 [.dark_&]:bg-slate-900 [.dark_&]:text-slate-100',
                    fieldErrors.description
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/10 [.dark_&]:border-rose-500/40'
                      : 'border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/15 [.dark_&]:border-slate-700',
                  )}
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
                  <p className="mt-1.5 text-[11px] text-slate-400 [.dark_&]:text-slate-500">
                    {SUPPORT_DESCRIPTION_MIN}–{SUPPORT_DESCRIPTION_MAX}{' '}
                    characters.
                  </p>
                )}
              </div>

              {/* Opt-In Auto-Attached Context Bar */}
              <div className="mb-6 rounded-xl border border-slate-200 bg-slate-50 p-4 [.dark_&]:border-slate-800 [.dark_&]:bg-slate-950/40">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-800 [.dark_&]:text-slate-200">
                      Auto-attached context
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 [.dark_&]:text-slate-400">
                      {attachDiagnostics
                        ? 'Shared with this request to help us reproduce the issue.'
                        : 'Context will not be attached to this request.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={attachDiagnostics}
                    aria-label="Attach diagnostics"
                    onClick={() => setAttachDiagnostics((previous) => !previous)}
                    className={cn(
                      'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 cursor-pointer',
                      attachDiagnostics
                        ? 'bg-indigo-600'
                        : 'bg-slate-300 [.dark_&]:bg-slate-700',
                    )}
                  >
                    <span
                      className={cn(
                        'hs-toggle-knob inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform',
                        attachDiagnostics
                          ? 'translate-x-[18px]'
                          : 'translate-x-[3px]',
                      )}
                    />
                  </button>
                </div>
                <dl
                  className={cn(
                    'mt-3 grid grid-cols-1 gap-2 border-t border-slate-200/80 pt-3 text-[11px] [.dark_&]:border-slate-800 sm:grid-cols-3',
                    !attachDiagnostics && 'opacity-50',
                  )}
                >
                  <div className="min-w-0">
                    <dt className="font-medium text-slate-500 [.dark_&]:text-slate-400">
                      Route
                    </dt>
                    <dd
                      className="mt-0.5 truncate font-mono text-slate-700 [.dark_&]:text-slate-300"
                      title={clientContext.route}
                    >
                      {clientContext.route}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="font-medium text-slate-500 [.dark_&]:text-slate-400">
                      Browser
                    </dt>
                    <dd
                      className="mt-0.5 truncate text-slate-700 [.dark_&]:text-slate-300"
                      title={clientContext.browser}
                    >
                      {clientContext.browser}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="font-medium text-slate-500 [.dark_&]:text-slate-400">
                      Viewport
                    </dt>
                    <dd className="mt-0.5 truncate text-slate-700 [.dark_&]:text-slate-300">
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
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60 [.dark_&]:border-slate-700 [.dark_&]:bg-slate-900 [.dark_&]:text-slate-300 [.dark_&]:hover:bg-slate-800 [.dark_&]:hover:text-white cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Clear Form</span>
                </button>
                <button
                  type="submit"
                  disabled={submitting || supportSubmissionsPaused}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-indigo-600 px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 [.dark_&]:hover:bg-indigo-500 cursor-pointer"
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
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 [.dark_&]:bg-indigo-500/10 [.dark_&]:text-indigo-300">
                  <Ticket className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-slate-900 [.dark_&]:text-white">
                    My Tickets
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-500 [.dark_&]:text-slate-400">
                    Live status and replies from the DevPulse Team.
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadTickets()}
                  disabled={ticketsLoading}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60 [.dark_&]:border-slate-700 [.dark_&]:bg-slate-900 [.dark_&]:text-slate-300 [.dark_&]:hover:border-slate-600 [.dark_&]:hover:text-white cursor-pointer"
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
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-indigo-600 px-3.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 [.dark_&]:hover:bg-indigo-500 cursor-pointer"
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
                        'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 cursor-pointer',
                        isActive
                          ? 'border-transparent bg-indigo-600 text-white shadow-sm'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 [.dark_&]:border-slate-700 [.dark_&]:bg-slate-900 [.dark_&]:text-slate-300 [.dark_&]:hover:border-slate-600 [.dark_&]:hover:text-white',
                      )}
                    >
                      {filter.label}
                    </button>
                  );
                })}
              </div>
              {!ticketsLoading && tickets.length > 0 && (
                <p className="text-[11px] text-slate-400 [.dark_&]:text-slate-500">
                  Showing {filteredTickets.length} of {tickets.length} tickets
                </p>
              )}
            </div>

            {cloudSignedIn === false && (
              <div className="flex items-start gap-2.5 rounded-xl border border-indigo-100 bg-indigo-50/80 px-3.5 py-3 text-xs text-indigo-900 [.dark_&]:border-indigo-500/30 [.dark_&]:bg-indigo-500/10 [.dark_&]:text-indigo-200">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <p className="leading-relaxed">
                  You are viewing tickets saved on this device. Sign in to sync
                  your support tickets and team replies across devices.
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
                    className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white [.dark_&]:border-slate-800 [.dark_&]:bg-slate-900"
                  />
                ))}
              </div>
            ) : tickets.length === 0 ? (
              <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-12 text-center shadow-xs [.dark_&]:border-slate-800 [.dark_&]:bg-slate-900">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 [.dark_&]:bg-slate-800 [.dark_&]:text-slate-300">
                  <Inbox className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-slate-900 [.dark_&]:text-white">
                  No support tickets yet
                </h2>
                <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-slate-500 [.dark_&]:text-slate-400">
                  Report a bug, broken job link, or account issue and your
                  tickets will show up here with live status updates.
                </p>
                <button
                  type="button"
                  onClick={handleNewRequest}
                  className="mt-5 inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 [.dark_&]:hover:bg-indigo-500 cursor-pointer"
                >
                  <Flag className="h-4 w-4" aria-hidden="true" />
                  <span>Report an Issue</span>
                </button>
              </div>
            ) : filteredTickets.length === 0 ? (
              <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-10 text-center shadow-xs [.dark_&]:border-slate-800 [.dark_&]:bg-slate-900">
                <p className="text-sm font-medium text-slate-900 [.dark_&]:text-white">
                  No{' '}
                  {ticketFilter === 'all'
                    ? 'matching'
                    : STATUS_META[ticketFilter].label.toLowerCase()}{' '}
                  tickets
                </p>
                <p className="mt-1 text-xs text-slate-500 [.dark_&]:text-slate-400">
                  Try another status filter to see your other requests.
                </p>
                <button
                  type="button"
                  onClick={() => setTicketFilter('all')}
                  className="mt-4 text-xs font-semibold text-indigo-600 underline underline-offset-2 transition-colors hover:text-indigo-800 [.dark_&]:text-indigo-300 [.dark_&]:hover:text-indigo-200 cursor-pointer"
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
                      className={cn(
                        'scroll-mt-6 rounded-2xl border bg-white p-5 shadow-xs transition-shadow [.dark_&]:bg-slate-900',
                        isHighlighted
                          ? 'border-indigo-300 ring-2 ring-indigo-500/25 [.dark_&]:border-indigo-500/50'
                          : 'border-slate-200/80 [.dark_&]:border-slate-800',
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-indigo-600 [.dark_&]:text-indigo-300">
                            #{ticket.ticket_code}
                          </span>
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 [.dark_&]:border-slate-700 [.dark_&]:bg-slate-800 [.dark_&]:text-slate-300">
                            {getSupportCategoryLabel(ticket.category)}
                          </span>
                          <span className="rounded-full border border-indigo-100 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700 [.dark_&]:border-indigo-500/30 [.dark_&]:bg-indigo-500/10 [.dark_&]:text-indigo-300">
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

                      <h3 className="mt-3 text-sm font-semibold text-slate-900 [.dark_&]:text-white">
                        {ticket.subject}
                      </h3>

                      <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-slate-600 [.dark_&]:text-slate-300">
                        {ticket.description ||
                          'No additional details were provided.'}
                      </p>

                      {ticket.entity_label && (
                        <p className="mt-2 break-words text-[11px] text-slate-400 [.dark_&]:text-slate-500">
                          Linked item:{' '}
                          <span className="font-medium text-slate-600 [.dark_&]:text-slate-300">
                            {ticket.entity_label}
                          </span>
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400 [.dark_&]:text-slate-500">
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
                        <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 [.dark_&]:border-indigo-500/30 [.dark_&]:bg-indigo-500/10">
                          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-900 [.dark_&]:text-indigo-200">
                            <MessageSquare
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Official Reply from DevPulse Team</span>
                          </div>
                          <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-indigo-950 [.dark_&]:text-indigo-100">
                            {ticket.admin_reply}
                          </p>
                        </div>
                      ) : (
                        <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-500 [.dark_&]:border-slate-700 [.dark_&]:bg-slate-950/30 [.dark_&]:text-slate-400">
                          {status === 'open'
                            ? 'Waiting for team review — replies from the DevPulse Team will appear here.'
                            : status === 'in_review'
                              ? 'The DevPulse Team is reviewing this ticket.'
                              : 'This ticket was marked resolved by the DevPulse Team.'}
                        </p>
                      )}

                      {hasDiagnostics && (
                        <details className="group mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 [.dark_&]:border-slate-700 [.dark_&]:bg-slate-950/30">
                          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-slate-700 [.dark_&]:text-slate-300 [&::-webkit-details-marker]:hidden">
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
                          <dl className="mt-2 grid grid-cols-1 gap-2 border-t border-slate-200/80 pt-2 text-[11px] [.dark_&]:border-slate-800 sm:grid-cols-3">
                            <div className="min-w-0">
                              <dt className="font-medium text-slate-500 [.dark_&]:text-slate-400">
                                Route
                              </dt>
                              <dd className="mt-0.5 break-all font-mono text-slate-700 [.dark_&]:text-slate-300">
                                {ticket.diagnostics.route ?? '—'}
                              </dd>
                            </div>
                            <div className="min-w-0">
                              <dt className="font-medium text-slate-500 [.dark_&]:text-slate-400">
                                Browser
                              </dt>
                              <dd className="mt-0.5 break-words text-slate-700 [.dark_&]:text-slate-300">
                                {ticket.diagnostics.browser ?? '—'}
                              </dd>
                            </div>
                            <div className="min-w-0">
                              <dt className="font-medium text-slate-500 [.dark_&]:text-slate-400">
                                Viewport
                              </dt>
                              <dd className="mt-0.5 text-slate-700 [.dark_&]:text-slate-300">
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
          className="hs-toast fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full bg-[#0F172A] px-4 py-2.5 text-sm font-medium text-white shadow-lg [.dark_&]:bg-slate-800 [.dark_&]:ring-1 [.dark_&]:ring-slate-700"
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
