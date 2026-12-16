import { useEffect, useMemo, useRef, useState } from 'react';
import { Boxes, Check, ChevronDown, Search, X } from 'lucide-react';
import { TECH_STACK_GROUPS } from '../config/learningHubTaxonomy';
import { FOCUS_RING } from '../utils/focus';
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

interface TechStackFilterProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedStacks: string[];
  onToggleStack: (stack: string) => void;
  onClearStacks: () => void;
}

const PANEL_MAX_WIDTH = 340;
const PANEL_MAX_HEIGHT = 430;

/**
 * Multi-select technology picker for the Learning Hub toolbar.
 *
 * The trigger and floating panel are kept together so focus, outside clicks
 * and Escape can be handled without touching the rest of the page.
 */
export function TechStackFilter({
  open,
  onOpenChange,
  selectedStacks,
  onToggleStack,
  onClearStacks,
}: TechStackFilterProps) {
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const { triggerRef, panelStyle, placement } = useAnchoredPopover(open, {
    maxHeight: PANEL_MAX_HEIGHT,
    maxWidth: PANEL_MAX_WIDTH,
    align: 'start',
  });
  const { mounted, visible } = usePopoverPresence(open);

  const selectedSet = useMemo(
    () => new Set(selectedStacks),
    [selectedStacks],
  );

  const filteredGroups = useMemo(() => {
    const term = query.trim().toLowerCase();
    return TECH_STACK_GROUPS.map((group) => ({
      ...group,
      stacks: group.stacks.filter(
        (stack) => !term || stack.toLowerCase().includes(term),
      ),
    })).filter((group) => group.stacks.length > 0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const frame = window.requestAnimationFrame(() => {
      searchRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (event: Event) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        onOpenChange(false);
      }
    };
    const handleFocusIn = (event: FocusEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        onOpenChange(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onOpenChange(false);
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
  }, [open, onOpenChange, triggerRef]);

  const closeAndFocusTrigger = () => {
    onOpenChange(false);
    triggerRef.current?.focus();
  };

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        id="learning-hub-tech-trigger"
        type="button"
        aria-expanded={open}
        aria-controls="learning-hub-tech-panel"
        aria-haspopup="true"
        onClick={() => onOpenChange(!open)}
        className={`${TOOLBAR_CONTROL_CLASS} ${toolbarControlTone(
          selectedStacks.length > 0,
          open,
        )}`}
      >
        <Boxes
          className={`h-[15px] w-[15px] shrink-0 transition-colors duration-200 ${
            selectedStacks.length > 0 || open
              ? 'text-[#6b5a99]'
              : 'text-[#6f7280]'
          }`}
          strokeWidth={1.9}
          aria-hidden="true"
        />
        <span>Tech Stack</span>
        {selectedStacks.length > 0 && (
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#111216] px-1.5 text-[10.5px] font-semibold tabular-nums text-white">
            {selectedStacks.length}
          </span>
        )}
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-[transform,color] duration-200 ${
            open ? 'rotate-180' : ''
          } ${
            selectedStacks.length > 0 || open
              ? 'text-[#5c468f]'
              : 'text-[#7b7e8c]'
          }`}
          strokeWidth={2}
          aria-hidden="true"
        />
      </button>

      {mounted && (
        <div
          id="learning-hub-tech-panel"
          role="group"
          aria-label="Filter by technology stack"
          aria-hidden={!visible}
          inert={!open}
          style={panelStyle}
          className={`${TOOLBAR_PANEL_CLASS} w-[min(340px,calc(100vw-1.5rem))] ${toolbarPanelMotion(
            visible,
            placement,
          )}`}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#eef0f6] px-3.5 py-2.5">
            <span className="text-[12.5px] font-semibold text-[#18191d]">
              Tech Stack
            </span>
            {selectedStacks.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClearStacks();
                  searchRef.current?.focus();
                }}
                className={`inline-flex h-7 items-center rounded-[7px] px-2 text-[11.5px] font-semibold text-[#5b3a9e] transition-colors duration-150 hover:bg-[#f4f1ff] ${FOCUS_RING}`}
              >
                Clear all
              </button>
            )}
          </div>

          <div className="shrink-0 px-3 pt-3">
            <div className="relative">
              <label htmlFor="learning-hub-tech-search" className="sr-only">
                Search technologies
              </label>
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7b7e8c]"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                id="learning-hub-tech-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search technologies..."
                className="lh-search-input h-9 w-full rounded-[9px] border border-[#e5e6f0] bg-[#fafafe] pl-8 pr-8 text-[12.5px] text-primary-text placeholder:text-secondary-text transition-[border-color,background-color,box-shadow] duration-200 hover:border-[#cfd2e2] focus:border-[#b9a8ec] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#f0ecfb]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    searchRef.current?.focus();
                  }}
                  aria-label="Clear technology search"
                  className={`absolute right-1 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[7px] text-secondary-text transition-colors duration-150 hover:bg-[#f0f1f6] hover:text-primary-text ${FOCUS_RING}`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
            {filteredGroups.length > 0 ? (
              filteredGroups.map((group) => (
                <div key={group.id} className="py-1">
                  <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#7b7e8c]">
                    {group.label}
                  </p>
                  <div
                    role="group"
                    aria-label={group.label}
                    className="flex flex-col gap-0.5"
                  >
                    {group.stacks.map((stack) => {
                      const isSelected = selectedSet.has(stack);
                      return (
                        <button
                          key={stack}
                          type="button"
                          role="checkbox"
                          aria-checked={isSelected}
                          onClick={() => onToggleStack(stack)}
                          className={`flex w-full items-center gap-2.5 rounded-[9px] px-2 py-1.5 text-left text-[12.5px] transition-colors duration-150 ${TOOLBAR_PANEL_OPTION_FOCUS_CLASS} ${
                            isSelected
                              ? 'bg-[#f4f1fb] font-medium text-[#3f2a73]'
                              : 'text-[#30323e] hover:bg-[#f7f7fb]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-[background-color,border-color,color] duration-150 ${
                              isSelected
                                ? 'border-[#111216] bg-[#111216] text-white'
                                : 'border-[#c9ccdb] bg-white'
                            }`}
                          >
                            {isSelected && (
                              <Check className="h-3 w-3" strokeWidth={2.6} />
                            )}
                          </span>
                          <span className="min-w-0 truncate">{stack}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            ) : (
              <p className="px-3 py-6 text-center text-[12px] text-secondary-text">
                No technologies match “{query.trim()}”.
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[#eef0f6] bg-[#fcfcfe] px-3.5 py-2.5">
            <span className="text-[11.5px] tabular-nums text-secondary-text">
              {selectedStacks.length} selected
            </span>
            <button
              type="button"
              onClick={closeAndFocusTrigger}
              className={`inline-flex h-8 items-center rounded-[8px] bg-[#111216] px-3 text-[12px] font-semibold text-white transition-colors duration-150 hover:bg-[#23262f] ${FOCUS_RING}`}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
