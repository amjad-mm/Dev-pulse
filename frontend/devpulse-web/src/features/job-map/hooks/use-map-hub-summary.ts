import { useEffect, useState } from "react";
import {
  fetchMapHubSummaryFromSupabase,
  type MapHubSummary,
} from "../lib/supabase-client";

/**
 * Lightweight map hub summary counts fetched independently from the paginated
 * Job Board so the Map tab badge reflects all live map roles immediately.
 */
export function useMapHubSummary(enabled = true): {
  summary: MapHubSummary | null;
  loading: boolean;
} {
  const [summary, setSummary] = useState<MapHubSummary | null>(null);
  const [loading, setLoading] = useState(enabled);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    fetchMapHubSummaryFromSupabase(controller.signal)
      .then((next) => {
        if (controller.signal.aborted) return;
        setSummary(next);
      })
      .catch(() => {
        // Summary is a progressive enhancement; keep the last known count.
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [enabled]);

  return { summary, loading };
}
