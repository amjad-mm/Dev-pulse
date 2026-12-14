import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchUserJobBookmarksFromSupabase,
  getSupabaseBrowserClient,
  setJobBookmarkInSupabase,
} from "../lib/supabase-client";

const STORAGE_KEY = "devpulse_job_map_bookmarks_v1";

function readLocalBookmarks(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function useBookmarks() {
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(readLocalBookmarks);
  const bookmarkedRef = useRef(bookmarkedIds);
  bookmarkedRef.current = bookmarkedIds;

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(Array.from(bookmarkedIds))
      );
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [bookmarkedIds]);

  useEffect(() => {
    let active = true;

    const syncFromSupabase = async () => {
      const res = await fetchUserJobBookmarksFromSupabase();
      if (!active) return;
      if (res.signedIn) {
        setBookmarkedIds(new Set(res.jobIds));
      }
    };

    void syncFromSupabase();

    const client = getSupabaseBrowserClient();
    const authSub = client?.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        void syncFromSupabase();
      } else if (event === "SIGNED_OUT") {
        setBookmarkedIds(readLocalBookmarks());
      }
    });

    return () => {
      active = false;
      authSub?.data.subscription.unsubscribe();
    };
  }, []);

  const toggleBookmark = useCallback((jobId: string) => {
    const nextSaved = !bookmarkedRef.current.has(jobId);
    setBookmarkedIds((prev) => {
      const next = new Set(prev);
      if (nextSaved) {
        next.add(jobId);
      } else {
        next.delete(jobId);
      }
      return next;
    });
    void setJobBookmarkInSupabase(jobId, nextSaved);
  }, []);

  const isBookmarked = useCallback(
    (jobId: string) => bookmarkedIds.has(jobId),
    [bookmarkedIds]
  );

  return { bookmarkedIds, toggleBookmark, isBookmarked };
}
