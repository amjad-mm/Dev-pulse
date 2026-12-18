import type { FlightTrailGeometry } from '../utils/trailGeometry';

/**
 * Canvas renderer for the golden trail's stardust.
 *
 * The previous SVG implementation revealed drifting dashes through an animated
 * `<mask>` and three infinite `stroke-dashoffset` CSS animations. Those forced
 * the whole trail/svg layer to repaint every frame. Drawing the same dots on a
 * single canvas layer keeps the exact spacing, speed, colours and reveal while
 * avoiding both the mask and per-frame SVG repaints.
 */

interface DustLayer {
  /** Dash cycle length in CSS pixels (dash + gap). */
  spacing: number;
  /** Initial phase along the trail in CSS pixels (-stroke-dashoffset). */
  baseOffset: number;
  /** Forward drift speed along the trail in CSS pixels per second. */
  speed: number;
  /** Stroke width / dot diameter in CSS pixels. */
  width: number;
  /** Length of the visible dash segment (round caps add `width`). */
  dashLength: number;
  opacity: number;
  /** Solid colour, or null to use the shared golden gradient. */
  color: string | null;
  /** Longer dashes render as capsules; the near-zero dashes render as dots. */
  capsule: boolean;
}

const DUST_LAYERS: readonly DustLayer[] = [
  {
    spacing: 24.1,
    baseOffset: 0,
    speed: 24.1 / 1.9,
    width: 2.8,
    dashLength: 0.1,
    opacity: 0.96,
    color: null,
    capsule: false,
  },
  {
    spacing: 37.1,
    baseOffset: 13,
    speed: 37.1 / 2.8,
    width: 1.9,
    dashLength: 0.1,
    opacity: 0.74,
    color: '#ffe9ae',
    capsule: false,
  },
  {
    spacing: 65.2,
    baseOffset: 21,
    speed: 65.2 / 3.6,
    width: 2.1,
    dashLength: 3.2,
    opacity: 0.62,
    color: '#fff6da',
    capsule: true,
  },
];

export interface TrailDustRenderer {
  geometry: FlightTrailGeometry;
  gradient: CanvasGradient;
}

const TWO_PI = Math.PI * 2;
const CULL_MARGIN = 10;

export function createTrailDustRenderer(
  ctx: CanvasRenderingContext2D,
  geometry: FlightTrailGeometry,
): TrailDustRenderer {
  const { minX, maxX, minY, maxY } = geometry.bounds;
  // Matches the SVG `ci-trail-dust` gradient (x1=0,y1=1 -> x2=1,y2=0).
  const gradient = ctx.createLinearGradient(minX, maxY, maxX, minY);
  gradient.addColorStop(0, '#ffcf6d');
  gradient.addColorStop(0.45, '#fff3c8');
  gradient.addColorStop(1, '#ffe3a0');
  return { geometry, gradient };
}

export function drawTrailDust(
  ctx: CanvasRenderingContext2D,
  renderer: TrailDustRenderer,
  viewportWidth: number,
  viewportHeight: number,
  elapsedMs: number,
  visibleLength: number,
): void {
  const { geometry, gradient } = renderer;
  const { points, lengths, totalLength } = geometry;
  const pointCount = points.length;
  const maxVisible = Math.min(visibleLength, totalLength);
  if (pointCount < 2 || maxVisible <= 0) return;

  const lastIndex = lengths.length - 1;
  const timeSeconds = elapsedMs / 1000;

  for (let layerIndex = 0; layerIndex < DUST_LAYERS.length; layerIndex += 1) {
    const layer = DUST_LAYERS[layerIndex];
    const travel = layer.baseOffset + layer.speed * timeSeconds;
    const firstK = Math.ceil(-travel / layer.spacing);
    const lastK = Math.floor((maxVisible - travel) / layer.spacing);
    if (lastK < firstK) continue;

    ctx.globalAlpha = layer.opacity;
    ctx.fillStyle = layer.color ?? gradient;

    if (layer.capsule) {
      const halfLength = layer.dashLength / 2;
      const radius = layer.width / 2;
      for (let k = firstK; k <= lastK; k += 1) {
        const distance = travel + k * layer.spacing + halfLength;

        // Locate the dot's midpoint along the sampled flight polyline.
        let low = 0;
        let high = lastIndex;
        while (low + 1 < high) {
          const middle = (low + high) >> 1;
          if (lengths[middle] <= distance) low = middle;
          else high = middle;
        }
        const startLength = lengths[low];
        const endLength = lengths[high];
        const span = endLength - startLength;
        const startPoint = points[low];
        const endPoint = points[high];
        const fraction = span > 0 ? (distance - startLength) / span : 0;
        const dx = endPoint.x - startPoint.x;
        const dy = endPoint.y - startPoint.y;
        const x = startPoint.x + dx * fraction;
        const y = startPoint.y + dy * fraction;
        if (
          x < -CULL_MARGIN ||
          x > viewportWidth + CULL_MARGIN ||
          y < -CULL_MARGIN ||
          y > viewportHeight + CULL_MARGIN
        ) {
          continue;
        }

        const angle = Math.atan2(dy, dx);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.beginPath();
        // SVG round caps extend the 3.2px dash by half the stroke width on
        // each end, forming a 5.3 x 2.1px capsule.
        ctx.roundRect(
          -halfLength - radius,
          -radius,
          layer.dashLength + layer.width,
          layer.width,
          radius,
        );
        ctx.fill();
        ctx.restore();
      }
    } else {
      // Round-capped near-zero dashes render as circles of diameter
      // stroke-width + dash length.
      const radius = (layer.width + layer.dashLength) / 2;
      ctx.beginPath();
      for (let k = firstK; k <= lastK; k += 1) {
        const distance = travel + k * layer.spacing + layer.dashLength / 2;

        let low = 0;
        let high = lastIndex;
        while (low + 1 < high) {
          const middle = (low + high) >> 1;
          if (lengths[middle] <= distance) low = middle;
          else high = middle;
        }
        const startLength = lengths[low];
        const endLength = lengths[high];
        const span = endLength - startLength;
        const startPoint = points[low];
        const endPoint = points[high];
        const fraction = span > 0 ? (distance - startLength) / span : 0;
        const x = startPoint.x + (endPoint.x - startPoint.x) * fraction;
        const y = startPoint.y + (endPoint.y - startPoint.y) * fraction;
        if (
          x < -CULL_MARGIN ||
          x > viewportWidth + CULL_MARGIN ||
          y < -CULL_MARGIN ||
          y > viewportHeight + CULL_MARGIN
        ) {
          continue;
        }
        ctx.moveTo(x + radius, y);
        ctx.arc(x, y, radius, 0, TWO_PI);
      }
      ctx.fill();
    }
  }

  ctx.globalAlpha = 1;
}
