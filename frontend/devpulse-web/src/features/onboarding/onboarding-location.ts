export interface DevPulseHub {
  name: string;
  latitude: number;
  longitude: number;
}

/**
 * DevPulse community hubs used to tag a member's nearest city.
 * Coordinates are city centres used for great-circle distance.
 */
export const DEV_PULSE_HUBS: readonly DevPulseHub[] = [
  { name: 'Kochi', latitude: 9.9312, longitude: 76.2673 },
  { name: 'Kozhikode', latitude: 11.2588, longitude: 75.7804 },
  { name: 'Trivandrum', latitude: 8.5241, longitude: 76.9366 },
  { name: 'Bengaluru', latitude: 12.9716, longitude: 77.5946 },
  { name: 'Chennai', latitude: 13.0827, longitude: 80.2707 },
  { name: 'Hyderabad', latitude: 17.385, longitude: 78.4867 },
  { name: 'Mumbai', latitude: 19.076, longitude: 72.8777 },
  { name: 'Pune', latitude: 18.5204, longitude: 73.8567 },
  { name: 'Delhi NCR', latitude: 28.6139, longitude: 77.209 },
];

const EARTH_RADIUS_KM = 6371;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Great-circle distance in kilometres between two coordinates. */
export function haversineDistanceKm(
  fromLatitude: number,
  fromLongitude: number,
  toLatitude: number,
  toLongitude: number,
): number {
  const deltaLat = toRadians(toLatitude - fromLatitude);
  const deltaLon = toRadians(toLongitude - fromLongitude);
  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(toRadians(fromLatitude)) *
      Math.cos(toRadians(toLatitude)) *
      Math.sin(deltaLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Nearest DevPulse hub for a GPS coordinate. */
export function findNearestHub(
  latitude: number,
  longitude: number,
): DevPulseHub {
  let nearest = DEV_PULSE_HUBS[0];
  let smallest = Number.POSITIVE_INFINITY;
  for (const hub of DEV_PULSE_HUBS) {
    const distance = haversineDistanceKm(
      latitude,
      longitude,
      hub.latitude,
      hub.longitude,
    );
    if (distance < smallest) {
      smallest = distance;
      nearest = hub;
    }
  }
  return nearest;
}

/** Browser GPS lookup with user-friendly errors. */
export function getCurrentCoordinates(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(
        new Error(
          'Location detection is not supported on this device. Type your city manually.',
        ),
      );
      return;
    }
    navigator.geolocation.getCurrentPosition(
      resolve,
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          reject(
            new Error(
              'Location access was denied. Type your city manually or allow location access.',
            ),
          );
          return;
        }
        if (error.code === error.POSITION_UNAVAILABLE) {
          reject(
            new Error(
              'Location is unavailable right now. Type your city manually.',
            ),
          );
          return;
        }
        reject(
          new Error(
            'Location detection timed out. Type your city manually and try again.',
          ),
        );
      },
      {
        enableHighAccuracy: false,
        timeout: 12000,
        maximumAge: 300000,
      },
    );
  });
}

interface NominatimResponse {
  address?: Record<string, unknown>;
  display_name?: string;
}

function pickAddressPart(
  address: Record<string, unknown>,
  keys: readonly string[],
): string {
  for (const key of keys) {
    const value = address[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

/**
 * Reverse-geocodes a GPS coordinate through OpenStreetMap Nominatim and
 * returns a concise `City, State` label.
 */
export async function reverseGeocodeCoordinates(
  latitude: number,
  longitude: number,
): Promise<string> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 9000);
  try {
    const url = new URL('https://nominatim.openstreetmap.org/reverse');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('lat', String(latitude));
    url.searchParams.set('lon', String(longitude));
    url.searchParams.set('zoom', '12');
    url.searchParams.set('addressdetails', '1');

    const response = await fetch(url.toString(), {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en',
      },
    });
    if (!response.ok) throw new Error('Reverse geocoding failed.');

    const data = (await response.json()) as NominatimResponse;
    const address = data.address ?? {};
    const city = pickAddressPart(address, [
      'city',
      'town',
      'municipality',
      'village',
      'hamlet',
      'suburb',
      'county',
      'state_district',
    ]);
    const state = pickAddressPart(address, ['state', 'region']);

    const parts: string[] = [];
    for (const part of [city, state]) {
      if (
        part &&
        !parts.some((existing) => existing.toLowerCase() === part.toLowerCase())
      ) {
        parts.push(part);
      }
    }
    if (parts.length > 0) return parts.join(', ');

    const fallback = (data.display_name ?? '')
      .split(',')
      .map((segment) => segment.trim())
      .filter(Boolean)
      .slice(0, 2);
    return fallback.join(', ');
  } finally {
    window.clearTimeout(timeout);
  }
}
