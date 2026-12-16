import React from 'react';

const GROUNDED_LETTERS = ['A', 'r', 'e'] as const;

/**
 * Arena hero wordmark. A single oversized display word on the page canvas,
 * inspired by editorial "antigravity" typography: the final two letters lift
 * off the baseline and drift gently while the rest of the word stays grounded.
 * The heading exposes one accessible name ("Arena"); each decorative letter is
 * hidden from assistive technology so it is never announced piecemeal.
 */
export const ArenaIntroBanner: React.FC = () => (
  <section
    aria-labelledby="arena-hero-title"
    className="arena-hero relative min-w-0 select-none pt-8 sm:pt-12 lg:pt-20 xl:pt-24"
  >
    <h1
      id="arena-hero-title"
      aria-label="Arena"
      className="arena-hero__wordmark flex min-w-0 items-baseline whitespace-nowrap font-display text-6xl font-extrabold leading-none tracking-tight text-primary-text sm:text-8xl lg:text-[9.5rem] xl:text-[11rem]"
    >
      {GROUNDED_LETTERS.map((letter) => (
        <span key={letter} aria-hidden="true" className="arena-hero__letter">
          {letter}
        </span>
      ))}
      <span aria-hidden="true" className="arena-hero__letter arena-hero__letter--n">
        n
      </span>
      <span aria-hidden="true" className="arena-hero__letter arena-hero__letter--a">
        a
      </span>
    </h1>
  </section>
);
