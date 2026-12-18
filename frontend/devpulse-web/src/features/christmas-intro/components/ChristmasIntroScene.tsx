import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { SLEIGH_FLIGHT_END_MS, sampleSleighFlight } from '../utils/sleighPath';
import { getIntroTimeline } from '../utils/timeline';
import {
  buildFlightTrail,
  trailLengthAtTime,
  type FlightTrailGeometry,
} from '../utils/trailGeometry';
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

function measureOverlay(element: HTMLElement): ViewportSize {
  const rect = element.getBoundingClientRect();
  return {
    width: Math.max(1, rect.width || window.innerWidth),
    height: Math.max(1, rect.height || window.innerHeight),
  };
}

export function ChristmasIntroScene({
  reducedMotion,
  onFinished,
}: ChristmasIntroSceneProps) {
  const timeline = useMemo(
    () => getIntroTimeline(reducedMotion),
    [reducedMotion],
  );
  const [leaving, setLeaving] = useState(false);

  const overlayRef = useRef<HTMLDivElement>(null);
  const sleighRef = useRef<HTMLDivElement>(null);
  const trailHeadRef = useRef<HTMLDivElement>(null);
  const onFinishedRef = useRef(onFinished);

  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  useEffect(() => {
    setLeaving(false);

    const fadeTimer = window.setTimeout(
      () => setLeaving(true),
      timeline.fadeStartMs,
    );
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

    const trailGeometryPaths = Array.from(
      overlay.querySelectorAll<SVGPathElement>('.ci-trail__path'),
    );
    const trailRevealPaths = Array.from(
      overlay.querySelectorAll<SVGPathElement>('.ci-trail__reveal'),
    );

    let viewport = measureOverlay(overlay);
    let geometry: FlightTrailGeometry = buildFlightTrail(
      viewport.width,
      viewport.height,
    );
    let rafId = 0;
    let lastElapsed = 0;

    const applyTrailGeometry = () => {
      for (const path of trailGeometryPaths) {
        path.setAttribute('d', geometry.d);
      }
    };

    const applyTrailReveal = (visibleLength: number) => {
      const total = geometry.totalLength;
      const clampedVisible = Math.max(0, Math.min(total, visibleLength));
      const dashArray = `${total} ${total}`;
      const dashOffset = total - clampedVisible;
      for (const path of trailRevealPaths) {
        path.style.strokeDasharray = dashArray;
        path.style.strokeDashoffset = String(dashOffset);
      }
    };

    const renderAt = (timeMs: number) => {
      const elapsed = Math.max(0, Math.min(SLEIGH_FLIGHT_END_MS, timeMs));
      lastElapsed = elapsed;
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

      if (trailHeadRef.current) {
        trailHeadRef.current.style.transform = `translate3d(${sample.x.toFixed(
          2,
        )}px, ${(sample.y + bob * 0.7).toFixed(2)}px, 0) translate(-50%, -50%)`;
      }

      applyTrailReveal(trailLengthAtTime(geometry, elapsed));
    };

    applyTrailGeometry();
    renderAt(0);
    sleigh.style.visibility = 'visible';

    const startTime = performance.now();

    const tick = (timestamp: number) => {
      const elapsed = Math.max(0, timestamp - startTime);
      renderAt(elapsed);
      if (elapsed < SLEIGH_FLIGHT_END_MS) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };
    rafId = window.requestAnimationFrame(tick);

    const handleResize = () => {
      const next = measureOverlay(overlay);
      if (next.width === viewport.width && next.height === viewport.height) {
        return;
      }
      viewport = next;
      geometry = buildFlightTrail(viewport.width, viewport.height);
      applyTrailGeometry();
      renderAt(lastElapsed);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('resize', handleResize);
    };
  }, [reducedMotion]);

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
    leaving ? 'ci-overlay--leaving' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={overlayRef}
      className={overlayClassName}
      style={styleVars}
      data-christmas-intro="true"
      data-christmas-intro-state={leaving ? 'leaving' : 'playing'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      aria-hidden="true"
    >
      <FestiveSparkles />
      <GoldenTrail />
      <div ref={trailHeadRef} className="ci-trail-head" aria-hidden="true" />

      <div ref={sleighRef} className="ci-sleigh" aria-hidden="true">
        <span className="ci-sleigh-aura" aria-hidden="true" />
        <SleighIllustration />
      </div>

      <ChristmasTypography />
    </div>
  );
}
