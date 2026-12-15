import { GraduationCap, MessageSquareText, Star, Zap } from 'lucide-react';

/**
 * Reference-styled lavender Learning Hub hero banner with feature indicators
 * and a layered developer-learning book stack illustration.
 */
export function HeroBanner() {
  return (
    <section
      aria-labelledby="learning-hub-hero-title"
      className="lh-hero-banner relative overflow-hidden rounded-[22px] border border-[#ddd5f8] px-5 py-6 shadow-[0_8px_28px_-16px_rgba(75,38,151,0.2)] sm:px-8 sm:py-7"
    >
      {/* Subtle decorative wave curves matching the reference backdrop */}
      <svg
        aria-hidden="true"
        viewBox="0 0 900 220"
        fill="none"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
        preserveAspectRatio="none"
      >
        <path
          d="M520 -20C595 55 685 110 920 82"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="1.5"
        />
        <path
          d="M460 230C590 155 725 140 920 185"
          stroke="rgba(139,92,246,0.18)"
          strokeWidth="1.5"
        />
        <circle cx="840" cy="48" r="68" fill="rgba(255,255,255,0.26)" />
      </svg>

      <div className="relative flex items-center justify-between gap-6">
        <div className="flex min-w-0 max-w-2xl items-start gap-4 sm:gap-5">
          <div
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#111216] text-[#b8a4ff] shadow-[0_12px_26px_-10px_rgba(17,18,22,0.55)] sm:h-14 sm:w-14"
          >
            <GraduationCap className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={1.9} />
          </div>

          <div className="min-w-0">
            <h1
              id="learning-hub-hero-title"
              className="font-display text-[26px] font-bold leading-[1.15] tracking-[-0.03em] text-[#111216] sm:text-[34px]"
            >
              Learning Hub
            </h1>
            <p className="mt-1.5 max-w-[46ch] text-[13.5px] leading-[1.55] text-[#474b5c] sm:text-[14.5px]">
              Ask questions, share knowledge, and grow together with the
              DevPulse community.
            </p>

            <ul
              aria-label="Learning Hub highlights"
              className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px] font-semibold text-[#1e2029]"
            >
              <li className="inline-flex items-center gap-1.5">
                <MessageSquareText
                  className="h-4 w-4 text-[#6d4aff]"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span>Ask Questions</span>
              </li>
              <li className="inline-flex items-center gap-1.5">
                <Zap
                  className="h-4 w-4 text-[#6d4aff]"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span>Get Answers</span>
              </li>
              <li className="inline-flex items-center gap-1.5">
                <Star
                  className="h-4 w-4 text-[#6d4aff]"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span>Earn XP</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Right developer-learning illustration */}
        <div
          aria-hidden="true"
          className="hidden shrink-0 items-center justify-center md:flex"
        >
          <svg
            viewBox="0 0 280 170"
            fill="none"
            className="h-[132px] w-[220px] lg:h-[150px] lg:w-[260px]"
          >
            <defs>
              <linearGradient
                id="lh-book-dark"
                x1="120"
                y1="14"
                x2="235"
                y2="132"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#262938" />
                <stop offset="100%" stopColor="#101219" />
              </linearGradient>
              <linearGradient
                id="lh-book-mid"
                x1="80"
                y1="38"
                x2="180"
                y2="148"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#d9d1f8" />
                <stop offset="100%" stopColor="#a798e6" />
              </linearGradient>
              <linearGradient
                id="lh-book-back"
                x1="48"
                y1="56"
                x2="140"
                y2="152"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#202331" />
                <stop offset="100%" stopColor="#11131b" />
              </linearGradient>
              <filter
                id="lh-book-shadow"
                x="0"
                y="0"
                width="280"
                height="170"
                filterUnits="userSpaceOnUse"
              >
                <feDropShadow
                  dx="0"
                  dy="14"
                  stdDeviation="10"
                  floodColor="#2b1e5a"
                  floodOpacity="0.2"
                />
              </filter>
            </defs>

            {/* Soft ground shadow */}
            <ellipse
              cx="148"
              cy="148"
              rx="92"
              ry="12"
              fill="#6d4aff"
              fillOpacity="0.14"
            />

            {/* Back orbital arc */}
            <path
              d="M36 96C62 128 196 138 242 94"
              stroke="#7c5cff"
              strokeOpacity="0.32"
              strokeWidth="1.6"
              strokeLinecap="round"
            />

            <g filter="url(#lh-book-shadow)">
              {/* Bottom-left dark notebook */}
              <g transform="rotate(-14 102 104)">
                <rect
                  x="64"
                  y="62"
                  width="78"
                  height="82"
                  rx="10"
                  fill="url(#lh-book-back)"
                />
                <rect
                  x="64"
                  y="130"
                  width="78"
                  height="11"
                  rx="4"
                  fill="#ede9fe"
                  fillOpacity="0.88"
                />
              </g>

              {/* Middle lavender notebook */}
              <g transform="rotate(-14 134 94)">
                <rect
                  x="96"
                  y="44"
                  width="82"
                  height="92"
                  rx="10"
                  fill="url(#lh-book-mid)"
                  stroke="#ffffff"
                  strokeOpacity="0.45"
                  strokeWidth="1"
                />
                <rect
                  x="96"
                  y="122"
                  width="82"
                  height="12"
                  rx="4"
                  fill="#f8f7ff"
                />
              </g>

              {/* Front flagship dark coding book */}
              <g transform="rotate(-13 176 80)">
                <rect
                  x="128"
                  y="24"
                  width="96"
                  height="108"
                  rx="12"
                  fill="url(#lh-book-dark)"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="1.2"
                />
                {/* Spine highlight */}
                <rect
                  x="128"
                  y="24"
                  width="12"
                  height="108"
                  rx="6"
                  fill="#0b0c12"
                />
                {/* Crisp white page edges at bottom */}
                <rect
                  x="133"
                  y="116"
                  width="88"
                  height="14"
                  rx="5"
                  fill="#f6f5fc"
                />
                <line
                  x1="142"
                  y1="121"
                  x2="213"
                  y2="121"
                  stroke="#d5d1ea"
                  strokeWidth="1.2"
                />
                <line
                  x1="142"
                  y1="125"
                  x2="213"
                  y2="125"
                  stroke="#d5d1ea"
                  strokeWidth="1.2"
                />

                {/* Glowing < /> emblem on cover */}
                <path
                  d="M167 62L155 72L167 82"
                  stroke="#b8a4ff"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M189 62L201 72L189 82"
                  stroke="#b8a4ff"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M181 58L174 86"
                  stroke="#8b5cf6"
                  strokeWidth="3.6"
                  strokeLinecap="round"
                />
              </g>
            </g>

            {/* Front orbital loop + accent sparkles */}
            <path
              d="M28 76C18 112 96 142 184 128C226 121 254 103 252 78"
              stroke="#8b5cf6"
              strokeOpacity="0.6"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <circle cx="42" cy="108" r="3.5" fill="#7c5cff" />
            <circle cx="248" cy="48" r="3" fill="#a78bfa" />
            <path
              d="M236 30L238 35L243 37L238 39L236 44L234 39L229 37L234 35L236 30Z"
              fill="#7c5cff"
              fillOpacity="0.7"
            />
          </svg>
        </div>
      </div>
    </section>
  );
}
