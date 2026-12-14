import { useEffect, useMemo, useState } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import type { RegionConfig } from '../../constants/regions';
import {
  clampPointToLandmass,
  extractProjectedPolygons,
  type GeoFeatureCollection,
  loadRegionGeoJson,
} from '../../lib/landmass-bounds';
import type { HubCluster } from '../../types/job';

interface KeralaSvgFallbackMapProps {
  region: RegionConfig;
  hubs: HubCluster[];
  selectedHubId: string | null;
  activeCenter: { lat: number; lng: number; label: string } | null;
  radiusEnabled: boolean;
  radiusKm: number;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  onSelectCluster?: (cluster: HubCluster) => void;
}

export function KeralaSvgFallbackMap({
  region,
  hubs,
  selectedHubId,
  activeCenter,
  radiusEnabled,
  radiusKm,
  zoom,
  onZoomChange,
  onSelectCluster,
}: KeralaSvgFallbackMapProps) {
  const [geoData, setGeoData] = useState<GeoFeatureCollection | null>(null);

  useEffect(() => {
    let active = true;
    void loadRegionGeoJson(region.geojsonPath).then((data) => {
      if (active) setGeoData(data);
    });
    return () => {
      active = false;
    };
  }, [region.geojsonPath]);

  const width = 900;
  const height = 760;

  const projection = useMemo(
    () =>
      geoMercator()
        .center(region.center)
        .scale(region.svgScale * zoom)
        .translate([width / 2, height / 2]),
    [region.center, region.svgScale, zoom],
  );

  const pathGenerator = useMemo(() => geoPath(projection), [projection]);

  const svgPolygons = useMemo(
    () => extractProjectedPolygons(geoData, projection, 'svg'),
    [geoData, projection],
  );

  const radiusCircle = useMemo(() => {
    if (!radiusEnabled || !activeCenter) return null;
    const centerPt = projection([activeCenter.lng, activeCenter.lat]);
    const edgePt = projection([
      activeCenter.lng,
      activeCenter.lat + radiusKm / 110.574,
    ]);
    if (!centerPt || !edgePt) return null;
    const rPx = Math.max(14, Math.abs(edgePt[1] - centerPt[1]));
    return { cx: centerPt[0], cy: centerPt[1], r: rPx };
  }, [radiusEnabled, activeCenter, projection, radiusKm]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#EEF2F6]">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-full w-full max-h-[88dvh] max-w-[1100px] select-none"
        role="img"
        aria-label={`${region.label} 2.5D job map`}
      >
        <defs>
          <filter id="slab-shadow" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow
              dx="4"
              dy="12"
              stdDeviation="9"
              floodColor="#0f172a"
              floodOpacity="0.14"
            />
          </filter>
        </defs>

        {/* Extruded 2.5D base silhouette */}
        {geoData && (
          <g transform="translate(6, 12)" opacity="0.32">
            {geoData.features.map((feat, idx) => (
              <path
                key={`base-${idx}`}
                d={pathGenerator(feat as GeoJSON.Feature) ?? ''}
                fill="#94a3b8"
              />
            ))}
          </g>
        )}

        {/* Matte-white landmass slab */}
        {geoData && (
          <g filter="url(#slab-shadow)">
            {geoData.features.map((feat, idx) => (
              <path
                key={`dist-${idx}`}
                d={pathGenerator(feat as GeoJSON.Feature) ?? ''}
                fill="#ffffff"
                stroke="#94a3b8"
                strokeWidth={1.15}
              />
            ))}
          </g>
        )}

        {/* Soft mint proximity ring */}
        {radiusCircle && (
          <g>
            <circle
              cx={radiusCircle.cx}
              cy={radiusCircle.cy}
              r={radiusCircle.r}
              fill="rgba(22, 163, 74, 0.1)"
              stroke="#16a34a"
              strokeWidth={1.6}
            />
            <circle
              cx={radiusCircle.cx}
              cy={radiusCircle.cy}
              r={4.5}
              fill="#166534"
            />
          </g>
        )}

        {/* Dark-charcoal 2.5D Hexagonal Beacon Pillars + Floating White Pill Labels */}
        {hubs.map((cluster) => {
          const pt = projection([cluster.lng, cluster.lat]);
          if (!pt) return null;
          const [px, py] =
            svgPolygons.length > 0
              ? clampPointToLandmass(pt[0], pt[1], pt[0], pt[1], svgPolygons, 16)
              : pt;
          const isSel = selectedHubId === cluster.id;
          const pillarH = Math.min(76, Math.max(28, 22 + Math.sqrt(cluster.totalRoles) * 14));
          const pillLabel = `${cluster.label} · ${cluster.totalRoles}`;
          const pillW = Math.max(82, pillLabel.length * 7.2 + 18);

          return (
            <g
              key={cluster.id}
              transform={`translate(${px}, ${py})`}
              className="cursor-pointer"
              onClick={() => onSelectCluster?.(cluster)}
            >
              {/* Soft ground pad */}
              <ellipse cx={0} cy={2} rx={14} ry={6} fill="rgba(15, 23, 42, 0.15)" />

              {/* Left & right isometric faces of dark hex pillar */}
              <polygon
                points={`-9,0 0,4 0,${-pillarH + 4} -9,${-pillarH}`}
                fill={isSel ? '#0f172a' : '#1e293b'}
              />
              <polygon
                points={`0,4 9,0 9,${-pillarH} 0,${-pillarH + 4}`}
                fill={isSel ? '#1e293b' : '#334155'}
              />
              <polygon
                points={`0,${-pillarH - 4} 9,${-pillarH} 0,${-pillarH + 4} -9,${-pillarH}`}
                fill={isSel ? '#16a34a' : '#475569'}
              />

              {/* Floating white pill label above pillar */}
              <g transform={`translate(${-pillW / 2}, ${-pillarH - 34})`}>
                <rect
                  width={pillW}
                  height={24}
                  rx={12}
                  fill={isSel ? '#111827' : '#ffffff'}
                  stroke={isSel ? '#111827' : '#cbd5e1'}
                  strokeWidth={1}
                />
                <text
                  x={pillW / 2}
                  y={15.5}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={600}
                  fill={isSel ? '#ffffff' : '#0f172a'}
                >
                  {pillLabel}
                </text>
              </g>
            </g>
          );
        })}
      </svg>

      {/* Lightweight fallback zoom controls */}
      <div className="absolute bottom-3 right-3 z-20 flex gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-sm lg:hidden">
        <button
          type="button"
          onClick={() => onZoomChange(Math.min(2.6, zoom + 0.35))}
          aria-label="Zoom in"
          className="h-7 w-7 rounded-full text-xs font-semibold hover:bg-slate-100 cursor-pointer"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => onZoomChange(Math.max(0.8, zoom - 0.35))}
          aria-label="Zoom out"
          className="h-7 w-7 rounded-full text-xs font-semibold hover:bg-slate-100 cursor-pointer"
        >
          -
        </button>
      </div>
    </div>
  );
}
