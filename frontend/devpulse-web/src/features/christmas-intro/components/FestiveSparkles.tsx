import type { Ref } from 'react';

export interface FestiveSparklesProps {
  /** Receives the canvas that paints the ambient sparkle constellation. */
  canvasRef?: Ref<HTMLCanvasElement>;
}

/**
 * A small, fixed constellation of warm gold sparkles drifting over the live
 * Dashboard. Kept deterministic and sparse so it adds atmosphere without
 * competing with the interface or the two-line reveal. Rendered on one canvas
 * layer by the scene's animation loop to avoid sixteen animated DOM layers.
 */
export function FestiveSparkles({ canvasRef }: FestiveSparklesProps) {
  return <canvas ref={canvasRef} className="ci-sparkles" aria-hidden="true" />;
}
