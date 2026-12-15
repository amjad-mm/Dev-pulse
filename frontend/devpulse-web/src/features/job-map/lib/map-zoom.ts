/** Shared zoom bounds for the SVG fallback map. */
export const MAP_SVG_ZOOM_MIN = 0.8;
export const MAP_SVG_ZOOM_MAX = 2.6;
export const MAP_SVG_ZOOM_STEP = 0.35;

/** Camera-distance step used by the + / - buttons on the Three.js map. */
export const MAP_CAMERA_ZOOM_STEP = 2.2;

export function clampMapZoom(zoom: number): number {
  return Math.min(MAP_SVG_ZOOM_MAX, Math.max(MAP_SVG_ZOOM_MIN, zoom));
}

/**
 * Converts a normalised wheel delta into a multiplicative zoom scale.
 * Positive deltaY (scroll down) zooms out; ctrlKey marks trackpad pinch.
 */
export function wheelZoomScale(deltaY: number, ctrlKey: boolean): number {
  const sensitivity = ctrlKey ? 0.012 : 0.0022;
  const clamped = Math.max(-240, Math.min(240, deltaY));
  return Math.exp(-clamped * sensitivity);
}
