import { useRef, useState, type KeyboardEvent } from 'react';
import {
  ArrowRight,
  Bookmark,
  CircleDot,
  Clock,
  Flame,
  Gauge,
  LayoutGrid,
  Plus,
  Search,
  Star,
  X,
} from 'lucide-react';
import { DIFFICULTY_FILTER_OPTIONS } from '../config/learningHubTaxonomy';
import type { LearningDifficulty, LearningTopic } from '../types';
import {
  DISCOVERY_TABS,
  STATUS_FILTER_OPTIONS,
  type DiscoveryTab,
  type QuestionStatusFilter,
} from '../utils/discovery';
import { FOCUS_RING, FOCUS_RING_WORKSPACE } from '../utils/focus';
import { AdvancedFilters } from './AdvancedFilters';
import { FilterDropdown } from './FilterDropdown';
import { TechStackFilter } from './TechStackFilter';

export interface ActiveFilterToken {
  key: string;
  label: string;
  removeLabel: string;
  onRemove: () => void;
}

interface DiscoveryToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  topic: 'all' | LearningTopic;
  onTopicChange: (value: 'all' | LearningTopic) => void;
  difficulty: 'all' | LearningDifficulty;
  onDifficultyChange: (value: 'all' | LearningDifficulty) => void;
  status: QuestionStatusFilter;
  onStatusChange: (value: QuestionStatusFilter) => void;
  selectedStacks: string[];
  onToggleStack: (stack: string) => void;
  onClearStacks: () => void;
  tab: DiscoveryTab;
  onTabChange: (tab: DiscoveryTab) => void;
  activeFilters: ActiveFilterToken[];
  onClearAllFilters: () => void;
  shownCount: number;
  totalCount: number;
  loading: boolean;
  savedCount: number;
  onAskQuestion: () => void;
}

function getTabIcon(tabId: DiscoveryTab) {
  switch (tabId) {
    case 'all':
      return LayoutGrid;
    case 'trending':
      return Flame;
    case 'recent':
      return Clock;
    case 'popular':
      return Star;
    case 'saved':
      return Bookmark;
  }
}

const CHIP_CLASS =
  'inline-flex max-w-full items-center gap-1 rounded-full border border-[#e3ddf5] bg-[#f6f4fd] py-0.5 pl-2.5 pr-1 text-[11.5px] font-medium text-[#49366f] transition-colors duration-150 hover:border-[#d5c9f4]';
const CHIP_REMOVE_CLASS = `inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#6b5a94] transition-[background-color,color,transform] duration-150 hover:bg-[#e8e1fa] hover:text-[#3f2a73] active:scale-90 ${FOCUS_RING}`;

export function DiscoveryToolbar({
  search,
  onSearchChange,
  topic,
  onTopicChange,
  difficulty,
  onDifficultyChange,
  status,
  onStatusChange,
  selectedStacks,
  onToggleStack,
  onClearStacks,
  tab,
  onTabChange,
  activeFilters,
  onClearAllFilters,
  shownCount,
  totalCount,
  loading,
  savedCount,
  onAskQuestion,
}: DiscoveryToolbarProps) {
  const [techStackOpen, setTechStackOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % DISCOVERY_TABS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex =
        (index - 1 + DISCOVERY_TABS.length) % DISCOVERY_TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = DISCOVERY_TABS.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = DISCOVERY_TABS[nextIndex];
    onTabChange(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  };

  const countLabel =
    loading && totalCount === 0
      ? 'Loading questions...'
      : `Showing ${shownCount} of ${totalCount}`;

  const hasSearch = search.trim().length > 0;
  const hasActiveFilters =
    selectedStacks.length > 0 || activeFilters.length > 0;
  const visibleTechChips = selectedStacks.slice(0, 2);
  const hiddenTechCount = Math.max(selectedStacks.length - 2, 0);

  return (
    <section
      aria-label="Search and filter questions"
      className="rounded-[16px] border border-[#e6e7f1] bg-white p-3 shadow-[0_2px_10px_-6px_rgba(17,18,22,0.08)] sm:p-3.5"
    >
      {/* Row 1: segmented navigation */}
      <div className="flex min-w-0 items-center">
        <div
          role="tablist"
          aria-label="Question views"
          className="no-scrollbar flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-[13px] border border-[#e7e8f1] bg-[#f4f5f9] p-1 shadow-[inset_0_1px_2px_rgba(17,18,22,0.03)]"
        >
          {DISCOVERY_TABS.map((item, index) => {
            const active = tab === item.id;
            const Icon = getTabIcon(item.id);
            return (
              <button
                key={item.id}
                ref={(node) => {
                  tabRefs.current[item.id] = node;
                }}
                type="button"
                role="tab"
                id={`learning-hub-tab-${item.id}`}
                aria-selected={active}
                aria-controls="learning-hub-feed"
                tabIndex={active ? 0 : -1}
                onClick={() => onTabChange(item.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[9px] px-2.5 text-[12px] transition-[background-color,color,box-shadow] duration-200 ease-out sm:px-3 sm:text-[12.5px] ${FOCUS_RING_WORKSPACE} ${
                  active
                    ? 'bg-[#111216] font-semibold text-white shadow-[0_5px_12px_-5px_rgba(17,18,22,0.45)]'
                    : 'bg-white/80 font-medium text-[#4a4d5c] shadow-[0_1px_2px_rgba(17,18,22,0.04)] hover:bg-white hover:text-[#18191d]'
                }`}
              >
                <Icon
                  className={`h-[15px] w-[15px] shrink-0 ${
                    active ? 'text-white' : 'text-[#666979]'
                  }`}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
                {item.id === 'saved' && savedCount > 0 && (
                  <span
                    className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10.5px] font-semibold tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[#eef0f6] text-[#3c3f4d]'
                    }`}
                  >
                    {savedCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Row 2: filter controls */}
      <div
        role="group"
        aria-label="Question filters"
        className="mt-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2"
      >
        <TechStackFilter
          open={techStackOpen}
          onOpenChange={setTechStackOpen}
          selectedStacks={selectedStacks}
          onToggleStack={onToggleStack}
          onClearStacks={onClearStacks}
        />

        <FilterDropdown<LearningDifficulty | 'all'>
          id="learning-hub-filter-difficulty"
          label="Filter by difficulty"
          controlLabel="Difficulty"
          icon={Gauge}
          value={difficulty}
          options={DIFFICULTY_FILTER_OPTIONS}
          onChange={onDifficultyChange}
        />

        <FilterDropdown<QuestionStatusFilter>
          id="learning-hub-filter-status"
          label="Filter by answer status"
          controlLabel="Status"
          icon={CircleDot}
          value={status}
          options={STATUS_FILTER_OPTIONS}
          onChange={onStatusChange}
        />

        <AdvancedFilters topic={topic} onTopicChange={onTopicChange} />
      </div>

      {/* Row 3: search and primary action */}
      <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <label htmlFor="learning-hub-search" className="sr-only">
            Search questions by title, description, or code
          </label>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6f7280]"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            id="learning-hub-search"
            name="learningHubSearch"
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search questions, code snippets, or topics..."
            className={`lh-search-input h-11 w-full rounded-[12px] border pl-9 pr-10 text-[12.5px] text-primary-text placeholder:text-[11.5px] placeholder:text-secondary-text transition-[border-color,background-color,box-shadow] duration-200 hover:border-[#cfd2e2] focus:border-[#b9a8ec] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#f0ecfb] sm:pl-10 sm:text-[13px] sm:placeholder:text-[13px] ${
              hasSearch
                ? 'border-[#d8cffb] bg-white'
                : 'border-[#e5e6f0] bg-[#fafafe]'
            }`}
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                searchInputRef.current?.focus();
              }}
              aria-label="Clear search"
              className={`absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-[9px] text-secondary-text transition-[background-color,color,transform] duration-150 hover:bg-[#f0f1f6] hover:text-primary-text active:scale-90 ${FOCUS_RING}`}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onAskQuestion}
          aria-label="Ask a Question"
          className={`group inline-flex h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-[12px] bg-[#111216] px-4 text-[12.5px] font-semibold text-white shadow-[0_10px_22px_-12px_rgba(17,18,22,0.55)] transition-[background-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:bg-[#23262f] hover:shadow-[0_14px_26px_-14px_rgba(17,18,22,0.6)] active:translate-y-0 active:scale-[0.99] sm:w-auto sm:px-5 ${FOCUS_RING_WORKSPACE}`}
        >
          <Plus className="h-4 w-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />
          <span>Ask a Question</span>
          <ArrowRight
            className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
            strokeWidth={2.1}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Compact result metadata and selected-filter indicators */}
      <div
        className={`mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-2 ${
          hasActiveFilters ? 'border-t border-[#eef0f6] pt-2.5' : ''
        }`}
      >
        <p
          className="flex shrink-0 items-center gap-1.5 text-[11.5px] font-medium tabular-nums text-secondary-text"
          aria-live="polite"
        >
          {loading && totalCount > 0 && (
            <span
              className="lh-spinner h-3 w-3 rounded-full border-2 border-border border-t-primary-text"
              aria-hidden="true"
            />
          )}
          <span>{countLabel}</span>
        </p>

        {hasActiveFilters && (
          <div
            role="region"
            aria-label="Active filters"
            className="flex w-full min-w-0 flex-wrap items-center gap-1.5 sm:w-auto sm:flex-1"
          >
            {visibleTechChips.map((stack) => (
              <span key={stack} className={CHIP_CLASS}>
                <span className="truncate">{stack}</span>
                <button
                  type="button"
                  onClick={() => onToggleStack(stack)}
                  aria-label={`Remove ${stack} technology filter`}
                  className={CHIP_REMOVE_CLASS}
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))}

            {hiddenTechCount > 0 && (
              <button
                type="button"
                onClick={() => setTechStackOpen(true)}
                aria-label={`Show all selected technologies (${selectedStacks.length} selected)`}
                className={`inline-flex h-6 items-center rounded-full border border-[#e3ddf5] bg-white px-2.5 text-[11.5px] font-semibold text-[#5b3a9e] transition-colors duration-150 hover:bg-[#f4f1ff] ${FOCUS_RING}`}
              >
                +{hiddenTechCount} more
              </button>
            )}

            {selectedStacks.length > 0 && (
              <button
                type="button"
                onClick={onClearStacks}
                className={`inline-flex h-6 items-center rounded-full px-2 text-[11.5px] font-medium text-secondary-text transition-colors duration-150 hover:bg-[#f4f5fa] hover:text-primary-text ${FOCUS_RING}`}
              >
                Clear tech
              </button>
            )}

            {activeFilters.map((filter) => (
              <span key={filter.key} className={CHIP_CLASS}>
                <span className="truncate">{filter.label}</span>
                <button
                  type="button"
                  onClick={filter.onRemove}
                  aria-label={filter.removeLabel}
                  className={CHIP_REMOVE_CLASS}
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))}

            <button
              type="button"
              onClick={onClearAllFilters}
              aria-label="Clear all filters"
              className={`ml-auto inline-flex h-6 items-center rounded-[7px] px-2 text-[11.5px] font-semibold text-[#242630] transition-colors duration-150 hover:bg-[#f4f5fa] hover:text-[#111216] ${FOCUS_RING}`}
            >
              Clear all
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
