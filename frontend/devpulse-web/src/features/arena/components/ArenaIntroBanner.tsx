import React from 'react';

const HIGHLIGHTS = [
  { icon: 'keyboard', label: 'Typing speed' },
  { icon: 'code', label: 'Coding challenges' },
  { icon: 'psychology', label: 'Reasoning puzzles' },
  { icon: 'insights', label: 'Progress tracking' },
] as const;

const CODE_LINES: Array<{
  number: number;
  content: React.ReactNode;
  active?: boolean;
}> = [
  {
    number: 1,
    content: (
      <>
        <span className="arena-code-token--keyword">type</span>{' '}
        <span className="arena-code-token--type">ArenaMode</span> ={' '}
      </>
    ),
  },
  {
    number: 2,
    content: (
      <>
        {'  '}| <span className="arena-code-token--string">'typing'</span>
      </>
    ),
  },
  {
    number: 3,
    content: (
      <>
        {'  '}| <span className="arena-code-token--string">'coding'</span> |{' '}
        <span className="arena-code-token--string">'logic'</span>
      </>
    ),
  },
  {
    number: 4,
    content: (
      <>
        {'  '}| <span className="arena-code-token--string">'live'</span>;
      </>
    ),
  },
  { number: 5, content: <>&nbsp;</> },
  {
    number: 6,
    content: (
      <>
        <span className="arena-code-token--keyword">const</span>{' '}
        <span className="arena-code-token--type">arena</span> = {'{'}
      </>
    ),
  },
  {
    number: 7,
    content: (
      <>
        {'  '}practice: <span className="arena-code-token--constant">true</span>,
      </>
    ),
    active: true,
  },
  {
    number: 8,
    content: (
      <>
        {'  '}compete: <span className="arena-code-token--string">'local'</span>,
      </>
    ),
  },
  {
    number: 9,
    content: (
      <>
        {'  '}improve: <span className="arena-code-token--constant">true</span>,
        <span className="arena-code-caret" aria-hidden="true" />
      </>
    ),
  },
  {
    number: 10,
    content: (
      <>
        {'}'};
      </>
    ),
  },
];

/**
 * Arena introduction. The visual language is a developer console rather than a
 * game lobby: a quiet graphite surface, a real code window, and a small set of
 * purpose statements. No stock artwork or decorative game emblems are used.
 */
export const ArenaIntroBanner: React.FC = () => (
  <section
    aria-labelledby="arena-hero-title"
    className="arena-intro relative min-w-0 overflow-hidden rounded-[24px] px-5 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-9"
  >
    <div
      aria-hidden="true"
      className="arena-intro__grid pointer-events-none absolute inset-0"
    />

    <div className="relative grid gap-8 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] xl:items-center xl:gap-10">
      <div className="min-w-0">
        <span className="arena-intro__eyebrow">
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            terminal
          </span>
          DEV PULSE ARENA
          <span className="arena-intro__dot" aria-hidden="true" />
        </span>

        <h1
          id="arena-hero-title"
          className="mt-4 max-w-[24ch] break-words font-display text-[30px] font-bold leading-[1.06] tracking-[-0.035em] text-white sm:text-[38px] lg:text-[43px]"
        >
          Where developers{' '}
          <span className="arena-intro__accent">practice, compete, and improve.</span>
        </h1>

        <p className="mt-3 max-w-[58ch] text-[13.5px] leading-[1.65] text-[#c7d2de] sm:text-[14.5px]">
          Arena is a focused practice space for developers. Sharpen typing speed, solve
          coding challenges, reason through puzzles, compete in local Live Battles, and
          track how your progress compares with the cohort.
        </p>

        <ul
          aria-label="What you can practice in Arena"
          className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-2.5"
        >
          {HIGHLIGHTS.map((highlight) => (
            <li key={highlight.label} className="arena-intro__highlight">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                {highlight.icon}
              </span>
              {highlight.label}
            </li>
          ))}
        </ul>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <a href="#arena-modes" className="arena-intro__cta">
            Explore the modes
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              arrow_downward
            </span>
          </a>
          <span className="font-label-sm text-[#8b98a9]">
            4 modes · local-first practice
          </span>
        </div>
      </div>

      <div aria-hidden="true" className="relative mx-auto w-full max-w-[470px]">
        <div className="arena-intro__glow" />

        <div className="arena-code-window">
          <div className="arena-code-window__bar">
            <span className="arena-code-window__dots">
              <span />
              <span />
              <span />
            </span>
            <span className="arena-code-window__tab">
              <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                code
              </span>
              arena.ts
            </span>
            <span className="arena-code-window__meta">TypeScript</span>
          </div>

          <div className="arena-code-window__body">
            {CODE_LINES.map((line) => (
              <div
                key={line.number}
                className={`arena-code-line ${line.active ? 'arena-code-line--active' : ''}`}
              >
                <span className="arena-code-line__number">{line.number}</span>
                <code className="arena-code-line__code">{line.content}</code>
              </div>
            ))}
          </div>

          <div className="arena-code-window__status">
            <span className="inline-flex items-center gap-1.5">
              <span className="arena-code-window__status-dot" />
              Arena ready
            </span>
            <span>Ln 7, Col 19</span>
          </div>
        </div>

        <div className="arena-intro__note">
          <span className="arena-intro__note-icon">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              bolt
            </span>
          </span>
          <div className="min-w-0">
            <p className="font-title-md text-white">Practice with purpose</p>
            <p className="mt-0.5 font-label-sm text-white/55">
              Speed, accuracy, logic, and progress in one place.
            </p>
          </div>
        </div>
      </div>
    </div>
  </section>
);
