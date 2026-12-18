import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BOARD_PAGE_SIZE,
  fetchBoardJobsPage,
  hasSupabaseEnv,
} from '@/features/job-map/lib/supabase-client';
import { DEFAULT_FILTER_STATE } from '@/features/job-map/types/filter';
import type { CompanyInfo, JobVacancy } from '@/features/job-map/types/job';

export interface UseLiveBoardJobsResult {
  companies: CompanyInfo[];
  jobs: JobVacancy[];
  totalCount: number;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  fetched: boolean;
  hasMore: boolean;
  loadMore: () => void;
  refetch: () => void;
}

/**
 * Paginated live Job Board loader. Fetches 18-role pages, accumulating
 * companies/jobs as the infinite-scroll sentinel requests the next batch.
 */
export function useLiveBoardJobs(enabled: boolean): UseLiveBoardJobsResult {
  const [companies, setCompanies] = useState<CompanyInfo[]>([]);
  const [jobs, setJobs] = useState<JobVacancy[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fetched, setFetched] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const requestSeqRef = useRef(0);
  const offsetRef = useRef(0);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const loadingRef = useRef(false);

  const refetch = useCallback(() => {
    setRefreshNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    loadingRef.current = false;
    loadingMoreRef.current = false;
    if (!enabled) return;

    if (!hasSupabaseEnv()) {
      setCompanies([]);
      setJobs([]);
      setTotalCount(0);
      setHasMore(false);
      setFetched(true);
      setLoading(false);
      setLoadingMore(false);
      setError('Supabase environment variables are not configured.');
      return;
    }

    const controller = new AbortController();
    const seq = ++requestSeqRef.current;
    offsetRef.current = 0;
    hasMoreRef.current = false;
    setLoading(true);
    setLoadingMore(false);
    setError(null);
    setHasMore(false);
    setCompanies([]);
    setJobs([]);
    setTotalCount(0);

    fetchBoardJobsPage(
      DEFAULT_FILTER_STATE,
      0,
      BOARD_PAGE_SIZE,
      controller.signal,
    )
      .then((page) => {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        setCompanies(page.companies);
        setJobs(page.jobs);
        setTotalCount(page.totalCount);
        offsetRef.current = page.nextOffset ?? page.offset + page.jobs.length;
        hasMoreRef.current = page.hasMore;
        setHasMore(page.hasMore);
        setFetched(true);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        if (err instanceof Error && err.name === 'AbortError') return;
        setError(
          err instanceof Error ? err.message : 'Unable to load live roles.',
        );
        setCompanies([]);
        setJobs([]);
        setTotalCount(0);
        hasMoreRef.current = false;
        setHasMore(false);
        setFetched(true);
      })
      .finally(() => {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        loadingRef.current = false;
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [enabled, refreshNonce]);

  const loadMore = useCallback(() => {
    if (
      !enabled ||
      loadingRef.current ||
      loadingMoreRef.current ||
      !hasMoreRef.current
    ) {
      return;
    }

    const controller = new AbortController();
    const seq = requestSeqRef.current;
    const offset = offsetRef.current;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setError(null);

    fetchBoardJobsPage(
      DEFAULT_FILTER_STATE,
      offset,
      BOARD_PAGE_SIZE,
      controller.signal,
    )
      .then((page) => {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        setCompanies((prev) => {
          const seen = new Set(prev.map((company) => company.id));
          const next = [...prev];
          for (const company of page.companies) {
            if (seen.has(company.id)) continue;
            seen.add(company.id);
            next.push(company);
          }
          return next;
        });
        setJobs((prev) => {
          const seen = new Set(prev.map((job) => job.id));
          const next = [...prev];
          for (const job of page.jobs) {
            if (seen.has(job.id)) continue;
            seen.add(job.id);
            next.push(job);
          }
          return next;
        });
        setTotalCount(page.totalCount);
        offsetRef.current = page.nextOffset ?? page.offset + page.limit;
        hasMoreRef.current = page.hasMore;
        setHasMore(page.hasMore);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        if (err instanceof Error && err.name === 'AbortError') return;
        setError(
          err instanceof Error ? err.message : 'Unable to load more roles.',
        );
      })
      .finally(() => {
        if (seq !== requestSeqRef.current) return;
        loadingMoreRef.current = false;
        setLoadingMore(false);
      });
  }, [enabled]);

  return {
    companies,
    jobs,
    totalCount,
    loading,
    loadingMore,
    error,
    fetched,
    hasMore,
    loadMore,
    refetch,
  };
}
