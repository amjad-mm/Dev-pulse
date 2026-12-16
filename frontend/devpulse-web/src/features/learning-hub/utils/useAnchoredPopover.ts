import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';

const VIEWPORT_MARGIN = 12;
const POPOVER_GAP = 8;
const MIN_SPACE_BELOW = 260;
const MIN_PANEL_HEIGHT = 160;

interface AnchoredPopoverOptions {
  maxHeight: number;
  maxWidth: number;
  /** Which panel edge lines up with the trigger before clamping. */
  align?: 'start' | 'end';
}

/**
 * Keeps an absolutely positioned popover inside the viewport. The panel opens
 * below its trigger by default, flips above when there is more room there,
 * caps its height so the inner scroll area never runs off-screen, and nudges
 * itself horizontally so narrow viewports still keep a safe gutter.
 */
export function useAnchoredPopover(
  open: boolean,
  { maxHeight, maxWidth, align = 'start' }: AnchoredPopoverOptions,
) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({
    top: `calc(100% + ${POPOVER_GAP}px)`,
    maxHeight,
  });

  const update = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const spaceBelow =
      viewportHeight - rect.bottom - POPOVER_GAP - VIEWPORT_MARGIN;
    const spaceAbove = rect.top - POPOVER_GAP - VIEWPORT_MARGIN;
    const openAbove =
      spaceBelow < MIN_SPACE_BELOW && spaceAbove > spaceBelow;
    const available = Math.max(
      Math.floor(openAbove ? spaceAbove : spaceBelow),
      MIN_PANEL_HEIGHT,
    );
    const panelWidth = Math.min(maxWidth, viewportWidth - VIEWPORT_MARGIN * 2);

    let horizontal: CSSProperties;
    if (align === 'end') {
      const desiredRight = Math.min(
        Math.max(rect.right, VIEWPORT_MARGIN + panelWidth),
        viewportWidth - VIEWPORT_MARGIN,
      );
      horizontal = {
        left: 'auto',
        right: `${Math.round(rect.right - desiredRight)}px`,
      };
    } else {
      const desiredLeft = Math.min(
        Math.max(rect.left, VIEWPORT_MARGIN),
        viewportWidth - VIEWPORT_MARGIN - panelWidth,
      );
      horizontal = {
        left: `${Math.round(desiredLeft - rect.left)}px`,
        right: 'auto',
      };
    }

    const next: CSSProperties = {
      ...horizontal,
      top: openAbove ? 'auto' : `calc(100% + ${POPOVER_GAP}px)`,
      bottom: openAbove ? `calc(100% + ${POPOVER_GAP}px)` : 'auto',
      maxHeight: Math.min(maxHeight, available),
    };
    setPanelStyle((previous) =>
      previous.top === next.top &&
      previous.bottom === next.bottom &&
      previous.left === next.left &&
      previous.right === next.right &&
      previous.maxHeight === next.maxHeight
        ? previous
        : next,
    );
  }, [align, maxHeight, maxWidth]);

  useLayoutEffect(() => {
    if (!open) return;
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, update]);

  return {
    triggerRef,
    panelStyle,
    placement: panelStyle.top === 'auto' ? ('top' as const) : ('bottom' as const),
  };
}

/**
 * Keeps a popover mounted for its short exit transition while reporting
 * whether it should currently be visible. Opening is driven on the next frame
 * so the opacity/scale transition can run from the closed state.
 */
export function usePopoverPresence(open: boolean, duration = 160) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const frame = window.requestAnimationFrame(() => setVisible(true));
      return () => window.cancelAnimationFrame(frame);
    }
    setVisible(false);
    const timer = window.setTimeout(() => setMounted(false), duration);
    return () => window.clearTimeout(timer);
  }, [open, duration]);

  return { mounted: mounted || open, visible: open && visible };
}
