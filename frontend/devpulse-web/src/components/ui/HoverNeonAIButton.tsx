import React, { useCallback, useRef } from 'react';

export interface HoverNeonAIButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  active?: boolean;
  loading?: boolean;
  loadingText?: string;
}

const SIZE_CLASSES: Record<NonNullable<HoverNeonAIButtonProps['size']>, string> = {
  sm: 'px-3.5 py-2 text-xs',
  md: 'px-4 py-2.5 text-[13px]',
  lg: 'px-5 py-3 text-sm',
};

export const HoverNeonAIButton: React.FC<HoverNeonAIButtonProps> = ({
  children,
  className = '',
  size = 'md',
  fullWidth = false,
  active = false,
  loading = false,
  loadingText,
  disabled,
  onPointerMove,
  onPointerLeave,
  type = 'button',
  ...props
}) => {
  const btnRef = useRef<HTMLButtonElement>(null);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const el = btnRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        const width = Math.max(1, rect.width);
        const x = Math.round(e.clientX - rect.left);
        const y = Math.round(e.clientY - rect.top);
        const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / width));
        el.style.setProperty('--mx', `${x}px`);
        el.style.setProperty('--my', `${y}px`);
        el.style.setProperty(
          '--aura-shift-x',
          `${((ratio - 0.5) * 16).toFixed(2)}px`,
        );
      }
      onPointerMove?.(e);
    },
    [onPointerMove],
  );

  const handlePointerLeave = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      btnRef.current?.style.setProperty('--aura-shift-x', '0px');
      onPointerLeave?.(e);
    },
    [onPointerLeave],
  );

  const cleanClassName = className
    .split(/\s+/)
    .filter(
      (c) =>
        c &&
        !c.startsWith('bg-') &&
        !c.startsWith('from-') &&
        !c.startsWith('via-') &&
        !c.startsWith('to-'),
    )
    .join(' ');

  return (
    <button
      ref={btnRef}
      type={type}
      disabled={disabled || loading}
      data-active={active ? 'true' : 'false'}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`ai-mode-btn dp-ai-glow ${fullWidth ? 'w-full' : ''} ${cleanClassName}`.trim()}
      {...props}
    >
      <span className={`ai-mode-btn-inner ${SIZE_CLASSES[size]}`}>
        {loading ? (
          <span
            aria-hidden="true"
            className="h-3.5 w-3.5 rounded-full border-2 border-border border-t-primary-text animate-spin"
          />
        ) : active ? (
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--dp-accent)]" />
        ) : null}
        <span>{loading && loadingText ? loadingText : children}</span>
      </span>
    </button>
  );
};

export default HoverNeonAIButton;
