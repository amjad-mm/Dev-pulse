/**
 * Layered golden flight trail. Every path carrying `ci-trail__path` receives
 * the viewport-space geometry from the rAF loop; only the stroke layers that
 * carry `ci-trail__reveal` are dash-revealed, so the dotted stardust can keep
 * its own pattern while being uncovered by an SVG mask that follows the same
 * reveal stroke.
 */
export function GoldenTrail() {
  return (
    <svg className="ci-trail" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="ci-trail-gradient" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#c9780c" />
          <stop offset="28%" stopColor="#ffc94d" />
          <stop offset="56%" stopColor="#fff3ca" />
          <stop offset="80%" stopColor="#ffcf5e" />
          <stop offset="100%" stopColor="#ffe7ad" />
        </linearGradient>
        <linearGradient id="ci-trail-dust" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffcf6d" />
          <stop offset="45%" stopColor="#fff3c8" />
          <stop offset="100%" stopColor="#ffe3a0" />
        </linearGradient>
        <mask
          id="ci-trail-reveal-mask"
          maskUnits="userSpaceOnUse"
          maskContentUnits="userSpaceOnUse"
          x="0"
          y="0"
          width="100%"
          height="100%"
        >
          <path
            className="ci-trail__path ci-trail__reveal ci-trail__line--mask"
            fill="none"
            stroke="#ffffff"
          />
        </mask>
      </defs>

      {/* Soft atmospheric glow, warm body and crisp gilded core */}
      <path
        className="ci-trail__path ci-trail__reveal ci-trail__line ci-trail__line--glow"
        fill="none"
      />
      <path
        className="ci-trail__path ci-trail__reveal ci-trail__line ci-trail__line--mid"
        fill="none"
      />
      <path
        className="ci-trail__path ci-trail__reveal ci-trail__line ci-trail__line--core"
        fill="none"
      />

      {/* Tiny sparkling stardust scattered behind the sleigh */}
      <g mask="url(#ci-trail-reveal-mask)" className="ci-trail__dust">
        <path
          className="ci-trail__path ci-trail__dust-line ci-trail__dust-line--a"
          fill="none"
          stroke="url(#ci-trail-dust)"
        />
        <path
          className="ci-trail__path ci-trail__dust-line ci-trail__dust-line--b"
          fill="none"
          stroke="#ffe9ae"
        />
        <path
          className="ci-trail__path ci-trail__dust-line ci-trail__dust-line--c"
          fill="none"
          stroke="#fff6da"
        />
      </g>
    </svg>
  );
}
