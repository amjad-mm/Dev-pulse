import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArenaProvider, useArena } from '../store/arena-store';
import { useArenaNavigation, type ArenaMode } from '../hooks/useArenaNavigation';
import { DashboardMode } from '../components/DashboardMode';
import { TypingArena } from '../components/TypingArena';
import { CodingArena } from '../components/CodingArena';
import { ChoiceArena } from '../components/ChoiceArena';
import { LeaderboardArena } from '../components/LeaderboardArena';
import { LiveBattleArena } from '../components/LiveBattleArena';
import { ARENA_WINTER_ENABLED } from '../components/ArenaSnowfall';
import {
  Banner,
  ConfirmDialog,
  FOCUS_RING,
  Panel,
  Pill,
  PrimaryButton,
  SecondaryButton,
} from '../components/ui';
import { viewerRank } from '../store/arena-selectors';

const NAV_ITEMS: Array<{ mode: ArenaMode; label: string; icon: string }> = [
  { mode: 'dashboard', label: 'Dashboard', icon: 'space_dashboard' },
  { mode: 'typing', label: 'Typing Sprint', icon: 'keyboard' },
  { mode: 'coding', label: 'Coding', icon: 'code' },
  { mode: 'logic', label: 'Reasoning', icon: 'psychology' },
  { mode: 'live', label: 'Live Battle', icon: 'compare_arrows' },
];

const POST_DEMO_BACKLOG = [
  'Supabase-backed ArenaRepository adapter + real auth.',
  'Server-authoritative XP through activity_logs uniqueness, not local receipts.',
  'verify_reasoning_answer RPC instead of local answer keys.',
  'Live Battle matchmaking, realtime scoring, and forfeit rules.',
  'Per-user rate limits and anti-abuse checks for submissions.',
  'Replace demo fixtures with real cohort content and review copy.',
];

type ConfirmAction = 'reset' | 'new-session';

// Fill the application viewport below the 56px top header and the shell's
// main padding (20px on mobile, 24px from md up). `relative` keeps absolutely
// positioned descendants (e.g. sr-only labels) inside the Arena scroll
// container so they cannot expand the document and scroll the app shell.
const ARENA_SHELL_CLASS =
  'relative mx-auto flex min-h-[calc(100dvh_-_6rem)] w-full min-w-0 max-w-[1536px] flex-col md:min-h-[calc(100dvh_-_6.5rem)]';

const ArenaScreen: React.FC = () => {
  const {
    snapshot,
    loading,
    loadError,
    saveError,
    reload,
    resetProgress,
    startNewDemoSession,
    exportState,
    importState,
    clearSaveError,
  } = useArena();
  const { mode, activeChallengeId, go, openChallenge, closeChallenge } = useArenaNavigation();
  const [status, setStatus] = useState<string | null>(null);
  const [statusIsError, setStatusIsError] = useState(false);
  const [working, setWorking] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmAction | null>(null);
  const [navEdges, setNavEdges] = useState({ left: false, right: false });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const modeNavRef = useRef<HTMLElement>(null);

  const rank = viewerRank(snapshot);

  const updateNavEdges = useCallback(() => {
    const nav = modeNavRef.current;
    if (!nav) return;
    const maxScroll = nav.scrollWidth - nav.clientWidth;
    const next = {
      left: maxScroll > 1 && nav.scrollLeft > 2,
      right: maxScroll > 1 && nav.scrollLeft < maxScroll - 2,
    };
    setNavEdges((prev) =>
      prev.left === next.left && prev.right === next.right ? prev : next,
    );
  }, []);

  // Keep the active mode visible in the compact, horizontally scrollable nav
  // used below the 900px breakpoint. This only scrolls the nav itself.
  const centerActiveMode = useCallback(
    (behavior: ScrollBehavior, force = false) => {
      const nav = modeNavRef.current;
      if (!nav) return;
      const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (!active) return;
      const maxScroll = nav.scrollWidth - nav.clientWidth;
      if (maxScroll <= 0) return;
      const navRect = nav.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      const visible =
        activeRect.left >= navRect.left - 1 && activeRect.right <= navRect.right + 1;
      if (visible && !force) return;
      const centered =
        nav.scrollLeft +
        (activeRect.left - navRect.left) -
        (nav.clientWidth - activeRect.width) / 2;
      const target = Math.max(0, Math.min(maxScroll, centered));
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      nav.scrollTo({ left: target, behavior: reduceMotion ? 'auto' : behavior });
    },
    [],
  );

  useEffect(() => {
    const nav = modeNavRef.current;
    if (!nav) return;
    updateNavEdges();
    nav.addEventListener('scroll', updateNavEdges, { passive: true });
    const observer = new ResizeObserver(() => {
      updateNavEdges();
      // If the window crosses the rail breakpoint (or the sidebar moves), keep
      // the selected mode in view without fighting ordinary nav scrolling.
      centerActiveMode('auto');
    });
    observer.observe(nav);
    window.addEventListener('resize', updateNavEdges);
    return () => {
      nav.removeEventListener('scroll', updateNavEdges);
      observer.disconnect();
      window.removeEventListener('resize', updateNavEdges);
    };
  }, [centerActiveMode, updateNavEdges]);

  useEffect(() => {
    centerActiveMode('smooth', true);
  }, [centerActiveMode, mode]);

  const executeReset = useCallback(async () => {
    setWorking(true);
    setStatus(null);
    setStatusIsError(false);
    try {
      await resetProgress();
      setStatus('Local progress reset. Earned receipts and typing evidence were preserved.');
    } catch {
      setStatusIsError(true);
      setStatus('Reset failed. No local data was changed.');
    } finally {
      setWorking(false);
    }
  }, [resetProgress]);

  const executeNewSession = useCallback(async () => {
    setWorking(true);
    setStatus(null);
    setStatusIsError(false);
    try {
      await startNewDemoSession();
      go('dashboard');
      setStatus('New demo session started. All local Arena data was cleared.');
    } catch {
      setStatusIsError(true);
      setStatus('Could not start a new demo session.');
    } finally {
      setWorking(false);
    }
  }, [go, startNewDemoSession]);

  const confirmPendingAction = useCallback(() => {
    const action = pendingConfirm;
    setPendingConfirm(null);
    if (action === 'reset') void executeReset();
    if (action === 'new-session') void executeNewSession();
  }, [executeNewSession, executeReset, pendingConfirm]);

  const handleExport = useCallback(async () => {
    setWorking(true);
    setStatus(null);
    setStatusIsError(false);
    try {
      const bundle = await exportState();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `devpulse-arena-${bundle.exportedAt.slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setStatus('Arena data exported as JSON.');
    } catch {
      setStatusIsError(true);
      setStatus('Export failed. No local data was changed.');
    } finally {
      setWorking(false);
    }
  }, [exportState]);

  const handleImportFile = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;

      setWorking(true);
      setStatus(null);
      setStatusIsError(false);
      try {
        const text = await file.text();
        await importState(text);
        setStatus('Arena data imported from JSON.');
      } catch {
        setStatusIsError(true);
        setStatus('Import failed. The existing local data was not changed.');
      } finally {
        setWorking(false);
      }
    },
    [importState],
  );

  if (loading && !snapshot) {
    return (
      <div className={`${ARENA_SHELL_CLASS} gap-4 sm:gap-5`} aria-busy="true">
        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-light-surface p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 animate-pulse rounded-xl bg-light-surface-subtle motion-reduce:animate-none" />
              <div className="flex flex-col gap-2">
                <div className="h-4 w-40 animate-pulse rounded-full bg-light-surface-subtle motion-reduce:animate-none" />
                <div className="h-3 w-56 max-w-full animate-pulse rounded-full bg-light-surface-subtle motion-reduce:animate-none" />
              </div>
            </div>
            <div className="flex gap-2">
              <div className="h-6 w-20 animate-pulse rounded-full bg-light-surface-subtle motion-reduce:animate-none" />
              <div className="h-6 w-20 animate-pulse rounded-full bg-light-surface-subtle motion-reduce:animate-none" />
            </div>
          </div>
          <div className="flex gap-2 overflow-hidden">
            {[0, 1, 2, 3, 4].map((index) => (
              <div
                key={index}
                className="h-8 w-24 shrink-0 animate-pulse rounded-full bg-light-surface-subtle motion-reduce:animate-none"
              />
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="h-28 animate-pulse rounded-2xl border border-border bg-light-surface motion-reduce:animate-none"
            />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-2xl border border-border bg-light-surface motion-reduce:animate-none" />
        <p
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 font-body-sm text-secondary-text"
        >
          <span
            className="material-symbols-outlined animate-spin text-[16px] motion-reduce:animate-none"
            aria-hidden="true"
          >
            progress_activity
          </span>
          Loading local Arena data…
        </p>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className={`${ARENA_SHELL_CLASS} gap-4`}>
        <Panel className="flex flex-col items-start gap-3">
          <span
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-pink text-on-pink"
            aria-hidden="true"
          >
            <span className="material-symbols-outlined text-[22px]">error</span>
          </span>
          <div className="min-w-0">
            <h1 className="font-headline-lg text-primary-text">Arena could not load</h1>
            <p role="alert" className="mt-1 break-words font-body-sm text-secondary-text">
              {loadError ?? 'The local Arena preview data is unavailable.'}
            </p>
          </div>
          <SecondaryButton onClick={() => void reload()}>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              refresh
            </span>
            Try again
          </SecondaryButton>
        </Panel>
      </div>
    );
  }

  return (
    <div className={`${ARENA_SHELL_CLASS} gap-4 sm:gap-5`}>
      <div className="arena-winter-hero flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-light-surface p-3 shadow-xs sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-dark-card text-white shadow-sm"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-[21px]">terminal</span>
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-headline-md text-primary-text">DevPulse Arena</p>
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-light-surface-subtle px-2 py-0.5 font-label-sm text-[#646873]">
                  <span className="h-1.5 w-1.5 rounded-full bg-green" aria-hidden="true" />
                  Local-first
                </span>
              </div>
              <p className="mt-0.5 break-words font-label-sm text-secondary-text">
                Practice, compete, and track your progress · derived XP · server authority in production
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="lavender" className="tabular-nums">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                bolt
              </span>
              {snapshot.totalXp.toLocaleString()} XP
            </Pill>
            <Pill tone="mint" className="tabular-nums">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                military_tech
              </span>
              Rank #{rank}
            </Pill>
            <span className="inline-flex items-center gap-1 font-label-sm text-secondary-text tabular-nums">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                event
              </span>
              IST {snapshot.todayIstDate}
            </span>
            {mode === 'dashboard' && (
              <SecondaryButton
                onClick={() => go('leaderboard')}
                className="w-full sm:w-auto"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  leaderboard
                </span>
                View Leaderboard
              </SecondaryButton>
            )}
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-2 border-t border-border/70 pt-2.5">
          <span className="hidden shrink-0 font-label-sm uppercase tracking-[0.14em] text-secondary-text lg:inline">
            Modes
          </span>
          <div className="relative min-w-0 flex-1">
            <nav
              ref={modeNavRef}
              aria-label="Arena modes"
              className="no-scrollbar flex w-full min-w-0 items-center gap-1 overflow-x-auto py-1 pl-1 pr-7 min-[900px]:flex-wrap min-[900px]:overflow-visible min-[900px]:pr-1"
            >
              {NAV_ITEMS.map((item) => {
                const active = mode === item.mode;
                return (
                  <button
                    key={item.mode}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => go(item.mode)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 font-label-sm transition-all duration-150 ${
                      active
                        ? 'arena-winter-nav-active bg-dark-card text-white shadow-sm'
                        : 'border border-border bg-light-surface text-secondary-text hover:border-lavender/70 hover:bg-light-surface-subtle hover:text-primary-text'
                    } ${FOCUS_RING}`}
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      {item.icon}
                    </span>
                    {item.label}
                    {item.mode === 'live' && (
                      <span className="rounded-full bg-mint px-1.5 py-0.5 text-[10px] text-on-mint">
                        local
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            {navEdges.left && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-light-surface via-light-surface/80 to-transparent min-[900px]:hidden"
              />
            )}
            {navEdges.right && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-6 rounded-r-full bg-gradient-to-l from-light-surface via-light-surface/80 to-transparent min-[900px]:hidden"
              />
            )}
          </div>
        </div>
      </div>

      {saveError && (
        <Banner tone="error" role="alert" icon="save" onDismiss={clearSaveError}>
          {saveError}
        </Banner>
      )}

      {snapshot.persistenceWarning && (
        <Banner tone="warning" role="status" ariaLive="polite" icon="warning">
          {snapshot.persistenceWarning}
        </Banner>
      )}

      {status && (
        <Banner
          tone={statusIsError ? 'error' : 'success'}
          role={statusIsError ? 'alert' : 'status'}
          ariaLive={statusIsError ? 'assertive' : 'polite'}
          onDismiss={() => setStatus(null)}
        >
          {status}
        </Banner>
      )}

      {mode === 'dashboard' && (
        <DashboardMode
          snapshot={snapshot}
          onOpenMode={go}
          onOpenChallenge={openChallenge}
        />
      )}
      {mode === 'typing' && <TypingArena onBack={() => go('dashboard')} />}
      {mode === 'coding' && (
        <CodingArena
          activeChallengeId={activeChallengeId}
          onOpenChallenge={openChallenge}
          onCloseChallenge={closeChallenge}
        />
      )}
      {mode === 'logic' && (
        <ChoiceArena
          activeChallengeId={activeChallengeId}
          onOpenChallenge={openChallenge}
          onCloseChallenge={closeChallenge}
        />
      )}
      {mode === 'leaderboard' && (
        <LeaderboardArena snapshot={snapshot} onBack={() => go('dashboard')} />
      )}
      {mode === 'live' && <LiveBattleArena onBack={() => go('dashboard')} />}

      {mode === 'dashboard' && (
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
          <Panel className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-headline-md text-primary-text">Local demo controls</h2>
                <p className="mt-1 max-w-2xl font-body-sm text-secondary-text">
                  Reset keeps earned receipts and typing evidence. A new demo session clears both.
                </p>
              </div>
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  aria-label="Import Arena JSON file"
                  onChange={(event) => void handleImportFile(event)}
                />
                <SecondaryButton
                  onClick={() => void handleExport()}
                  disabled={working}
                  aria-busy={working}
                  className="w-full sm:w-auto"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    download
                  </span>
                  Export JSON
                </SecondaryButton>
                <SecondaryButton
                  onClick={() => fileInputRef.current?.click()}
                  disabled={working}
                  aria-busy={working}
                  className="w-full sm:w-auto"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    upload
                  </span>
                  Import JSON
                </SecondaryButton>
                <SecondaryButton
                  onClick={() => setPendingConfirm('reset')}
                  disabled={working}
                  aria-busy={working}
                  className="w-full sm:w-auto"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    restart_alt
                  </span>
                  Reset local progress
                </SecondaryButton>
                {import.meta.env.DEV && (
                  <PrimaryButton
                    tone="pink"
                    onClick={() => setPendingConfirm('new-session')}
                    disabled={working}
                    aria-busy={working}
                    className="w-full sm:w-auto"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      warning
                    </span>
                    Start new demo session
                  </PrimaryButton>
                )}
              </div>
            </div>
            {!import.meta.env.DEV && (
              <p className="flex items-start gap-2 font-label-sm text-secondary-text">
                <span className="material-symbols-outlined mt-0.5 shrink-0 text-[14px]" aria-hidden="true">
                  info
                </span>
                <span>
                  “Start new demo session” is hidden outside development builds.
                </span>
              </p>
            )}
            <p className="flex items-start gap-2 rounded-xl bg-light-surface-subtle p-3 font-label-sm text-secondary-text">
              <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px]" aria-hidden="true">
                info
              </span>
              <span className="min-w-0 break-words">
                Reset preserves {snapshot.rewardReceipts.length} reward receipt
                {snapshot.rewardReceipts.length === 1 ? '' : 's'} and{' '}
                {snapshot.typingEvidence.length} typing evidence record
                {snapshot.typingEvidence.length === 1 ? '' : 's'}. Derived XP cannot be
                re-awarded by refreshing or repeating a completed challenge.
              </span>
            </p>
          </Panel>

          <Panel className="flex min-w-0 flex-col gap-3 bg-dark-card text-white">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline-md text-white">
                Post-demo backlog ({POST_DEMO_BACKLOG.length} items)
              </h2>
              <Pill tone="yellow">Tracked, not in scope</Pill>
            </div>
            <ol className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {POST_DEMO_BACKLOG.map((item, index) => (
                <li
                  key={item}
                  className="flex min-w-0 items-start gap-2.5 rounded-xl bg-white/5 p-2.5 font-body-sm text-white/85"
                >
                  <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-white/10 font-label-sm text-white/70 tabular-nums">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="min-w-0 break-words">{item}</span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      )}

      <ConfirmDialog
        open={pendingConfirm !== null}
        title={
          pendingConfirm === 'new-session'
            ? 'Developer only: start a new demo session?'
            : 'Reset local progress?'
        }
        description={
          pendingConfirm === 'new-session'
            ? 'This clears ALL local Arena data, including XP receipts and typing reward evidence. It cannot be undone.'
            : 'Earned XP receipts and typing reward evidence are preserved. Failed attempts and typing history are cleared.'
        }
        confirmLabel={pendingConfirm === 'new-session' ? 'Start new session' : 'Reset progress'}
        tone="danger"
        busy={working}
        onConfirm={confirmPendingAction}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
};

export const ArenaView: React.FC = () => (
  <ArenaProvider>
    <div className={`min-w-0${ARENA_WINTER_ENABLED ? ' arena-winter' : ''}`}>
      <ArenaScreen />
    </div>
  </ArenaProvider>
);
