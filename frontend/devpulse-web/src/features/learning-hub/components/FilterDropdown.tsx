import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, type LucideIcon } from 'lucide-react';
import {
  useAnchoredPopover,
  usePopoverPresence,
} from '../utils/useAnchoredPopover';
import {
  TOOLBAR_CONTROL_CLASS,
  TOOLBAR_PANEL_CLASS,
  TOOLBAR_PANEL_OPTION_FOCUS_CLASS,
  toolbarControlTone,
  toolbarPanelMotion,
} from '../utils/toolbarStyles';

export interface FilterDropdownOption<T extends string> {
  value: T;
  label: string;
}

interface FilterDropdownProps<T extends string> {
  id: string;
  /** Accessible name for the trigger and listbox. */
  label: string;
  /** Short visible name shown on the trigger. */
  controlLabel: string;
  icon: LucideIcon;
  value: T;
  options: ReadonlyArray<FilterDropdownOption<T>>;
  onChange: (value: T) => void;
}

const PANEL_MAX_WIDTH = 196;
const PANEL_MAX_HEIGHT = 280;

/**
 * Accessible custom single-select used for Difficulty and Status. It replaces
 * the browser-native select so the trigger and menu share the same surface,
 * spacing and motion language as the other toolbar filters.
 */
export function FilterDropdown<T extends string>({
  id,
  label,
  controlLabel,
  icon: Icon,
  value,
  options,
  onChange,
}: FilterDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const { triggerRef, panelStyle, placement } = useAnchoredPopover(open, {
    maxHeight: PANEL_MAX_HEIGHT,
    maxWidth: PANEL_MAX_WIDTH,
    align: 'start',
  });
  const { mounted, visible } = usePopoverPresence(open);
  const selectedOption =
    options.find((option) => option.value === value) ?? options[0];
  const active = value !== 'all';
  const panelId = `${id}-panel`;

  const closeAndFocusTrigger = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      const target =
        optionRefs.current[value] ??
        (options[0] ? optionRefs.current[options[0].value] : undefined);
      target?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, options, value]);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (event: Event) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleFocusIn = (event: FocusEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closeAndFocusTrigger();
    };

    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const focusOptionAt = (index: number) => {
    const option = options[index];
    if (option) optionRefs.current[option.value]?.focus();
  };

  const handleOptionKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusOptionAt((index + 1) % options.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusOptionAt((index - 1 + options.length) % options.length);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusOptionAt(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusOptionAt(options.length - 1);
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`${label}: ${selectedOption?.label ?? ''}`}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={`${TOOLBAR_CONTROL_CLASS} ${toolbarControlTone(active, open)}`}
      >
        <Icon
          className={`h-[15px] w-[15px] shrink-0 transition-colors duration-200 ${
            active || open
              ? 'text-[var(--dp-accent)]'
              : 'text-[var(--dp-text-secondary)]'
          }`}
          strokeWidth={1.9}
          aria-hidden="true"
        />
        <span>{controlLabel}</span>
        <span
          aria-hidden="true"
          className={`h-3.5 w-px shrink-0 transition-colors duration-200 ${
            active || open
              ? 'bg-[var(--dp-accent-border)]'
              : 'bg-border'
          }`}
        />
        <span
          className={`truncate ${
            active ? 'font-semibold' : 'font-normal text-secondary-text'
          }`}
        >
          {selectedOption?.label}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-[transform,color] duration-200 ${
            open ? 'rotate-180' : ''
          } ${
            active || open
              ? 'text-[var(--dp-accent)]'
              : 'text-[var(--dp-text-muted)]'
          }`}
          strokeWidth={2}
          aria-hidden="true"
        />
      </button>

      {mounted && (
        <div
          id={panelId}
          role="listbox"
          aria-label={label}
          aria-hidden={!visible}
          inert={!open}
          style={panelStyle}
          className={`${TOOLBAR_PANEL_CLASS} w-[min(196px,calc(100vw-1.5rem))] p-1.5 ${toolbarPanelMotion(
            visible,
            placement,
          )}`}
        >
          <div className="flex flex-col gap-0.5">
            {options.map((option, index) => {
              const selected = option.value === value;
              return (
                <button
                  key={option.value}
                  ref={(node) => {
                    optionRefs.current[option.value] = node;
                  }}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  tabIndex={-1}
                  onClick={() => {
                    onChange(option.value);
                    closeAndFocusTrigger();
                  }}
                  onKeyDown={(event) => handleOptionKeyDown(event, index)}
                  className={`flex w-full items-center justify-between gap-3 rounded-[9px] px-3 py-2 text-left text-[12.5px] transition-colors duration-150 ${TOOLBAR_PANEL_OPTION_FOCUS_CLASS} ${
                    selected
                      ? 'bg-[var(--dp-accent-soft)] font-medium text-[var(--dp-accent)]'
                      : 'text-[var(--dp-text-secondary)] hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)]'
                  }`}
                >
                  <span className="min-w-0 truncate">{option.label}</span>
                  {selected && (
                    <Check
                      className="h-3.5 w-3.5 shrink-0 text-[var(--dp-accent)]"
                      strokeWidth={2.4}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
