import React, { useCallback, useState } from 'react';
import { BackButton, FOCUS_RING, Pill } from '../ui';
import { TypingArena } from '../TypingArena';
import {
  TypingDashboard,
  type TypingHubDestination,
} from './TypingDashboard';
import { TypingPracticeMode } from './TypingPracticeMode';
import { TypingLeaderboard } from './TypingLeaderboard';

export type TypingHubView = 'overview' | 'sprint' | 'practice' | 'leaderboard';

const HUB_TABS: Array<{ id: TypingHubView; label: string; icon: string }> = [
  { id: 'overview', label: 'Overview', icon: 'space_dashboard' },
  { id: 'sprint', label: 'Sprint', icon: 'timer' },
  { id: 'practice', label: 'Practice', icon: 'keyboard' },
  { id: 'leaderboard', label: 'Leaderboard', icon: 'leaderboard' },
];

/**
 * Typing Hub shell.
 *
 * Landing view is always the Typing Dashboard ("Overview"), never Sprint Mode
 * directly. Sprint Mode reuses the existing, untouched `TypingArena`; returning
 * from it remounts the dashboard, which re-queries live Supabase scores.
 */
export const TypingHub: React.FC<{ onExit: () => void }> = ({ onExit }) => {
  const [view, setView] = useState<TypingHubView>('overview');

  const handleNavigate = useCallback((next: TypingHubDestination) => {
    setView(next);
  }, []);
  const backToOverview = useCallback(() => setView('overview'), []);
  const openSprint = useCallback(() => setView('sprint'), []);

  return (
    <div
      data-testid="typing-hub"
      data-view={view}
      className="mx-auto flex w-full min-w-0 max-w-[1400px] flex-col gap-4 sm:gap-5"
    >
      <header className="arena-hub-shell flex min-w-0 flex-col gap-3 rounded-2xl border border-white/80 bg-white/75 p-3 shadow-[0_18px_40px_-28px_rgba(68,48,30,0.4),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-md sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-dark-card text-white shadow-sm"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-[21px]">keyboard</span>
            </span>
            <div className="min-w-0">
              <p className="font-label-sm uppercase tracking-[0.14em] text-secondary-text">
                DevPulse Arena
              </p>
              <h1 className="font-headline-md text-primary-text">Typing Hub</h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="lavender" className="hidden sm:inline-flex">
              Live Supabase scores
            </Pill>
            <BackButton label="Arena" onClick={onExit} />
          </div>
        </div>

        <nav
          aria-label="Typing Hub views"
          className="arena-hub-tabs flex w-full flex-wrap items-center gap-1.5 rounded-full border border-white/80 bg-white/70 p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_12px_28px_-24px_rgba(68,48,30,0.4)] backdrop-blur-md sm:w-auto sm:self-start"
        >
          {HUB_TABS.map((tab) => {
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                data-testid={`typing-hub-tab-${tab.id}`}
                onClick={() => setView(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 font-label-sm transition-all duration-150 ${
                  active
                    ? 'arena-hub-tab-active bg-dark-card text-white shadow-sm'
                    : 'text-secondary-text hover:bg-white/85 hover:text-primary-text'
                } ${FOCUS_RING}`}
              >
                <span
                  className="material-symbols-outlined text-[16px]"
                  aria-hidden="true"
                >
                  {tab.icon}
                </span>
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      <div className="min-w-0">
        {view === 'overview' && <TypingDashboard onNavigate={handleNavigate} />}
        {view === 'sprint' && <TypingArena onBack={backToOverview} />}
        {view === 'practice' && <TypingPracticeMode onBack={backToOverview} />}
        {view === 'leaderboard' && (
          <TypingLeaderboard
            onBack={backToOverview}
            onStartSprint={openSprint}
          />
        )}
      </div>
    </div>
  );
};
