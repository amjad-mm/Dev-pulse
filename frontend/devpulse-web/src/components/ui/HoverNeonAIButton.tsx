import React from 'react';

export interface HoverNeonAIButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  active?: boolean;
  showIcon?: boolean;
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
  showIcon: _showIcon = false,
  loading = false,
  loadingText,
  disabled,
  type = 'button',
  ...props
}) => {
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
      type={type}
      disabled={disabled || loading}
      data-active={active ? 'true' : 'false'}
      className={`ai-mode-btn ${fullWidth ? 'w-full' : ''} ${cleanClassName}`.trim()}
      {...props}
    >
      <span aria-hidden="true" className="ai-orbit-ring" />
      <span className={`ai-mode-btn-inner ${SIZE_CLASSES[size]}`}>
        {loading ? (
          <span
            aria-hidden="true"
            className="h-3.5 w-3.5 rounded-full border-2 border-slate-300 border-t-slate-900 animate-spin"
          />
        ) : active ? (
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#4285f4]" />
        ) : null}
        <span>{loading && loadingText ? loadingText : children}</span>
      </span>
    </button>
  );
};

export default HoverNeonAIButton;
