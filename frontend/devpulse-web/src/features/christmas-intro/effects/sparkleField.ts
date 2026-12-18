/**
 * Canvas renderer for the ambient golden sparkles.
 *
 * The original implementation animated sixteen DOM spans with CSS transforms,
 * opacity, clip-path stars, drop-shadow filters and box-shadows — sixteen
 * composited layers plus filter/blur work every frame. The same deterministic
 * constellation (positions, sizes, drift, twinkle timing, gold palette and glow)
 * is rendered here as a handful of tiny pre-baked sprites drawn into one canvas
 * layer inside the existing rAF loop.
 */

export interface SparkleSpec {
  x: number;
  y: number;
  size: number;
  delay: number;
  duration: number;
  opacity: number;
  drift: number;
  kind: 'star' | 'dot';
}

interface SparkleEntry {
  spec: SparkleSpec;
  /** Source rectangle of this sprite inside the shared atlas. */
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** Logical sprite size including glow padding, in CSS pixels. */
  boxSize: number;
}

interface DirtyRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface SparkleField {
  dpr: number;
  atlas: HTMLCanvasElement;
  entries: SparkleEntry[];
  /** Device-pixel bounds painted last frame, cleared before the next draw. */
  dirty: (DirtyRect | null)[];
  needsFullClear: boolean;
}

/** Fixed, deterministic constellation covering the viewport sparsely. */
const SPARKLES: readonly SparkleSpec[] = [
  { x: 6.5, y: 19, size: 9, delay: -1.4, duration: 5.8, opacity: 0.7, drift: -9, kind: 'star' },
  { x: 13.5, y: 72, size: 7, delay: -3.1, duration: 6.6, opacity: 0.52, drift: 8, kind: 'dot' },
  { x: 20, y: 11, size: 6, delay: -2.2, duration: 5.2, opacity: 0.58, drift: -6, kind: 'star' },
  { x: 26.5, y: 86, size: 5, delay: -4.4, duration: 7.1, opacity: 0.46, drift: 7, kind: 'dot' },
  { x: 33, y: 27, size: 7, delay: -0.8, duration: 6.3, opacity: 0.58, drift: -8, kind: 'star' },
  { x: 41, y: 8, size: 5, delay: -2.6, duration: 5.6, opacity: 0.5, drift: -5, kind: 'dot' },
  { x: 47, y: 89, size: 8, delay: -3.8, duration: 6.9, opacity: 0.54, drift: 8, kind: 'star' },
  { x: 56, y: 14, size: 6, delay: -1.9, duration: 5.9, opacity: 0.56, drift: -7, kind: 'star' },
  { x: 63, y: 83, size: 5, delay: -4.9, duration: 7.4, opacity: 0.42, drift: 6, kind: 'dot' },
  { x: 71, y: 9, size: 7, delay: -2.9, duration: 6.1, opacity: 0.56, drift: -7, kind: 'dot' },
  { x: 78, y: 31, size: 8, delay: -0.6, duration: 5.5, opacity: 0.62, drift: -9, kind: 'star' },
  { x: 84.5, y: 68, size: 6, delay: -3.4, duration: 6.8, opacity: 0.5, drift: 8, kind: 'star' },
  { x: 89, y: 43, size: 5, delay: -5.1, duration: 7.6, opacity: 0.42, drift: 5, kind: 'dot' },
  { x: 92.5, y: 17, size: 8, delay: -1.7, duration: 6.2, opacity: 0.64, drift: -8, kind: 'star' },
  { x: 94, y: 80, size: 6, delay: -4.1, duration: 7.0, opacity: 0.46, drift: 7, kind: 'dot' },
  { x: 16, y: 46, size: 4.5, delay: -2.4, duration: 6.5, opacity: 0.4, drift: 6, kind: 'dot' },
];

const TAU = Math.PI * 2;
const DEG_TO_RAD = Math.PI / 180;
const GLOW_PADDING = 16;
/** Transparent gutter around each atlas cell so bilinear sampling never bleeds. */
const ATLAS_GUTTER = 2;
const ATLAS_COLUMNS = 4;
/** Conservative radius factor covering the sprite's rotation + filtering. */
const DIRTY_RADIUS_FACTOR = Math.SQRT2 / 2;

const STAR_POINTS: readonly [number, number][] = [
  [0.5, 0],
  [0.58, 0.42],
  [1, 0.5],
  [0.58, 0.58],
  [0.5, 1],
  [0.42, 0.58],
  [0, 0.5],
  [0.42, 0.42],
];

function paintSprite(
  ctx: CanvasRenderingContext2D,
  spec: SparkleSpec,
  originX: number,
  originY: number,
  pixelSize: number,
): void {
  const boxSize = spec.size + GLOW_PADDING * 2;
  const scale = pixelSize / boxSize;
  ctx.save();
  ctx.translate(originX, originY);
  ctx.scale(scale, scale);
  const pad = GLOW_PADDING;
  const size = spec.size;

  if (spec.kind === 'star') {
    const fill = ctx.createLinearGradient(0, pad, 0, pad + size);
    fill.addColorStop(0, '#fffbe8');
    fill.addColorStop(0.46, '#ffe19a');
    fill.addColorStop(1, '#f5b63f');

    ctx.fillStyle = fill;
    ctx.shadowColor = 'rgba(255, 203, 95, 0.72)';
    ctx.shadowBlur = 5 * scale;
    ctx.beginPath();
    for (let index = 0; index < STAR_POINTS.length; index += 1) {
      const [u, v] = STAR_POINTS[index];
      const x = pad + u * size;
      const y = pad + v * size;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  } else {
    const radius = size / 2;
    const cx = pad + radius;
    const cy = pad + radius;

    // Soft outer amber glow matching the original box-shadow falloff.
    const outerRadius = radius + 12;
    const glow = ctx.createRadialGradient(cx, cy, Math.max(0, radius - 1), cx, cy, outerRadius);
    glow.addColorStop(0, 'rgba(255, 197, 86, 0.55)');
    glow.addColorStop(0.3, 'rgba(255, 197, 86, 0.34)');
    glow.addColorStop(0.62, 'rgba(255, 197, 86, 0.11)');
    glow.addColorStop(1, 'rgba(255, 197, 86, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius, 0, TAU);
    ctx.fill();

    // Warm gold body with a top-left highlight.
    const body = ctx.createRadialGradient(
      pad + size * 0.35,
      pad + size * 0.35,
      0,
      pad + size * 0.35,
      pad + size * 0.35,
      size * Math.SQRT1_2 * 1.3,
    );
    body.addColorStop(0, '#fffbea');
    body.addColorStop(0.48, '#ffe3a0');
    body.addColorStop(1, '#f6b948');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export function createSparkleField(dpr: number): SparkleField {
  const pixelSizes = SPARKLES.map((spec) =>
    Math.max(1, Math.ceil((spec.size + GLOW_PADDING * 2) * dpr)),
  );
  let cellSize = 0;
  for (let index = 0; index < pixelSizes.length; index += 1) {
    if (pixelSizes[index] > cellSize) cellSize = pixelSizes[index];
  }
  const cellStride = cellSize + ATLAS_GUTTER * 2;
  const rows = Math.ceil(SPARKLES.length / ATLAS_COLUMNS);
  const atlas = document.createElement('canvas');
  atlas.width = Math.max(1, ATLAS_COLUMNS * cellStride);
  atlas.height = Math.max(1, rows * cellStride);
  const atlasCtx = atlas.getContext('2d');

  const entries: SparkleEntry[] = SPARKLES.map((spec, index) => {
    const pixelSize = pixelSizes[index];
    const column = index % ATLAS_COLUMNS;
    const row = Math.floor(index / ATLAS_COLUMNS);
    const sx = column * cellStride + ATLAS_GUTTER;
    const sy = row * cellStride + ATLAS_GUTTER;
    if (atlasCtx) {
      paintSprite(atlasCtx, spec, sx, sy, pixelSize);
    }
    return {
      spec,
      sx,
      sy,
      sw: pixelSize,
      sh: pixelSize,
      boxSize: spec.size + GLOW_PADDING * 2,
    };
  });

  return {
    dpr,
    atlas,
    entries,
    dirty: new Array<DirtyRect | null>(entries.length).fill(null),
    needsFullClear: true,
  };
}

/**
 * Marks the sparkle canvas for one full clear on the next frame. Call this
 * after the canvas backing store was resized or its previous contents may be
 * stale, since incremental clearing only removes the last frame's sprites.
 */
export function resetSparkleField(field: SparkleField): void {
  field.dirty.fill(null);
  field.needsFullClear = true;
}

/** CSS cubic-bezier(0.42, 0, 0.58, 1) — the twinkle easing. */
function easeInOut(progress: number): number {
  if (progress <= 0) return 0;
  if (progress >= 1) return 1;
  let t = progress;
  for (let iteration = 0; iteration < 4; iteration += 1) {
    const mt = 1 - t;
    const x =
      3 * mt * mt * t * 0.42 + 3 * mt * t * t * 0.58 + t * t * t;
    const dx =
      3 * mt * mt * 0.42 + 6 * mt * t * (0.58 - 0.42) + 3 * t * t * (1 - 0.58);
    if (Math.abs(dx) < 1e-6) break;
    t -= (x - progress) / dx;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }
  const mt = 1 - t;
  // y1 = 0, y2 = 1
  return 3 * mt * t * t + t * t * t;
}

export function drawSparkleField(
  ctx: CanvasRenderingContext2D,
  field: SparkleField,
  viewportWidth: number,
  viewportHeight: number,
  elapsedMs: number,
): void {
  const dpr = field.dpr;
  const canvas = ctx.canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  if (field.needsFullClear) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    field.needsFullClear = false;
  } else {
    // Only erase the tiny bounds each sprite occupied last frame instead of
    // clearing the whole viewport-sized canvas every frame.
    const dirty = field.dirty;
    for (let index = 0; index < dirty.length; index += 1) {
      const rect = dirty[index];
      if (!rect) continue;
      ctx.clearRect(rect.x0, rect.y0, rect.x1 - rect.x0, rect.y1 - rect.y0);
      dirty[index] = null;
    }
  }

  const entries = field.entries;
  const dirty = field.dirty;
  const atlas = field.atlas;
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    const spec = entry.spec;
    const cycle = spec.duration * 1000;
    let local = elapsedMs - spec.delay * 1000;
    if (local < 0) continue;
    local %= cycle * 2;
    const progress = local <= cycle ? local / cycle : 2 - local / cycle;

    let opacity: number;
    let translateY: number;
    let scale: number;
    let rotationDeg: number;
    if (progress <= 0.42) {
      const eased = easeInOut(progress / 0.42);
      opacity = spec.opacity * eased;
      translateY = spec.drift * -0.35 * (1 - eased);
      scale = 0.4 + 0.6 * eased;
      rotationDeg = 12 * eased;
    } else {
      const eased = easeInOut((progress - 0.42) / 0.58);
      opacity = spec.opacity + (0.06 - spec.opacity) * eased;
      translateY = spec.drift * 0.6 * eased;
      scale = 1 - 0.28 * eased;
      rotationDeg = 12 + 16 * eased;
    }
    if (opacity <= 0.002) continue;

    const centerX =
      (spec.x / 100) * viewportWidth + spec.size / 2;
    const centerY =
      (spec.y / 100) * viewportHeight + spec.size / 2 + translateY;
    const radians = rotationDeg * DEG_TO_RAD;
    const cos = Math.cos(radians) * scale * dpr;
    const sin = Math.sin(radians) * scale * dpr;
    const centerDeviceX = centerX * dpr;
    const centerDeviceY = centerY * dpr;

    // Conservative device-pixel bounds of the rotated/scaled sprite so the next
    // frame can erase just this area.
    const radius = (entry.boxSize * DIRTY_RADIUS_FACTOR + 2) * dpr;
    dirty[index] = {
      x0: Math.floor(centerDeviceX - radius),
      y0: Math.floor(centerDeviceY - radius),
      x1: Math.ceil(centerDeviceX + radius),
      y1: Math.ceil(centerDeviceY + radius),
    };

    ctx.setTransform(
      cos,
      sin,
      -sin,
      cos,
      centerDeviceX,
      centerDeviceY,
    );
    ctx.globalAlpha = opacity;
    const half = entry.boxSize / 2;
    ctx.drawImage(
      atlas,
      entry.sx,
      entry.sy,
      entry.sw,
      entry.sh,
      -half,
      -half,
      entry.boxSize,
      entry.boxSize,
    );
  }
  ctx.globalAlpha = 1;
}
