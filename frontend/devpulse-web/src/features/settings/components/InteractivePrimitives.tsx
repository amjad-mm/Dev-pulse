import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/utils/cn';
import { useUserSettings } from '../context/SettingsContext';

export interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
  /** Optional trailing count, e.g. "All 20". */
  count?: number | string;
}

export interface GlidingSegmentedControlProps<T extends string | number> {
  options: ReadonlyArray<SegmentOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  /** `tablist` when the control switches panels, `radiogroup` for a value. */
  ariaRole?: 'tablist' | 'radiogroup';
  size?: 'sm' | 'md';
  /** Stretch every option to fill the rail. */
  stretch?: boolean;
  className?: string;
}

/**
 * Segmented control with a single gliding pill. The indicator is positioned
 * from the active button's real `offsetLeft`/`offsetWidth` and animated with a
 * GPU-composited `translate3d`, so options of any width — and font loading,
 * zooming or resizing — stay perfectly aligned.
 */
export function GlidingSegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
  ariaRole = 'radiogroup',
  size = 'md',
  stretch = false,
  className,
}: GlidingSegmentedControlProps<T>) {
  const railRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const [geometry, setGeometry] = useState({ x: 0, width: 0, ready: false });

  const measure = useCallback(() => {
    const active = buttonRefs.current.get(value);
    if (!active) return;
    setGeometry((prev) => {
      const next = {
        x: active.offsetLeft,
        width: active.offsetWidth,
        ready: true,
      };
      if (
        prev.ready &&
        prev.x === next.x &&
        prev.width === next.width
      ) {
        return prev;
      }
      return next;
    });
  }, [value]);

  useLayoutEffect(() => {
    measure();
  }, [measure, options.length]);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return undefined;

    const frame = window.requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    const active = buttonRefs.current.get(value);
    if (active) observer.observe(active);

    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    let cancelled = false;
    void fonts?.ready.then(() => {
      if (!cancelled) measure();
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [measure, value]);

  const isTabs = ariaRole === 'tablist';

  return (
    <div
      ref={railRef}
      role={ariaRole}
      aria-label={ariaLabel}
      className={cn(
        'dp-pill-rail relative inline-flex items-center gap-0.5 rounded-xl border border-border bg-light-surface-subtle p-1',
        stretch && 'flex w-full',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="dp-pill-indicator absolute bottom-1 top-1 left-0 rounded-[9px] bg-accent"
        style={{
          transform: `translate3d(${geometry.x}px, 0, 0)`,
          width: `${geometry.width}px`,
          opacity: geometry.ready ? 1 : 0,
        }}
      />
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            ref={(node) => {
              if (node) buttonRefs.current.set(option.value, node);
              else buttonRefs.current.delete(option.value);
            }}
            type="button"
            role={isTabs ? 'tab' : 'radio'}
            aria-selected={isTabs ? active : undefined}
            aria-checked={isTabs ? undefined : active}
            onClick={() => onChange(option.value)}
            className={cn(
              'relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] font-medium transition-colors duration-200 max-sm:min-h-9',
              stretch && 'flex-1',
              size === 'sm'
                ? 'px-2.5 py-1 text-[11.5px]'
                : 'px-3 py-1.5 text-[12.5px]',
              active
                ? 'text-accent-contrast'
                : 'text-secondary-text hover:text-primary-text',
            )}
          >
            {option.label}
            {option.count !== undefined && (
              <span className="tabular-nums">{option.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface InteractiveBentoCardProps {
  children: ReactNode;
  className?: string;
  /** Stagger position; adds a 35 ms delay per index. */
  index?: number;
  /** Disable the entrance animation (e.g. nested cards). */
  animate?: boolean;
}

/**
 * Bento card with a cursor-tracking monochrome sheen. Pointer updates write
 * CSS custom properties straight to the node — no React re-render per move.
 * Sheen is off under Reduce Motion or when Cursor Glow is disabled.
 */
export function InteractiveBentoCard({
  children,
  className,
  index = 0,
  animate = true,
}: InteractiveBentoCardProps) {
  const { settings } = useUserSettings();
  const cardRef = useRef<HTMLDivElement>(null);
  const sheenEnabled =
    settings.appearance.cursorGlow && !settings.appearance.reduceMotion;

  useEffect(() => {
    const node = cardRef.current;
    if (!node || !sheenEnabled) return undefined;
    const handlePointerMove = (event: PointerEvent) => {
      const rect = node.getBoundingClientRect();
      node.style.setProperty('--cx', `${event.clientX - rect.left}px`);
      node.style.setProperty('--cy', `${event.clientY - rect.top}px`);
      node.style.setProperty('--sheen', '1');
    };
    const handlePointerLeave = () => {
      node.style.setProperty('--sheen', '0');
    };
    node.addEventListener('pointermove', handlePointerMove);
    node.addEventListener('pointerleave', handlePointerLeave);
    return () => {
      node.removeEventListener('pointermove', handlePointerMove);
      node.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [sheenEnabled]);

  return (
    <div
      ref={cardRef}
      data-sheen={sheenEnabled ? 'on' : 'off'}
      style={
        animate
          ? ({ animationDelay: `${index * 35}ms` } as CSSProperties)
          : undefined
      }
      className={cn(
        'settings-card dp-interactive-card relative overflow-hidden rounded-2xl border border-border bg-light-surface',
        animate && 'dp-stagger',
        className,
      )}
    >
      {sheenEnabled && (
        <span
          aria-hidden="true"
          className="dp-card-sheen pointer-events-none absolute inset-0"
        />
      )}
      <div className="relative">{children}</div>
    </div>
  );
}

export interface SpringSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

/** Accessible 44 px switch with a springy thumb. */
export function SpringSwitch({
  checked,
  onChange,
  label,
  disabled = false,
  id,
  className,
}: SpringSwitchProps) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'group relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 after:absolute after:-inset-x-1 after:-inset-y-2.5 after:content-[""] disabled:cursor-not-allowed disabled:opacity-50',
        checked
          ? 'border-accent bg-accent'
          : 'border-border bg-light-surface-subtle hover:border-primary-text/25',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'dp-switch-thumb inline-block h-[18px] w-[18px] rounded-full shadow-sm',
          checked
            ? 'translate-x-[22px] bg-accent-contrast'
            : 'translate-x-[3px] bg-secondary-text',
        )}
      />
    </button>
  );
}

export interface SmoothAccordionRowProps {
  open: boolean;
  onToggle: () => void;
  title: string;
  description?: string;
  /** Right-aligned summary visible when collapsed. */
  summary?: ReactNode;
  /** Small affordance beside the chevron, e.g. "Edit ▾". */
  actionLabel?: string;
  children: ReactNode;
  id: string;
  className?: string;
}

/**
 * Borderless accordion row: a hover-highlighted header, a chevron that rotates
 * 180°, and a `0fr → 1fr` grid body so opening never jumps. Parents pass a
 * single `openId` so opening one row collapses its siblings.
 */
export function SmoothAccordionRow({
  open,
  onToggle,
  title,
  description,
  summary,
  actionLabel = 'Edit',
  children,
  id,
  className,
}: SmoothAccordionRowProps) {
  return (
    <div
      className={cn(
        'rounded-xl border border-transparent transition-colors duration-200 hover:border-border hover:bg-light-surface-subtle/50',
        open && 'border-border bg-light-surface-subtle/40',
        className,
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        id={`${id}-trigger`}
        className="flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-left"
      >
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold text-primary-text">
            {title}
          </span>
          {description && (
            <span className="mt-0.5 block text-[12px] leading-relaxed text-secondary-text">
              {description}
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-3">
          {!open && summary && (
            <span className="hidden max-w-[220px] truncate text-[12px] text-secondary-text sm:block">
              {summary}
            </span>
          )}
          <span className="text-[11.5px] font-medium text-secondary-text">
            {open ? 'Close' : actionLabel}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              'h-4 w-4 text-secondary-text transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
              open && 'rotate-180',
            )}
          />
        </span>
      </button>
      <div
        id={`${id}-panel`}
        role="region"
        aria-labelledby={`${id}-trigger`}
        data-open={open ? 'true' : 'false'}
        className="dp-accordion"
      >
        <div className="dp-accordion-inner">
          <div className="px-3.5 pb-3.5 pt-1">{children}</div>
        </div>
      </div>
    </div>
  );
}
