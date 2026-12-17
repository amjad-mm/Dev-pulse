import { FOCUS_RING } from './focus';

/** Shared trigger geometry so every toolbar filter has identical sizing. */
export const TOOLBAR_CONTROL_CLASS = `inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[11px] border px-2.5 text-[12px] font-medium transition-[color,background-color,border-color,box-shadow] duration-200 ease-out sm:gap-2 sm:px-3 sm:text-[12.5px] ${FOCUS_RING}`;

export function toolbarControlTone(active: boolean, open = false) {
  return active || open
    ? 'border-[var(--dp-accent-border)] bg-[var(--dp-accent-soft)] text-[var(--dp-accent)] shadow-[0_1px_2px_rgba(217,83,30,0.08)]'
    : 'border-border bg-light-surface text-primary-text hover:border-[var(--dp-accent-border)] hover:bg-light-surface-subtle';
}

/** Shared floating panel surface and motion for all toolbar popovers. */
export const TOOLBAR_PANEL_CLASS =
  'dp-card absolute z-50 flex flex-col overflow-hidden transition-[opacity,transform] duration-150 ease-out';

export function toolbarPanelMotion(
  visible: boolean,
  placement: 'bottom' | 'top',
) {
  const origin = placement === 'top' ? 'origin-bottom' : 'origin-top';
  if (visible) {
    return `${origin} pointer-events-auto translate-y-0 scale-100 opacity-100`;
  }
  return `${origin} pointer-events-none opacity-0 scale-[0.98] ${
    placement === 'top' ? 'translate-y-1' : '-translate-y-1'
  }`;
}

export const TOOLBAR_PANEL_OPTION_FOCUS_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--dp-accent)]';
