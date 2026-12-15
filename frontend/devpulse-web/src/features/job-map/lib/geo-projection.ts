import { geoMercator, type GeoProjection } from "d3-geo";
import type { RegionConfig } from "../constants/regions";

/**
 * Single locked projection origin shared by the India landmass mesh builder
 * (`projectToShapeCoords`) and every pin/ring projection (`latLngToWorld`).
 * Both paths must use the exact same center and world-space divisor so
 * geometry and beacons can never drift apart.
 */
export const CENTER_LNG = 79.0;
export const CENTER_LAT = 21.5;

/** One shared scale divisor between d3 projected pixels and Three.js world units. */
export const PROJECTION_WORLD_SCALE = 2.0;

export function createRegionProjection(region: RegionConfig): GeoProjection {
  return geoMercator()
    .center([CENTER_LNG, CENTER_LAT])
    .scale(region.projectionScale)
    .translate([0, 0]);
}

export function projectToShapeCoords(
  projection: GeoProjection,
  lng: number,
  lat: number
): [number, number] {
  const projected = projection([lng, lat]);
  if (!projected) return [0, 0];
  const [px, py] = projected;
  return [px / PROJECTION_WORLD_SCALE, -py / PROJECTION_WORLD_SCALE];
}

export function latLngToWorld(
  projection: GeoProjection,
  lat: number,
  lng: number,
  y = 0
): [number, number, number] {
  const projected = projection([lng, lat]);
  if (!projected) return [0, y, 0];
  const [px, py] = projected;
  return [px / PROJECTION_WORLD_SCALE, y, py / PROJECTION_WORLD_SCALE];
}

export function kmToWorldRadius(
  projection: GeoProjection,
  centerLat: number,
  centerLng: number,
  radiusKm: number
): number {
  const deltaLat = radiusKm / 110.574;
  const [, , z0] = latLngToWorld(projection, centerLat, centerLng);
  const [, , z1] = latLngToWorld(projection, centerLat + deltaLat, centerLng);
  return Math.abs(z1 - z0);
}
