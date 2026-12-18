/**
 * Shared paint, filters and clipping paths for the sleigh illustration.
 * Kept in one place so every reindeer, the sleigh and Santa share the same
 * warm key light (upper-left), golden trim and soft ambient shadow palette.
 */
export function IllustrationDefs() {
  return (
    <defs>
      {/* ------------------------------------------------------------------
          Metallics
         ------------------------------------------------------------------ */}
      <linearGradient id="ci-gold-rich" x1="0" y1="0" x2="0.85" y2="1">
        <stop offset="0%" stopColor="#8a5a12" />
        <stop offset="22%" stopColor="#d99d34" />
        <stop offset="46%" stopColor="#fff1c2" />
        <stop offset="62%" stopColor="#f3c765" />
        <stop offset="82%" stopColor="#bf8325" />
        <stop offset="100%" stopColor="#7a4a0c" />
      </linearGradient>
      <linearGradient id="ci-gold-line" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#9a661a" />
        <stop offset="28%" stopColor="#f3cd74" />
        <stop offset="52%" stopColor="#fff8dc" />
        <stop offset="76%" stopColor="#e3ae46" />
        <stop offset="100%" stopColor="#8f5b12" />
      </linearGradient>
      <linearGradient id="ci-gold-runner" x1="0" y1="0" x2="1" y2="0.25">
        <stop offset="0%" stopColor="#8f5d13" />
        <stop offset="18%" stopColor="#e9b754" />
        <stop offset="42%" stopColor="#fff3cf" />
        <stop offset="58%" stopColor="#e8b149" />
        <stop offset="82%" stopColor="#c48724" />
        <stop offset="100%" stopColor="#805011" />
      </linearGradient>

      {/* ------------------------------------------------------------------
          Reindeer coat, antlers and tack
         ------------------------------------------------------------------ */}
      <linearGradient id="ci-deer-body" x1="0.18" y1="0" x2="0.72" y2="1">
        <stop offset="0%" stopColor="#c47c4a" />
        <stop offset="28%" stopColor="#a25c33" />
        <stop offset="62%" stopColor="#824522" />
        <stop offset="100%" stopColor="#5b2e17" />
      </linearGradient>
      <linearGradient id="ci-deer-neck" x1="0.05" y1="0.02" x2="0.85" y2="0.98">
        <stop offset="0%" stopColor="#c98351" />
        <stop offset="30%" stopColor="#a76036" />
        <stop offset="68%" stopColor="#7f4321" />
        <stop offset="100%" stopColor="#603019" />
      </linearGradient>
      <linearGradient id="ci-deer-head" x1="0.15" y1="0" x2="0.8" y2="1">
        <stop offset="0%" stopColor="#cb8553" />
        <stop offset="38%" stopColor="#a65e35" />
        <stop offset="78%" stopColor="#7d4221" />
        <stop offset="100%" stopColor="#64321a" />
      </linearGradient>
      <linearGradient id="ci-deer-leg" x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0%" stopColor="#ad683b" />
        <stop offset="42%" stopColor="#8b4c28" />
        <stop offset="100%" stopColor="#5d3019" />
      </linearGradient>
      <linearGradient id="ci-deer-leg-dark" x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0%" stopColor="#75401f" />
        <stop offset="55%" stopColor="#583018" />
        <stop offset="100%" stopColor="#3d2011" />
      </linearGradient>
      <linearGradient id="ci-deer-cream" x1="0" y1="0" x2="0.6" y2="1">
        <stop offset="0%" stopColor="#fbf0df" />
        <stop offset="55%" stopColor="#ecd3b6" />
        <stop offset="100%" stopColor="#cfa987" />
      </linearGradient>
      <linearGradient id="ci-antler" x1="0" y1="1" x2="0.1" y2="0">
        <stop offset="0%" stopColor="#9a723f" />
        <stop offset="34%" stopColor="#d8b680" />
        <stop offset="72%" stopColor="#f4e2be" />
        <stop offset="100%" stopColor="#fbf0d8" />
      </linearGradient>
      <linearGradient id="ci-antler-dark" x1="0" y1="1" x2="0.2" y2="0">
        <stop offset="0%" stopColor="#715027" />
        <stop offset="55%" stopColor="#a48251" />
        <stop offset="100%" stopColor="#c8aa79" />
      </linearGradient>
      <linearGradient id="ci-mane" x1="0" y1="0" x2="0.5" y2="1">
        <stop offset="0%" stopColor="#69391c" />
        <stop offset="55%" stopColor="#4c2712" />
        <stop offset="100%" stopColor="#35190b" />
      </linearGradient>
      <linearGradient id="ci-hoof" x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0%" stopColor="#4a3a32" />
        <stop offset="52%" stopColor="#271c17" />
        <stop offset="100%" stopColor="#110b09" />
      </linearGradient>
      <radialGradient id="ci-nose-red" cx="38%" cy="32%" r="70%">
        <stop offset="0%" stopColor="#fff6f2" />
        <stop offset="26%" stopColor="#ff8b7d" />
        <stop offset="62%" stopColor="#f4364c" />
        <stop offset="100%" stopColor="#a90d23" />
      </radialGradient>
      <radialGradient id="ci-nose-dark" cx="38%" cy="32%" r="70%">
        <stop offset="0%" stopColor="#94705d" />
        <stop offset="42%" stopColor="#4f3327" />
        <stop offset="100%" stopColor="#21130e" />
      </radialGradient>
      <linearGradient id="ci-saddle-green" x1="0.1" y1="0" x2="0.8" y2="1">
        <stop offset="0%" stopColor="#258864" />
        <stop offset="46%" stopColor="#126047" />
        <stop offset="100%" stopColor="#0a3a2b" />
      </linearGradient>
      <linearGradient id="ci-collar-red" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#dd3242" />
        <stop offset="52%" stopColor="#a81526" />
        <stop offset="100%" stopColor="#760b18" />
      </linearGradient>
      <linearGradient id="ci-leather" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#6f431f" />
        <stop offset="55%" stopColor="#4a2911" />
        <stop offset="100%" stopColor="#2c1608" />
      </linearGradient>

      {/* ------------------------------------------------------------------
          Sleigh lacquer and interior
         ------------------------------------------------------------------ */}
      <linearGradient id="ci-sleigh-lacquer" x1="0.12" y1="0" x2="0.42" y2="1">
        <stop offset="0%" stopColor="#a81628" />
        <stop offset="18%" stopColor="#de2938" />
        <stop offset="36%" stopColor="#f14a52" />
        <stop offset="52%" stopColor="#c61c2e" />
        <stop offset="76%" stopColor="#981123" />
        <stop offset="100%" stopColor="#5c0713" />
      </linearGradient>
      <linearGradient id="ci-sleigh-far" x1="0.1" y1="0" x2="0.6" y2="1">
        <stop offset="0%" stopColor="#8a0f20" />
        <stop offset="45%" stopColor="#5b0814" />
        <stop offset="100%" stopColor="#36040b" />
      </linearGradient>
      <linearGradient id="ci-sleigh-interior" x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0%" stopColor="#4b0811" />
        <stop offset="55%" stopColor="#2e0409" />
        <stop offset="100%" stopColor="#1b0205" />
      </linearGradient>
      <linearGradient id="ci-sleigh-sheen" x1="0" y1="0" x2="0.1" y2="1">
        <stop offset="0%" stopColor="#fff4ea" stopOpacity="0.72" />
        <stop offset="48%" stopColor="#ffc9bd" stopOpacity="0.2" />
        <stop offset="100%" stopColor="#ffb7ac" stopOpacity="0" />
      </linearGradient>

      {/* ------------------------------------------------------------------
          Santa
         ------------------------------------------------------------------ */}
      <linearGradient id="ci-santa-coat" x1="0.1" y1="0" x2="0.85" y2="1">
        <stop offset="0%" stopColor="#b3172a" />
        <stop offset="28%" stopColor="#e02b3a" />
        <stop offset="52%" stopColor="#c31a2c" />
        <stop offset="100%" stopColor="#800d1b" />
      </linearGradient>
      <linearGradient id="ci-santa-sleeve" x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0%" stopColor="#ea3844" />
        <stop offset="38%" stopColor="#cc1e30" />
        <stop offset="100%" stopColor="#8b0e1d" />
      </linearGradient>
      <linearGradient id="ci-santa-hat" x1="0.2" y1="0" x2="0.75" y2="1">
        <stop offset="0%" stopColor="#f04a52" />
        <stop offset="38%" stopColor="#d22334" />
        <stop offset="100%" stopColor="#8f0f1f" />
      </linearGradient>
      <linearGradient id="ci-fur" x1="0.1" y1="0" x2="0.85" y2="1">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="48%" stopColor="#f7f8fc" />
        <stop offset="100%" stopColor="#d5deee" />
      </linearGradient>
      <linearGradient id="ci-skin" x1="0.15" y1="0" x2="0.85" y2="1">
        <stop offset="0%" stopColor="#ffe8d2" />
        <stop offset="48%" stopColor="#f4c2a0" />
        <stop offset="100%" stopColor="#d9936f" />
      </linearGradient>
      <radialGradient id="ci-nose-skin" cx="36%" cy="30%" r="72%">
        <stop offset="0%" stopColor="#ffe1cd" />
        <stop offset="42%" stopColor="#f0a78b" />
        <stop offset="100%" stopColor="#cc7f63" />
      </radialGradient>
      <radialGradient id="ci-cheek" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#ef8f87" stopOpacity="0.62" />
        <stop offset="65%" stopColor="#ef8f87" stopOpacity="0.25" />
        <stop offset="100%" stopColor="#ef8f87" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="ci-beard" x1="0.2" y1="0" x2="0.72" y2="1">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="46%" stopColor="#f6f8fd" />
        <stop offset="78%" stopColor="#e1e8f4" />
        <stop offset="100%" stopColor="#c5d1e5" />
      </linearGradient>
      <linearGradient id="ci-glove" x1="0" y1="0" x2="0.6" y2="1">
        <stop offset="0%" stopColor="#3a3b45" />
        <stop offset="48%" stopColor="#1f2027" />
        <stop offset="100%" stopColor="#0d0d12" />
      </linearGradient>

      {/* ------------------------------------------------------------------
          Gifts
         ------------------------------------------------------------------ */}
      <linearGradient id="ci-gift-green" x1="0.1" y1="0" x2="0.85" y2="1">
        <stop offset="0%" stopColor="#2f9a72" />
        <stop offset="45%" stopColor="#14694d" />
        <stop offset="100%" stopColor="#0a3d2d" />
      </linearGradient>
      <linearGradient id="ci-gift-navy" x1="0.05" y1="0" x2="0.85" y2="1">
        <stop offset="0%" stopColor="#3459a8" />
        <stop offset="46%" stopColor="#1f3c82" />
        <stop offset="100%" stopColor="#122456" />
      </linearGradient>
      <linearGradient id="ci-gift-ribbon" x1="0" y1="0" x2="1" y2="0.3">
        <stop offset="0%" stopColor="#b37a1e" />
        <stop offset="28%" stopColor="#ffe5a0" />
        <stop offset="52%" stopColor="#fff8de" />
        <stop offset="76%" stopColor="#eab64e" />
        <stop offset="100%" stopColor="#a66e18" />
      </linearGradient>

      {/* Soft golden streak behind the runner. */}
      <linearGradient id="ci-streak-gold" x1="1" y1="0" x2="0" y2="0">
        <stop offset="0%" stopColor="#ffe4a3" stopOpacity="0.85" />
        <stop offset="45%" stopColor="#f5bd55" stopOpacity="0.4" />
        <stop offset="100%" stopColor="#e9a93c" stopOpacity="0" />
      </linearGradient>

      {/* ------------------------------------------------------------------
          Filters
         ------------------------------------------------------------------ */}
      <filter id="ci-nose-glow" x="-250%" y="-250%" width="600%" height="600%">
        <feGaussianBlur stdDeviation="4.6" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <filter id="ci-soft-glow" x="-80%" y="-80%" width="260%" height="260%">
        <feGaussianBlur stdDeviation="2.4" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <filter id="ci-star-glow" x="-120%" y="-120%" width="340%" height="340%">
        <feGaussianBlur stdDeviation="1.8" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>

      {/* ------------------------------------------------------------------
          Clip paths (local coordinates of each reusable figure)
         ------------------------------------------------------------------ */}
      <clipPath id="ci-reindeer-body-clip">
        <path d="M 46 -3 C 48 -13 40 -22 26 -27 C 6 -33 -24 -31 -43 -20 C -56 -12 -63 -1 -59 9 C -56 18 -43 24 -25 25 C -5 26 18 24 34 18 C 43 14 47 6 46 -3 Z" />
      </clipPath>
      <clipPath id="ci-reindeer-neck-clip">
        <path d="M 20 -24 C 32 -29 44 -38 53 -52 C 57 -58 62 -62 68 -63 L 77 -42 C 70 -33 68 -20 61 -8 C 54 4 46 12 35 13 C 25 4 20 -10 20 -24 Z" />
      </clipPath>
      <clipPath id="ci-sleigh-shell-clip">
        <path d="M 47 133 C 56 120 78 114 87 128 C 92 136 89 148 81 156 C 78 159 74 161 70 162 C 79 174 95 181 108 183 C 142 191 188 192 224 183 C 246 177 259 164 264 148 C 266 141 270 137 275 135 C 286 132 295 141 295 154 C 295 170 284 185 268 198 C 248 213 216 222 177 224 L 109 224 C 82 222 60 209 46 188 C 35 172 35 149 42 135 Z" />
      </clipPath>
    </defs>
  );
}
