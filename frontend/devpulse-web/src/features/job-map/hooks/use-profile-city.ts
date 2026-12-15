import { useEffect, useState } from 'react';
import { fetchUserProfileCityFromSupabase } from '../lib/supabase-client';

/**
 * Returns the authenticated user's saved city (first segment of `profiles.city`)
 * as a smart default hint. Never mutates filters — callers only offer it as a
 * one-click suggestion.
 */
export function useProfileCity(enabled = true): {
  profileCity: string | null;
  profileCityLoading: boolean;
} {
  const [profileCity, setProfileCity] = useState<string | null>(null);
  const [profileCityLoading, setProfileCityLoading] = useState(enabled);

  useEffect(() => {
    if (!enabled) {
      setProfileCityLoading(false);
      return;
    }
    let active = true;
    setProfileCityLoading(true);
    void fetchUserProfileCityFromSupabase().then((city) => {
      if (!active) return;
      setProfileCity(city);
      setProfileCityLoading(false);
    });
    return () => {
      active = false;
    };
  }, [enabled]);

  return { profileCity, profileCityLoading };
}
