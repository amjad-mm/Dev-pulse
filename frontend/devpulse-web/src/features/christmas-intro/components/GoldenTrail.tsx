import type { Ref } from 'react';

export interface GoldenTrailProps {
  /** Receives the canvas that paints the drifting stardust layer. */
  dustCanvasRef?: Ref<HTMLCanvasElement>;
}

/**
 * Layered golden flight trail. The three SVG stroke layers keep their original
 * gradients/blur exactly; the rAF loop only advances their reveal offset. The
 * animated stardust lives on a canvas layer drawn alongside them, replacing the
 * per-frame SVG mask + dashed-stroke paint work.
 */
export function GoldenTrail({ dustCanvasRef }: GoldenTrailProps) {
  return (
    <>
      <svg className="ci-trail" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="ci-trail-gradient" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#c9780c" />
            <stop offset="28%" stopColor="#ffc94d" />
            <stop offset="56%" stopColor="#fff3ca" />
            <stop offset="80%" stopColor="#ffcf5e" />
            <stop offset="100%" stopColor="#ffe7ad" />
          </linearGradient>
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
      </svg>
      <canvas
        ref={dustCanvasRef}
        className="ci-trail-dust"
        aria-hidden="true"
      />
    </>
  );
}
