import type { GeoProjection } from "d3-geo";
import { latLngToWorld } from "./geo-projection";

interface GeoFeature {
  type: "Feature";
  properties: {
    district?: string;
    name?: string;
  };
  geometry: {
    type: "Polygon" | "MultiPolygon";
    coordinates: number[][][] | number[][][][];
  };
}

export interface GeoFeatureCollection {
  type: "FeatureCollection";
  features: GeoFeature[];
}

type Point2D = [number, number];
export type Polygon2D = Point2D[];

const EXCLUDED_ISLAND_NAME_RE =
  /andaman|nicobar|lakshadweep|maldives|sri\s*lanka/i;

/**
 * Rejects obvious offshore island coordinates (Andaman & Nicobar, Lakshadweep,
 * Sri Lanka) that fall inside the broad mainland bounding box. Every valid
 * mainland Indian city — Kerala, Tamil Nadu, Gujarat and the Northeast — stays
 * clear of these boxes.
 */
export function isOffshoreIslandPoint(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return true;
  // Andaman & Nicobar chain
  if (lng > 91.5 && lat < 15.0) return true;
  // Lakshadweep / south-west atolls
  if (lng < 74.2 && lat < 12.6) return true;
  // Sri Lanka
  if (lat < 10.0 && lng > 79.3) return true;
  return false;
}

/** Andaman/Nicobar, Lakshadweep, Maldives and Sri Lanka render nowhere on the map. */
export function isExcludedIslandFeature(feature: GeoFeature): boolean {
  const label = [
    feature.properties?.name,
    feature.properties?.district,
  ]
    .filter(Boolean)
    .join(" ");
  return EXCLUDED_ISLAND_NAME_RE.test(label);
}

/**
 * Drops detached island polygons even when they belong to a mainland feature.
 *
 * Strict exclusion rules:
 *  - (b) rings with maxLat < 14.5 and maxLng < 74.3 (Lakshadweep / south-west atolls)
 *  - (c) rings with minLng > 90.5 and maxLat < 16.0 (Andaman & Nicobar chain)
 *  - (d) tiny disconnected offshore specks with bbox area < 0.04 sq degrees and maxLat < 15.0
 *
 * Gujarat polygons (lat >= 20.0, lng 68.1..74.5) and the mainland
 * Maharashtra/Goa/Karnataka/Kerala coastline are explicitly protected and never
 * matched by these rules.
 */
export function isDetachedIslandPolygon(polygon: number[][][]): boolean {
  const outer = polygon[0];
  if (!outer || outer.length === 0) return false;

  let minLng = Number.POSITIVE_INFINITY;
  let maxLng = Number.NEGATIVE_INFINITY;
  let minLat = Number.POSITIVE_INFINITY;
  let maxLat = Number.NEGATIVE_INFINITY;
  for (const point of outer) {
    const lng = point[0];
    const lat = point[1];
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  if (
    !Number.isFinite(minLng) ||
    !Number.isFinite(maxLng) ||
    !Number.isFinite(minLat) ||
    !Number.isFinite(maxLat)
  ) {
    return false;
  }

  // Gujarat (Kutch, Saurashtra and its coastal specks) must stay 100% intact.
  if (
    minLat >= 20.0 &&
    minLng >= 68.1 &&
    maxLng <= 74.5
  ) {
    return false;
  }

  // (b) Lakshadweep / south-west offshore atolls.
  if (maxLat < 14.5 && maxLng < 74.3) return true;

  // (c) Andaman & Nicobar chain.
  if (minLng > 90.5 && maxLat < 16.0) return true;

  // (d) tiny disconnected offshore speck rings.
  const bboxArea = (maxLat - minLat) * (maxLng - minLng);
  if (bboxArea < 0.04 && maxLat < 15.0) return true;

  return false;
}

function stripDetachedIslandPolygons(feature: GeoFeature): GeoFeature | null {
  const polygons =
    feature.geometry.type === "Polygon"
      ? [feature.geometry.coordinates as number[][][]]
      : (feature.geometry.coordinates as number[][][][]);
  const kept = polygons.filter((poly) => !isDetachedIslandPolygon(poly));
  if (kept.length === polygons.length) return feature;
  if (kept.length === 0) return null;
  return {
    ...feature,
    geometry: {
      type: "MultiPolygon",
      coordinates: kept,
    },
  };
}

/** Removes every island feature/polygon from a GeoJSON collection. */
export function sanitizeMainlandGeoData(
  geoData: GeoFeatureCollection | null
): GeoFeatureCollection | null {
  if (!geoData) return geoData;
  let changed = false;
  const features: GeoFeature[] = [];
  for (const feature of geoData.features) {
    if (isExcludedIslandFeature(feature)) {
      changed = true;
      continue;
    }
    const stripped = stripDetachedIslandPolygons(feature);
    if (!stripped) {
      changed = true;
      continue;
    }
    if (stripped !== feature) changed = true;
    features.push(stripped);
  }
  return changed ? { ...geoData, features } : geoData;
}

const geoCache = new Map<string, Promise<GeoFeatureCollection | null>>();

export function loadRegionGeoJson(
  geojsonPath: string
): Promise<GeoFeatureCollection | null> {
  if (!geojsonPath) return Promise.resolve(null);
  const cached = geoCache.get(geojsonPath);
  if (cached) return cached;

  const pending = fetch(geojsonPath)
    .then(async (res) => {
      if (!res.ok) throw new Error(`Failed to load ${geojsonPath}`);
      const data = (await res.json()) as GeoFeatureCollection;
      return sanitizeMainlandGeoData(data) as GeoFeatureCollection;
    })
    .catch(() => {
      geoCache.delete(geojsonPath);
      return null;
    });

  geoCache.set(geojsonPath, pending);
  return pending;
}

export function extractProjectedPolygons(
  geoData: GeoFeatureCollection | null,
  projection: GeoProjection,
  mode: "world" | "svg"
): Polygon2D[] {
  if (!geoData) return [];
  const sanitized = sanitizeMainlandGeoData(geoData) ?? geoData;
  const polygons: Polygon2D[] = [];

  for (const feature of sanitized.features) {
    if (isExcludedIslandFeature(feature)) continue;
    const rawPolys =
      feature.geometry.type === "Polygon"
        ? [feature.geometry.coordinates as number[][][]]
        : (feature.geometry.coordinates as number[][][][]);

    for (const poly of rawPolys) {
      if (isDetachedIslandPolygon(poly)) continue;
      const outer = poly[0];
      if (!outer || outer.length < 3) continue;
      const ring: Point2D[] = [];
      for (const [lng, lat] of outer) {
        if (mode === "world") {
          const [wx, , wz] = latLngToWorld(projection, lat, lng);
          ring.push([wx, wz]);
        } else {
          const pt = projection([lng, lat]);
          if (pt) ring.push([pt[0], pt[1]]);
        }
      }
      if (ring.length >= 3) polygons.push(ring);
    }
  }

  return polygons;
}

function pointInRing(x: number, y: number, ring: Polygon2D): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect =
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function isPointInPolygons(
  x: number,
  y: number,
  polygons: Polygon2D[]
): boolean {
  for (const ring of polygons) {
    if (pointInRing(x, y, ring)) return true;
  }
  return false;
}

function closestPointOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { x: number; y: number; dist: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return { x: ax, y: ay, dist: Math.hypot(px - ax, py - ay) };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return { x: cx, y: cy, dist: Math.hypot(px - cx, py - cy) };
}

function nearestEdgePoint(
  x: number,
  y: number,
  polygons: Polygon2D[]
): { x: number; y: number; dist: number } {
  let best = { x, y, dist: Infinity };
  for (const ring of polygons) {
    for (let i = 0; i < ring.length; i++) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[(i + 1) % ring.length];
      const cand = closestPointOnSegment(x, y, ax, ay, bx, by);
      if (cand.dist < best.dist) {
        best = cand;
      }
    }
  }
  return best;
}

export function isInsideWithMargin(
  x: number,
  y: number,
  polygons: Polygon2D[],
  margin: number
): boolean {
  if (!isPointInPolygons(x, y, polygons)) return false;
  if (margin <= 0) return true;
  // Adjacent state borders share edges inside a country; only check if point is
  // near an exterior boundary by verifying small radial probes remain inside.
  for (let k = 0; k < 8; k++) {
    const a = (2 * Math.PI * k) / 8;
    if (
      !isPointInPolygons(
        x + margin * Math.cos(a),
        y + margin * Math.sin(a),
        polygons
      )
    ) {
      return false;
    }
  }
  return true;
}

export function clampPointToLandmass(
  x: number,
  y: number,
  anchorX: number,
  anchorY: number,
  polygons: Polygon2D[],
  margin = 0.14
): Point2D {
  if (polygons.length === 0) return [x, y];
  if (isInsideWithMargin(x, y, polygons, margin)) return [x, y];

  // 1. If anchor is safely inside, binary-search along segment [anchor -> target]
  if (isInsideWithMargin(anchorX, anchorY, polygons, margin * 0.7)) {
    let lo = 0;
    let hi = 1;
    for (let iter = 0; iter < 10; iter++) {
      const mid = (lo + hi) * 0.5;
      const mx = anchorX + (x - anchorX) * mid;
      const my = anchorY + (y - anchorY) * mid;
      if (isInsideWithMargin(mx, my, polygons, margin * 0.75)) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return [anchorX + (x - anchorX) * lo, anchorY + (y - anchorY) * lo];
  }

  // 2. Otherwise search outward in concentric rings around anchor/target for nearest safe interior point
  const refX = isPointInPolygons(anchorX, anchorY, polygons) ? anchorX : x;
  const refY = isPointInPolygons(anchorX, anchorY, polygons) ? anchorY : y;

  const radii = [margin * 0.6, margin * 1.1, margin * 1.8, margin * 2.8, margin * 4.0];
  for (const r of radii) {
    let bestPt: Point2D | null = null;
    let bestDist = Infinity;
    for (let k = 0; k < 16; k++) {
      const a = (2 * Math.PI * k) / 16;
      const cx = refX + r * Math.cos(a);
      const cy = refY + r * Math.sin(a);
      if (isInsideWithMargin(cx, cy, polygons, margin * 0.65)) {
        const d = Math.hypot(cx - x, cy - y);
        if (d < bestDist) {
          bestDist = d;
          bestPt = [cx, cy];
        }
      }
    }
    if (bestPt) return bestPt;
  }

  // 3. Fallback to any valid point inside polygons near the nearest edge
  if (isPointInPolygons(x, y, polygons)) return [x, y];
  if (isPointInPolygons(anchorX, anchorY, polygons)) return [anchorX, anchorY];

  const edge = nearestEdgePoint(x, y, polygons);
  const dx = edge.x - x;
  const dy = edge.y - y;
  const len = Math.hypot(dx, dy) || 1;
  const pushedX = edge.x + (dx / len) * (margin * 0.5);
  const pushedY = edge.y + (dy / len) * (margin * 0.5);
  if (isPointInPolygons(pushedX, pushedY, polygons)) {
    return [pushedX, pushedY];
  }
  return [edge.x, edge.y];
}
