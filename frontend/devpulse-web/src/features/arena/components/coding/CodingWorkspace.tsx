import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  Clock,
  Code2,
  History,
  Lightbulb,
  List,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Search,
  Send,
  Shuffle,
  Sun,
  X,
  XCircle,
} from 'lucide-react';
import type { CodingProblemDefinition, SubmissionOutcome } from '../../types/arena';
import { useArena } from '../../store/arena-store';
import { useSubmissionGuard } from '../../hooks/useSubmissionGuard';
import {
  hybridCodeRunner,
  JS_WORKER_TIMEOUT_MESSAGE,
  JS_WORKER_TIMEOUT_MS,
  type CodeRunResult,
  type TestCaseResult,
} from '../../lib/coding/runner';
import {
  CODING_LANGUAGES,
  getCodingLanguage,
  isCodingLanguageId,
  type CodingLanguageId,
} from '../../lib/coding/languages';
import {
  DRAFT_SAVE_DEBOUNCE_MS,
  resolveInitialLanguage,
  resolveLanguageCode,
  writeDraft,
} from '../../lib/coding/drafts';
import {
  readAttempts,
  recordAttempt,
  type CodingAttemptRecord,
} from '../../lib/coding/attempts';
import {
  requestFocusToggle,
  resetWorkspaceStarter,
  switchWorkspaceLanguage,
} from '../../lib/coding/workspace-state';
import { useOptionalUserSettings } from '@/features/settings/context/SettingsContext';
import {
  DEFAULT_DEVPULSE_SETTINGS,
  type ArenaEditorLanguage,
  type LearningDifficulty,
} from '@/features/settings/types';
import { FOCUS_RING, FOCUS_RING_DARK } from '../ui';
import {
  ALL_TOPICS,
  computeLedgerStats,
  DIFFICULTY_FILTERS,
  filterCodingChallenges,
  formatProblemNumber,
  isChallengeSolved,
  pickUnsolvedChallenge,
  STATUS_FILTERS,
  type DifficultyFilter,
  type StatusFilter,
} from './CodingStudioLedger';
import { CodingProgressRing } from './CodingProgressRing';
import { LazyCodeEditor } from './LazyCodeEditor';
import '../../styles/arena-ui.css';

type LeftTab = 'description' | 'hints' | 'submissions';
type MobilePane = 'problem' | 'code' | 'output';
type ConsoleTab = 'testcases' | 'results';
type RunStatus = 'idle' | 'running' | 'passed' | 'failed';
type ResizeAxis = 'vertical' | 'horizontal';

const LEFT_TABS: ReadonlyArray<{ id: LeftTab; label: string }> = [
  { id: 'description', label: 'Description' },
  { id: 'hints', label: 'Hints' },
  { id: 'submissions', label: 'Submissions' },
];

const MOBILE_PANES: ReadonlyArray<{ id: MobilePane; label: string }> = [
  { id: 'problem', label: 'Problem' },
  { id: 'code', label: 'Code' },
  { id: 'output', label: 'Output' },
];

const CONSOLE_TABS: ReadonlyArray<{ id: ConsoleTab; label: string }> = [
  { id: 'testcases', label: 'Testcases' },
  { id: 'results', label: 'Results' },
];

const MIN_LEFT_PERCENT = 28;
const MAX_LEFT_PERCENT = 68;
const DEFAULT_LEFT_PERCENT = 50;
const MIN_EDITOR_PERCENT = 25;
const MAX_EDITOR_PERCENT = 80;
const DEFAULT_EDITOR_PERCENT = 58;

const DIFFICULTY_PILL_CLASS: Record<CodingProblemDefinition['difficulty'], string> = {
  Easy: 'border-emerald-200/80 bg-emerald-50 text-emerald-700',
  Medium: 'border-amber-200/80 bg-amber-50 text-amber-700',
  Hard: 'border-rose-200/80 bg-rose-50 text-rose-700',
};

const ICON_BUTTON_CLASS = `inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--dp-text-secondary)] transition-colors duration-150 hover:bg-[var(--dp-inset-bg)] hover:text-[color:var(--dp-text)] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-[color:var(--dp-text-secondary)] motion-reduce:transition-none ${FOCUS_RING}`;

const DRAWER_DIFFICULTY_ACTIVE_CLASS: Record<DifficultyFilter, string> = {
  All: 'dp-btn-dark text-white shadow-xs',
  Easy: 'border-emerald-300 bg-emerald-50 text-emerald-700',
  Medium: 'border-amber-300 bg-amber-50 text-amber-700',
  Hard: 'border-rose-300 bg-rose-50 text-rose-700',
};

const DRAWER_DIFFICULTY_TEXT_CLASS: Record<
  CodingProblemDefinition['difficulty'],
  string
> = {
  Easy: 'text-emerald-600',
  Medium: 'text-amber-700',
  Hard: 'text-rose-700',
};

const DRAWER_ACTIVE_DIFFICULTY_TEXT_CLASS: Record<
  CodingProblemDefinition['difficulty'],
  string
> = {
  Easy: 'text-emerald-300',
  Medium: 'text-amber-300',
  Hard: 'text-rose-300',
};

function clampPercent(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** Maps the settings language onto an executable editor language. */
export function toCodingLanguage(language: ArenaEditorLanguage): CodingLanguageId {
  return isCodingLanguageId(language) ? language : 'javascript';
}

/** Maps the Arena learning difficulty preference onto the drawer filter. */
function toDifficultyFilter(difficulty: LearningDifficulty): DifficultyFilter {
  if (difficulty === 'intermediate') return 'Medium';
  if (difficulty === 'advanced') return 'Hard';
  return 'Easy';
}

function reconcileSubmitResult(
  runnerResult: CodeRunResult,
  outcome: Pick<SubmissionOutcome, 'passed' | 'checks'>,
): CodeRunResult {
  if (outcome.passed) {
    if (runnerResult.status === 'accepted') return runnerResult;
    const cases: TestCaseResult[] =
      outcome.checks.length > 0
        ? outcome.checks.map((check, index) => {
            const source = runnerResult.cases[index];
            return {
              id: source?.id ?? `${index}-check`,
              label: check.label,
              passed: check.passed,
              input: source?.input ?? `Check ${index + 1}`,
              expected: source?.expected ?? 'Required structure detected',
              actual: check.passed
                ? 'Detected'
                : (check.detail ?? 'Missing required structure'),
              ...(check.passed
                ? {}
                : { error: check.detail ?? 'Check did not pass.' }),
            };
          })
        : runnerResult.cases;
    const passedCount = cases.filter((item) => item.passed).length;
    return {
      ...runnerResult,
      status: 'accepted',
      passedCount,
      totalCount: cases.length,
      cases,
    };
  }
  if (runnerResult.status === 'accepted') {
    return {
      ...runnerResult,
      status: 'wrong_answer',
      passedCount: 0,
      cases: runnerResult.cases.map((item) => ({
        ...item,
        passed: false,
        actual: 'Rejected by submission validation',
        error: item.error ?? 'Submission validation rejected this solution.',
      })),
    };
  }
  return runnerResult;
}

function describeRunResult(result: CodeRunResult): {
  label: string;
  toneClass: string;
} {
  switch (result.status) {
    case 'accepted':
      return {
        label: `✓ Accepted · ${result.runtimeMs} ms · ${result.passedCount} / ${result.totalCount} passed`,
        toneClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      };
    case 'time_limit_exceeded':
      return {
        label: `⏱ Time Limit Exceeded (${JS_WORKER_TIMEOUT_MS} ms)`,
        toneClass: 'border-amber-200 bg-amber-50 text-amber-700',
      };
    case 'runtime_error':
      return {
        label: `✕ Runtime Error · ${result.passedCount} / ${result.totalCount} passed`,
        toneClass: 'border-rose-200 bg-rose-50 text-rose-700',
      };
    case 'wrong_answer':
    default:
      return {
        label: `✕ Wrong Answer · ${result.passedCount} / ${result.totalCount} passed`,
        toneClass: 'border-rose-200 bg-rose-50 text-rose-700',
      };
  }
}

function formatAttemptTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return iso;
  }
}

interface PromptSegments {
  problem: string;
  examples: string;
  constraints: string;
}

/** Splits the inline `Examples:` / `Constraints:` prose into readable blocks. */
function parsePromptDetails(details: string): PromptSegments {
  const trimmed = details.trim();
  const boundaries = (
    [
      { key: 'examples', regex: /\bExamples:\s*/i },
      { key: 'constraints', regex: /\bConstraints:\s*/i },
    ] as const
  )
    .map(({ key, regex }) => {
      const match = regex.exec(trimmed);
      return match
        ? { key, start: match.index, contentStart: match.index + match[0].length }
        : null;
    })
    .filter((entry): entry is { key: 'examples' | 'constraints'; start: number; contentStart: number } => entry !== null)
    .sort((a, b) => a.start - b.start);

  const segments: PromptSegments = {
    problem: trimmed.slice(0, boundaries[0]?.start ?? trimmed.length).trim(),
    examples: '',
    constraints: '',
  };

  boundaries.forEach((boundary, index) => {
    const next = boundaries[index + 1];
    segments[boundary.key] = trimmed
      .slice(boundary.contentStart, next?.start ?? trimmed.length)
      .trim();
  });

  return segments;
}

// Monospace chips for backticked tokens, calls, bracket literals, and bounds.
const INLINE_CODE_PATTERN =
  /(`[^`]+`|[A-Za-z_$][\w$]*(?:<[^>\n]+>)?\((?:[^()]|\([^()]*\))*\)|\[[^\[\]\n]+\]|-?\d[\d,^]*(?:\s*<=\s*[^;.\n]+?)(?=\s*(?:;|\.(?:\s|$)|$)))/g;

const INLINE_CODE_CLASS =
  'bg-slate-100 text-slate-900 font-mono text-[13px] px-1.5 py-0.5 rounded border border-slate-200/80';

function renderInlineCode(text: string): React.ReactNode {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  INLINE_CODE_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null = INLINE_CODE_PATTERN.exec(text);
  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0].startsWith('`') ? match[0].slice(1, -1) : match[0];
    nodes.push(
      <code key={`${match.index}-${raw}`} className={INLINE_CODE_CLASS}>
        {raw}
      </code>,
    );
    lastIndex = match.index + match[0].length;
    match = INLINE_CODE_PATTERN.exec(text);
  }
  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export interface CodingWorkspaceProps {
  challenge: CodingProblemDefinition;
  solved: boolean;
  onBack: () => void;
  challenges?: ReadonlyArray<CodingProblemDefinition>;
  onOpenChallenge?: (challengeId: string) => void;
  focusMode?: boolean;
  onFocusChange?: (focusMode: boolean) => void;
}

export const CodingWorkspace: React.FC<CodingWorkspaceProps> = ({
  challenge,
  solved,
  onBack,
  challenges,
  onOpenChallenge,
  focusMode,
  onFocusChange,
}) => {
  const { snapshot, submitChallenge } = useArena();
  const guard = useSubmissionGuard();
  const { submitting, coolingDown } = guard;
  const settingsContext = useOptionalUserSettings();
  const arenaSettings = settingsContext?.settings.arena;

  // Editor settings fall back to product defaults outside SettingsProvider so
  // isolated/SSR renders keep the familiar baseline behaviour.
  const preferredLanguage = arenaSettings
    ? toCodingLanguage(arenaSettings.defaultLanguage)
    : null;
  const editorFontSize =
    arenaSettings?.editorFontSize ??
    DEFAULT_DEVPULSE_SETTINGS.arena.editorFontSize;
  const editorTabSize =
    arenaSettings?.tabSize ?? DEFAULT_DEVPULSE_SETTINGS.arena.tabSize;
  const editorWordWrap =
    arenaSettings?.wordWrap ?? DEFAULT_DEVPULSE_SETTINGS.arena.wordWrap;
  const autoSaveDrafts =
    arenaSettings?.autoSaveDrafts ??
    DEFAULT_DEVPULSE_SETTINGS.arena.autoSaveDrafts;
  const learningDifficulty =
    arenaSettings?.learningDifficulty ??
    DEFAULT_DEVPULSE_SETTINGS.arena.learningDifficulty;
  const defaultDrawerDifficulty = toDifficultyFilter(learningDifficulty);

  const [language, setLanguage] = useState<CodingLanguageId>(() =>
    preferredLanguage ?? resolveInitialLanguage(challenge),
  );
  const [code, setCode] = useState<string>(() =>
    resolveLanguageCode(
      challenge,
      preferredLanguage ?? resolveInitialLanguage(challenge),
    ),
  );
  const [languageMenuOpen, setLanguageMenuOpen] = useState(false);
  const [highlightedLanguageIndex, setHighlightedLanguageIndex] = useState(() => {
    const index = CODING_LANGUAGES.findIndex((entry) => entry.id === language);
    return index >= 0 ? index : 0;
  });
  const languageDropdownRef = useRef<HTMLDivElement>(null);
  const languageTriggerRef = useRef<HTMLButtonElement>(null);
  const languageOptionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [leftTab, setLeftTab] = useState<LeftTab>('description');
  const [hintExpanded, setHintExpanded] = useState(false);
  const [mobilePane, setMobilePane] = useState<MobilePane>('problem');
  const [consoleTab, setConsoleTab] = useState<ConsoleTab>('testcases');
  const [runResult, setRunResult] = useState<CodeRunResult | null>(null);
  const [resultMode, setResultMode] = useState<'run' | 'submit' | null>(null);
  const [selectedTestCase, setSelectedTestCase] = useState(0);
  const [selectedResultCase, setSelectedResultCase] = useState(0);
  const [xpOutcome, setXpOutcome] = useState<{
    xpAwarded: number;
    alreadyClaimed: boolean;
  } | null>(null);
  const [runStatus, setRunStatus] = useState<RunStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [staticFallbackOutcome, setStaticFallbackOutcome] = useState<boolean>(false);
  const [announcement, setAnnouncement] = useState('');
  const [attempts, setAttempts] = useState<CodingAttemptRecord[]>(() =>
    readAttempts(challenge.id),
  );
  const [draftSaving, setDraftSaving] = useState(false);
  const [localFocusMode, setLocalFocusMode] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [leftPercent, setLeftPercent] = useState(DEFAULT_LEFT_PERCENT);
  const [editorPercent, setEditorPercent] = useState(DEFAULT_EDITOR_PERCENT);
  const [consoleCollapsed, setConsoleCollapsed] = useState(false);
  const [editorExpanded, setEditorExpanded] = useState(false);
  const [editorTheme, setEditorTheme] = useState<'dark' | 'light'>('dark');
  const [resizeAxis, setResizeAxis] = useState<ResizeAxis | null>(null);
  const [problemListOpen, setProblemListOpen] = useState(false);
  const [drawerSearch, setDrawerSearch] = useState('');
  const [drawerDifficulty, setDrawerDifficulty] =
    useState<DifficultyFilter>(defaultDrawerDifficulty);
  const [drawerStatus, setDrawerStatus] = useState<StatusFilter>('All');

  const autoSaveRef = useRef(autoSaveDrafts);
  autoSaveRef.current = autoSaveDrafts;
  const saveTimerRef = useRef<number | null>(null);
  const pendingDraftRef = useRef<{
    challengeId: string;
    language: CodingLanguageId;
    code: string;
  } | null>(null);
  const runRequestRef = useRef(0);
  const splitRef = useRef<HTMLDivElement>(null);
  const rightPaneRef = useRef<HTMLElement>(null);
  const problemListButtonRef = useRef<HTMLButtonElement>(null);
  const drawerPanelRef = useRef<HTMLElement>(null);
  const drawerReturnFocusRef = useRef<HTMLElement | null>(null);

  const isFocusMode = focusMode ?? localFocusMode;
  const isStaticFallback = challenge.dataSource === 'static-fallback';

  const cancelPendingDraft = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingDraftRef.current = null;
    setDraftSaving(false);
  }, []);

  const flushPendingDraft = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingDraftRef.current;
    if (pending) {
      if (autoSaveRef.current) {
        writeDraft(pending.challengeId, pending.language, pending.code);
      }
      pendingDraftRef.current = null;
    }
  }, []);

  const resetRunState = useCallback(() => {
    runRequestRef.current += 1;
    setRunResult(null);
    setResultMode(null);
    setSelectedTestCase(0);
    setSelectedResultCase(0);
    setXpOutcome(null);
    setStaticFallbackOutcome(false);
    setRunStatus('idle');
    setError(null);
    setConsoleTab('testcases');
  }, []);

  useEffect(
    () => () => {
      flushPendingDraft();
    },
    [flushPendingDraft],
  );

  useEffect(() => {
    if (autoSaveDrafts) return;
    cancelPendingDraft();
  }, [autoSaveDrafts, cancelPendingDraft]);

  useEffect(() => {
    setDrawerDifficulty(defaultDrawerDifficulty);
  }, [defaultDrawerDifficulty]);

  const handleFocusToggle = useCallback(() => {
    if (onFocusChange) {
      requestFocusToggle(isFocusMode, onFocusChange);
      return;
    }
    const next = requestFocusToggle(isFocusMode);
    setLocalFocusMode(next);
  }, [isFocusMode, onFocusChange]);

  const closeProblemList = useCallback(() => {
    setProblemListOpen(false);
    setDrawerSearch('');
    setDrawerDifficulty(defaultDrawerDifficulty);
    setDrawerStatus('All');
  }, [defaultDrawerDifficulty]);

  const openProblemList = useCallback(() => {
    setDrawerSearch('');
    setDrawerDifficulty(defaultDrawerDifficulty);
    setDrawerStatus('All');
    setProblemListOpen(true);
  }, [defaultDrawerDifficulty]);

  useEffect(() => {
    if (!problemListOpen) return;
    const active =
      typeof document !== 'undefined'
        ? (document.activeElement as HTMLElement | null)
        : null;
    drawerReturnFocusRef.current = active;
    const panel = drawerPanelRef.current;
    if (panel && typeof panel.focus === 'function') {
      try {
        panel.focus({ preventScroll: true });
      } catch {
        panel.focus();
      }
    }
    const body = typeof document !== 'undefined' ? document.body : null;
    const previousOverflow = body?.style?.overflow ?? '';
    if (body) body.style.overflow = 'hidden';
    return () => {
      if (body) body.style.overflow = previousOverflow;
      const target = drawerReturnFocusRef.current;
      drawerReturnFocusRef.current = null;
      const focusTarget =
        target && target !== body ? target : problemListButtonRef.current;
      if (focusTarget && typeof focusTarget.focus === 'function') {
        try {
          focusTarget.focus({ preventScroll: true });
        } catch {
          focusTarget.focus();
        }
      }
    };
  }, [problemListOpen]);

  useEffect(() => {
    if (!problemListOpen) return;
    const handleDrawerEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeProblemList();
      }
    };
    window.addEventListener('keydown', handleDrawerEscape);
    return () => window.removeEventListener('keydown', handleDrawerEscape);
  }, [closeProblemList, problemListOpen]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        event.key.toLowerCase() === 'f'
      ) {
        event.preventDefault();
        handleFocusToggle();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleFocusToggle]);

  useEffect(() => {
    if (!timerRunning) return;
    const intervalId = window.setInterval(() => {
      setElapsedSeconds((seconds) => seconds + 1);
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [timerRunning]);

  const toggleTimer = () => setTimerRunning((running) => !running);
  const resetTimer = () => {
    setTimerRunning(false);
    setElapsedSeconds(0);
  };
  const formattedTime = `${String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')}:${String(
    elapsedSeconds % 60,
  ).padStart(2, '0')}`;

  const beginResizeDrag = useCallback(
    (
      axis: ResizeAxis,
      event: React.PointerEvent<HTMLDivElement>,
      onMove: (clientX: number, clientY: number) => void,
    ) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      setResizeAxis(axis);
      const handleMove = (moveEvent: PointerEvent) => {
        onMove(moveEvent.clientX, moveEvent.clientY);
      };
      const handleEnd = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleEnd);
        window.removeEventListener('pointercancel', handleEnd);
        setResizeAxis((current) => (current === axis ? null : current));
      };
      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleEnd);
      window.addEventListener('pointercancel', handleEnd);
    },
    [],
  );

  const handleVerticalResizeStart = (event: React.PointerEvent<HTMLDivElement>) => {
    const container = splitRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0) return;
    beginResizeDrag('vertical', event, (clientX) => {
      const raw = ((clientX - rect.left) / rect.width) * 100;
      setLeftPercent(clampPercent(raw, MIN_LEFT_PERCENT, MAX_LEFT_PERCENT));
    });
  };

  const handleHorizontalResizeStart = (event: React.PointerEvent<HTMLDivElement>) => {
    const container = rightPaneRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.height <= 0) return;
    if (consoleCollapsed) setConsoleCollapsed(false);
    beginResizeDrag('horizontal', event, (_clientX, clientY) => {
      const raw = ((clientY - rect.top) / rect.height) * 100;
      setEditorPercent(clampPercent(raw, MIN_EDITOR_PERCENT, MAX_EDITOR_PERCENT));
    });
  };

  const handleVerticalResizeKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setLeftPercent((value) =>
        clampPercent(value - 2, MIN_LEFT_PERCENT, MAX_LEFT_PERCENT),
      );
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setLeftPercent((value) =>
        clampPercent(value + 2, MIN_LEFT_PERCENT, MAX_LEFT_PERCENT),
      );
    }
  };

  const handleHorizontalResizeKeyDown = (
    event: React.KeyboardEvent<HTMLDivElement>,
  ) => {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setEditorPercent((value) =>
        clampPercent(value - 2, MIN_EDITOR_PERCENT, MAX_EDITOR_PERCENT),
      );
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setEditorPercent((value) =>
        clampPercent(value + 2, MIN_EDITOR_PERCENT, MAX_EDITOR_PERCENT),
      );
    }
  };

  const handleCodeChange = useCallback(
    (nextCode: string) => {
      setCode(nextCode);
      if (!autoSaveRef.current) {
        pendingDraftRef.current = null;
        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
        }
        setDraftSaving(false);
        return;
      }
      pendingDraftRef.current = {
        challengeId: challenge.id,
        language,
        code: nextCode,
      };
      if (typeof window === 'undefined') {
        writeDraft(challenge.id, language, nextCode);
        return;
      }
      setDraftSaving(true);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        const pending = pendingDraftRef.current;
        if (pending) {
          writeDraft(pending.challengeId, pending.language, pending.code);
          pendingDraftRef.current = null;
        }
        setDraftSaving(false);
      }, DRAFT_SAVE_DEBOUNCE_MS);
    },
    [challenge.id, language],
  );

  const handleBlockedInput = useCallback((message: string) => {
    setAnnouncement(message);
  }, []);

  const handleLanguageChange = useCallback(
    (nextLanguage: CodingLanguageId) => {
      if (nextLanguage === language) return;
      cancelPendingDraft();
      resetRunState();
      const next = autoSaveRef.current
        ? switchWorkspaceLanguage({ language, code }, nextLanguage, challenge)
        : {
            language: nextLanguage,
            code: resolveLanguageCode(challenge, nextLanguage),
          };
      setLanguage(next.language);
      setCode(next.code);
      setAnnouncement(`Switched to ${getCodingLanguage(next.language).label}.`);
    },
    [cancelPendingDraft, challenge, code, language, resetRunState],
  );

  useEffect(() => {
    const index = CODING_LANGUAGES.findIndex((entry) => entry.id === language);
    if (index >= 0) setHighlightedLanguageIndex(index);
  }, [language]);

  useEffect(() => {
    if (submitting) setLanguageMenuOpen(false);
  }, [submitting]);

  useEffect(() => {
    if (!languageMenuOpen) return;
    if (typeof document === 'undefined') return;
    const handleOutsidePointerDown = (event: MouseEvent) => {
      const dropdown = languageDropdownRef.current;
      if (!dropdown) return;
      const target = event.target as Node | null;
      if (target && typeof dropdown.contains === 'function' && dropdown.contains(target)) {
        return;
      }
      setLanguageMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsidePointerDown);
    return () => document.removeEventListener('mousedown', handleOutsidePointerDown);
  }, [languageMenuOpen]);

  useEffect(() => {
    if (!languageMenuOpen) return;
    const option = languageOptionRefs.current[highlightedLanguageIndex];
    if (option && typeof option.focus === 'function') {
      try {
        option.focus({ preventScroll: true });
      } catch {
        option.focus();
      }
    }
  }, [highlightedLanguageIndex, languageMenuOpen]);

  const openLanguageMenu = useCallback(
    (startIndex?: number) => {
      if (submitting) return;
      const currentIndex = CODING_LANGUAGES.findIndex((entry) => entry.id === language);
      setHighlightedLanguageIndex(
        startIndex ?? (currentIndex >= 0 ? currentIndex : 0),
      );
      setLanguageMenuOpen(true);
    },
    [language, submitting],
  );

  const closeLanguageMenu = useCallback(() => {
    setLanguageMenuOpen(false);
  }, []);

  const selectLanguage = useCallback(
    (nextLanguage: CodingLanguageId) => {
      handleLanguageChange(nextLanguage);
      const nextIndex = CODING_LANGUAGES.findIndex((entry) => entry.id === nextLanguage);
      setHighlightedLanguageIndex(nextIndex >= 0 ? nextIndex : 0);
      setLanguageMenuOpen(false);
      const trigger = languageTriggerRef.current;
      if (trigger && typeof trigger.focus === 'function') {
        try {
          trigger.focus({ preventScroll: true });
        } catch {
          trigger.focus();
        }
      }
    },
    [handleLanguageChange],
  );

  const handleLanguageTriggerClick = useCallback(() => {
    if (submitting) return;
    if (languageMenuOpen) {
      closeLanguageMenu();
    } else {
      openLanguageMenu();
    }
  }, [closeLanguageMenu, languageMenuOpen, openLanguageMenu, submitting]);

  const handleLanguageDropdownKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const count = CODING_LANGUAGES.length;
      if (count === 0) return;
      if (event.key === 'Escape') {
        if (languageMenuOpen) {
          event.preventDefault();
          event.stopPropagation();
          closeLanguageMenu();
          const trigger = languageTriggerRef.current;
          if (trigger && typeof trigger.focus === 'function') {
            try {
              trigger.focus({ preventScroll: true });
            } catch {
              trigger.focus();
            }
          }
        }
        return;
      }
      if (submitting) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const currentIndex = Math.max(
          0,
          CODING_LANGUAGES.findIndex((entry) => entry.id === language),
        );
        if (!languageMenuOpen) {
          const startIndex =
            event.key === 'ArrowDown'
              ? currentIndex
              : (currentIndex - 1 + count) % count;
          openLanguageMenu(startIndex);
          return;
        }
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        setHighlightedLanguageIndex((index) => (index + delta + count) % count);
        return;
      }
      if (event.key === 'Enter') {
        if (!languageMenuOpen) {
          event.preventDefault();
          openLanguageMenu();
          return;
        }
        event.preventDefault();
        const option = CODING_LANGUAGES[highlightedLanguageIndex] ?? CODING_LANGUAGES[0];
        if (option) selectLanguage(option.id);
      }
    },
    [
      closeLanguageMenu,
      highlightedLanguageIndex,
      language,
      languageMenuOpen,
      openLanguageMenu,
      selectLanguage,
      submitting,
    ],
  );

  const handleResetStarter = useCallback(() => {
    cancelPendingDraft();
    resetRunState();
    const next = resetWorkspaceStarter(challenge, language);
    setCode(next.code);
    setAnnouncement(`Starter code restored for ${getCodingLanguage(language).label}.`);
  }, [cancelPendingDraft, challenge, language, resetRunState]);

  const appendAttempt = useCallback(
    (
      attemptPassed: boolean,
      passedCount: number,
      totalCount: number,
      runtimeMs: number,
      kind: 'run' | 'submit',
    ) => {
      const attempt: CodingAttemptRecord = {
        id: `${challenge.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        challengeId: challenge.id,
        language,
        passed: attemptPassed,
        passedCount,
        totalCount,
        runtimeMs: Math.max(1, Math.round(runtimeMs)),
        submittedAt: new Date().toISOString(),
        kind,
      };
      setAttempts(recordAttempt(attempt));
    },
    [challenge.id, language],
  );

  const runChecks = useCallback(async () => {
    if (submitting || coolingDown || runStatus === 'running') return;
    const requestId = runRequestRef.current + 1;
    runRequestRef.current = requestId;
    setRunStatus('running');
    setError(null);
    setXpOutcome(null);
    setSelectedResultCase(0);
    setConsoleTab('results');
    setConsoleCollapsed(false);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobilePane('output');
    }

    try {
      const result = await hybridCodeRunner.run({
        challenge,
        language,
        code,
        mode: 'run',
      });
      if (runRequestRef.current !== requestId) return;
      setRunResult(result);
      setResultMode('run');
      const accepted = result.status === 'accepted';
      setRunStatus(accepted ? 'passed' : 'failed');
      appendAttempt(
        accepted,
        result.passedCount,
        result.totalCount,
        result.runtimeMs,
        'run',
      );
      setAnnouncement(
        accepted
          ? `All ${result.totalCount} test cases passed.`
          : result.status === 'time_limit_exceeded'
            ? JS_WORKER_TIMEOUT_MESSAGE
            : `${result.passedCount} of ${result.totalCount} test cases passed.`,
      );
    } catch (runError) {
      if (runRequestRef.current !== requestId) return;
      setRunStatus('failed');
      const message =
        runError instanceof Error ? runError.message : 'Unable to run code.';
      setError(message);
      setAnnouncement('Run failed. Check the results console for details.');
    }
  }, [appendAttempt, challenge, code, coolingDown, language, runStatus, submitting]);

  const submit = async () => {
    const started = guard.begin();
    if (!started.allowed) {
      setError(started.message);
      setAnnouncement(started.message);
      setConsoleTab('results');
      setConsoleCollapsed(false);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setMobilePane('output');
      }
      return;
    }
    setError(null);
    const requestId = runRequestRef.current + 1;
    runRequestRef.current = requestId;
    setRunStatus('running');
    setXpOutcome(null);
    setStaticFallbackOutcome(false);
    setSelectedResultCase(0);
    setConsoleTab('results');
    setConsoleCollapsed(false);
    try {
      const runnerResult = await hybridCodeRunner.run({
        challenge,
        language,
        code,
        mode: 'submit',
      });
      if (isStaticFallback) {
        // Curated fallback problems have no Supabase row: run local checks
        // only and never claim server persistence or XP.
        if (runRequestRef.current !== requestId) return;
        const localPassed = runnerResult.status === 'accepted';
        const outcome = {
          passed: localPassed,
          xpAwarded: 0,
          alreadyClaimed: false,
          checks: [] as Array<{ label: string; passed: boolean; detail?: string }>,
          snapshot: snapshot as NonNullable<typeof snapshot>,
        };
        const result = reconcileSubmitResult(runnerResult, outcome);
        setRunResult(result);
        setResultMode('submit');
        setRunStatus(localPassed ? 'passed' : 'failed');
        setXpOutcome({ xpAwarded: 0, alreadyClaimed: false });
        setStaticFallbackOutcome(true);
        if (localPassed) guard.succeed();
        else guard.fail();
        appendAttempt(
          localPassed,
          result.passedCount,
          result.totalCount,
          result.runtimeMs,
          'submit',
        );
        setAnnouncement(
          localPassed
            ? 'Local checks passed. Static fallback problems are not saved to Supabase.'
            : 'Local checks need attention. Static fallback problems are not saved to Supabase.',
        );
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
          setMobilePane('output');
        }
        return;
      }
      const outcome = await submitChallenge({
        challengeId: challenge.id,
        code,
        language,
      });
      if (runRequestRef.current !== requestId) return;
      const result = reconcileSubmitResult(runnerResult, outcome);
      setRunResult(result);
      setResultMode('submit');
      setRunStatus(outcome.passed ? 'passed' : 'failed');
      setXpOutcome({
        xpAwarded: outcome.xpAwarded,
        alreadyClaimed: outcome.alreadyClaimed,
      });
      if (outcome.warning) setError(outcome.warning);
      if (outcome.passed) guard.succeed();
      else guard.fail();
      appendAttempt(
        outcome.passed,
        result.passedCount,
        result.totalCount,
        result.runtimeMs,
        'submit',
      );
      setAnnouncement(
        outcome.warning
          ? outcome.warning
          : outcome.passed
            ? `Submission recorded. All checks passed.${
                outcome.xpAwarded > 0
                  ? ` +${outcome.xpAwarded} XP awarded.`
                  : outcome.alreadyClaimed
                    ? ' This challenge was already rewarded.'
                    : ' No XP awarded.'
              }`
            : 'Submission recorded. Checks need attention.',
      );
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setMobilePane('output');
      }
    } catch {
      if (runRequestRef.current !== requestId) return;
      guard.fail();
      setRunStatus('failed');
      setError('The submission could not be saved on this device.');
      setAnnouncement('The submission could not be saved. You can try again.');
      setConsoleTab('results');
      setConsoleCollapsed(false);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setMobilePane('output');
      }
    }
  };

  const examples =
    challenge.sampleTestCases.length > 0
      ? challenge.sampleTestCases
      : challenge.testCases;
  const promptSegments = parsePromptDetails(challenge.promptDetails);
  const mentorHint = challenge.mentorHint || challenge.hint;

  const navigationList = challenges ?? [];
  const currentIndex = navigationList.findIndex((item) => item.id === challenge.id);
  const previousChallenge = currentIndex > 0 ? navigationList[currentIndex - 1] : null;
  const nextChallenge =
    currentIndex >= 0 && currentIndex < navigationList.length - 1
      ? navigationList[currentIndex + 1]
      : null;

  const handleShuffle = () => {
    if (!onOpenChallenge || navigationList.length === 0) return;
    const others = navigationList.filter((item) => item.id !== challenge.id);
    if (others.length === 0) return;
    const solvedIds = snapshot?.solvedChallengeIds ?? [];
    const pick =
      pickUnsolvedChallenge(others, solvedIds) ??
      others[Math.min(others.length - 1, Math.floor(Math.random() * others.length))];
    if (pick) onOpenChallenge(pick.id);
  };

  const snapshotSubmissions = snapshot?.submissions ?? [];
  const fallbackAttempts = useMemo<CodingAttemptRecord[]>(() => {
    const seen = new Set<string>();
    const entries: CodingAttemptRecord[] = [];
    for (const submission of snapshotSubmissions) {
      if (submission.challengeId !== challenge.id || seen.has(submission.id)) continue;
      seen.add(submission.id);
      entries.push({
        id: submission.id,
        challengeId: submission.challengeId,
        language: resolveInitialLanguage(challenge),
        passed: submission.passed,
        passedCount: submission.passed ? 1 : 0,
        totalCount: 1,
        runtimeMs: 0,
        submittedAt: submission.submittedAt,
        kind: 'submit',
      });
    }
    return entries;
  }, [challenge, snapshotSubmissions]);
  const historyAttempts = attempts.length > 0 ? attempts : fallbackAttempts;

  const drawerChallenges = useMemo<ReadonlyArray<CodingProblemDefinition>>(
    () => (challenges && challenges.length > 0 ? challenges : [challenge]),
    [challenge, challenges],
  );
  const drawerSolvedIds = useMemo<ReadonlyArray<string>>(() => {
    const ids = snapshot?.solvedChallengeIds ?? [];
    if (!solved || isChallengeSolved(challenge, ids)) return ids;
    return [...ids, challenge.id];
  }, [challenge, snapshot?.solvedChallengeIds, solved]);
  const drawerStats = useMemo(
    () => computeLedgerStats(drawerChallenges, drawerSolvedIds),
    [drawerChallenges, drawerSolvedIds],
  );
  const drawerFiltered = useMemo(
    () =>
      [
        ...filterCodingChallenges(drawerChallenges, drawerSolvedIds, {
          search: drawerSearch,
          difficulty: drawerDifficulty,
          status: drawerStatus,
          topic: ALL_TOPICS,
        }),
      ].sort((a, b) => a.number - b.number),
    [
      drawerChallenges,
      drawerDifficulty,
      drawerSearch,
      drawerSolvedIds,
      drawerStatus,
    ],
  );
  const drawerProgressLabel = `Problem list progress: ${drawerStats.solved} of ${drawerStats.total} solved`;

  const resetDrawerFilters = () => {
    setDrawerSearch('');
    setDrawerDifficulty(defaultDrawerDifficulty);
    setDrawerStatus('All');
  };

  const handleDrawerSelect = (challengeId: string) => {
    if (challengeId !== challenge.id) {
      onOpenChallenge?.(challengeId);
    }
    closeProblemList();
  };

  const handleDrawerKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeProblemList();
      return;
    }
    if (event.key !== 'Tab') return;
    const panel = drawerPanelRef.current;
    if (!panel) return;
    const focusable = Array.from(
      panel.querySelectorAll<HTMLElement>(
        'button, input, select, textarea, a[href], [tabindex]',
      ),
    ).filter(
      (element) =>
        !element.hasAttribute('disabled') &&
        element.getAttribute('tabindex') !== '-1',
    );
    if (focusable.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    const activeInside = active !== null && panel.contains(active);
    if (event.shiftKey) {
      if (active === first || active === panel || !activeInside) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || active === panel || !activeInside) {
      event.preventDefault();
      first.focus();
    }
  };

  const languageMeta = getCodingLanguage(language);
  const selectedExample = examples[selectedTestCase] ?? examples[0] ?? null;
  const resultStatusMeta = runResult ? describeRunResult(runResult) : null;
  const selectedResultCaseData = runResult
    ? (runResult.cases[selectedResultCase] ?? runResult.cases[0] ?? null)
    : null;
  const isSubmitAccepted =
    resultMode === 'submit' &&
    runStatus === 'passed' &&
    runResult?.status === 'accepted' &&
    xpOutcome !== null;

  const statusLabel =
    runStatus === 'running'
      ? 'Running checks…'
      : runStatus === 'passed'
        ? 'Passed'
        : runStatus === 'failed'
          ? 'Failed'
          : 'Ready';
  const statusDotClass =
    runStatus === 'running'
      ? 'bg-amber-500 animate-pulse motion-reduce:animate-none'
      : runStatus === 'passed'
        ? 'bg-emerald-500'
        : runStatus === 'failed'
          ? 'bg-rose-500'
          : 'bg-[color:var(--dp-text-muted)]';

  const splitStyle = {
    '--coding-left': `${leftPercent}%`,
    '--coding-editor': `${editorPercent}%`,
  } as React.CSSProperties;

  // Editor settings are scoped to this workspace because CodeMirror is loaded
  // lazily in a shared wrapper; CSS keeps the live surface in sync immediately.
  const editorSettingsStyle = `
    [data-coding-workspace="true"] .coding-codemirror .cm-editor {
      font-size: ${editorFontSize}px !important;
    }
    [data-coding-workspace="true"] .coding-codemirror .cm-editor .cm-content,
    [data-coding-workspace="true"] .coding-codemirror .cm-editor .cm-line {
      tab-size: ${editorTabSize};
      -moz-tab-size: ${editorTabSize};
      white-space: ${editorWordWrap ? 'pre-wrap' : 'pre'};
      ${editorWordWrap ? 'overflow-wrap: anywhere;' : ''}
    }
  `;

  return (
    <div
      className="coding-workspace flex min-w-0 flex-col gap-3"
      data-coding-workspace="true"
      data-focus-mode={isFocusMode ? 'true' : 'false'}
      data-resizing={resizeAxis ?? undefined}
      data-editor-font-size={editorFontSize}
      data-editor-tab-size={editorTabSize}
      data-editor-word-wrap={editorWordWrap ? 'true' : 'false'}
      data-editor-auto-save={autoSaveDrafts ? 'true' : 'false'}
      style={splitStyle}
    >
      <style>{editorSettingsStyle}</style>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>

      <section
        aria-label="Coding workspace controls"
        className="coding-workspace__toolbar dp-card relative z-20 flex shrink-0 flex-wrap items-center gap-2 rounded-2xl px-2.5 py-2 backdrop-blur sm:px-3 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-center lg:gap-2"
      >
        <div className="order-1 flex min-w-0 flex-1 flex-wrap items-center gap-1 lg:flex-none">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to all problems"
            title="Back to all problems"
            className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 font-label-sm text-[color:var(--dp-text-secondary)] transition-colors duration-150 hover:bg-[var(--dp-inset-bg)] hover:text-[color:var(--dp-text)] motion-reduce:transition-none ${FOCUS_RING}`}
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">All Problems</span>
          </button>

          <button
            ref={problemListButtonRef}
            type="button"
            onClick={openProblemList}
            aria-label="Problem List"
            aria-haspopup="dialog"
            aria-expanded={problemListOpen}
            aria-controls="coding-problem-list-drawer"
            title="Problem List"
            className={`dp-inset inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 font-label-sm text-[color:var(--dp-text-secondary)] transition-colors duration-150 hover:text-[color:var(--dp-text)] motion-reduce:transition-none ${FOCUS_RING}`}
          >
            <List className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">Problem List</span>
          </button>

          <span
            aria-hidden="true"
            className="mx-0.5 hidden h-4 w-px bg-[color:var(--dp-inset-border)] sm:inline-block"
          />

          <button
            type="button"
            onClick={() => {
              if (previousChallenge) onOpenChallenge?.(previousChallenge.id);
            }}
            disabled={!previousChallenge || !onOpenChallenge}
            aria-label={
              previousChallenge
                ? `Previous problem: ${previousChallenge.title}`
                : 'Previous problem'
            }
            title={previousChallenge ? previousChallenge.title : 'No previous problem'}
            className={ICON_BUTTON_CLASS}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (nextChallenge) onOpenChallenge?.(nextChallenge.id);
            }}
            disabled={!nextChallenge || !onOpenChallenge}
            aria-label={nextChallenge ? `Next problem: ${nextChallenge.title}` : 'Next problem'}
            title={nextChallenge ? nextChallenge.title : 'No next problem'}
            className={ICON_BUTTON_CLASS}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleShuffle}
            disabled={!onOpenChallenge || navigationList.length <= 1}
            aria-label="Shuffle problem"
            title="Shuffle problem"
            className={ICON_BUTTON_CLASS}
          >
            <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="order-3 flex w-full min-w-0 flex-wrap items-center justify-center gap-1.5 border-t border-[color:var(--dp-inset-border)] pt-2 lg:order-2 lg:w-auto lg:border-t-0 lg:pt-0">
          <button
            type="button"
            onClick={runChecks}
            disabled={submitting || coolingDown || runStatus === 'running'}
            aria-busy={runStatus === 'running'}
            aria-keyshortcuts="Control+Enter Meta+Enter"
            title="Run checks (Ctrl+Enter)"
            data-tooltip="Ctrl+Enter"
            className={`coding-shortcut-tip dp-inset inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-label-sm text-[color:var(--dp-text)] transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none ${FOCUS_RING}`}
          >
            {runStatus === 'running' ? (
              <Loader2
                className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : (
              <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            Run
          </button>

          <button
            type="button"
            onClick={() => {
              void submit();
            }}
            disabled={submitting || coolingDown}
            aria-busy={submitting}
            aria-keyshortcuts="Control+Shift+Enter Meta+Shift+Enter"
            title="Submit solution (Ctrl+Shift+Enter)"
            data-tooltip="Ctrl+Shift+Enter"
            className={`coding-shortcut-tip dp-btn-primary inline-flex h-8 items-center gap-1.5 px-3.5 font-label-sm text-white disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:brightness-100 motion-reduce:transition-none ${FOCUS_RING}`}
          >
            {submitting ? (
              <Loader2
                className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : (
              <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            {submitting ? 'Submitting…' : coolingDown ? 'Please wait…' : 'Submit'}
          </button>

          <div className="dp-inset inline-flex h-8 items-center rounded-full pl-0.5 pr-0.5 text-[color:var(--dp-text)]">
            <button
              type="button"
              onClick={toggleTimer}
              onDoubleClick={resetTimer}
              aria-label={`Practice timer ${formattedTime}, ${
                timerRunning ? 'running' : 'paused'
              }. Click to start or pause, double-click to reset.`}
              title="Click to start or pause · Double-click to reset"
              className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2 font-code text-[11px] tabular-nums text-[color:var(--dp-text)] transition-colors duration-150 hover:bg-[var(--dp-card-bg-solid)] motion-reduce:transition-none ${FOCUS_RING}`}
            >
              {timerRunning ? (
                <Pause className="h-3 w-3 text-[color:var(--dp-text)]" aria-hidden="true" />
              ) : (
                <Play className="h-3 w-3 text-[color:var(--dp-text)]" aria-hidden="true" />
              )}
              {formattedTime}
            </button>
            <button
              type="button"
              onClick={resetTimer}
              aria-label="Reset practice timer"
              title="Reset timer"
              className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-[color:var(--dp-text-muted)] transition-colors duration-150 hover:bg-[var(--dp-card-bg-solid)] hover:text-[color:var(--dp-text)] motion-reduce:transition-none ${FOCUS_RING}`}
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="order-2 flex min-w-0 shrink-0 flex-wrap items-center justify-end gap-1.5 lg:order-3 lg:justify-self-end">
          <button
            type="button"
            onClick={handleFocusToggle}
            aria-pressed={isFocusMode}
            aria-keyshortcuts="Alt+F"
            title={isFocusMode ? 'Exit focus mode (Alt+F)' : 'Enter focus mode (Alt+F)'}
            data-tooltip="Alt+F"
            className={`coding-shortcut-tip inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 font-label-sm transition-colors duration-150 motion-reduce:transition-none ${
              isFocusMode
                ? 'dp-btn-dark border-transparent text-white'
                : 'dp-inset border-transparent text-[color:var(--dp-text)] hover:bg-[var(--dp-card-bg-solid)]'
            } ${FOCUS_RING}`}
          >
            {isFocusMode ? (
              <Minimize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            Focus
          </button>

          {solved ? (
            <span className="inline-flex h-8 max-w-full min-w-0 items-center whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2.5 font-label-sm text-emerald-700">
              <span className="truncate">✓ Solved</span>
            </span>
          ) : isStaticFallback ? (
            <span
              title={`Local checks only · Seeded reward: +${challenge.xpReward} XP on first solve`}
              className="inline-flex h-8 max-w-full min-w-0 items-center whitespace-nowrap rounded-full border border-amber-200/80 bg-amber-50 px-2.5 font-label-sm text-amber-700"
            >
              <span className="truncate">
                {`Local checks only · Seeded reward: +${challenge.xpReward} XP on first solve`}
              </span>
            </span>
          ) : (
            <span className="dp-pill-xp inline-flex h-8 max-w-full min-w-0 items-center whitespace-nowrap px-2.5 font-label-sm tabular-nums">
              <span className="truncate">{`+${challenge.xpReward} XP on first solve`}</span>
            </span>
          )}
        </div>
      </section>

      {isStaticFallback && (
        <p
          role="status"
          data-coding-fallback="true"
          className="shrink-0 break-words rounded-xl border border-[color:var(--dp-inset-border)] bg-amber-50 px-3 py-1.5 font-label-sm text-amber-800"
        >
          Static fallback · {challenge.fallbackReason ?? 'This curated problem has no matching Supabase challenge row yet.'} Local checks run in your browser and submissions or XP are not saved to Supabase.
        </p>
      )}

      <div className="shrink-0 lg:hidden" role="tablist" aria-label="Workspace view">
        <div className="dp-inset grid grid-cols-3 gap-1 rounded-xl p-1">
          {MOBILE_PANES.map((pane) => {
            const active = mobilePane === pane.id;
            return (
              <button
                key={pane.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMobilePane(pane.id)}
                className={`inline-flex h-8 items-center justify-center rounded-lg font-label-sm transition-colors duration-150 motion-reduce:transition-none ${
                  active
                    ? 'dp-btn-dark shadow-xs'
                    : 'text-[color:var(--dp-text-secondary)] hover:text-[color:var(--dp-text)]'
                } ${FOCUS_RING}`}
              >
                {pane.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        ref={splitRef}
        className="coding-split flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row lg:items-stretch"
      >
        <section
          aria-label="Problem details"
          className={`coding-split__left dp-card ${
            mobilePane === 'problem' ? 'flex' : 'hidden'
          } min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl lg:flex`}
        >
          <div
            role="tablist"
            aria-label="Problem views"
            className="coding-tab-strip flex shrink-0 items-center gap-1 overflow-x-auto overflow-y-hidden border-b border-[color:var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-2 sm:px-3"
          >
            {LEFT_TABS.map((tab) => {
              const active = leftTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`coding-tab-${tab.id}`}
                  aria-selected={active}
                  aria-controls={`coding-panel-${tab.id}`}
                  onClick={() => setLeftTab(tab.id)}
                  className={`inline-flex h-10 shrink-0 items-center whitespace-nowrap border-b-2 px-2.5 font-label-sm transition-colors duration-150 motion-reduce:transition-none ${
                    active
                      ? 'border-[color:var(--dp-accent)] text-[color:var(--dp-text)]'
                      : 'border-transparent text-[color:var(--dp-text-secondary)] hover:text-[color:var(--dp-text)]'
                  } ${FOCUS_RING}`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="coding-prose min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
            {leftTab === 'description' && (
              <div
                role="tabpanel"
                id="coding-panel-description"
                aria-labelledby="coding-tab-description"
                className="flex flex-col gap-5"
              >
                <div className="min-w-0">
                  <h1 className="break-words text-xl font-bold tracking-tight text-slate-900">
                    {`${formatProblemNumber(challenge.number)} ${challenge.title}`}
                  </h1>
                  <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 font-label-sm ${
                        DIFFICULTY_PILL_CLASS[challenge.difficulty]
                      }`}
                    >
                      {challenge.difficulty}
                    </span>
                    <span className="dp-inset inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 font-label-sm text-[color:var(--dp-text-secondary)]">
                      {challenge.topic}
                    </span>
                    <span className="inline-flex items-center gap-1 font-label-sm tabular-nums text-[color:var(--dp-text-muted)]">
                      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {`${challenge.estimatedMinutes} min`}
                    </span>
                  </div>
                  <p className="mt-3 break-words text-[15px] leading-7 text-slate-800">
                    {challenge.description}
                  </p>
                </div>

                <section aria-label="Problem" className="flex flex-col gap-2">
                  <h2 className="text-base font-bold text-slate-900">Problem</h2>
                  <p className="break-words whitespace-pre-wrap text-[15px] leading-7 text-slate-800">
                    {renderInlineCode(promptSegments.problem)}
                  </p>
                </section>

                <section aria-label="Examples" className="flex flex-col gap-2.5">
                  <h2 className="text-base font-bold text-slate-900">Examples</h2>
                  {promptSegments.examples && (
                    <p className="break-words text-[15px] leading-7 text-slate-800">
                      {renderInlineCode(promptSegments.examples)}
                    </p>
                  )}
                  {examples.map((example, index) => (
                    <div
                      key={`${example.label}-${index}`}
                      className="dp-inset flex min-w-0 flex-col gap-2 rounded-xl p-3"
                    >
                      <span className="break-words text-sm font-bold text-slate-900">
                        {example.label}
                      </span>
                      <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2">
                        <dt className="pt-0.5 font-label-sm font-semibold uppercase tracking-wide text-slate-500">
                          Input
                        </dt>
                        <dd className="min-w-0 break-words whitespace-pre-wrap font-mono text-[13px] leading-6 text-slate-900">
                          {example.input}
                        </dd>
                        <dt className="pt-0.5 font-label-sm font-semibold uppercase tracking-wide text-slate-500">
                          Expected
                        </dt>
                        <dd className="min-w-0 break-words whitespace-pre-wrap font-mono text-[13px] leading-6 text-slate-900">
                          {example.expected}
                        </dd>
                        {example.explanation && (
                          <>
                            <dt className="pt-0.5 font-label-sm font-semibold uppercase tracking-wide text-slate-500">
                              Explanation
                            </dt>
                            <dd className="min-w-0 break-words whitespace-pre-wrap text-[13px] leading-6 text-slate-700">
                              {example.explanation}
                            </dd>
                          </>
                        )}
                      </dl>
                    </div>
                  ))}
                </section>

                <section aria-label="Constraints" className="flex flex-col gap-2">
                  <h2 className="text-base font-bold text-slate-900">Constraints</h2>
                  {promptSegments.constraints && (
                    <p className="break-words text-[15px] leading-7 text-slate-800">
                      {renderInlineCode(promptSegments.constraints)}
                    </p>
                  )}
                  <ul className="dp-inset flex flex-col gap-1.5 rounded-xl px-3.5 py-3">
                    {challenge.constraints.map((constraint) => (
                      <li
                        key={constraint}
                        className="flex items-start gap-2 break-words font-code text-[13px] leading-relaxed text-slate-700"
                      >
                        <span
                          className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400"
                          aria-hidden="true"
                        />
                        <span className="min-w-0">{renderInlineCode(constraint)}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                <div className="dp-inset rounded-xl">
                  <button
                    type="button"
                    onClick={() => setHintExpanded((value) => !value)}
                    aria-expanded={hintExpanded}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-3 text-left font-label-sm text-[color:var(--dp-text)] transition-colors duration-150 hover:bg-[var(--dp-card-bg-solid)] motion-reduce:transition-none ${FOCUS_RING}`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Lightbulb
                        className="h-4 w-4 shrink-0 text-amber-500"
                        aria-hidden="true"
                      />
                      {hintExpanded ? 'Hide mentor hint' : 'Show mentor hint'}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[color:var(--dp-text-muted)] transition-transform duration-150 motion-reduce:transition-none ${
                        hintExpanded ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {hintExpanded && (
                    <p className="break-words border-t border-[color:var(--dp-inset-border)] px-3.5 py-3 font-body-sm leading-relaxed text-[color:var(--dp-text-secondary)]">
                      {mentorHint}
                    </p>
                  )}
                </div>
              </div>
            )}

            {leftTab === 'hints' && (
              <div
                role="tabpanel"
                id="coding-panel-hints"
                aria-labelledby="coding-tab-hints"
                className="flex flex-col gap-3"
              >
                <div className="dp-inset rounded-xl p-4">
                  <h2 className="inline-flex items-center gap-2 font-title-md text-[color:var(--dp-text)]">
                    <Lightbulb
                      className="h-4 w-4 shrink-0 text-amber-500"
                      aria-hidden="true"
                    />
                    Mentor hint
                  </h2>
                  <p className="mt-2 break-words font-body-md leading-relaxed text-[color:var(--dp-text-secondary)]">
                    {mentorHint}
                  </p>
                </div>
                <p className="break-words font-body-sm text-[color:var(--dp-text-muted)]">
                  Use the hint to unblock your approach, then return to the code pane and
                  implement it yourself.
                </p>
              </div>
            )}

            {leftTab === 'submissions' && (
              <div
                role="tabpanel"
                id="coding-panel-submissions"
                aria-labelledby="coding-tab-submissions"
                className="flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-title-md text-[color:var(--dp-text)]">Local attempts</h2>
                  {historyAttempts.length > 0 && (
                    <span className="font-label-sm text-[color:var(--dp-text-muted)]">
                      {`${historyAttempts.length} recorded`}
                    </span>
                  )}
                </div>
                {historyAttempts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[color:var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-4 py-8 text-center">
                    <History className="h-5 w-5 text-[color:var(--dp-text-muted)]" aria-hidden="true" />
                    <p className="font-title-md text-[color:var(--dp-text)]">No submissions yet</p>
                    <p className="max-w-xs break-words font-body-sm text-[color:var(--dp-text-secondary)]">
                      Run or submit your solution to start a local attempt history for this
                      problem.
                    </p>
                  </div>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {historyAttempts.map((attempt) => {
                      const attemptLanguage = getCodingLanguage(attempt.language);
                      return (
                        <li
                          key={attempt.id}
                          className="dp-inset flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2.5"
                        >
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-label-sm ${
                                attempt.passed
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-rose-200 bg-rose-50 text-rose-700'
                              }`}
                            >
                              {attempt.passed ? (
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <XCircle className="h-3 w-3" aria-hidden="true" />
                              )}
                              {attempt.passed ? 'Passed' : 'Failed'}
                            </span>
                            <span className="rounded-full border border-[color:var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-2 py-0.5 font-label-sm text-[color:var(--dp-text-secondary)]">
                              {attemptLanguage.label}
                            </span>
                            <span className="font-label-sm tabular-nums text-[color:var(--dp-text-secondary)]">
                              {`${attempt.passedCount}/${attempt.totalCount} passed`}
                            </span>
                            <span className="font-code text-[11px] tabular-nums text-[color:var(--dp-text-muted)]">
                              {attempt.runtimeMs > 0 ? `${attempt.runtimeMs} ms` : '— ms'}
                            </span>
                          </div>
                          <time
                            dateTime={attempt.submittedAt}
                            className="font-label-sm tabular-nums text-[color:var(--dp-text-muted)]"
                          >
                            {formatAttemptTime(attempt.submittedAt)}
                          </time>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </section>

        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize problem and code panes"
          aria-valuemin={MIN_LEFT_PERCENT}
          aria-valuemax={MAX_LEFT_PERCENT}
          aria-valuenow={Math.round(leftPercent)}
          tabIndex={0}
          data-dragging={resizeAxis === 'vertical' ? 'true' : undefined}
          onPointerDown={handleVerticalResizeStart}
          onDoubleClick={() => setLeftPercent(DEFAULT_LEFT_PERCENT)}
          onKeyDown={handleVerticalResizeKeyDown}
          title="Drag to resize · Double-click to reset"
          className="coding-split__v-handle group"
        >
          <span className="coding-split__grip" aria-hidden="true" />
        </div>

        <section
          ref={rightPaneRef}
          aria-label="Code editor and test console"
          data-coding-editor-pane="true"
          data-status={runStatus}
          data-console-collapsed={consoleCollapsed ? 'true' : 'false'}
          data-editor-expanded={editorExpanded ? 'true' : 'false'}
          className={`coding-right ${
            mobilePane === 'problem' ? 'hidden' : 'flex'
          } min-h-0 min-w-0 flex-1 flex-col lg:flex`}
        >
          <div
            className={`coding-editor-card dp-card-obsidian relative min-h-0 min-w-0 flex-col overflow-hidden text-white ${
              mobilePane === 'output' ? 'hidden' : 'flex'
            } lg:flex`}
          >
            <div className="coding-status-strip" data-status={runStatus} aria-hidden="true" />

            <div className="flex shrink-0 min-w-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[rgba(255,255,255,0.05)] px-2.5 py-1.5 sm:px-3">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <div
                  ref={languageDropdownRef}
                  onKeyDown={handleLanguageDropdownKeyDown}
                  className="relative inline-flex min-w-0 items-center"
                >
                  <button
                    ref={languageTriggerRef}
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={languageMenuOpen}
                    aria-controls="coding-language-menu"
                    aria-label="Programming language"
                    disabled={submitting}
                    onClick={handleLanguageTriggerClick}
                    className={`inline-flex h-8 max-w-full items-center gap-1.5 rounded-lg border border-white/15 bg-[rgba(255,255,255,0.1)] px-2.5 font-label-sm text-white transition-colors duration-150 hover:border-white/30 hover:bg-[rgba(255,255,255,0.15)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--dp-accent)] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none ${FOCUS_RING_DARK}`}
                  >
                    <Code2
                      className="h-3.5 w-3.5 shrink-0 text-white/60"
                      aria-hidden="true"
                    />
                    <span className="truncate">{languageMeta.label}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 text-white/60 transition-transform duration-150 motion-reduce:transition-none ${
                        languageMenuOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  <div
                    id="coding-language-menu"
                    role="listbox"
                    aria-label="Available programming languages"
                    hidden={!languageMenuOpen}
                    style={{ backgroundColor: '#262626' }}
                    className="absolute left-0 top-full z-50 mt-1.5 w-44 overflow-hidden rounded-xl border border-white/10 bg-neutral-900 p-1 shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
                  >
                    {CODING_LANGUAGES.map((option, index) => {
                      const selected = option.id === language;
                      const highlighted = index === highlightedLanguageIndex;
                      return (
                        <button
                          key={option.id}
                          ref={(element) => {
                            languageOptionRefs.current[index] = element;
                          }}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          tabIndex={-1}
                          data-language-option={option.id}
                          onMouseEnter={() => setHighlightedLanguageIndex(index)}
                          onClick={() => selectLanguage(option.id)}
                          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-label-sm transition-colors duration-100 hover:bg-white/10 motion-reduce:transition-none ${
                            highlighted
                              ? 'bg-white/10 text-white'
                              : 'text-white/80 hover:text-white'
                          }`}
                        >
                          <span
                            className="inline-flex h-4 w-4 shrink-0 items-center justify-center text-[11px] text-emerald-400"
                            aria-hidden="true"
                          >
                            {selected ? '✓' : ''}
                          </span>
                          <span className="min-w-0 truncate">{option.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleResetStarter}
                  disabled={submitting}
                  title="Reset starter code for the active language"
                  aria-label={`Reset ${languageMeta.label} starter code`}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2 font-label-sm text-white/75 transition-colors duration-150 hover:bg-[rgba(255,255,255,0.1)] hover:text-white disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none ${FOCUS_RING_DARK}`}
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Reset starter
                </button>
              </div>

              <div className="flex min-w-0 items-center gap-1">
                <span
                  className="coding-draft-indicator inline-flex items-center whitespace-nowrap px-1 font-label-sm text-white/60"
                  data-draft-saving={draftSaving ? 'true' : 'false'}
                >
                  {!autoSaveDrafts
                    ? '• Auto-save off'
                    : draftSaving
                      ? '• Saving draft…'
                      : '• Draft saved'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setEditorTheme((current) => (current === 'dark' ? 'light' : 'dark'))
                  }
                  aria-label={
                    editorTheme === 'dark'
                      ? 'Switch editor to light theme'
                      : 'Switch editor to dark theme'
                  }
                  title={
                    editorTheme === 'dark'
                      ? 'Switch to light editor'
                      : 'Switch to dark editor'
                  }
                  aria-pressed={editorTheme === 'light'}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/75 transition-colors duration-150 hover:bg-[rgba(255,255,255,0.1)] hover:text-white motion-reduce:transition-none ${FOCUS_RING_DARK}`}
                >
                  {editorTheme === 'dark' ? (
                    <Sun className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Moon className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setEditorExpanded((value) => !value)}
                  aria-label={editorExpanded ? 'Collapse code editor' : 'Expand code editor'}
                  title={editorExpanded ? 'Collapse code editor' : 'Expand code editor'}
                  aria-pressed={editorExpanded}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/75 transition-colors duration-150 hover:bg-[rgba(255,255,255,0.1)] hover:text-white motion-reduce:transition-none ${FOCUS_RING_DARK}`}
                >
                  {editorExpanded ? (
                    <Minimize2 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <LazyCodeEditor
              value={code}
              language={language}
              onChange={handleCodeChange}
              onRunShortcut={runChecks}
              onSubmitShortcut={() => {
                void submit();
              }}
              readOnly={submitting}
              ariaLabel={`${languageMeta.label} code editor for ${challenge.title}`}
              onBlocked={handleBlockedInput}
              theme={editorTheme}
            />
          </div>

          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize code editor and test console"
            aria-valuemin={MIN_EDITOR_PERCENT}
            aria-valuemax={MAX_EDITOR_PERCENT}
            aria-valuenow={Math.round(editorPercent)}
            tabIndex={editorExpanded ? -1 : 0}
            data-dragging={resizeAxis === 'horizontal' ? 'true' : undefined}
            onPointerDown={handleHorizontalResizeStart}
            onDoubleClick={() => setEditorPercent(DEFAULT_EDITOR_PERCENT)}
            onKeyDown={handleHorizontalResizeKeyDown}
            title="Drag to resize · Double-click to reset"
            className="coding-split__h-handle group"
          >
            <span className="coding-split__grip coding-split__grip--h" aria-hidden="true" />
            <button
              type="button"
              onPointerDown={(event) => event.stopPropagation()}
              onDoubleClick={(event) => event.stopPropagation()}
              onClick={() => setConsoleCollapsed((value) => !value)}
              aria-expanded={!consoleCollapsed}
              aria-label={consoleCollapsed ? 'Expand test console' : 'Collapse test console'}
              title={consoleCollapsed ? 'Expand test console' : 'Collapse test console'}
              className={`dp-card absolute right-1 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-[color:var(--dp-text-secondary)] shadow-xs transition-colors duration-150 hover:text-[color:var(--dp-text)] motion-reduce:transition-none ${FOCUS_RING}`}
            >
              {consoleCollapsed ? (
                <ChevronUp className="h-3 w-3" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3 w-3" aria-hidden="true" />
              )}
            </button>
          </div>

          <div
            data-collapsed={consoleCollapsed ? 'true' : 'false'}
            className={`coding-console dp-card min-h-0 min-w-0 flex-col overflow-hidden text-[color:var(--dp-text)] ${
              mobilePane === 'output' ? 'flex' : 'hidden'
            } lg:flex lg:flex-1`}
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[color:var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-3 pt-1.5 sm:px-4">
              <div
                role="tablist"
                aria-label="Console views"
                className="flex items-center gap-4"
              >
                {CONSOLE_TABS.map((tab) => {
                  const active = consoleTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setConsoleTab(tab.id)}
                      className={`-mb-px inline-flex h-9 items-center border-b-2 font-label-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--dp-accent)] motion-reduce:transition-none ${
                        active
                          ? 'border-[color:var(--dp-accent)] text-[color:var(--dp-text)]'
                          : 'border-transparent text-[color:var(--dp-text-secondary)] hover:text-[color:var(--dp-text)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
              <span className="hidden shrink-0 font-code text-[10px] uppercase tracking-wide text-[color:var(--dp-text-muted)] sm:inline">
                Console
              </span>
            </div>

            <div className="coding-console__body min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4">
              {consoleTab === 'testcases' ? (
                <div
                  role="tabpanel"
                  aria-label="Testcases"
                  className="flex flex-col gap-2.5"
                >
                  <div
                    role="group"
                    aria-label="Sample test cases"
                    className="flex flex-wrap gap-1.5"
                  >
                    {examples.map((testCase, index) => {
                      const active = selectedTestCase === index;
                      return (
                        <button
                          key={`${testCase.label}-${index}`}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSelectedTestCase(index)}
                          className={`inline-flex h-8 items-center rounded-full border px-3 font-label-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--dp-accent)] motion-reduce:transition-none ${
                            active
                              ? 'dp-btn-dark text-white shadow-xs'
                              : 'dp-inset text-[color:var(--dp-text-secondary)] hover:text-[color:var(--dp-text)]'
                          }`}
                        >
                          {`Case ${index + 1}`}
                        </button>
                      );
                    })}
                  </div>
                  {selectedExample && (
                    <div className="dp-inset flex min-w-0 flex-col gap-2 rounded-xl p-3 font-code text-xs">
                      <span className="break-words font-medium text-[color:var(--dp-text)]">
                        {selectedExample.label}
                      </span>
                      <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5">
                        <dt className="font-label-sm uppercase tracking-wide text-[color:var(--dp-text-muted)]">
                          Input
                        </dt>
                        <dd className="min-w-0 break-words whitespace-pre-wrap text-[color:var(--dp-text)]">
                          {selectedExample.input}
                        </dd>
                        <dt className="font-label-sm uppercase tracking-wide text-[color:var(--dp-text-muted)]">
                          Expected Output
                        </dt>
                        <dd className="min-w-0 break-words whitespace-pre-wrap text-emerald-700">
                          {selectedExample.expected}
                        </dd>
                      </dl>
                    </div>
                  )}
                </div>
              ) : (
                <div role="tabpanel" aria-label="Results" className="flex flex-col gap-3">
                  {error && (
                    <p
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 font-body-sm text-rose-700"
                    >
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 break-words">{error}</span>
                    </p>
                  )}

                  {runResult && resultStatusMeta ? (
                    <>
                      <div
                        role="status"
                        aria-live="polite"
                        data-result-status={runResult.status}
                        data-execution-mode={runResult.executionMode}
                        className={`coding-result-status flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 font-label-sm ${resultStatusMeta.toneClass}`}
                      >
                        <span className="min-w-0 break-words tabular-nums">
                          {resultStatusMeta.label}
                        </span>
                        <span className="shrink-0 rounded-full border border-[color:var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-2 py-0.5 font-code text-[10px] uppercase tracking-wide text-[color:var(--dp-text-secondary)]">
                          {runResult.executionMode === 'web-worker'
                            ? 'Web Worker'
                            : runResult.executionMode === 'remote-judge0'
                              ? 'Judge0'
                              : 'Static check'}
                        </span>
                      </div>
                      <p className="break-words font-code text-[11px] leading-relaxed text-[color:var(--dp-text-secondary)]">
                        {runResult.summaryNote}
                      </p>

                      <div
                        role="group"
                        aria-label="Case results"
                        className="flex flex-wrap gap-1.5"
                      >
                        {runResult.cases.map((item, index) => {
                          const active = selectedResultCaseData?.id === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setSelectedResultCase(index)}
                              style={{ animationDelay: `${Math.min(index, 10) * 45}ms` }}
                              className={`coding-result-case-pill inline-flex h-8 items-center rounded-full border px-3 font-label-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--dp-accent)] motion-reduce:transition-none ${
                                item.passed
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-rose-200 bg-rose-50 text-rose-700'
                              } ${active ? 'ring-1 ring-[color:var(--dp-accent)]' : 'hover:border-[color:var(--dp-accent-border)]'}`}
                            >
                              {`Case ${index + 1}: ${item.passed ? 'Passed ✓' : 'Failed ✕'}`}
                            </button>
                          );
                        })}
                      </div>

                      {selectedResultCaseData && (
                        <dl
                          aria-label={`Details for ${selectedResultCaseData.label}`}
                          className="coding-result-detail dp-inset grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 rounded-xl p-3 font-code text-xs text-[color:var(--dp-text)]"
                        >
                          <dt className="font-label-sm uppercase tracking-wide text-[color:var(--dp-text-muted)]">
                            Input
                          </dt>
                          <dd className="min-w-0 break-words whitespace-pre-wrap text-[color:var(--dp-text)]">
                            {selectedResultCaseData.input}
                          </dd>
                          <dt className="font-label-sm uppercase tracking-wide text-[color:var(--dp-text-muted)]">
                            Expected
                          </dt>
                          <dd className="min-w-0 break-words whitespace-pre-wrap text-emerald-700">
                            {selectedResultCaseData.expected}
                          </dd>
                          <dt className="font-label-sm uppercase tracking-wide text-[color:var(--dp-text-muted)]">
                            Actual
                          </dt>
                          <dd
                            className={`min-w-0 break-words whitespace-pre-wrap ${
                              selectedResultCaseData.passed
                                ? 'text-[color:var(--dp-text)]'
                                : 'text-rose-700'
                            }`}
                          >
                            {selectedResultCaseData.actual}
                          </dd>
                          <dt className="font-label-sm uppercase tracking-wide text-[color:var(--dp-text-muted)]">
                            Status
                          </dt>
                          <dd
                            className={
                              selectedResultCaseData.passed
                                ? 'text-emerald-700'
                                : 'text-rose-700'
                            }
                          >
                            {selectedResultCaseData.passed
                              ? 'Passed'
                              : selectedResultCaseData.error
                                ? `Failed — ${selectedResultCaseData.error}`
                                : 'Failed'}
                          </dd>
                        </dl>
                      )}
                    </>
                  ) : (
                    <div className="dp-inset flex flex-col items-center justify-center gap-1.5 rounded-xl border-dashed px-4 py-8 text-center">
                      <p className="font-title-md text-[color:var(--dp-text)]">No results yet</p>
                      <p className="max-w-xs break-words font-body-sm text-[color:var(--dp-text-secondary)]">
                        Run your code to see check results, or submit when you are ready.
                      </p>
                    </div>
                  )}

                  {isSubmitAccepted && xpOutcome && (
                    <div className="coding-result-footer flex flex-col gap-2 border-t border-[color:var(--dp-inset-border)] pt-3 sm:flex-row sm:items-center sm:justify-between">
                      <p className="min-w-0 break-words font-label-sm text-emerald-700">
                        {staticFallbackOutcome
                          ? 'Static fallback · Local checks passed · Not saved to Supabase'
                          : xpOutcome.xpAwarded > 0
                            ? `Challenge Accepted · +${xpOutcome.xpAwarded} XP earned`
                            : xpOutcome.alreadyClaimed
                              ? 'Challenge Accepted · Already solved'
                              : 'Challenge Accepted'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          if (nextChallenge) onOpenChallenge?.(nextChallenge.id);
                        }}
                        disabled={!nextChallenge || !onOpenChallenge}
                        className={`dp-btn-primary inline-flex h-9 shrink-0 items-center justify-center gap-1.5 px-4 font-label-sm text-white disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0 disabled:hover:brightness-100 motion-reduce:transition-none ${FOCUS_RING}`}
                      >
                        Next Challenge
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div
              data-coding-status-bar="true"
              className="coding-console__footer flex shrink-0 items-center justify-between gap-2 border-t border-[color:var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-3 py-1.5 font-label-sm text-[color:var(--dp-text-secondary)] sm:px-4"
            >
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDotClass}`}
                  aria-hidden="true"
                />
                <span className="truncate">{statusLabel}</span>
              </span>
              <span className="hidden truncate font-code text-[11px] text-[color:var(--dp-text-muted)] sm:inline">
                {languageMeta.label}
              </span>
            </div>
          </div>
        </section>
      </div>

      {problemListOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="coding-drawer fixed inset-0 z-[100]"
            data-coding-drawer-root="true"
          >
            <div
              data-coding-drawer-backdrop="true"
              aria-hidden="true"
              onClick={closeProblemList}
              className="coding-drawer__backdrop fixed inset-0 bg-slate-900/45 backdrop-blur-[2px]"
            />
            <aside
              ref={drawerPanelRef}
              id="coding-problem-list-drawer"
              role="dialog"
              aria-modal="true"
              aria-labelledby="coding-problem-list-title"
              tabIndex={-1}
              onKeyDown={handleDrawerKeyDown}
              data-coding-drawer="true"
              className="coding-drawer__panel fixed inset-y-0 left-0 flex w-[380px] max-w-[92vw] flex-col overflow-hidden bg-white shadow-2xl border-r border-slate-200 text-slate-900 outline-none sm:w-[440px]"
            >
              <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3.5 py-3">
                <div className="flex min-w-0 items-center gap-1">
                  <h2
                    id="coding-problem-list-title"
                    className="truncate text-base font-bold text-slate-900"
                  >
                    Problem List
                  </h2>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <div
                    role="group"
                    aria-label={drawerProgressLabel}
                    className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 py-0.5 pl-1 pr-2"
                  >
                    <CodingProgressRing
                      value={drawerStats.solved}
                      total={drawerStats.total}
                      size={26}
                      strokeWidth={3.25}
                      ariaLabel={drawerProgressLabel}
                    />
                    <span className="font-label-sm text-[11px] tabular-nums text-slate-600">
                      {drawerStats.solved} / {drawerStats.total}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={closeProblemList}
                    aria-label="Close problem list"
                    title="Close problem list"
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 motion-reduce:transition-none ${FOCUS_RING}`}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </header>

              <div className="shrink-0 border-b border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={drawerSearch}
                    onChange={(event) => setDrawerSearch(event.target.value)}
                    placeholder="Search problems..."
                    aria-label="Search problems"
                    className={`dp-input h-8 w-full bg-white pl-8 pr-2.5 font-body-sm text-slate-900 placeholder:text-slate-400 ${FOCUS_RING}`}
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <div
                    role="group"
                    aria-label="Filter by difficulty"
                    className="flex flex-wrap items-center gap-1"
                  >
                    {DIFFICULTY_FILTERS.map((difficulty) => {
                      const active = drawerDifficulty === difficulty;
                      return (
                        <button
                          key={difficulty}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setDrawerDifficulty(difficulty)}
                          className={`inline-flex h-7 items-center rounded-full border px-2.5 font-label-sm text-[11px] transition-colors duration-150 motion-reduce:transition-none ${
                            active
                              ? DRAWER_DIFFICULTY_ACTIVE_CLASS[difficulty]
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                          } ${FOCUS_RING}`}
                        >
                          {difficulty}
                        </button>
                      );
                    })}
                  </div>
                  <div
                    role="group"
                    aria-label="Filter by status"
                    className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 p-0.5"
                  >
                    {STATUS_FILTERS.map((status) => {
                      const active = drawerStatus === status;
                      return (
                        <button
                          key={status}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setDrawerStatus(status)}
                          className={`inline-flex h-6 items-center rounded-full px-2 font-label-sm text-[11px] transition-colors duration-150 motion-reduce:transition-none ${
                            active
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          } ${FOCUS_RING}`}
                        >
                          {status}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="coding-drawer__list min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
                {drawerFiltered.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
                    <span
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400"
                      aria-hidden="true"
                    >
                      <Search className="h-4 w-4" />
                    </span>
                    <p className="text-base font-bold text-slate-900">
                      No problems match these filters
                    </p>
                    <p className="max-w-xs break-words font-body-sm text-slate-600">
                      Try a different search or difficulty, or reset the filters to see all{' '}
                      {drawerChallenges.length} problems.
                    </p>
                    <button
                      type="button"
                      onClick={resetDrawerFilters}
                      className={`mt-1 inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 font-label-sm text-slate-900 transition-colors duration-150 hover:bg-slate-50 motion-reduce:transition-none ${FOCUS_RING}`}
                    >
                      <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Reset filters
                    </button>
                  </div>
                ) : (
                  <ul className="flex flex-col gap-0.5" aria-label="Problems">
                    {drawerFiltered.map((item) => {
                      const isActive = item.id === challenge.id;
                      const isSolved = isChallengeSolved(item, drawerSolvedIds);
                      return (
                        <li key={item.id} className="min-w-0">
                          <button
                            type="button"
                            onClick={() => handleDrawerSelect(item.id)}
                            aria-current={isActive ? 'true' : undefined}
                            data-challenge-id={item.id}
                            data-difficulty={item.difficulty}
                            data-solved={isSolved ? 'true' : 'false'}
                            data-active={isActive ? 'true' : 'false'}
                            data-source={item.dataSource ?? 'unknown'}
                            className={`coding-drawer__row group flex w-full min-w-0 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--dp-accent)] motion-reduce:transition-none ${
                              isActive
                                ? 'bg-slate-900 text-white shadow-sm'
                                : 'text-slate-900 hover:bg-slate-100'
                            }`}
                          >
                            {isSolved ? (
                              <CheckCircle2
                                className={`h-4 w-4 shrink-0 ${
                                  isActive ? 'text-emerald-300' : 'text-emerald-500'
                                }`}
                                aria-hidden="true"
                              />
                            ) : (
                              <Circle
                                className={`h-4 w-4 shrink-0 ${
                                  isActive ? 'text-white/55' : 'text-slate-400'
                                }`}
                                aria-hidden="true"
                              />
                            )}
                            <span className="sr-only">
                              {isSolved ? 'Solved' : 'Unsolved'}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-label-sm font-semibold">
                                {`${formatProblemNumber(item.number)} ${item.title}`}
                              </span>
                            </span>
                            <span
                              className={`shrink-0 whitespace-nowrap font-label-sm font-medium ${
                                isActive
                                  ? DRAWER_ACTIVE_DIFFICULTY_TEXT_CLASS[item.difficulty]
                                  : DRAWER_DIFFICULTY_TEXT_CLASS[item.difficulty]
                              }`}
                            >
                              {item.difficulty}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3.5 py-2 font-label-sm text-[11px] text-slate-500">
                <span className="truncate">Click a problem to switch</span>
                <span className="shrink-0 font-code text-[10px] uppercase tracking-wide">
                  Esc to close
                </span>
              </div>
            </aside>
          </div>,
          document.body,
        )}
    </div>
  );
};
