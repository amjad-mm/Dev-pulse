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
  Briefcase,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Clock,
  Code2,
  Flag,
  GraduationCap,
  Inbox,
  Info,
  Loader2,
  MessageSquare,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Ticket,
  X,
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
  checkSystemHealth,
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
  type SystemHealth,
} from '../lib/support-service';

type HelpTab = 'help' | 'report' | 'tickets';
type HealthState = 'checking' | SystemHealth;
type TicketFilter = 'all' | SupportTicketStatus;
type FormModule = Extract<
  SupportModule,
  | 'career_hub'
  | 'prep_kit'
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

const TAB_OPTIONS: ReadonlyArray<{
  id: HelpTab;
  label: string;
  icon: typeof BookOpen;
}> = [
  { id: 'help', label: 'Help Center', icon: BookOpen },
  { id: 'report', label: 'Report an Issue', icon: Flag },
  { id: 'tickets', label: 'My Tickets', icon: Ticket },
];

const CATEGORY_OPTIONS: ReadonlyArray<{ id: SupportCategory; label: string }> =
  SUPPORT_CATEGORIES.map((id) => ({
    id,
    label: SUPPORT_CATEGORY_LABELS[id],
  }));

const MODULE_OPTIONS: ReadonlyArray<{ value: FormModule; label: string }> = [
  { value: 'career_hub', label: 'Career Hub & Job Map' },
  { value: 'prep_kit', label: 'Prep Kit & Resume' },
  { value: 'arena', label: 'Arena' },
  { value: 'learning_hub', label: 'Learning Hub' },
  { value: 'community', label: 'Community' },
  { value: 'settings', label: 'Account & Settings' },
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
  { label: string; className: string; dotClassName: string }
> = {
  open: {
    label: 'Open',
    className: 'border-slate-200 bg-slate-100 text-slate-700',
    dotClassName: 'bg-slate-500',
  },
  in_review: {
    label: 'In Review',
    className: 'border-amber-200 bg-amber-50 text-amber-700',
    dotClassName: 'bg-amber-500',
  },
  resolved: {
    label: 'Resolved',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    dotClassName: 'bg-emerald-500',
  },
};

const CATEGORY_ICON_MAP: Record<FaqCategoryId, typeof Briefcase> = {
  career_map: Briefcase,
  arena_streaks: Code2,
  account_privacy: ShieldCheck,
  learning_community: GraduationCap,
};

const FAQ_CATEGORY_MODULE_MAP: Record<FaqCategoryId, SupportModule> = {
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
      return 'career_hub';
    case 'prep_kit':
      return 'prep_kit';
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

function formatTicketTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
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

  // Header health state
  const [health, setHealth] = useState<HealthState>('checking');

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
  const [expandedTicketId, setExpandedTicketId] = useState<string | null>(null);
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

  // Header system health check
  useEffect(() => {
    let active = true;
    void checkSystemHealth()
      .then((result) => {
        if (active) setHealth(result);
      })
      .catch(() => {
        if (active) setHealth('degraded');
      });
    return () => {
      active = false;
    };
  }, []);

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

  const buildTabUrl = useCallback(
    (tab: HelpTab) => {
      const next = new URLSearchParams({ tab });
      lastUrlRef.current = next.toString();
      return next;
    },
    [],
  );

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

  const handleTabChange = (tab: HelpTab) => {
    if (tab === activeTab) return;
    const leavingReport = activeTab === 'report';
    if (leavingReport) {
      // Drop stale deep-link context so returning to the tab starts fresh
      // unless a new external trigger arrives.
      clearReportPrefill();
      setFieldErrors({});
      setSubmitError(null);
    }
    setSearchParams(buildTabUrl(tab), { replace: leavingReport });
  };

  const handleNewRequest = () => {
    applyReportParams({});
    setAttachDiagnostics(true);
    setSearchParams(buildTabUrl('report'));
  };

  const handleClearEntity = () => {
    clearReportPrefill();
    setSearchParams(buildTabUrl('report'), { replace: true });
  };

  const handleClearForm = () => {
    setCategory('bug');
    setModuleValue('general');
    setSubject('');
    setDescription('');
    clearReportPrefill();
    setAttachDiagnostics(true);
    setFieldErrors({});
    setSubmitError(null);
    setSearchParams(buildTabUrl('report'), { replace: true });
  };

  const handleToggleFaqCategory = (categoryId: FaqCategoryId) => {
    setSelectedFaqCategory((previous) =>
      previous === categoryId ? null : categoryId,
    );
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
    const fallbackSubject = selectedFaqCategory
      ? `Question about ${getFaqCategoryMeta(selectedFaqCategory).label}`
      : 'Help request';
    const subjectText = (cleanQuery || fallbackSubject).slice(
      0,
      SUPPORT_SUBJECT_MAX,
    );
    navigate(
      buildReportIssueUrl({
        subject: subjectText,
        ...(selectedFaqCategory
          ? { module: FAQ_CATEGORY_MODULE_MAP[selectedFaqCategory] }
          : {}),
      }),
    );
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

      applyReportParams({});
      setAttachDiagnostics(true);
      setSearchParams(buildTabUrl('tickets'));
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

  const healthMeta =
    health === 'operational'
      ? {
          label: 'All Systems Operational',
          className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
          dotClassName: 'bg-emerald-500',
        }
      : health === 'degraded'
        ? {
            label: 'Degraded',
            className: 'border-amber-200 bg-amber-50 text-amber-700',
            dotClassName: 'bg-amber-500',
          }
        : {
            label: 'Checking status',
            className: 'border-slate-200 bg-white text-slate-500',
            dotClassName: 'animate-pulse bg-slate-400',
          };

  return (
    <div className="help-support-root -m-5 min-h-full bg-[#F8FAFC] p-5 md:-m-6 md:p-6">
      <div className="mx-auto max-w-5xl">
        {/* Page Header */}
        <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Help &amp; Support
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Find quick answers, report a bug, or track your support requests.
            </p>
          </div>
          <div
            role="status"
            className={cn(
              'inline-flex shrink-0 items-center gap-2 self-start rounded-full border px-3 py-1.5 text-xs font-medium',
              healthMeta.className,
            )}
          >
            <span
              className={cn('h-1.5 w-1.5 rounded-full', healthMeta.dotClassName)}
              aria-hidden="true"
            />
            <span>{healthMeta.label}</span>
          </div>
        </header>

        {/* Horizontal Pill Tabs */}
        <div className="mb-6 w-full max-w-full overflow-x-auto pb-1 no-scrollbar sm:w-auto">
          <div
            role="tablist"
            aria-label="Help and support sections"
            className="flex w-full items-center gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-xs sm:inline-flex sm:w-auto"
          >
            {TAB_OPTIONS.map((tab) => {
              const isActive = activeTab === tab.id;
              const Icon = tab.icon;
              const showCount = tab.id === 'tickets' && tickets.length > 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleTabChange(tab.id)}
                  className={cn(
                    'inline-flex min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 sm:flex-none sm:gap-1.5 sm:px-4 sm:py-2 sm:text-sm',
                    isActive
                      ? 'hs-primary shadow-xs'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                  {showCount && (
                    <span
                      className={cn(
                        'ml-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-semibold',
                        isActive
                          ? 'bg-white/15 text-white'
                          : 'bg-slate-100 text-slate-700',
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
          <div className="space-y-6">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                inputMode="search"
                value={faqQuery}
                onChange={(event) => setFaqQuery(event.target.value)}
                placeholder="Search FAQs, error fixes, Career Hub, Arena..."
                aria-label="Search frequently asked questions"
                className="hs-input h-12 w-full rounded-2xl border border-slate-200 bg-white pl-11 pr-11 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-slate-900/5"
              />
              {faqQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => setFaqQuery('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {FAQ_CATEGORIES.map((categoryMeta) => {
                const isActive = selectedFaqCategory === categoryMeta.id;
                const Icon = CATEGORY_ICON_MAP[categoryMeta.id];
                return (
                  <button
                    key={categoryMeta.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => handleToggleFaqCategory(categoryMeta.id)}
                    className={cn(
                      'hs-topic group flex flex-col items-start gap-3 rounded-2xl border bg-white p-4 text-left shadow-xs transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40',
                      isActive
                        ? 'border-[#0F172A] ring-1 ring-[#0F172A]/10'
                        : 'border-slate-200 hover:border-slate-300 hover:shadow-sm',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-9 w-9 items-center justify-center rounded-xl transition-colors',
                        isActive
                          ? 'hs-primary'
                          : 'bg-slate-100 text-slate-700 group-hover:bg-slate-200',
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-slate-900">
                        {categoryMeta.label}
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-slate-500">
                        {categoryMeta.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Frequently Asked Questions
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {filteredFaqs.length} of {FAQS.length} answers
                    {selectedFaqCategory
                      ? ` · ${getFaqCategoryMeta(selectedFaqCategory).label}`
                      : ''}
                    {faqQuery.trim() ? ` · “${faqQuery.trim()}”` : ''}
                  </p>
                </div>
                {(selectedFaqCategory || faqQuery.trim()) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFaqCategory(null);
                      setFaqQuery('');
                      setOpenFaqId(null);
                    }}
                    className="text-xs font-medium text-slate-500 transition-colors hover:text-slate-900 cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
              </div>

              {filteredFaqs.length === 0 ? (
                <div className="flex flex-col items-center px-6 py-12 text-center">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                    <Search className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-slate-900">
                    No matching answers found
                  </h3>
                  <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                    Try a different keyword, or send the search text straight to
                    our team as a support request.
                  </p>
                  <button
                    type="button"
                    onClick={handleReportFromSearch}
                    className="hs-primary mt-4 inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    <span>Report an Issue</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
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
                          className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-slate-50/70 cursor-pointer"
                        >
                          <span className="text-sm font-medium text-slate-900">
                            {faq.question}
                          </span>
                          <ChevronDown
                            className={cn(
                              'h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200',
                              isOpen && 'rotate-180 text-slate-700',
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
                            <div className="px-5 pb-5 pr-8">
                              <p className="whitespace-pre-line text-[13px] leading-relaxed text-slate-600">
                                {faq.answer}
                              </p>
                              {action && (
                                <button
                                  type="button"
                                  tabIndex={isOpen ? 0 : -1}
                                  onClick={() => handleFaqAction(action)}
                                  className="hs-primary mt-3 inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white transition-colors cursor-pointer"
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
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Tab 2: Report an Issue */}
        {activeTab === 'report' && (
          <div className="mx-auto max-w-2xl">
            <form
              ref={formRef}
              onSubmit={handleSubmitReport}
              noValidate
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7"
            >
              <div className="mb-5">
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">
                  Submit a Support Request
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Tell us what happened and track our reply under My Tickets.
                </p>
              </div>

              {supportSubmissionsPaused && (
                <div
                  role="status"
                  className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[13px] leading-relaxed text-amber-800"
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
                <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50/80 px-3.5 py-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-indigo-950">
                      Reporting item:{' '}
                      <span className="break-words">
                        {entityLabel || entityId}
                      </span>
                    </p>
                    {entityLabel && entityId && (
                      <p className="mt-0.5 truncate font-mono text-[11px] text-indigo-500/80">
                        ID: {entityId}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleClearEntity}
                    aria-label="Clear reported item"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-indigo-500 transition-colors hover:bg-indigo-100 hover:text-indigo-900 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="mb-5 flex flex-col gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] text-rose-700 sm:flex-row sm:items-start sm:justify-between"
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
                    className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                </div>
              )}

              <fieldset className="mb-5">
                <legend className="mb-2 text-xs font-semibold text-slate-700">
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
                          'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                          isActive
                            ? 'hs-primary border-transparent text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900',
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
                  className="mb-2 block text-xs font-semibold text-slate-700"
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
                    className="hs-input h-11 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-3.5 pr-10 text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-slate-900/5 cursor-pointer"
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

              {cloudSignedIn !== true && (
                <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="support-reporter-name"
                      className="mb-2 block text-xs font-semibold text-slate-700"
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
                      className="hs-input h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-slate-900/5"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="support-reporter-email"
                      className="mb-2 block text-xs font-semibold text-slate-700"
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
                      className="hs-input h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-slate-900/5"
                    />
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-400 sm:col-span-2">
                    Pre-filled from Settings so the DevPulse Team can follow up
                    on this ticket.
                  </p>
                </div>
              )}

              <div className="mb-5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label
                    htmlFor="support-subject"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Subject
                  </label>
                  <span className="text-[11px] text-slate-400">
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
                    'hs-input h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2',
                    fieldErrors.subject
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/10'
                      : 'border-slate-200 focus:border-[#0F172A] focus:ring-slate-900/5',
                  )}
                />
                {fieldErrors.subject ? (
                  <p
                    id="support-subject-error"
                    role="alert"
                    className="mt-1.5 text-xs text-rose-600"
                  >
                    {fieldErrors.subject}
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    {SUPPORT_SUBJECT_MIN}–{SUPPORT_SUBJECT_MAX} characters.
                  </p>
                )}
              </div>

              <div className="mb-5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label
                    htmlFor="support-description"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Details
                  </label>
                  <span className="text-[11px] text-slate-400">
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
                    'hs-input min-h-[120px] w-full resize-y rounded-xl border bg-white p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2',
                    fieldErrors.description
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/10'
                      : 'border-slate-200 focus:border-[#0F172A] focus:ring-slate-900/5',
                  )}
                />
                {fieldErrors.description ? (
                  <p
                    id="support-description-error"
                    role="alert"
                    className="mt-1.5 text-xs text-rose-600"
                  >
                    {fieldErrors.description}
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    {SUPPORT_DESCRIPTION_MIN}–{SUPPORT_DESCRIPTION_MAX}{' '}
                    characters.
                  </p>
                )}
              </div>

              {/* Opt-In Auto-Attached Context Bar */}
              <div className="mb-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      Auto-attached context
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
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
                      'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40',
                      attachDiagnostics ? 'hs-primary' : 'bg-slate-300',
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
                    'mt-3 grid grid-cols-1 gap-2 border-t border-slate-200/80 pt-3 text-[11px] sm:grid-cols-3',
                    !attachDiagnostics && 'opacity-50',
                  )}
                >
                  <div className="min-w-0">
                    <dt className="font-medium text-slate-500">Route</dt>
                    <dd
                      className="mt-0.5 truncate font-mono text-slate-700"
                      title={clientContext.route}
                    >
                      {clientContext.route}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="font-medium text-slate-500">Browser</dt>
                    <dd
                      className="mt-0.5 truncate text-slate-700"
                      title={clientContext.browser}
                    >
                      {clientContext.browser}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="font-medium text-slate-500">Viewport</dt>
                    <dd className="mt-0.5 truncate text-slate-700">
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
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Clear Form</span>
                </button>
                <button
                  type="submit"
                  disabled={submitting || supportSubmissionsPaused}
                  className="hs-primary inline-flex h-11 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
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
          <div>
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
                        'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                        isActive
                          ? 'hs-primary border-transparent text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900',
                      )}
                    >
                      {filter.label}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={handleNewRequest}
                className="hs-primary inline-flex h-9 shrink-0 items-center justify-center gap-1.5 self-start rounded-full px-4 text-xs font-semibold text-white transition-colors sm:self-auto cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New Request</span>
              </button>
            </div>

            {cloudSignedIn === false && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-accent-border bg-accent-soft px-3.5 py-3 text-xs text-primary-text">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-accent-border"
                  aria-hidden="true"
                />
                <p className="leading-relaxed">
                  Device-only view — sign in to sync your support tickets and
                  see team replies across devices.
                </p>
              </div>
            )}

            {ticketsError && (
              <div
                role="alert"
                className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-800"
              >
                <span>{ticketsError}</span>
                <button
                  type="button"
                  onClick={() => void loadTickets()}
                  className="shrink-0 font-semibold underline underline-offset-2 transition-colors hover:text-amber-950 cursor-pointer"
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
                    className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white"
                  />
                ))}
              </div>
            ) : tickets.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-xs">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                  <Inbox className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-slate-900">
                  No support requests yet
                </h2>
                <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-slate-500">
                  Report a bug, broken job link, or account issue and your
                  tickets will show up here.
                </p>
                <button
                  type="button"
                  onClick={handleNewRequest}
                  className="hs-primary mt-5 inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-5 text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  <Flag className="h-4 w-4" aria-hidden="true" />
                  <span>Report an Issue</span>
                </button>
              </div>
            ) : filteredTickets.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center shadow-xs">
                <p className="text-sm font-medium text-slate-900">
                  No{' '}
                  {ticketFilter === 'all'
                    ? 'matching'
                    : STATUS_META[ticketFilter].label.toLowerCase()}{' '}
                  tickets
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Try another status filter to see your other requests.
                </p>
                <button
                  type="button"
                  onClick={() => setTicketFilter('all')}
                  className="mt-4 text-xs font-semibold text-slate-900 underline underline-offset-2 transition-colors hover:text-slate-600 cursor-pointer"
                >
                  Show all tickets
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredTickets.map((ticket) => {
                  const status = normalizeTicketStatus(ticket.status);
                  const statusMeta = STATUS_META[status];
                  const isExpanded = expandedTicketId === ticket.id;
                  const panelId = `ticket-details-${ticket.id}`;
                  const hasDiagnostics = Boolean(
                    ticket.diagnostics.route ||
                      ticket.diagnostics.browser ||
                      ticket.diagnostics.viewport,
                  );
                  return (
                    <article
                      key={ticket.id}
                      className="rounded-2xl border border-slate-200 bg-white shadow-xs"
                    >
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={isExpanded ? panelId : undefined}
                        onClick={() =>
                          setExpandedTicketId((previous) =>
                            previous === ticket.id ? null : ticket.id,
                          )
                        }
                        className="w-full rounded-2xl p-5 text-left transition-colors hover:bg-slate-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 cursor-pointer"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold text-slate-900">
                              #{ticket.ticket_code}
                            </span>
                            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                              {getSupportCategoryLabel(ticket.category)}
                            </span>
                            <span className="rounded-full border border-indigo-100 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700">
                              {getSupportModuleLabel(ticket.module)}
                            </span>
                          </div>
                          <span
                            className={cn(
                              'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
                              statusMeta.className,
                            )}
                          >
                            <span
                              className={cn(
                                'h-1.5 w-1.5 rounded-full',
                                statusMeta.dotClassName,
                              )}
                              aria-hidden="true"
                            />
                            {statusMeta.label}
                          </span>
                        </div>

                        <h3 className="mt-3 text-sm font-semibold text-slate-900">
                          {ticket.subject}
                        </h3>

                        {ticket.description && !isExpanded && (
                          <p className="mt-2 line-clamp-2 whitespace-pre-line text-[13px] leading-relaxed text-slate-600">
                            {ticket.description}
                          </p>
                        )}

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{formatTicketDate(ticket.created_at)}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                            {isExpanded ? 'Hide details' : 'View details'}
                            <ChevronDown
                              className={cn(
                                'h-3.5 w-3.5 transition-transform duration-200',
                                isExpanded && 'rotate-180',
                              )}
                              aria-hidden="true"
                            />
                          </span>
                        </div>
                      </button>

                      {isExpanded && (
                        <div
                          id={panelId}
                          className="space-y-4 border-t border-slate-100 px-5 pb-5 pt-4"
                        >
                          {ticket.description && (
                            <div>
                              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                Full description
                              </p>
                              <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-slate-600">
                                {ticket.description}
                              </p>
                            </div>
                          )}

                          <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                            <div className="min-w-0">
                              <dt className="font-medium text-slate-400">
                                Ticket code
                              </dt>
                              <dd className="mt-0.5 font-mono font-semibold text-slate-800">
                                #{ticket.ticket_code}
                              </dd>
                            </div>
                            <div className="min-w-0">
                              <dt className="font-medium text-slate-400">
                                Category
                              </dt>
                              <dd className="mt-0.5 text-slate-700">
                                {getSupportCategoryLabel(ticket.category)}
                              </dd>
                            </div>
                            <div className="min-w-0">
                              <dt className="font-medium text-slate-400">
                                Module
                              </dt>
                              <dd className="mt-0.5 text-slate-700">
                                {getSupportModuleLabel(ticket.module)}
                              </dd>
                            </div>
                            {ticket.entity_label && (
                              <div className="min-w-0">
                                <dt className="font-medium text-slate-400">
                                  Linked item
                                </dt>
                                <dd className="mt-0.5 break-words text-slate-700">
                                  {ticket.entity_label}
                                  {ticket.entity_id && (
                                    <span className="mt-0.5 block break-all font-mono text-[11px] text-slate-400">
                                      {ticket.entity_id}
                                    </span>
                                  )}
                                </dd>
                              </div>
                            )}
                            <div className="min-w-0">
                              <dt className="font-medium text-slate-400">
                                Submitted
                              </dt>
                              <dd className="mt-0.5 text-slate-700">
                                <time dateTime={ticket.created_at}>
                                  {formatTicketTimestamp(ticket.created_at)}
                                </time>
                              </dd>
                            </div>
                          </dl>

                          {hasDiagnostics && (
                            <details className="group rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
                              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-slate-700 [&::-webkit-details-marker]:hidden">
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
                              <dl className="mt-2 grid grid-cols-1 gap-2 border-t border-slate-200/80 pt-2 text-[11px] sm:grid-cols-3">
                                <div className="min-w-0">
                                  <dt className="font-medium text-slate-500">
                                    Route
                                  </dt>
                                  <dd className="mt-0.5 break-all font-mono text-slate-700">
                                    {ticket.diagnostics.route ?? '—'}
                                  </dd>
                                </div>
                                <div className="min-w-0">
                                  <dt className="font-medium text-slate-500">
                                    Browser
                                  </dt>
                                  <dd className="mt-0.5 break-words text-slate-700">
                                    {ticket.diagnostics.browser ?? '—'}
                                  </dd>
                                </div>
                                <div className="min-w-0">
                                  <dt className="font-medium text-slate-500">
                                    Viewport
                                  </dt>
                                  <dd className="mt-0.5 text-slate-700">
                                    {ticket.diagnostics.viewport ?? '—'}
                                  </dd>
                                </div>
                              </dl>
                            </details>
                          )}

                          {ticket.admin_reply ? (
                            <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4">
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-900">
                                <MessageSquare
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>DevPulse Team</span>
                              </div>
                              <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-indigo-950">
                                {ticket.admin_reply}
                              </p>
                            </div>
                          ) : (
                            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-500">
                              {status === 'open'
                                ? 'Waiting for team review — replies from the DevPulse Team will appear here.'
                                : status === 'in_review'
                                  ? 'The DevPulse Team is reviewing this ticket.'
                                  : 'This ticket was marked resolved by the DevPulse Team.'}
                            </p>
                          )}
                        </div>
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
          className="hs-toast fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full bg-[#0F172A] px-4 py-2.5 text-sm font-medium text-white shadow-lg"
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
