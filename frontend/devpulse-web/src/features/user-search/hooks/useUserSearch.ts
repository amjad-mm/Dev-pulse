import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  USER_SEARCH_DEBOUNCE_MS,
  USER_SEARCH_DEFAULT_LIMIT,
  USER_SEARCH_MIN_LENGTH,
  searchUsers,
  sanitizeUserSearchTerm,
} from '../api/user-search.api';

export const userSearchKeys = {
  all: ['user-search'] as const,
  list: (term: string, limit: number) =>
    [...userSearchKeys.all, term.toLocaleLowerCase(), limit] as const,
};

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

export function useUserSearch(
  rawQuery: string,
  options: { limit?: number; enabled?: boolean } = {},
) {
  const limit = options.limit ?? USER_SEARCH_DEFAULT_LIMIT;
  const enabled = options.enabled ?? true;
  const sanitizedTerm = sanitizeUserSearchTerm(rawQuery);
  const debouncedTerm = useDebouncedValue(sanitizedTerm, USER_SEARCH_DEBOUNCE_MS);
  const hasSearchableTerm = sanitizedTerm.length >= USER_SEARCH_MIN_LENGTH;
  const isDebouncing = hasSearchableTerm && sanitizedTerm !== debouncedTerm;
  const queryEnabled =
    enabled &&
    hasSearchableTerm &&
    debouncedTerm.length >= USER_SEARCH_MIN_LENGTH &&
    sanitizedTerm === debouncedTerm;

  const query = useQuery({
    queryKey: userSearchKeys.list(debouncedTerm, limit),
    queryFn: ({ signal }) => searchUsers(debouncedTerm, { limit, signal }),
    enabled: queryEnabled,
    staleTime: 30_000,
    retry: false,
  });

  const results =
    queryEnabled && debouncedTerm === sanitizedTerm ? (query.data ?? []) : [];

  return {
    ...query,
    term: sanitizedTerm,
    debouncedTerm,
    results,
    hasSearchableTerm,
    isDebouncing,
    isSearching: hasSearchableTerm && (isDebouncing || query.isFetching),
  };
}
