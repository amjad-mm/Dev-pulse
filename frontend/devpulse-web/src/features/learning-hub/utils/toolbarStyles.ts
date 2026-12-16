import { FOCUS_RING } from './focus';

/** Shared trigger geometry so every toolbar filter has identical sizing. */
export const TOOLBAR_CONTROL_CLASS = `inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[11px] border px-2.5 text-[12px] font-medium transition-[color,background-color,border-color,box-shadow] duration-200 ease-out sm:gap-2 sm:px-3 sm:text-[12.5px] ${FOCUS_RING}`;

export function toolbarControlTone(active: boolean, open = false) {
  return active || open
    ? 'border-[#d8cffb] bg-[#f6f3ff] text-[#3f2a73] shadow-[0_1px_2px_rgba(63,42,115,0.05)]'
    : 'border-[#e5e6f0] bg-white text-[#242630] hover:border-[#cfd2e2] hover:bg-[#fafafe]';
}

/** Shared floating panel surface and motion for all toolbar popovers. */
export const TOOLBAR_PANEL_CLASS =
  'absolute z-50 flex flex-col overflow-hidden rounded-[14px] border border-[#e5e6ef] bg-white shadow-[0_18px_40px_-18px_rgba(17,18,22,0.28),0_2px_8px_-4px_rgba(17,18,22,0.08)] transition-[opacity,transform] duration-150 ease-out';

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
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#111216]';
