import React from 'react';
import { BackButton, Panel, Pill, PrimaryButton } from './ui';

const ROADMAP_ITEMS = [
  'Matchmaking lobby with cohort-scoped rooms',
  'Server-validated submissions during a live duel',
  'Spectator view and live scoreboard',
  'Anti-abuse: per-user rate limits and server timestamps',
  'Reconnect and forfeit rules',
];

export const LiveBattleArena: React.FC<{ onBack: () => void }> = ({ onBack }) => (
  <div className="flex min-w-0 flex-col gap-5">
    <div className="flex min-w-0 flex-col gap-3">
      <div>
        <BackButton onClick={onBack} />
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-headline-lg text-primary-text">Live Battle</h1>
          <Pill tone="yellow">Roadmap</Pill>
          <Pill tone="neutral">Not playable in this demo</Pill>
        </div>
        <p className="mt-1 max-w-2xl font-body-sm text-secondary-text">
          Real-time duels need server authority. This card stays visible so the roadmap is
          honest, but nothing here awards XP or pretends to be live.
        </p>
      </div>
    </div>

    <div className="grid grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-12">
      <Panel className="flex min-w-0 flex-col gap-4 bg-dark-card text-white xl:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-label-sm uppercase tracking-wide text-lavender">
            Planned match
          </span>
          <Pill tone="mint">Coming later</Pill>
        </div>
        <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div className="min-w-0 rounded-xl border border-white/10 bg-white/10 p-4">
            <div className="flex items-center gap-2">
              <span
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-[18px]">person</span>
              </span>
              <div className="min-w-0">
                <p className="font-title-md text-white">You</p>
                <p className="font-label-sm text-white/70">Local preview profile</p>
              </div>
            </div>
          </div>
          <span
            className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white/70"
            aria-hidden="true"
          >
            <span className="material-symbols-outlined text-[22px]">swords</span>
          </span>
          <div className="min-w-0 rounded-xl border border-white/10 bg-white/10 p-4">
            <div className="flex items-center gap-2">
              <span
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-[18px]">groups</span>
              </span>
              <div className="min-w-0">
                <p className="font-title-md text-white">Cohort peer</p>
                <p className="font-label-sm text-white/70">Matched by batch</p>
              </div>
            </div>
          </div>
        </div>
        <p className="break-words font-body-sm text-white/80">
          Mock preview only. A live duel requires a server-authoritative submission pipeline,
          which is intentionally out of scope for this local-first demo.
        </p>
        <PrimaryButton disabled tone="inverse" className="w-full sm:w-auto">
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            lock
          </span>
          Not available in the demo
        </PrimaryButton>
      </Panel>

      <Panel className="flex min-w-0 flex-col gap-3 xl:col-span-5">
        <h2 className="font-headline-md text-primary-text">Roadmap checklist</h2>
        <ul className="flex flex-col gap-2">
          {ROADMAP_ITEMS.map((item) => (
            <li
              key={item}
              className="flex min-w-0 items-start gap-2.5 rounded-xl bg-light-surface-subtle p-3 font-body-sm text-secondary-text"
            >
              <span
                className="material-symbols-outlined mt-0.5 shrink-0 text-[16px] text-secondary-text"
                aria-hidden="true"
              >
                radio_button_unchecked
              </span>
              <span className="min-w-0 break-words">{item}</span>
            </li>
          ))}
        </ul>
        <p className="rounded-xl border border-dashed border-border bg-light-surface p-3 font-label-sm text-secondary-text">
          Priority 8 stays visible. Priorities 1–7 are the playable local demo scope.
        </p>
      </Panel>
    </div>
  </div>
);
