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

const geoCache = new Map<string, Promise<GeoFeatureCollection | null>>();

export function loadRegionGeoJson(
  geojsonPath: string
): Promise<GeoFeatureCollection | null> {
  if (!geojsonPath) return Promise.resolve(null);
  const cached = geoCache.get(geojsonPath);
  if (cached) return cached;

  const pending = fetch(geojsonPath)
    .then((res) => {
      if (!res.ok) throw new Error(`Failed to load ${geojsonPath}`);
      return res.json() as Promise<GeoFeatureCollection>;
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
  const polygons: Polygon2D[] = [];

  for (const feature of geoData.features) {
    const rawPolys =
      feature.geometry.type === "Polygon"
        ? [feature.geometry.coordinates as number[][][]]
        : (feature.geometry.coordinates as number[][][][]);

    for (const poly of rawPolys) {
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
