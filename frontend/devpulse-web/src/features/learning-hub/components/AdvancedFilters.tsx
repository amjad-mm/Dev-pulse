import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, SlidersHorizontal } from 'lucide-react';
import { TOPIC_FILTER_OPTIONS } from '../config/learningHubTaxonomy';
import type { LearningTopic } from '../types';
import { FOCUS_RING } from '../utils/focus';
import {
  useAnchoredPopover,
  usePopoverPresence,
} from '../utils/useAnchoredPopover';
import {
  TOOLBAR_CONTROL_CLASS,
  TOOLBAR_PANEL_CLASS,
  toolbarControlTone,
  toolbarPanelMotion,
} from '../utils/toolbarStyles';

interface AdvancedFiltersProps {
  topic: 'all' | LearningTopic;
  onTopicChange: (value: 'all' | LearningTopic) => void;
}

const PANEL_MAX_WIDTH = 272;
const PANEL_MAX_HEIGHT = 330;

/**
 * Additional filters supported by the question model. Topic is the only extra
 * feed filter beyond search, stack, difficulty and status, so it lives here
 * instead of being permanently visible in the toolbar.
 */
export function AdvancedFilters({
  topic,
  onTopicChange,
}: AdvancedFiltersProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const activeCount = topic === 'all' ? 0 : 1;
  const { triggerRef, panelStyle, placement } = useAnchoredPopover(open, {
    maxHeight: PANEL_MAX_HEIGHT,
    maxWidth: PANEL_MAX_WIDTH,
    align: 'end',
  });
  const { mounted, visible } = usePopoverPresence(open);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      const target = optionRefs.current[topic] ?? optionRefs.current.all;
      target?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, topic]);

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
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    };

    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, triggerRef]);

  const closeAndFocusTrigger = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        id="learning-hub-advanced-trigger"
        type="button"
        aria-expanded={open}
        aria-controls="learning-hub-advanced-panel"
        aria-haspopup="true"
        aria-label={
          activeCount > 0
            ? `More Filters, ${activeCount} active filter`
            : 'More Filters'
        }
        onClick={() => setOpen((current) => !current)}
        className={`${TOOLBAR_CONTROL_CLASS} ${toolbarControlTone(
          activeCount > 0,
          open,
        )}`}
      >
        <SlidersHorizontal
          className={`h-[15px] w-[15px] shrink-0 transition-colors duration-200 ${
            activeCount > 0 || open
              ? 'text-[var(--dp-accent)]'
              : 'text-[var(--dp-text-secondary)]'
          }`}
          strokeWidth={1.9}
          aria-hidden="true"
        />
        <span>More Filters</span>
        {activeCount > 0 && (
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--dp-obsidian)] px-1.5 text-[10.5px] font-semibold tabular-nums text-white">
            {activeCount}
          </span>
        )}
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-[transform,color] duration-200 ${
            open ? 'rotate-180' : ''
          } ${
            activeCount > 0 || open
              ? 'text-[var(--dp-accent)]'
              : 'text-[var(--dp-text-muted)]'
          }`}
          strokeWidth={2}
          aria-hidden="true"
        />
      </button>

      {mounted && (
        <div
          id="learning-hub-advanced-panel"
          role="group"
          aria-label="Additional filters"
          aria-hidden={!visible}
          inert={!open}
          style={panelStyle}
          className={`${TOOLBAR_PANEL_CLASS} w-[min(272px,calc(100vw-1.5rem))] ${toolbarPanelMotion(
            visible,
            placement,
          )}`}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-3.5 py-2.5">
            <span className="text-[12.5px] font-semibold text-[var(--dp-text)]">
              More Filters
            </span>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  onTopicChange('all');
                  closeAndFocusTrigger();
                }}
                className={`inline-flex h-7 items-center rounded-[7px] px-2 text-[11.5px] font-semibold text-[var(--dp-accent)] transition-colors duration-150 hover:bg-[var(--dp-accent-soft)] ${FOCUS_RING}`}
              >
                Clear
              </button>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="px-1.5 py-2">
              <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--dp-text-muted)]">
                Topic
              </p>
              <div
                role="radiogroup"
                aria-label="Filter by topic"
                className="flex flex-col gap-0.5"
              >
                {TOPIC_FILTER_OPTIONS.map((option) => {
                  const selected = topic === option.value;
                  return (
                    <label
                      key={option.value}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-[12.5px] transition-colors duration-150 ${
                        selected
                          ? 'bg-[var(--dp-accent-soft)] font-medium text-[var(--dp-accent)]'
                          : 'text-[var(--dp-text-secondary)] hover:bg-[var(--dp-inset-bg)]'
                      }`}
                    >
                      <input
                        ref={(node) => {
                          optionRefs.current[option.value] = node;
                        }}
                        type="radio"
                        name="learning-hub-topic-filter"
                        value={option.value}
                        checked={selected}
                        onChange={() => {
                          onTopicChange(option.value);
                          closeAndFocusTrigger();
                        }}
                        className="peer sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-[background-color,border-color,color] duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-primary-text peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[var(--dp-card-bg-solid)] ${
                          selected
                            ? 'border-[var(--dp-accent)] bg-[var(--dp-accent)] text-white'
                            : 'border-border bg-light-surface'
                        }`}
                      >
                        {selected && (
                          <Check className="h-3 w-3" strokeWidth={2.6} />
                        )}
                      </span>
                      <span className="min-w-0 truncate">{option.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <p className="border-t border-border bg-[var(--dp-inset-bg)] px-3.5 py-2 text-[11px] leading-relaxed text-secondary-text">
              Topic narrows the current feed alongside search and stack filters.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
