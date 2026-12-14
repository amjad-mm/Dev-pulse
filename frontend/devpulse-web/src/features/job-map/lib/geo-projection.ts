import { geoMercator, type GeoProjection } from "d3-geo";
import type { RegionConfig } from "../constants/regions";

const WORLD_DIVISOR = 2.0;

export function createRegionProjection(region: RegionConfig): GeoProjection {
  return geoMercator()
    .center(region.center)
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
  return [px / WORLD_DIVISOR, -py / WORLD_DIVISOR];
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
  return [px / WORLD_DIVISOR, y, py / WORLD_DIVISOR];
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
