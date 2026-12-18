import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
} from 'react';
import { SLEIGH_FLIGHT_END_MS, sampleSleighFlight } from '../utils/sleighPath';
import { getIntroTimeline } from '../utils/timeline';
import {
  buildFlightTrail,
  trailLengthAtTime,
  type FlightTrailGeometry,
} from '../utils/trailGeometry';
import {
  createTrailDustRenderer,
  drawTrailDust,
  type TrailDustRenderer,
} from '../effects/trailDust';
import {
  createSparkleField,
  drawSparkleField,
  resetSparkleField,
  type SparkleField,
} from '../effects/sparkleField';
import { ChristmasTypography } from './ChristmasTypography';
import { FestiveSparkles } from './FestiveSparkles';
import { GoldenTrail } from './GoldenTrail';
import { SleighIllustration } from './illustration/SleighIllustration';
import '../styles/christmas-intro.css';

type IntroStyle = CSSProperties & Record<`--ci-${string}`, string>;

interface ViewportSize {
  width: number;
  height: number;
}

export interface ChristmasIntroSceneProps {
  reducedMotion: boolean;
  onFinished: () => void;
}

/** Cap the backing store of the effect canvases for high-DPI screens. */
const MAX_CANVAS_DPR = 2;
/**
 * Pixel budget for each effect canvas. Extremely large high-DPI viewports get
 * a slightly lower backing resolution so the full-screen canvas layers stay
 * cheap to rasterize and composite; small/medium screens keep native DPR.
 */
const MAX_CANVAS_PIXELS = 4_500_000;
const MIN_CANVAS_DPR = 0.75;

function measureOverlay(element: HTMLElement): ViewportSize {
  const rect = element.getBoundingClientRect();
  return {
    width: Math.max(1, rect.width || window.innerWidth),
    height: Math.max(1, rect.height || window.innerHeight),
  };
}

function getCanvasDpr(width: number, height: number): number {
  const deviceDpr = Math.min(
    Math.max(window.devicePixelRatio || 1, 1),
    MAX_CANVAS_DPR,
  );
  const area = Math.max(1, width * height);
  if (area * deviceDpr * deviceDpr <= MAX_CANVAS_PIXELS) return deviceDpr;
  return Math.max(
    MIN_CANVAS_DPR,
    Math.sqrt(MAX_CANVAS_PIXELS / area),
  );
}

function sizeCanvas(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  dpr: number,
): void {
  const pixelWidth = Math.max(1, Math.round(width * dpr));
  const pixelHeight = Math.max(1, Math.round(height * dpr));
  // Assigning width/height resets the context state and clears the canvas, so
  // only touch the attributes when the size actually changed.
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
}

export function ChristmasIntroScene({
  reducedMotion,
  onFinished,
}: ChristmasIntroSceneProps) {
  const timeline = useMemo(
    () => getIntroTimeline(reducedMotion),
    [reducedMotion],
  );

  const overlayRef = useRef<HTMLDivElement>(null);
  const sleighRef = useRef<HTMLDivElement>(null);
  const trailHeadRef = useRef<HTMLDivElement>(null);
  const sparklesCanvasRef = useRef<HTMLCanvasElement>(null);
  const trailDustCanvasRef = useRef<HTMLCanvasElement>(null);
  const onFinishedRef = useRef(onFinished);

  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  useEffect(() => {
    const overlay = overlayRef.current;
    if (overlay) {
      overlay.classList.remove('ci-overlay--leaving');
      overlay.setAttribute('data-christmas-intro-state', 'playing');
    }

    // Toggle the fade imperatively so starting the exit does not re-render
    // the React tree (and repaint the SVG layers) mid-flight.
    const fadeTimer = window.setTimeout(() => {
      if (!overlay) return;
      overlay.classList.add('ci-overlay--leaving');
      overlay.setAttribute('data-christmas-intro-state', 'leaving');
    }, timeline.fadeStartMs);
    const endTimer = window.setTimeout(
      () => onFinishedRef.current(),
      timeline.durationMs,
    );

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(endTimer);
    };
  }, [timeline]);

  useLayoutEffect(() => {
    if (reducedMotion) return;

    const overlay = overlayRef.current;
    const sleigh = sleighRef.current;
    if (!overlay || !sleigh) return;

    const trailPaths = Array.from(
      overlay.querySelectorAll<SVGPathElement>('.ci-trail__path'),
    );
    const sparkleCanvas = sparklesCanvasRef.current;
    const dustCanvas = trailDustCanvasRef.current;
    const sparkleCtx = sparkleCanvas
      ? sparkleCanvas.getContext('2d')
      : null;
    const dustCtx = dustCanvas ? dustCanvas.getContext('2d') : null;

    let viewport = measureOverlay(overlay);
    let dpr = getCanvasDpr(viewport.width, viewport.height);
    if (sparkleCanvas) {
      sizeCanvas(sparkleCanvas, viewport.width, viewport.height, dpr);
    }
    if (dustCanvas) {
      sizeCanvas(dustCanvas, viewport.width, viewport.height, dpr);
    }
    if (dustCtx) {
      dustCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    let geometry: FlightTrailGeometry = buildFlightTrail(
      viewport.width,
      viewport.height,
    );
    let dustRenderer: TrailDustRenderer | null = dustCtx
      ? createTrailDustRenderer(dustCtx, geometry)
      : null;
    let sparkleField: SparkleField | null = sparkleCtx
      ? createSparkleField(dpr)
      : null;

    let rafId = 0;
    let lastElapsedMs = 0;
    let visibleTrailLength = 0;
    let flightFrozen = false;
    let trailDashArray = '';
    let appliedDashOffset = Number.NaN;

    const applyTrailGeometry = () => {
      const dashArray = `${geometry.totalLength} ${geometry.totalLength}`;
      const updateDashArray = dashArray !== trailDashArray;
      for (let index = 0; index < trailPaths.length; index += 1) {
        const path = trailPaths[index];
        path.setAttribute('d', geometry.d);
        if (updateDashArray) {
          path.style.strokeDasharray = dashArray;
        }
      }
      trailDashArray = dashArray;
      appliedDashOffset = Number.NaN;
    };

    const applyTrailReveal = (length: number) => {
      const total = geometry.totalLength;
      const clamped = Math.max(0, Math.min(total, length));
      const offset = total - clamped;
      if (Math.abs(offset - appliedDashOffset) < 0.005) return;
      const value = offset.toFixed(2);
      for (let index = 0; index < trailPaths.length; index += 1) {
        trailPaths[index].style.strokeDashoffset = value;
      }
      appliedDashOffset = offset;
    };

    const renderFlightFrame = (elapsedMs: number) => {
      const elapsed = Math.max(0, Math.min(SLEIGH_FLIGHT_END_MS, elapsedMs));
      const sample = sampleSleighFlight(
        elapsed,
        viewport.width,
        viewport.height,
      );

      // Gentle ramp-in so the first visible frames don't jolt, then a warm
      // 1 : 0.5 harmonic bob and a slow sway layered over the spline path.
      const motionRamp = elapsed > 0 ? Math.min(1, elapsed / 680) : 0;
      const bob =
        (Math.sin(elapsed / 165) * 3.1 + Math.sin(elapsed / 82.5) * 0.8) *
        motionRamp;
      const sway = Math.sin(elapsed / 235) * 1.05 * motionRamp;
      const bank = Math.cos(elapsed / 340) * 0.55 * motionRamp;

      sleigh.style.transform = `translate3d(${sample.x.toFixed(2)}px, ${(
        sample.y + bob
      ).toFixed(2)}px, 0) translate(-50%, -50%) rotate(${(
        sample.angleDeg +
        sway +
        bank
      ).toFixed(2)}deg)`;

      const trailHead = trailHeadRef.current;
      if (trailHead) {
        trailHead.style.transform = `translate3d(${sample.x.toFixed(
          2,
        )}px, ${(sample.y + bob * 0.7).toFixed(2)}px, 0) translate(-50%, -50%)`;
      }

      visibleTrailLength = trailLengthAtTime(geometry, elapsed);
      applyTrailReveal(visibleTrailLength);
    };

    const renderAt = (timeMs: number) => {
      const elapsed = Math.max(0, Math.min(timeline.durationMs, timeMs));
      lastElapsedMs = elapsed;

      // The sleigh and trail freeze once the flight completes, while the
      // sparkles and stardust keep drifting gently through the overlay fade.
      if (elapsed < SLEIGH_FLIGHT_END_MS || !flightFrozen) {
        renderFlightFrame(elapsed);
        flightFrozen = elapsed >= SLEIGH_FLIGHT_END_MS;
      }

      if (dustCtx && dustCanvas && dustRenderer) {
        dustCtx.setTransform(1, 0, 0, 1, 0, 0);
        dustCtx.clearRect(0, 0, dustCanvas.width, dustCanvas.height);
        dustCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawTrailDust(
          dustCtx,
          dustRenderer,
          viewport.width,
          viewport.height,
          elapsed,
          visibleTrailLength,
        );
      }

      if (sparkleCtx && sparkleField) {
        drawSparkleField(
          sparkleCtx,
          sparkleField,
          viewport.width,
          viewport.height,
          elapsed,
        );
      }
    };

    applyTrailGeometry();
    renderAt(0);
    sleigh.style.visibility = 'visible';

    const startTime = performance.now();

    const tick = (timestamp: number) => {
      const elapsed = Math.max(0, timestamp - startTime);
      renderAt(elapsed);
      if (elapsed < timeline.durationMs) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };
    rafId = window.requestAnimationFrame(tick);

    const handleResize = () => {
      const next = measureOverlay(overlay);
      const nextDpr = getCanvasDpr(next.width, next.height);
      if (
        next.width === viewport.width &&
        next.height === viewport.height &&
        nextDpr === dpr
      ) {
        return;
      }
      viewport = next;
      const dprChanged = nextDpr !== dpr;
      dpr = nextDpr;

      if (sparkleCanvas) {
        sizeCanvas(sparkleCanvas, viewport.width, viewport.height, dpr);
      }
      if (dustCanvas) {
        sizeCanvas(dustCanvas, viewport.width, viewport.height, dpr);
      }
      if (dustCtx) {
        dustCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      if (dprChanged && sparkleCtx) {
        sparkleField = createSparkleField(dpr);
      } else if (sparkleField) {
        resetSparkleField(sparkleField);
      }

      geometry = buildFlightTrail(viewport.width, viewport.height);
      dustRenderer = dustCtx
        ? createTrailDustRenderer(dustCtx, geometry)
        : null;
      applyTrailGeometry();
      flightFrozen = false;
      renderAt(lastElapsedMs);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('resize', handleResize);
    };
  }, [reducedMotion, timeline.durationMs]);

  const styleVars: IntroStyle = {
    '--ci-brand-delay': `${timeline.reveal.brand.delayMs}ms`,
    '--ci-brand-duration': `${timeline.reveal.brand.durationMs}ms`,
    '--ci-greeting-delay': `${timeline.reveal.greeting.delayMs}ms`,
    '--ci-greeting-duration': `${timeline.reveal.greeting.durationMs}ms`,
    '--ci-fade-duration': `${timeline.fadeDurationMs}ms`,
  };

  const overlayClassName = [
    'ci-overlay',
    reducedMotion ? 'ci-overlay--reduced' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={overlayRef}
      className={overlayClassName}
      style={styleVars}
      data-christmas-intro="true"
      data-christmas-intro-state="playing"
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      aria-hidden="true"
    >
      <FestiveSparkles canvasRef={sparklesCanvasRef} />
      <GoldenTrail dustCanvasRef={trailDustCanvasRef} />
      <div ref={trailHeadRef} className="ci-trail-head" aria-hidden="true" />

      <div ref={sleighRef} className="ci-sleigh" aria-hidden="true">
        <span className="ci-sleigh-aura" aria-hidden="true" />
        <SleighIllustration />
      </div>

      <ChristmasTypography />
    </div>
  );
}
