import { useCallback, useEffect, useState } from 'react';
import {
  fetchActiveJobsViaPostgis,
  hasSupabaseEnv,
} from '@/features/job-map/lib/supabase-client';
import { DEFAULT_FILTER_STATE } from '@/features/job-map/types/filter';
import type { CompanyInfo, JobVacancy } from '@/features/job-map/types/job';

interface UseLiveBoardJobsResult {
  companies: CompanyInfo[];
  jobs: JobVacancy[];
  loading: boolean;
  error: string | null;
  fetched: boolean;
  refetch: () => void;
}

export function useLiveBoardJobs(enabled: boolean): UseLiveBoardJobsResult {
  const [companies, setCompanies] = useState<CompanyInfo[]>([]);
  const [jobs, setJobs] = useState<JobVacancy[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fetched, setFetched] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const refetch = useCallback(() => {
    setRefreshNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    if (!hasSupabaseEnv()) {
      setCompanies([]);
      setJobs([]);
      setFetched(true);
      setLoading(false);
      setError('Supabase environment variables are not configured.');
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchActiveJobsViaPostgis(DEFAULT_FILTER_STATE, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setCompanies(res.companies);
        setJobs(res.jobs);
        setFetched(true);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof Error && err.name === 'AbortError') return;
        setError(
          err instanceof Error ? err.message : 'Unable to load live roles.',
        );
        setCompanies([]);
        setJobs([]);
        setFetched(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [enabled, refreshNonce]);

  return { companies, jobs, loading, error, fetched, refetch };
}
