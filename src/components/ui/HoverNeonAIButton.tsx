import {
  useCallback,
  useState,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { Sparkles } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface HoverNeonAIButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  loading?: boolean;
  hideIcon?: boolean;
  icon?: ReactNode;
}

const SIZE_CLASSES: Record<'sm' | 'md', string> = {
  sm: 'h-9 px-4 text-sm',
  md: 'h-10 px-5 text-sm',
};

/**
 * Crisp white AI action pill with a cursor-tracking radial edge-spotlight
 * rendered in DevPulse's pastel palette (#34D399, #38BDF8, #A78BFA, #F472B6, #FBBF24).
 */
export function HoverNeonAIButton({
  children,
  size = 'md',
  fullWidth = false,
  loading = false,
  hideIcon = false,
  icon,
  disabled,
  type = 'button',
  className,
  onMouseMove,
  onMouseLeave,
  ...props
}: HoverNeonAIButtonProps) {
  const isDisabled = Boolean(disabled || loading);
  const [glowing, setGlowing] = useState(false);

  const handleMouseMove = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      if (!isDisabled) {
        const rect = e.currentTarget.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        e.currentTarget.style.setProperty('--mx', `${mx.toFixed(1)}px`);
        e.currentTarget.style.setProperty('--my', `${my.toFixed(1)}px`);
        if (!glowing) setGlowing(true);
      }
      onMouseMove?.(e);
    },
    [isDisabled, glowing, onMouseMove],
  );

  const handleMouseLeave = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      setGlowing(false);
      onMouseLeave?.(e);
    },
    [onMouseLeave],
  );

  return (
    <button
      type={type}
      disabled={isDisabled}
      data-glow={glowing && !isDisabled ? 'true' : 'false'}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={cn(
        'ai-neon-btn inline-flex items-center justify-center rounded-full border border-slate-200 bg-white font-medium text-slate-900 transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer shrink-0',
        SIZE_CLASSES[size],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      <span aria-hidden="true" className="ai-neon-aura" />
      <span aria-hidden="true" className="ai-neon-ring" />
      <span aria-hidden="true" className="ai-neon-fill" />
      <span className="relative z-10 inline-flex items-center justify-center gap-2 whitespace-nowrap">
        {!hideIcon &&
          (icon ?? (
            <Sparkles
              className={cn(
                'h-4 w-4 shrink-0 text-slate-800',
                loading && 'animate-pulse',
              )}
              aria-hidden="true"
            />
          ))}
        <span>{children}</span>
      </span>
    </button>
  );
}
