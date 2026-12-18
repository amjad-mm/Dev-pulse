import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Search } from 'lucide-react';
import { UserAvatar } from '@/features/settings/components/UserAvatar';
import { userProfilePath } from '@/shared/components/UserProfileLink';
import {
  USER_SEARCH_DEFAULT_LIMIT,
  USER_SEARCH_MIN_LENGTH,
  type UserSearchResult,
} from '../api/user-search.api';
import { useUserSearch } from '../hooks/useUserSearch';

function roleLabel(role: UserSearchResult['role']): string {
  if (role === 'mentor') return 'Mentor';
  if (role === 'super_admin') return 'Admin';
  return 'Student';
}

function resultSubtitle(result: UserSearchResult): string {
  const parts: string[] = [];
  if (result.username) parts.push(`@${result.username}`);
  parts.push(roleLabel(result.role));
  if (result.domain) parts.push(result.domain);
  else if (result.batchCode) parts.push(result.batchCode);
  return parts.join(' · ');
}

export function UserSearchDropdown() {
  const navigate = useNavigate();
  const location = useLocation();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [dropdownStyle, setDropdownStyle] = useState<CSSProperties>({});

  const {
    results,
    term,
    hasSearchableTerm,
    isSearching,
    isError,
    error,
    refetch,
    isDebouncing,
  } = useUserSearch(query, { limit: USER_SEARCH_DEFAULT_LIMIT });

  const trimmedQuery = query.trim();
  const showDropdown = open && trimmedQuery.length > 0;
  const activeResult =
    activeIndex >= 0 && activeIndex < results.length
      ? results[activeIndex]
      : null;

  const closeDropdown = () => {
    setOpen(false);
    setActiveIndex(-1);
  };

  /**
   * The dropdown is portaled to document.body so it is never trapped inside
   * the header's stacking context (the header uses backdrop-filter). Position
   * it with viewport-fixed coordinates anchored to the search input.
   */
  const updateDropdownPosition = useCallback(() => {
    const anchor = inputRef.current ?? containerRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const gap = 8;
    const viewportMargin = 8;
    const viewportWidth = window.innerWidth;
    const maxWidth = Math.max(0, viewportWidth - viewportMargin * 2);
    const measuredWidth =
      dropdownRef.current?.offsetWidth || Math.min(22 * 16, maxWidth);
    const width = Math.min(measuredWidth, maxWidth);
    const left = Math.min(
      Math.max(viewportMargin, rect.left),
      Math.max(viewportMargin, viewportWidth - viewportMargin - width),
    );
    setDropdownStyle({ left, top: rect.bottom + gap });
  }, []);

  useLayoutEffect(() => {
    if (!showDropdown) return undefined;

    updateDropdownPosition();
    const handleReflow = () => updateDropdownPosition();
    window.addEventListener('resize', handleReflow);
    window.addEventListener('scroll', handleReflow, true);
    window.visualViewport?.addEventListener('resize', handleReflow);
    window.visualViewport?.addEventListener('scroll', handleReflow);

    return () => {
      window.removeEventListener('resize', handleReflow);
      window.removeEventListener('scroll', handleReflow, true);
      window.visualViewport?.removeEventListener('resize', handleReflow);
      window.visualViewport?.removeEventListener('scroll', handleReflow);
    };
  }, [showDropdown, updateDropdownPosition]);

  useEffect(() => {
    closeDropdown();
    // Close whenever navigation happens (result click, route change, etc.).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.search]);

  useEffect(() => {
    setActiveIndex(-1);
  }, [term, results.length]);

  useEffect(() => {
    if (!showDropdown) return undefined;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (
        target &&
        containerRef.current &&
        !containerRef.current.contains(target) &&
        !dropdownRef.current?.contains(target)
      ) {
        closeDropdown();
      }
    };
    const handleDocumentKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeDropdown();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleDocumentKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleDocumentKeyDown);
    };
  }, [showDropdown]);

  const openProfile = (result: UserSearchResult) => {
    closeDropdown();
    navigate(userProfilePath(result.id));
  };

  const openFullResults = () => {
    closeDropdown();
    navigate(`/search?q=${encodeURIComponent(term)}`);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (results.length === 0) return;
      setOpen(true);
      setActiveIndex((previous) => {
        if (previous < 0) return 0;
        return previous >= results.length - 1 ? 0 : previous + 1;
      });
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (results.length === 0) return;
      setOpen(true);
      setActiveIndex((previous) => {
        if (previous <= 0) return results.length - 1;
        return previous - 1;
      });
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (!hasSearchableTerm || !term) return;

      if (!isSearching && results.length > 0) {
        const bestMatch = activeResult ?? results[0];
        if (bestMatch) {
          openProfile(bestMatch);
          return;
        }
      }
      openFullResults();
      return;
    }

    if (event.key === 'Escape') {
      if (showDropdown) {
        event.preventDefault();
        event.stopPropagation();
      }
      closeDropdown();
    }
  };

  const searchErrorMessage =
    error instanceof Error && error.message
      ? error.message
      : 'Unable to search users right now.';

  return (
    <div
      ref={containerRef}
      className="relative flex min-w-0 flex-1 items-center max-w-64 sm:max-w-80"
      onBlur={(event) => {
        const nextFocus = event.relatedTarget as Node | null;
        if (nextFocus && dropdownRef.current?.contains(nextFocus)) return;
        if (!nextFocus || !event.currentTarget.contains(nextFocus)) {
          closeDropdown();
        }
      }}
    >
      <span
        className="material-symbols-outlined pointer-events-none absolute left-3 text-[17px] text-secondary-text"
        aria-hidden="true"
      >
        search
      </span>
      <input
        ref={inputRef}
        id="global-header-search"
        name="globalSearch"
        type="search"
        role="combobox"
        aria-label="Search users by name or username"
        aria-autocomplete="list"
        aria-expanded={showDropdown}
        aria-controls="global-user-search-results"
        aria-activedescendant={
          activeResult ? `user-search-option-${activeResult.id}` : undefined
        }
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        placeholder="Search people..."
        className="h-9 w-full min-w-0 flex-1 max-w-64 rounded-full border border-border bg-light-surface-subtle pl-9 pr-4 text-[12.5px] text-primary-text placeholder:text-secondary-text focus:border-primary-text focus:outline-none sm:max-w-80"
      />

      {showDropdown &&
        createPortal(
        <div
          ref={dropdownRef}
          id="global-user-search-results"
          onMouseDown={(event) => event.preventDefault()}
          style={dropdownStyle}
          className="fixed z-[65] w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-border bg-light-surface text-primary-text shadow-xl"
        >
          {!hasSearchableTerm && (
            <div className="flex items-start gap-2 px-3.5 py-3">
              <Search
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary-text"
                aria-hidden="true"
              />
              <p className="text-[12.5px] leading-relaxed text-secondary-text">
                Type at least {USER_SEARCH_MIN_LENGTH} characters to search
                people by name or username.
              </p>
            </div>
          )}

          {hasSearchableTerm && (isSearching || isDebouncing) && (
            <div
              className="flex items-center gap-2.5 px-3.5 py-3"
              role="status"
              aria-live="polite"
            >
              <span
                className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-border border-t-primary-text"
                aria-hidden="true"
              />
              <span className="text-[12.5px] text-secondary-text">
                Searching people…
              </span>
            </div>
          )}

          {hasSearchableTerm && !isSearching && !isDebouncing && isError && (
            <div className="flex items-start justify-between gap-3 px-3.5 py-3">
              <div className="flex items-start gap-2">
                <AlertCircle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger-text"
                  aria-hidden="true"
                />
                <p className="text-[12.5px] leading-relaxed text-danger-text">
                  {searchErrorMessage}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void refetch()}
                className="shrink-0 rounded-lg border border-border bg-light-surface px-2.5 py-1 text-[11.5px] font-semibold text-primary-text transition-colors hover:bg-light-surface-subtle"
              >
                Retry
              </button>
            </div>
          )}

          {hasSearchableTerm &&
            !isSearching &&
            !isDebouncing &&
            !isError &&
            results.length === 0 && (
              <div className="px-3.5 py-3">
                <p className="text-[12.5px] font-medium text-primary-text">
                  No users found for &ldquo;{term}&rdquo;
                </p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-secondary-text">
                  Try a different full name or username.
                </p>
              </div>
            )}

          {hasSearchableTerm &&
            !isSearching &&
            !isDebouncing &&
            !isError &&
            results.length > 0 && (
              <>
                <ul
                  role="listbox"
                  aria-label="User search results"
                  className="max-h-[19rem] overflow-y-auto p-1.5"
                >
                  {results.map((result, index) => {
                    const isActive = index === activeIndex;
                    return (
                      <li key={result.id} role="presentation">
                        <Link
                          id={`user-search-option-${result.id}`}
                          role="option"
                          aria-selected={isActive}
                          to={userProfilePath(result.id)}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={closeDropdown}
                          className={`flex items-center gap-2.5 rounded-lg px-2 py-2 outline-none transition-colors ${
                            isActive
                              ? 'bg-light-surface-subtle'
                              : 'hover:bg-light-surface-subtle'
                          }`}
                        >
                          <UserAvatar
                            avatarUrl={result.avatarUrl}
                            name={result.fullName}
                            size="md"
                            alt={`${result.fullName} avatar`}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[12.5px] font-semibold text-primary-text">
                              {result.fullName}
                            </span>
                            <span className="mt-0.5 block truncate text-[11.5px] text-secondary-text">
                              {resultSubtitle(result)}
                            </span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span className="block text-[11.5px] font-semibold tabular-nums text-primary-text">
                              {typeof result.rank === 'number'
                                ? `#${result.rank}`
                                : 'Unranked'}
                            </span>
                            <span className="mt-0.5 block text-[11px] tabular-nums text-secondary-text">
                              {result.totalXp.toLocaleString()} XP
                            </span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>

                {results.length > 1 && (
                  <Link
                    to={`/search?q=${encodeURIComponent(term)}`}
                    onClick={closeDropdown}
                    className="flex items-center justify-between gap-2 border-t border-border px-3.5 py-2.5 text-[12px] font-semibold text-primary-text transition-colors hover:bg-light-surface-subtle"
                  >
                    <span className="truncate">
                      View all matches for &ldquo;{term}&rdquo;
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </Link>
                )}
              </>
            )}
        </div>,
        document.body,
      )}
    </div>
  );
}
