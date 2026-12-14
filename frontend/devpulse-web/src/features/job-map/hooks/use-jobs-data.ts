import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { filterAndRankJobs } from "../lib/filter-engine";
import {
  fetchActiveJobsViaPostgis,
  hasSupabaseEnv,
  type IssueReportPayload,
  submitIssueReportInSupabase,
} from "../lib/supabase-client";
import type { MapFilterState } from "../types/filter";
import type {
  CompanyInfo,
  JobVacancy,
  UserProfilePreference,
} from "../types/job";

export function useJobsData(
  filters: MapFilterState,
  bookmarkedIds: Set<string>,
  userProfile?: UserProfilePreference
) {
  const supabaseConfigured = hasSupabaseEnv();
  const [liveCompanies, setLiveCompanies] = useState<CompanyInfo[]>([]);
  const [liveJobs, setLiveJobs] = useState<JobVacancy[]>([]);
  const [totalLiveRoles, setTotalLiveRoles] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(supabaseConfigured);
  const [error, setError] = useState<string | null>(
    supabaseConfigured ? null : "Supabase environment variables are not configured."
  );
  const [refreshNonce, setRefreshNonce] = useState<number>(0);

  const requestSeqRef = useRef(0);
  const stackKey = filters.techStacks.join(",");

  useEffect(() => {
    if (!supabaseConfigured) {
      setIsLoading(false);
      setError("Supabase environment variables are not configured.");
      return;
    }

    const controller = new AbortController();
    const seq = ++requestSeqRef.current;

    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetchActiveJobsViaPostgis(filters, controller.signal);
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        setLiveCompanies(res.companies);
        setLiveJobs(res.jobs);
        setTotalLiveRoles(res.totalLiveRoles);
      } catch (err: unknown) {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        if (err instanceof Error && err.name === "AbortError") return;
        setError(
          err instanceof Error ? err.message : "Unable to load live roles from Supabase."
        );
        setLiveCompanies([]);
        setLiveJobs([]);
        setTotalLiveRoles(0);
      } finally {
        if (!controller.signal.aborted && seq === requestSeqRef.current) {
          setIsLoading(false);
        }
      }
    }, 120);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
    // Trigger PostGIS RPC whenever server-side spatial/stack/exp/mode filters or refresh change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    supabaseConfigured,
    filters.radiusEnabled,
    filters.centerLat,
    filters.centerLng,
    filters.radiusKm,
    stackKey,
    filters.experienceLevel,
    filters.workMode,
    refreshNonce,
  ]);

  const refreshJobs = useCallback(() => {
    setRefreshNonce((n) => n + 1);
  }, []);

  const submitIssueReport = useCallback(async (payload: IssueReportPayload) => {
    return submitIssueReportInSupabase(payload);
  }, []);

  const result = useMemo(() => {
    return filterAndRankJobs(
      liveCompanies,
      liveJobs,
      filters,
      bookmarkedIds,
      userProfile
    );
  }, [liveCompanies, liveJobs, filters, bookmarkedIds, userProfile]);

  return {
    ...result,
    totalLiveRoles,
    isLoading,
    error,
    submitIssueReport,
    refreshJobs,
  };
}
