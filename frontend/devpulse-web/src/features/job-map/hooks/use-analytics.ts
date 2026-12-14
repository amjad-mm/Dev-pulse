import { useCallback, useEffect, useRef } from "react";
import { sanitizeUuid } from "@/utils/career-safety";
import {
  getOrCreateSessionHash,
  getSupabaseBrowserClient,
} from "../lib/supabase-client";

export type AnalyticsEventType =
  | "page_view"
  | "company_click"
  | "job_view"
  | "filter_apply"
  | "apply_click"
  | "bookmark_toggle"
  | "report_expired";

interface TrackEventPayload {
  companyId?: string;
  jobId?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Non-blocking analytics tracker writing to `public.analytics_events`.
 * Never throws or blocks user interactions when offline or unconfigured.
 */
export function useAnalytics() {
  const hasTrackedPageView = useRef(false);

  const trackEvent = useCallback(
    (eventType: AnalyticsEventType, payload: TrackEventPayload = {}) => {
      const client = getSupabaseBrowserClient();
      if (!client) return;

      const sessionHash = getOrCreateSessionHash();
      const row = {
        event_type: eventType,
        session_hash: sessionHash,
        company_id: sanitizeUuid(payload.companyId),
        job_id: sanitizeUuid(payload.jobId),
        metadata: payload.metadata ?? {},
      };

      void Promise.resolve(client.from("analytics_events").insert(row)).catch(
        () => {
          // Non-blocking analytics failure is intentionally ignored
        }
      );
    },
    []
  );

  useEffect(() => {
    if (hasTrackedPageView.current) return;
    hasTrackedPageView.current = true;
    trackEvent("page_view", {
      metadata: {
        path: typeof window !== "undefined" ? window.location.pathname : "/jobs",
      },
    });
  }, [trackEvent]);

  return { trackEvent };
}
