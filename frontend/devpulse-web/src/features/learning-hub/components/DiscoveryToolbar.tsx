import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  ArrowRight,
  Bookmark,
  ChevronDown,
  Clock,
  Flame,
  LayoutGrid,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import {
  DIFFICULTY_FILTER_OPTIONS,
  TECH_STACKS,
  TOPIC_FILTER_OPTIONS,
} from '../config/learningHubTaxonomy';
import type { LearningDifficulty, LearningTopic } from '../types';
import {
  DISCOVERY_TABS,
  STATUS_FILTER_OPTIONS,
  type DiscoveryTab,
  type QuestionStatusFilter,
} from '../utils/discovery';
import { FOCUS_RING, FOCUS_RING_WORKSPACE } from '../utils/focus';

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
  stack: string;
  onStackChange: (value: string) => void;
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

function FilterSelect({
  id,
  label,
  value,
  active,
  onChange,
  children,
}: {
  id: string;
  label: string;
  value: string;
  active: boolean;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <div className="relative min-w-0">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`h-9 w-full appearance-none truncate rounded-full border pl-3.5 pr-8 text-[12.5px] transition-colors hover:border-[#cfd2e2] focus:border-primary-text focus:outline-none focus:ring-2 focus:ring-lavender/70 ${
          active
            ? 'border-[#cfc6f8] bg-[#f5f2ff] font-semibold text-[#4b2697]'
            : 'border-[#e5e6f0] bg-[#fafafe] text-primary-text'
        }`}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary-text"
        aria-hidden="true"
      />
    </div>
  );
}

export function DiscoveryToolbar({
  search,
  onSearchChange,
  topic,
  onTopicChange,
  difficulty,
  onDifficultyChange,
  status,
  onStatusChange,
  stack,
  onStackChange,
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
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const activeFilterControlCount =
    (topic !== 'all' ? 1 : 0) +
    (difficulty !== 'all' ? 1 : 0) +
    (status !== 'all' ? 1 : 0);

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
      : `${shownCount} of ${totalCount}`;

  const hasSearch = search.trim().length > 0;

  return (
    <section
      aria-label="Search and filter questions"
      className="flex flex-col gap-3"
    >
      {/* Row 1: Pill navigation tabs + Ask a Question button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Question views"
          className="no-scrollbar flex max-w-full items-center gap-2 overflow-x-auto py-0.5"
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
                className={`inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-[13px] transition-all duration-150 ${FOCUS_RING_WORKSPACE} ${
                  active
                    ? 'border-[#111216] bg-[#111216] font-semibold text-white shadow-[0_6px_16px_-8px_rgba(17,18,22,0.55)]'
                    : 'border-[#e5e6f0] bg-white font-medium text-[#22242d] hover:border-[#d0d2e2] hover:bg-[#fafafe]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${active ? 'text-white' : 'text-[#4e5263]'}`}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
                {item.id === 'saved' && savedCount > 0 && (
                  <span
                    className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[#f1f2f8] text-[#343746]'
                    }`}
                  >
                    {savedCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onAskQuestion}
          className={`inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-[#111216] px-5 text-[13px] font-semibold text-white shadow-[0_8px_20px_-10px_rgba(17,18,22,0.6)] transition-all duration-150 hover:bg-[#23262f] active:scale-[0.98] ${FOCUS_RING_WORKSPACE}`}
        >
          <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          <span>Ask a Question</span>
          <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      {/* Row 2: Technology Stack filter pills */}
      <div
        id="learning-hub-stack-filters"
        role="group"
        aria-label="Filter by technology stack"
        className="no-scrollbar flex items-center gap-2 overflow-x-auto py-0.5 sm:flex-wrap sm:overflow-visible"
      >
        {TECH_STACKS.map((option) => {
          const active = stack === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => onStackChange(option.value)}
              className={`inline-flex h-8.5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[12.5px] transition-all duration-150 ${FOCUS_RING_WORKSPACE} ${
                active
                  ? 'border-[#111216] bg-[#111216] font-semibold text-white shadow-[0_4px_12px_-6px_rgba(17,18,22,0.5)]'
                  : 'border-[#e5e6f0] bg-white font-medium text-[#363948] hover:border-[#cfd2e2] hover:bg-[#fafafe] hover:text-[#111216]'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {/* Row 3: Search & additional filter controls (Topic, Difficulty, Status) */}
      <div className="rounded-[16px] border border-[#e7e8f2] bg-white px-3 py-2.5 shadow-[0_2px_8px_-4px_rgba(17,18,22,0.04)] sm:px-3.5">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <label htmlFor="learning-hub-search" className="sr-only">
                Search questions by title, description, or code
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary-text"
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
                className={`lh-search-input h-9 w-full rounded-full border pl-9 pr-9 text-[12.5px] text-primary-text placeholder:text-secondary-text transition-colors hover:border-[#cfd2e2] focus:border-primary-text focus:bg-white focus:outline-none focus:ring-2 focus:ring-lavender/70 ${
                  hasSearch
                    ? 'border-[#cfc6f8] bg-white'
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
                  className={`absolute right-1 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-secondary-text transition-colors hover:bg-light-surface-subtle hover:text-primary-text ${FOCUS_RING}`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileFiltersOpen((open) => !open)}
              aria-expanded={mobileFiltersOpen}
              aria-controls="learning-hub-filter-fields"
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium text-primary-text transition-colors sm:hidden ${FOCUS_RING} ${
                mobileFiltersOpen || activeFilterControlCount > 0
                  ? 'border-[#cfc6f8] bg-[#f5f2ff] text-[#4b2697]'
                  : 'border-[#e5e6f0] bg-white hover:bg-[#fafafe]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Filters</span>
              {activeFilterControlCount > 0 && (
                <span className="inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#4b2697] px-1 text-[10.5px] font-semibold tabular-nums text-white">
                  {activeFilterControlCount}
                </span>
              )}
            </button>
          </div>

          <div
            id="learning-hub-filter-fields"
            className={`${
              mobileFiltersOpen ? 'grid' : 'hidden'
            } grid-cols-1 gap-2 sm:grid sm:w-full sm:grid-cols-3 lg:w-[390px] lg:shrink-0`}
          >
            <FilterSelect
              id="learning-hub-filter-topic"
              label="Filter by topic"
              value={topic}
              active={topic !== 'all'}
              onChange={(value) => onTopicChange(value as 'all' | LearningTopic)}
            >
              {TOPIC_FILTER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              id="learning-hub-filter-difficulty"
              label="Filter by difficulty"
              value={difficulty}
              active={difficulty !== 'all'}
              onChange={(value) =>
                onDifficultyChange(value as 'all' | LearningDifficulty)
              }
            >
              {DIFFICULTY_FILTER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              id="learning-hub-filter-status"
              label="Filter by answer status"
              value={status}
              active={status !== 'all'}
              onChange={(value) => onStatusChange(value as QuestionStatusFilter)}
            >
              {STATUS_FILTER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </FilterSelect>
          </div>

          <div
            className="hidden shrink-0 items-center gap-1.5 pl-1 text-[12px] font-medium tabular-nums text-secondary-text xl:flex"
            aria-live="polite"
          >
            {loading && totalCount > 0 && (
              <span
                className="lh-spinner h-3 w-3 rounded-full border-2 border-border border-t-primary-text"
                aria-hidden="true"
              />
            )}
            <span>{countLabel}</span>
          </div>
        </div>

        {activeFilters.length > 0 && (
          <div
            role="region"
            aria-label="Active filters"
            className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 border-t border-[#eeeff6] pt-2.5"
          >
            <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-secondary-text">
              Active
            </span>
            {activeFilters.map((filter) => (
              <span
                key={filter.key}
                className="inline-flex max-w-full items-center gap-1 rounded-full border border-[#ddd5f8] bg-[#f5f2ff] py-0.5 pl-2.5 pr-1 text-[12px] font-medium text-[#4b2697]"
              >
                <span className="truncate">{filter.label}</span>
                <button
                  type="button"
                  onClick={filter.onRemove}
                  aria-label={filter.removeLabel}
                  className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#5b21b6]/70 transition-colors hover:bg-[#e5dfff] hover:text-[#4b2697] ${FOCUS_RING}`}
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={onClearAllFilters}
              className={`ml-auto inline-flex h-7 items-center rounded-full px-2.5 text-[12px] font-medium text-primary-text underline-offset-4 transition-colors hover:bg-light-surface-subtle hover:underline ${FOCUS_RING}`}
            >
              Clear all
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
