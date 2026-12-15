import type { RegionId } from "../types/job";
import { CENTER_LAT, CENTER_LNG } from "../lib/geo-projection";

export interface RegionBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface RegionConfig {
  id: RegionId;
  label: string;
  subtitle: string;
  geojsonPath: string;
  status: "active" | "coming_soon";
  center: [number, number];
  projectionScale: number;
  slabDepth: number;
  defaultCameraPos: [number, number, number];
  defaultTarget: [number, number, number];
  minDistance: number;
  maxDistance: number;
  clusterExpandDistance: number;
  svgScale: number;
  bounds: RegionBounds;
}

export const REGION_CONFIGS: Record<RegionId, RegionConfig> = {
  "all-india": {
    id: "all-india",
    label: "All India",
    subtitle: "Pan-India Tech Corridors & Tier-1/2 Hubs",
    geojsonPath: "/geo/india-states.geojson",
    status: "active",
    center: [CENTER_LNG, CENTER_LAT],
    projectionScale: 27,
    slabDepth: 0.32,
    defaultCameraPos: [-0.829, 9.537, 8.292],
    defaultTarget: [0.881, 0, 0.473],
    minDistance: 2.2,
    maxDistance: 26,
    clusterExpandDistance: 5.2,
    svgScale: 1050,
    bounds: { minLat: 6.5, maxLat: 37.5, minLng: 67.8, maxLng: 97.6 },
  },
  "south-india": {
    id: "south-india",
    label: "South India",
    subtitle: "KL · KA · TN · TS · AP · GA",
    geojsonPath: "/geo/south-india-states.geojson",
    status: "active",
    center: [CENTER_LNG, CENTER_LAT],
    projectionScale: 56,
    slabDepth: 0.32,
    defaultCameraPos: [-2.054, 8.597, 11.197],
    defaultTarget: [0.11, 0, 4.316],
    minDistance: 2.0,
    maxDistance: 21,
    clusterExpandDistance: 5.4,
    svgScale: 2650,
    bounds: { minLat: 7.9, maxLat: 20.1, minLng: 73.4, maxLng: 85.0 },
  },
  kerala: {
    id: "kerala",
    label: "Kerala",
    subtitle: "14 Districts · Infopark, Technopark, Cyberpark",
    geojsonPath: "/geo/kerala-districts.geojson",
    status: "active",
    center: [CENTER_LNG, CENTER_LAT],
    projectionScale: 165,
    slabDepth: 0.34,
    defaultCameraPos: [-6.196, 7.268, 22.417],
    defaultTarget: [-4.122, 0, 16.682],
    minDistance: 2.0,
    maxDistance: 17,
    clusterExpandDistance: 5.9,
    svgScale: 6200,
    bounds: { minLat: 8.1, maxLat: 12.85, minLng: 74.8, maxLng: 77.6 },
  },
  global: {
    id: "global",
    label: "Global",
    subtitle: "Remote & International Tech Hubs · Coming Soon",
    geojsonPath: "",
    status: "coming_soon",
    center: [CENTER_LNG, CENTER_LAT],
    projectionScale: 10,
    slabDepth: 0.32,
    defaultCameraPos: [0, 8, 8],
    defaultTarget: [0, 0, 0],
    minDistance: 3,
    maxDistance: 20,
    clusterExpandDistance: 5.5,
    svgScale: 300,
    bounds: { minLat: -90, maxLat: 90, minLng: -180, maxLng: 180 },
  },
};

export const REGION_LIST: RegionConfig[] = Object.values(REGION_CONFIGS);

const NON_SOUTH_INDIA_CITIES = new Set([
  "pune",
  "mumbai",
  "navi mumbai",
  "thane",
  "nagpur",
  "nashik",
  "kolhapur",
  "solapur",
  "satara",
  "bhubaneswar",
  "cuttack",
  "raipur",
]);

export function isWithinRegionBounds(
  lat: number,
  lng: number,
  regionId: RegionId,
  city?: string,
  district?: string
): boolean {
  const b = REGION_CONFIGS[regionId].bounds;
  if (lat < b.minLat || lat > b.maxLat || lng < b.minLng || lng > b.maxLng) {
    return false;
  }
  if (regionId === "south-india") {
    const cityLow = (city ?? "").trim().toLowerCase();
    const distLow = (district ?? "").trim().toLowerCase();
    if (NON_SOUTH_INDIA_CITIES.has(cityLow) || NON_SOUTH_INDIA_CITIES.has(distLow)) {
      return false;
    }
    if (lat > 16.2 && lng < 76.5) {
      return false;
    }
  }
  return true;
}
