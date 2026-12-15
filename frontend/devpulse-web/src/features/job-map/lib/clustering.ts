import type {
  CompanyPin,
  HubCluster,
  HubPriorityTier,
  RegionId,
} from "../types/job";
import { matchPlaceByQuery } from "../constants/india-places";
import { haversineKm } from "./filter-engine";
import { clampPointToLandmass, type Polygon2D } from "./landmass-bounds";

const HIGH_SALARY_MIN_LPA = 8;

const SENIOR_TITLE_RE =
  /\b(lead|senior|sr\.?|staff|principal|architect|head of engineering|engineering manager|director of engineering)\b/i;

/**
 * Reads the guaranteed floor of a salary string. Supports "8-12 LPA",
 * "₹8,00,000 - ₹12,00,000" and "12 Lacs" style values; returns null when the
 * salary is undisclosed or has no usable number.
 */
export function parseSalaryLpa(
  salaryRange: string | null | undefined
): number | null {
  if (!salaryRange) return null;
  const normalized = salaryRange.replace(/,/g, "").toLowerCase();
  const numbers = Array.from(normalized.matchAll(/(\d+(?:\.\d+)?)/g))
    .map((match) => Number(match[1]))
    .filter((value) => Number.isFinite(value) && value > 0);
  if (numbers.length === 0) return null;
  if (/(lpa|lakh|lac|per annum|p\.a\.)/.test(normalized)) {
    return Math.min(...numbers);
  }
  if (/[₹$]|rs\.?|inr/.test(normalized)) {
    const rupeeValues = numbers.filter((value) => value >= 100000);
    if (rupeeValues.length > 0) {
      return Math.min(...rupeeValues) / 100000;
    }
  }
  return null;
}

/**
 * Tier 1 (high priority): disclosed competitive salary (>= 8 LPA), a
 * senior/lead/staff/principal role, or a major hub with 5+ open roles.
 * Everything else stays Tier 2 so fresher hubs remain quiet until zoomed in.
 */
export function getClusterPriorityTier(cluster: {
  totalRoles: number;
  pins: CompanyPin[];
}): HubPriorityTier {
  if (cluster.totalRoles >= 5) return "high";
  const hasSeniorRole = cluster.pins.some((pin) =>
    pin.jobs.some((job) => SENIOR_TITLE_RE.test(job.title))
  );
  if (hasSeniorRole) return "high";
  const hasCompetitiveSalary = cluster.pins.some((pin) =>
    pin.jobs.some((job) => {
      const lpa = parseSalaryLpa(job.salaryRange);
      return lpa !== null && lpa >= HIGH_SALARY_MIN_LPA;
    })
  );
  return hasCompetitiveSalary ? "high" : "standard";
}

interface HubSeed {
  id: string;
  label: string;
  hubName: string;
  lat: number;
  lng: number;
  radiusKm: number;
}

const MAJOR_HUB_SEEDS: HubSeed[] = [
  // Pan-India Major IT Corridors
  {
    id: "cluster-bengaluru",
    label: "Bengaluru",
    hubName: "Bengaluru Tech Hub",
    lat: 12.9716,
    lng: 77.5946,
    radiusKm: 45,
  },
  {
    id: "cluster-hyderabad",
    label: "Hyderabad",
    hubName: "HITEC City Hyderabad",
    lat: 17.385,
    lng: 78.4867,
    radiusKm: 45,
  },
  {
    id: "cluster-pune",
    label: "Pune",
    hubName: "Hinjewadi Pune",
    lat: 18.5204,
    lng: 73.8567,
    radiusKm: 45,
  },
  {
    id: "cluster-chennai",
    label: "Chennai",
    hubName: "OMR IT Corridor Chennai",
    lat: 13.0827,
    lng: 80.2707,
    radiusKm: 45,
  },
  {
    id: "cluster-mumbai",
    label: "Mumbai",
    hubName: "Mumbai Tech Hub",
    lat: 19.076,
    lng: 72.8777,
    radiusKm: 45,
  },
  {
    id: "cluster-delhi-ncr",
    label: "Delhi NCR",
    hubName: "Delhi NCR · Cyber City",
    lat: 28.4595,
    lng: 77.0266,
    radiusKm: 55,
  },
  {
    id: "cluster-kolkata",
    label: "Kolkata",
    hubName: "Salt Lake Sector V Kolkata",
    lat: 22.5726,
    lng: 88.3639,
    radiusKm: 45,
  },
  {
    id: "cluster-ahmedabad",
    label: "Ahmedabad",
    hubName: "GIFT City / SG Highway Ahmedabad",
    lat: 23.0225,
    lng: 72.5714,
    radiusKm: 45,
  },
  {
    id: "cluster-coimbatore",
    label: "Coimbatore",
    hubName: "TIDEL Park Coimbatore",
    lat: 11.0168,
    lng: 76.9558,
    radiusKm: 35,
  },
  {
    id: "cluster-mysuru",
    label: "Mysuru",
    hubName: "Hebbal IT Hub Mysuru",
    lat: 12.2958,
    lng: 76.6394,
    radiusKm: 30,
  },
  // Kerala Hubs (Thrissur precedes Kochi so its 25 km hub isn't absorbed by Kochi's 35 km radius)
  {
    id: "cluster-thrissur",
    label: "Thrissur",
    hubName: "Infopark Thrissur",
    lat: 10.5276,
    lng: 76.2144,
    radiusKm: 25,
  },
  {
    id: "cluster-kochi",
    label: "Kochi · Infopark",
    hubName: "Infopark Kochi",
    lat: 9.9312,
    lng: 76.2673,
    radiusKm: 35,
  },
  {
    id: "cluster-trivandrum",
    label: "Trivandrum",
    hubName: "Technopark Trivandrum",
    lat: 8.5241,
    lng: 76.9366,
    radiusKm: 35,
  },
  {
    id: "cluster-kozhikode",
    label: "Kozhikode",
    hubName: "Cyberpark Kozhikode",
    lat: 11.2588,
    lng: 75.7804,
    radiusKm: 35,
  },
];

const ALL_INDIA_KERALA_HUB: HubSeed = {
  id: "cluster-kerala-all",
  label: "Kerala",
  hubName: "Kerala IT Parks",
  lat: 9.72,
  lng: 76.48,
  radiusKm: 260,
};

/**
 * Always aggregates filtered company pins into clean city/IT hub beacon clusters
 * so the 3D map renders crisp hexagonal pillars without stick-and-bubble clutter.
 *
 * In `all-india` mode a specific active city (e.g. `Kozhikode`) replaces the
 * generic Kerala mega-cluster so the pin is labelled with that city and placed
 * at its real coordinates instead of collapsing into the Kerala state centroid.
 */
export function computeHubBeacons(
  pins: CompanyPin[],
  regionId: RegionId = "all-india",
  activeCityQuery = ""
): HubCluster[] {
  const assigned = new Set<string>();
  const hubs: HubCluster[] = [];

  const cityTerm = activeCityQuery.split(",")[0]?.trim() ?? "";
  const matchedPlace = cityTerm ? matchPlaceByQuery(cityTerm) : null;
  // Only treat it as a specific city when the query names that city/alias —
  // a broad state query like "Kerala" must still use the Kerala mega-cluster.
  const activePlace =
    matchedPlace &&
    cityTerm.length > 0 &&
    (matchedPlace.name.toLowerCase().includes(cityTerm.toLowerCase()) ||
      matchedPlace.aliases?.some((alias) =>
        alias.toLowerCase().includes(cityTerm.toLowerCase()),
      ))
      ? matchedPlace
      : null;
  const activeCitySeed: HubSeed | null = activePlace
    ? {
        id: `cluster-city-${activePlace.name.toLowerCase().replace(/\s+/g, "-")}`,
        label:
          activePlace.name === "Thiruvananthapuram"
            ? "Trivandrum"
            : activePlace.name,
        hubName: `${activePlace.name} · ${activePlace.district}`,
        lat: activePlace.lat,
        lng: activePlace.lng,
        radiusKm: 60,
      }
    : null;

  const allIndiaSeeds = MAJOR_HUB_SEEDS.filter(
    (h) =>
      h.id !== "cluster-kochi" &&
      h.id !== "cluster-trivandrum" &&
      h.id !== "cluster-kozhikode" &&
      h.id !== "cluster-thrissur" &&
      h.id !== "cluster-coimbatore" &&
      h.id !== "cluster-mysuru"
  );

  const seeds =
    regionId === "all-india"
      ? [...allIndiaSeeds, activeCitySeed ?? ALL_INDIA_KERALA_HUB]
      : MAJOR_HUB_SEEDS;

  for (const hub of seeds) {
    const matched = pins.filter((pin) => {
      if (assigned.has(pin.company.id)) return false;
      return (
        haversineKm(hub.lat, hub.lng, pin.company.lat, pin.company.lng) <=
        hub.radiusKm
      );
    });
    if (matched.length === 0) continue;
    for (const p of matched) assigned.add(p.company.id);

    const totalRoles = matched.reduce((sum, p) => sum + p.totalRoles, 0);
    hubs.push({
      id: hub.id,
      label: hub.label.replace(/\s*·.*$/, ""),
      hubName: hub.hubName,
      lat: hub.lat,
      lng: hub.lng,
      pins: matched,
      totalRoles,
      hasRecommendedMatch: matched.some((p) => p.hasRecommendedMatch),
      priorityTier: getClusterPriorityTier({ totalRoles, pins: matched }),
    });
  }

  const remaining = pins.filter((p) => !assigned.has(p.company.id));
  for (const seedPin of remaining) {
    if (assigned.has(seedPin.company.id)) continue;
    const nearby = remaining.filter(
      (cand) =>
        !assigned.has(cand.company.id) &&
        haversineKm(
          seedPin.company.lat,
          seedPin.company.lng,
          cand.company.lat,
          cand.company.lng
        ) <= 45
    );
    for (const p of nearby) assigned.add(p.company.id);
    const totalRoles = nearby.reduce((s, p) => s + p.totalRoles, 0);
    hubs.push({
      id: `hub-${seedPin.company.city.toLowerCase().replace(/\s+/g, "-")}-${seedPin.company.id}`,
      label: seedPin.company.city || seedPin.company.hubName,
      hubName: seedPin.company.hubName,
      lat: seedPin.company.lat,
      lng: seedPin.company.lng,
      pins: nearby,
      totalRoles,
      hasRecommendedMatch: nearby.some((p) => p.hasRecommendedMatch),
      priorityTier: getClusterPriorityTier({ totalRoles, pins: nearby }),
    });
  }

  return hubs.sort((a, b) => b.totalRoles - a.totalRoles);
}

export function repelClusterWorldPositions(
  items: Array<{ id: string; x: number; z: number }>,
  minSep: number,
  landmassPolygons: Polygon2D[],
  margin: number
): Map<string, [number, number]> {
  const pts = items.map((it) => ({ ...it }));
  for (let iter = 0; iter < 5; iter++) {
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[j].x - pts[i].x;
        const dz = pts[j].z - pts[i].z;
        const dist = Math.hypot(dx, dz) || 0.001;
        if (dist < minSep) {
          const push = (minSep - dist) * 0.52;
          const nx = dx / dist;
          const nz = dz / dist;
          pts[i].x -= nx * push;
          pts[i].z -= nz * push;
          pts[j].x += nx * push;
          pts[j].z += nz * push;
        }
      }
    }
    if (landmassPolygons.length > 0) {
      for (const p of pts) {
        const [cx, cz] = clampPointToLandmass(
          p.x,
          p.z,
          p.x,
          p.z,
          landmassPolygons,
          margin
        );
        p.x = cx;
        p.z = cz;
      }
    }
  }
  return new Map(pts.map((p) => [p.id, [p.x, p.z]]));
}
