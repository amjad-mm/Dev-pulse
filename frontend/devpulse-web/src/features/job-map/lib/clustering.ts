import type { CompanyPin, HubCluster, RegionId } from "../types/job";
import { haversineKm } from "./filter-engine";
import { clampPointToLandmass, type Polygon2D } from "./landmass-bounds";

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
    lng: 77.64,
    radiusKm: 45,
  },
  {
    id: "cluster-hyderabad",
    label: "Hyderabad",
    hubName: "HITEC City Hyderabad",
    lat: 17.4435,
    lng: 78.3772,
    radiusKm: 45,
  },
  {
    id: "cluster-pune",
    label: "Pune",
    hubName: "Hinjewadi Pune",
    lat: 18.55,
    lng: 73.82,
    radiusKm: 45,
  },
  {
    id: "cluster-chennai",
    label: "Chennai",
    hubName: "OMR IT Corridor Chennai",
    lat: 12.98,
    lng: 80.24,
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
    lat: 28.55,
    lng: 77.2,
    radiusKm: 55,
  },
  {
    id: "cluster-kolkata",
    label: "Kolkata",
    hubName: "Salt Lake Sector V Kolkata",
    lat: 22.5726,
    lng: 88.39,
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
    lat: 10.2647,
    lng: 76.3547,
    radiusKm: 25,
  },
  {
    id: "cluster-kochi",
    label: "Kochi · Infopark",
    hubName: "Infopark Kochi",
    lat: 9.9927,
    lng: 76.3536,
    radiusKm: 35,
  },
  {
    id: "cluster-trivandrum",
    label: "Trivandrum",
    hubName: "Technopark Trivandrum",
    lat: 8.5567,
    lng: 76.8819,
    radiusKm: 35,
  },
  {
    id: "cluster-kozhikode",
    label: "Kozhikode",
    hubName: "Cyberpark Kozhikode",
    lat: 11.2422,
    lng: 75.8342,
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
 */
export function computeHubBeacons(
  pins: CompanyPin[],
  regionId: RegionId = "all-india"
): HubCluster[] {
  const assigned = new Set<string>();
  const hubs: HubCluster[] = [];

  const seeds =
    regionId === "all-india"
      ? [
          ...MAJOR_HUB_SEEDS.filter(
            (h) =>
              h.id !== "cluster-kochi" &&
              h.id !== "cluster-trivandrum" &&
              h.id !== "cluster-kozhikode" &&
              h.id !== "cluster-thrissur" &&
              h.id !== "cluster-coimbatore" &&
              h.id !== "cluster-mysuru"
          ),
          ALL_INDIA_KERALA_HUB,
        ]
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

    hubs.push({
      id: hub.id,
      label: hub.label.replace(/\s*·.*$/, ""),
      hubName: hub.hubName,
      lat: hub.lat,
      lng: hub.lng,
      pins: matched,
      totalRoles: matched.reduce((sum, p) => sum + p.totalRoles, 0),
      hasRecommendedMatch: matched.some((p) => p.hasRecommendedMatch),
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
    hubs.push({
      id: `hub-${seedPin.company.city.toLowerCase().replace(/\s+/g, "-")}-${seedPin.company.id}`,
      label: seedPin.company.city || seedPin.company.hubName,
      hubName: seedPin.company.hubName,
      lat: seedPin.company.lat,
      lng: seedPin.company.lng,
      pins: nearby,
      totalRoles: nearby.reduce((s, p) => s + p.totalRoles, 0),
      hasRecommendedMatch: nearby.some((p) => p.hasRecommendedMatch),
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
