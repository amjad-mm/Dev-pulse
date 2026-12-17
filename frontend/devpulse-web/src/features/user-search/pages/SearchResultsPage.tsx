import {
  useEffect,
  useState,
  type FormEvent,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  RefreshCw,
  Search,
} from 'lucide-react';
import { UserAvatar } from '@/features/settings/components/UserAvatar';
import { userProfilePath } from '@/shared/components/UserProfileLink';
import {
  USER_SEARCH_MAX_LIMIT,
  USER_SEARCH_MIN_LENGTH,
  sanitizeUserSearchTerm,
  type UserSearchResult,
} from '../api/user-search.api';
import { useUserSearch } from '../hooks/useUserSearch';

function roleLabel(role: UserSearchResult['role']): string {
  if (role === 'mentor') return 'Mentor';
  if (role === 'super_admin') return 'Admin';
  return 'Student';
}

function UserResultCard({ result }: { result: UserSearchResult }) {
  return (
    <Link
      to={userProfilePath(result.id)}
      className="dp-interactive-card flex items-start gap-3 rounded-xl border border-border bg-light-surface p-4 outline-none transition-colors hover:border-primary-text/30 focus-visible:ring-2 focus-visible:ring-primary-text/40"
    >
      <UserAvatar
        avatarUrl={result.avatarUrl}
        name={result.fullName}
        size="lg"
        alt={`${result.fullName} avatar`}
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className="truncate text-[14px] font-semibold text-primary-text">
            {result.fullName}
          </h2>
          <span className="inline-flex shrink-0 items-center rounded-full border border-border bg-light-surface-subtle px-2 py-0.5 text-[10.5px] font-semibold text-primary-text">
            {roleLabel(result.role)}
          </span>
        </div>
        <p className="mt-0.5 truncate text-[12px] text-secondary-text">
          {result.username ? `@${result.username}` : 'No username set'}
          {result.domain ? ` · ${result.domain}` : ''}
          {result.batchCode ? ` · ${result.batchCode}` : ''}
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-secondary-text">
          <span className="font-semibold tabular-nums text-primary-text">
            {result.totalXp.toLocaleString()} XP
          </span>
          <span>
            {typeof result.rank === 'number'
              ? `Rank #${result.rank}`
              : 'Not ranked yet'}
          </span>
        </div>
      </div>
      <ArrowRight
        className="mt-1 h-4 w-4 shrink-0 text-secondary-text"
        aria-hidden="true"
      />
    </Link>
  );
}

function SearchResultsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5].map((item) => (
        <div
          key={item}
          className="h-24 animate-pulse rounded-xl border border-border bg-light-surface"
        />
      ))}
    </div>
  );
}

export const SearchResultsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = searchParams.get('q') ?? '';
  const [inputValue, setInputValue] = useState(urlQuery);

  useEffect(() => {
    setInputValue(urlQuery);
  }, [urlQuery]);

  const {
    results,
    term,
    hasSearchableTerm,
    isSearching,
    isError,
    error,
    refetch,
    isDebouncing,
  } = useUserSearch(inputValue, { limit: USER_SEARCH_MAX_LIMIT });

  const searchErrorMessage =
    error instanceof Error && error.message
      ? error.message
      : 'Unable to search users right now.';

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextTerm = sanitizeUserSearchTerm(inputValue);
    if (nextTerm.length >= USER_SEARCH_MIN_LENGTH) {
      setSearchParams({ q: nextTerm }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const showLoading = hasSearchableTerm && (isSearching || isDebouncing);

  return (
    <div className="mx-auto w-full max-w-[1180px] pb-10">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-secondary-text transition-colors hover:text-primary-text"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Dashboard
          </Link>
          <h1 className="mt-2 text-[22px] font-semibold leading-tight tracking-tight text-primary-text">
            Search people
          </h1>
          <p className="mt-1 text-[12.5px] text-secondary-text">
            Find DevPulse members by their full name or username.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        role="search"
        className="mb-5 flex flex-wrap items-center gap-2"
      >
        <div className="relative flex min-w-[16rem] flex-1 items-center">
          <Search
            className="pointer-events-none absolute left-3.5 h-4 w-4 text-secondary-text"
            aria-hidden="true"
          />
          <input
            type="search"
            name="q"
            value={inputValue}
            onChange={(event) => setInputValue(event.target.value)}
            placeholder="Search by name or username..."
            aria-label="Search users by full name or username"
            autoComplete="off"
            spellCheck={false}
            className="h-11 w-full rounded-xl border border-border bg-light-surface pl-10 pr-4 text-[13px] text-primary-text placeholder:text-secondary-text outline-none transition-colors focus:border-primary-text"
          />
        </div>
        <button
          type="submit"
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-accent px-5 text-[13px] font-semibold text-accent-contrast transition-opacity duration-150 hover:opacity-90 active:scale-[0.985]"
        >
          Search
        </button>
      </form>

      {!hasSearchableTerm && (
        <div className="rounded-xl border border-dashed border-border bg-light-surface p-10 text-center">
          <span
            className="material-symbols-outlined text-[30px] text-secondary-text"
            aria-hidden="true"
          >
            group
          </span>
          <p className="mt-2 text-[15px] font-semibold text-primary-text">
            Search DevPulse people
          </p>
          <p className="mx-auto mt-1 max-w-md text-[12.5px] leading-relaxed text-secondary-text">
            Enter at least {USER_SEARCH_MIN_LENGTH} characters of a member&apos;s
            full name or username to see matching public profiles.
          </p>
        </div>
      )}

      {hasSearchableTerm && showLoading && (
        <div role="status" aria-live="polite">
          <span className="sr-only">Searching people…</span>
          <SearchResultsSkeleton />
        </div>
      )}

      {hasSearchableTerm && !showLoading && isError && (
        <div className="rounded-xl border border-dashed border-border bg-light-surface p-8 text-center">
          <AlertCircle
            className="mx-auto h-6 w-6 text-danger-text"
            aria-hidden="true"
          />
          <p className="mt-2 text-[14px] font-semibold text-primary-text">
            We couldn&apos;t search people
          </p>
          <p className="mt-1 text-[12.5px] text-secondary-text">
            {searchErrorMessage}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-light-surface px-4 text-[13px] font-semibold text-primary-text transition-colors hover:bg-light-surface-subtle"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {hasSearchableTerm && !showLoading && !isError && results.length === 0 && (
        <div className="rounded-xl border border-dashed border-border bg-light-surface p-10 text-center">
          <span
            className="material-symbols-outlined text-[30px] text-secondary-text"
            aria-hidden="true"
          >
            person_search
          </span>
          <p className="mt-2 text-[15px] font-semibold text-primary-text">
            No users found for &ldquo;{term}&rdquo;
          </p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-secondary-text">
            Try a different full name or username.
          </p>
        </div>
      )}

      {hasSearchableTerm && !showLoading && !isError && results.length > 0 && (
        <section aria-label={`Search results for ${term}`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[14px] font-semibold text-primary-text">
              Results for &ldquo;{term}&rdquo;
            </h2>
            <span className="text-[12px] tabular-nums text-secondary-text">
              {results.length}{' '}
              {results.length === 1 ? 'person found' : 'people found'}
            </span>
          </div>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {results.map((result) => (
              <li key={result.id}>
                <UserResultCard result={result} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
