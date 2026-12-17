import { useCallback, useEffect, useState } from 'react';
import {
  matchPlaceByQuery,
  type IndiaPlace,
} from '@/features/job-map/constants/india-places';
import { isOffshoreIslandPoint } from '@/features/job-map/lib/landmass-bounds';

export interface NearMeLocation {
  label: string;
  lat: number;
  lng: number;
  radiusKm: number;
  source: 'geolocation' | 'manual';
}

const NEAR_ME_KEY = 'devpulse_near_me_v1';
const INTERESTED_PLACES_KEY = 'devpulse_interested_places_v1';

const MAINLAND_INDIA_BOUNDS = {
  minLat: 6.5,
  maxLat: 37.5,
  minLng: 67.8,
  maxLng: 97.6,
} as const;

/**
 * True only for coordinates inside mainland India: inside the India bounding
 * box and clear of the excluded offshore island chains (Andaman & Nicobar,
 * Lakshadweep, Sri Lanka).
 */
export function isMainlandIndiaCoordinate(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (
    lat < MAINLAND_INDIA_BOUNDS.minLat ||
    lat > MAINLAND_INDIA_BOUNDS.maxLat ||
    lng < MAINLAND_INDIA_BOUNDS.minLng ||
    lng > MAINLAND_INDIA_BOUNDS.maxLng
  ) {
    return false;
  }
  return !isOffshoreIslandPoint(lat, lng);
}

export const DEFAULT_INTERESTED_PLACES = [
  'Kochi',
  'Bengaluru',
  'Trivandrum',
  'Hyderabad',
  'Remote',
];

function loadSavedNearMe(): NearMeLocation | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(NEAR_ME_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<NearMeLocation>;
    if (
      parsed &&
      typeof parsed.label === 'string' &&
      typeof parsed.lat === 'number' &&
      typeof parsed.lng === 'number' &&
      isMainlandIndiaCoordinate(parsed.lat, parsed.lng)
    ) {
      return {
        label: parsed.label,
        lat: parsed.lat,
        lng: parsed.lng,
        radiusKm:
          typeof parsed.radiusKm === 'number' && parsed.radiusKm > 0
            ? parsed.radiusKm
            : 50,
        source: parsed.source === 'geolocation' ? 'geolocation' : 'manual',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function loadSavedInterestedPlaces(): string[] {
  if (typeof window === 'undefined') return DEFAULT_INTERESTED_PLACES;
  try {
    const raw = window.localStorage.getItem(INTERESTED_PLACES_KEY);
    if (!raw) return DEFAULT_INTERESTED_PLACES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map(String).filter(Boolean).slice(0, 10);
    }
    return DEFAULT_INTERESTED_PLACES;
  } catch {
    return DEFAULT_INTERESTED_PLACES;
  }
}

export async function reverseGeocodePhoton(
  lat: number,
  lng: number,
): Promise<string> {
  try {
    const url = `https://photon.komoot.io/reverse?lat=${encodeURIComponent(
      lat,
    )}&lon=${encodeURIComponent(lng)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error('Reverse geocode failed');
    const data = (await res.json()) as {
      features?: Array<{
        properties?: {
          city?: string;
          town?: string;
          village?: string;
          name?: string;
          state?: string;
        };
      }>;
    };
    const props = data.features?.[0]?.properties;
    const place =
      props?.city || props?.town || props?.village || props?.name || '';
    const state = props?.state || '';
    if (place && state) return `${place}, ${state}`;
    if (place) return place;
  } catch {
    // Graceful coordinate fallback below
  }
  return `${lat.toFixed(2)}°N, ${lng.toFixed(2)}°E`;
}

export function formatPlaceDisplayName(place: Pick<IndiaPlace, 'name' | 'state'>): string {
  const shortName =
    place.name === 'Thiruvananthapuram' ? 'Trivandrum' : place.name;
  return place.state === 'Kerala' ? `${shortName}, Kerala` : shortName;
}

export function usePriorityLocation() {
  const [nearMe, setNearMe] = useState<NearMeLocation | null>(loadSavedNearMe);
  const [interestedPlaces, setInterestedPlaces] = useState<string[]>(
    loadSavedInterestedPlaces,
  );
  const [activePlaceChip, setActivePlaceChip] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (nearMe) {
        window.localStorage.setItem(NEAR_ME_KEY, JSON.stringify(nearMe));
      } else {
        window.localStorage.removeItem(NEAR_ME_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [nearMe]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        INTERESTED_PLACES_KEY,
        JSON.stringify(interestedPlaces),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [interestedPlaces]);

  const setNearMePlace = useCallback(
    (
      label: string,
      lat: number,
      lng: number,
      radiusKm?: number,
      source: 'geolocation' | 'manual' = 'manual',
    ) => {
      setLocationError(null);
      setNearMe((prev) => ({
        label,
        lat,
        lng,
        radiusKm: radiusKm ?? prev?.radiusKm ?? 50,
        source,
      }));
    },
    [],
  );

  const setNearMeRadius = useCallback((radiusKm: number) => {
    setNearMe((prev) => (prev ? { ...prev, radiusKm } : prev));
  }, []);

  const clearNearMe = useCallback(() => {
    setLocationError(null);
    setNearMe(null);
  }, []);

  const connectBrowserLocation = useCallback(async (): Promise<NearMeLocation | null> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('Browser geolocation is unavailable — pick a city below.');
      return null;
    }

    setLocating(true);
    setLocationError(null);

    return new Promise<NearMeLocation | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          if (!isMainlandIndiaCoordinate(lat, lng)) {
            setLocating(false);
            setLocationError(
              'Detected location is outside mainland India — pick a city below or choose Remote.',
            );
            resolve(null);
            return;
          }
          const label = await reverseGeocodePhoton(lat, lng);
          const next: NearMeLocation = {
            label,
            lat,
            lng,
            radiusKm: nearMe?.radiusKm ?? 50,
            source: 'geolocation',
          };
          setNearMe(next);
          setLocating(false);
          resolve(next);
        },
        () => {
          setLocating(false);
          setLocationError('Location permission denied — pick a city below.');
          resolve(null);
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 300_000 },
      );
    });
  }, [nearMe?.radiusKm]);

  const togglePlaceChip = useCallback((place: string) => {
    setActivePlaceChip((prev) =>
      prev?.toLowerCase() === place.toLowerCase() ? null : place,
    );
  }, []);

  const addInterestedPlace = useCallback((rawName: string) => {
    const trimmed = rawName.trim();
    if (!trimmed) return;
    const matched = matchPlaceByQuery(trimmed);
    const cleanName = matched
      ? matched.name === 'Thiruvananthapuram'
        ? 'Trivandrum'
        : matched.name
      : trimmed;

    setInterestedPlaces((prev) => {
      if (prev.some((p) => p.toLowerCase() === cleanName.toLowerCase())) {
        return prev;
      }
      return [...prev, cleanName];
    });
    setActivePlaceChip(cleanName);
  }, []);

  const removeInterestedPlace = useCallback((place: string) => {
    setInterestedPlaces((prev) =>
      prev.filter((p) => p.toLowerCase() !== place.toLowerCase()),
    );
    setActivePlaceChip((prev) =>
      prev?.toLowerCase() === place.toLowerCase() ? null : prev,
    );
  }, []);

  return {
    nearMe,
    interestedPlaces,
    activePlaceChip,
    locating,
    locationError,
    setNearMePlace,
    setNearMeRadius,
    clearNearMe,
    connectBrowserLocation,
    togglePlaceChip,
    setActivePlaceChip,
    addInterestedPlace,
    removeInterestedPlace,
  };
}
