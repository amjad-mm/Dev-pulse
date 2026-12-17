import { useEffect, useMemo, useRef, useState } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import type { RegionConfig } from '../../constants/regions';
import {
  CENTER_LAT,
  CENTER_LNG,
} from '../../lib/geo-projection';
import {
  clampPointToLandmass,
  extractProjectedPolygons,
  type GeoFeatureCollection,
  loadRegionGeoJson,
  sanitizeMainlandGeoData,
  type Polygon2D,
} from '../../lib/landmass-bounds';
import {
  getHubBreakdown,
  type HubSignalBreakdownItem,
  MAP_SIGNALS,
  type MapSignalKey,
} from '../../lib/job-signals';
import {
  clampMapZoom,
  MAP_SVG_ZOOM_STEP,
  wheelZoomScale,
} from '../../lib/map-zoom';
import { useIsDarkTheme } from '../../hooks/use-is-dark-theme';
import type { HubCluster, MapLod, RegionId } from '../../types/job';

interface KeralaSvgFallbackMapProps {
  region: RegionConfig;
  hubs: HubCluster[];
  selectedHubId: string | null;
  activeCenter: { lat: number; lng: number; label: string } | null;
  radiusEnabled: boolean;
  radiusKm: number;
  zoom: number;
  activeSignal: MapSignalKey;
  onZoomChange: (zoom: number) => void;
  onSelectCluster?: (cluster: HubCluster) => void;
  lod?: MapLod;
  /** Suppresses SMIL halo pulsing when the user asked for reduced motion. */
  reduceMotion?: boolean;
}

interface BreakdownChipLayout {
  key: string;
  label: string;
  dotBg: string;
  x: number;
  width: number;
}

interface BreakdownCardLayout {
  width: number;
  height: number;
  rows: BreakdownChipLayout[][];
}

const SVG_WIDTH = 900;
const SVG_HEIGHT = 760;
/** Lifts mainland framing so the southern tip clears the bottom region switcher. */
const SVG_VERTICAL_SHIFT: Partial<Record<RegionId, number>> = {
  'all-india': -28,
  'south-india': -28,
};
/**
 * World-space (x, z) centres of each region's sanitized mainland at the
 * locked projection origin [CENTER_LNG, CENTER_LAT]. Used to translate the SVG
 * projection so the fixed-origin landmass stays centred in the 900x760 viewBox.
 */
const SVG_CONTENT_CENTERS: Record<RegionId, [number, number]> = {
  'all-india': [0.881, -0.477],
  'south-india': [0.11, 3.816],
  kerala: [-4.122, 16.432],
  global: [0, 0],
};
const CARD_PADDING = 12;
const CARD_MAX_WIDTH = 240;
const CHIP_GAP = 10;
const CHIP_ROW_HEIGHT = 15;

function buildBreakdownCardLayout(
  title: string,
  breakdown: HubSignalBreakdownItem[],
): BreakdownCardLayout {
  const rows: BreakdownChipLayout[][] = [];
  let row: BreakdownChipLayout[] = [];
  let rowWidth = 0;

  for (const item of breakdown.slice(0, 5)) {
    const label = `${item.count} ${item.label}`;
    const width = label.length * 5.3 + 12;
    if (
      row.length > 0 &&
      rowWidth + CHIP_GAP + width > CARD_MAX_WIDTH - CARD_PADDING * 2
    ) {
      rows.push(row);
      row = [];
      rowWidth = 0;
    }
    row.push({
      key: item.key,
      label,
      dotBg: item.dotBg,
      x: CARD_PADDING + rowWidth,
      width,
    });
    rowWidth += width + CHIP_GAP;
  }

  if (row.length > 0) rows.push(row);

  const titleWidth = title.length * 6.1 + CARD_PADDING * 2;
  const chipsWidth = rows.reduce((max, current) => {
    const last = current[current.length - 1];
    if (!last) return max;
    return Math.max(max, last.x + last.width + CARD_PADDING);
  }, 0);

  return {
    width: Math.max(150, Math.min(CARD_MAX_WIDTH, Math.max(titleWidth, chipsWidth))),
    height: CARD_PADDING + 14 + rows.length * CHIP_ROW_HEIGHT + 6,
    rows,
  };
}

interface ProjectedHub {
  cluster: HubCluster;
  px: number;
  py: number;
}

const MIN_HUB_SEPARATION_PX = 36;

/**
 * Deterministic pixel-space repulsion so dense mainland hubs (e.g. Delhi NCR,
 * Gurugram, Noida) never stack their dots and labels on top of each other in
 * the 2D Lite SVG map. Pushed points are re-clamped to the mainland polygons.
 */
function repelProjectedHubs(
  items: ProjectedHub[],
  minSep: number,
  polygons: Polygon2D[],
  landMargin: number,
): ProjectedHub[] {
  const pts = items.map((item) => ({ ...item }));
  for (let iter = 0; iter < 8; iter += 1) {
    let moved = false;
    for (let i = 0; i < pts.length; i += 1) {
      for (let j = i + 1; j < pts.length; j += 1) {
        let dx = pts[j].px - pts[i].px;
        let dy = pts[j].py - pts[i].py;
        let dist = Math.hypot(dx, dy);
        if (dist >= minSep) continue;
        if (dist < 0.001) {
          // Deterministic golden-angle fallback direction for exact overlaps.
          const angle =
            ((i + 1) * 2.399963229728653 + (j + 1) * 1.618033988749895) %
            (Math.PI * 2);
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          dist = 1;
        }
        const push = (minSep - dist) * 0.52;
        const nx = dx / dist;
        const ny = dy / dist;
        pts[i].px -= nx * push;
        pts[i].py -= ny * push;
        pts[j].px += nx * push;
        pts[j].py += ny * push;
        moved = true;
      }
    }
    if (polygons.length > 0) {
      for (const p of pts) {
        const [cx, cy] = clampPointToLandmass(
          p.px,
          p.py,
          p.px,
          p.py,
          polygons,
          landMargin,
        );
        p.px = cx;
        p.py = cy;
      }
    }
    if (!moved) break;
  }
  return pts;
}

export function KeralaSvgFallbackMap({
  region,
  hubs,
  selectedHubId,
  activeCenter,
  radiusEnabled,
  radiusKm,
  zoom,
  activeSignal,
  onZoomChange,
  onSelectCluster,
  lod = 'detail',
  reduceMotion = false,
}: KeralaSvgFallbackMapProps) {
  const isDark = useIsDarkTheme();
  const [geoData, setGeoData] = useState<GeoFeatureCollection | null>(null);
  const [hoveredHubId, setHoveredHubId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(zoom);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1;
      const scale = wheelZoomScale(event.deltaY * unit, event.ctrlKey);
      const nextZoom = clampMapZoom(zoomRef.current * scale);
      if (Math.abs(nextZoom - zoomRef.current) < 0.0005) return;
      zoomRef.current = nextZoom;
      onZoomChange(nextZoom);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [onZoomChange]);

  useEffect(() => {
    let active = true;
    void loadRegionGeoJson(region.geojsonPath).then((data) => {
      if (active) setGeoData(data);
    });
    return () => {
      active = false;
    };
  }, [region.geojsonPath]);

  const projection = useMemo(() => {
    const [cx, cz] = SVG_CONTENT_CENTERS[region.id];
    // Match the locked world projection's pixel-per-world-unit ratio so the
    // SVG landmass and beacons share the exact same fixed-origin geometry.
    const scaleRatio = (region.svgScale * zoom) / region.projectionScale;
    const desiredCenterY =
      SVG_HEIGHT / 2 + (SVG_VERTICAL_SHIFT[region.id] ?? 0);
    return geoMercator()
      .center([CENTER_LNG, CENTER_LAT])
      .scale(region.svgScale * zoom)
      .translate([
        SVG_WIDTH / 2 - cx * 2 * scaleRatio,
        desiredCenterY - cz * 2 * scaleRatio,
      ]);
  }, [region.id, region.projectionScale, region.svgScale, zoom]);

  const pathGenerator = useMemo(() => geoPath(projection), [projection]);

  // Islands (Andaman/Nicobar, Lakshadweep) never appear on the SVG fallback.
  const visibleFeatures = useMemo(
    () => sanitizeMainlandGeoData(geoData)?.features ?? [],
    [geoData],
  );

  const svgPolygons = useMemo(
    () => extractProjectedPolygons(geoData, projection, 'svg'),
    [geoData, projection],
  );

  const projectedHubs = useMemo(() => {
    const projected: ProjectedHub[] = [];
    for (const cluster of hubs) {
      const pt = projection([cluster.lng, cluster.lat]);
      if (!pt) continue;
      const [px, py] =
        svgPolygons.length > 0
          ? clampPointToLandmass(pt[0], pt[1], pt[0], pt[1], svgPolygons, 16)
          : [pt[0], pt[1]];
      projected.push({ cluster, px, py });
    }
    return repelProjectedHubs(
      projected,
      MIN_HUB_SEPARATION_PX,
      svgPolygons,
      14,
    );
  }, [hubs, projection, svgPolygons]);

  // Warm Vanilla / Soft Stone in Light, Warm Matte Obsidian in Dark; active
  // pins, selected highlights and hover rings use Burnt Terracotta Orange.
  const accent = isDark ? '#E8632B' : '#D9531E';
  const accentDeep = isDark ? '#C74A17' : '#B84214';
  const neutralDisc = isDark ? '#9C9286' : '#3A3530';
  const neutralHalo = isDark ? '#9C9286' : '#6F685F';
  const neutralInner = isDark ? '#EFE8DD' : '#A79C8E';
  const cardBg = isDark ? '#1C1D21' : '#FBF9F5';
  const cardStroke = isDark ? '#35322E' : '#DDD3C5';
  const titleText = isDark ? '#F5F2EC' : '#18181B';
  const bodyText = isDark ? '#B4ADA4' : '#5E5A54';
  const slabNorth = isDark ? '#1C1D21' : '#FBF7F1';
  const slabSouth = isDark ? '#121316' : '#E7DFD3';
  const slabSide = isDark ? '#0F1013' : '#D6CCBE';
  const slabStroke = isDark ? '#7D7164' : '#8A7C6B';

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

  const activeSignalColor =
    activeSignal === 'all'
      ? null
      : MAP_SIGNALS.find((meta) => meta.key === activeSignal)?.color ?? null;

  const hubBreakdowns = useMemo(() => {
    const map = new Map<string, HubSignalBreakdownItem[]>();
    for (const cluster of hubs) {
      map.set(
        cluster.id,
        getHubBreakdown(cluster.pins.flatMap((pin) => pin.jobs)),
      );
    }
    return map;
  }, [hubs]);

  return (
    <div
      ref={containerRef}
      className="relative flex h-full w-full items-center justify-center overflow-hidden jm-map-viewport"
      style={{
        overscrollBehavior: 'contain',
        touchAction: 'none',
        backgroundColor: isDark ? '#121316' : '#F2ECE3',
      }}
    >
      <svg
        viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
        className="h-full w-full max-h-[88dvh] max-w-[1100px] select-none"
        role="img"
        aria-label={`${region.label} 2.5D job map`}
      >
        <defs>
          <linearGradient
            id="india-alabaster-ice"
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop offset="0%" stopColor={slabNorth} />
            <stop offset="100%" stopColor={slabSouth} />
          </linearGradient>

          <filter id="slab-shadow" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow
              dx="4"
              dy="12"
              stdDeviation="9"
              floodColor="#3b2f25"
              floodOpacity={isDark ? 0.45 : 0.16}
            />
          </filter>

          <filter id="pill-shadow" x="-25%" y="-25%" width="150%" height="170%">
            <feDropShadow
              dx="0"
              dy="3"
              stdDeviation="4"
              floodColor="#2b211a"
              floodOpacity={isDark ? 0.5 : 0.18}
            />
          </filter>
        </defs>

        {/* Extruded 2.5D side wall silhouette */}
        {geoData && (
          <g transform="translate(6, 12)" opacity="0.9">
            {visibleFeatures.map((feat, idx) => (
              <path
                key={`base-${idx}`}
                d={pathGenerator(feat as GeoJSON.Feature) ?? ''}
                fill={slabSide}
              />
            ))}
          </g>
        )}

        {/* Warm vanilla-to-stone gradient landmass slab + crisp state borders */}
        {geoData && (
          <g filter="url(#slab-shadow)">
            {visibleFeatures.map((feat, idx) => (
              <path
                key={`dist-${idx}`}
                d={pathGenerator(feat as GeoJSON.Feature) ?? ''}
                fill="url(#india-alabaster-ice)"
                stroke={slabStroke}
                strokeOpacity={isDark ? 0.85 : 0.8}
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
              fill={isDark ? '#34d399' : '#166534'}
            />
          </g>
        )}

        {/* Beacons: warm stone in All view, exact signal colour when filtered */}
        {projectedHubs.map(({ cluster, px, py }) => {
          const isSel = selectedHubId === cluster.id;
          const isHov = hoveredHubId === cluster.id;
          const isHigh = cluster.priorityTier === 'high';
          const breakdown = hubBreakdowns.get(cluster.id) ?? [];
          const hasClosingSoon = breakdown.some(
            (item) => item.key === 'closing_soon',
          );
          const shouldPulse =
            !reduceMotion && (isSel || isHov || hasClosingSoon);
          const showLabel = lod === 'detail' || isHigh || isSel || isHov;
          const discR = isSel ? 13 : isHigh ? 11.5 : 9;

          const selectedNeutral = isSel && !activeSignalColor;
          const discColor = selectedNeutral
            ? accent
            : activeSignalColor ?? neutralDisc;
          const haloColor =
            !activeSignalColor && (isSel || isHov)
              ? accent
              : activeSignalColor ?? neutralHalo;
          const innerColor = activeSignalColor
            ? '#ffffff'
            : selectedNeutral
              ? '#FCE3D3'
              : neutralInner;

          const pillLabel = `${cluster.label} · ${cluster.totalRoles}`;
          const pillW = Math.max(82, pillLabel.length * 7.2 + 18);
          const roleLabel = `${cluster.totalRoles} ${
            cluster.totalRoles === 1 ? 'role' : 'roles'
          }`;
          const showBreakdown = isHov || isSel;
          const card = showBreakdown
            ? buildBreakdownCardLayout(`${cluster.label} · ${roleLabel}`, breakdown)
            : null;

          return (
            <g
              key={cluster.id}
              transform={`translate(${px}, ${py})`}
              className="cursor-pointer focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:[outline-color:var(--dp-accent)]"
              role="button"
              tabIndex={0}
              aria-label={`${cluster.label}, ${cluster.totalRoles} open roles`}
              onClick={() => onSelectCluster?.(cluster)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onSelectCluster?.(cluster);
                }
              }}
              onMouseEnter={() => setHoveredHubId(cluster.id)}
              onMouseLeave={() =>
                setHoveredHubId((prev) => (prev === cluster.id ? null : prev))
              }
              onFocus={() => setHoveredHubId(cluster.id)}
              onBlur={() =>
                setHoveredHubId((prev) => (prev === cluster.id ? null : prev))
              }
            >
              {/* Soft ground shadow */}
              <ellipse
                cx={0}
                cy={3}
                rx={discR * 1.7}
                ry={discR * 0.62}
                fill={isDark ? 'rgba(0, 0, 0, 0.4)' : 'rgba(59, 47, 37, 0.16)'}
              />

              {/* Halo — only hovered, selected or closing-soon pins animate */}
              <circle
                cx={0}
                cy={0}
                r={discR * 1.45}
                fill="none"
                stroke={haloColor}
                strokeWidth={2}
                opacity={shouldPulse ? 0.45 : 0.24}
              >
                {shouldPulse && (
                  <>
                    <animate
                      attributeName="r"
                      values={`${discR * 1.4};${discR * 2.1};${discR * 1.4}`}
                      dur={isSel || hasClosingSoon ? '2.2s' : '3.4s'}
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      values="0.45;0.08;0.45"
                      dur={isSel || hasClosingSoon ? '2.2s' : '3.4s'}
                      repeatCount="indefinite"
                    />
                  </>
                )}
              </circle>

              {/* Low-profile layered disc */}
              <circle cx={0} cy={0} r={discR} fill={discColor} />
              <circle
                cx={0}
                cy={0}
                r={discR * 0.55}
                fill={innerColor}
                fillOpacity={activeSignalColor ? 0.92 : 1}
              />
              {isSel && activeSignalColor && (
                <circle
                  cx={0}
                  cy={0}
                  r={discR + 2.4}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth={2}
                />
              )}

              {/* Floating count pill or honest hover/selection breakdown card */}
              {card ? (
                <g
                  transform={`translate(${-card.width / 2}, ${
                    -discR - 30 - card.height
                  })`}
                  filter="url(#pill-shadow)"
                >
                  <rect
                    width={card.width}
                    height={card.height}
                    rx={10}
                    fill={cardBg}
                    stroke={cardStroke}
                    strokeWidth={1}
                  />
                  <text
                    x={CARD_PADDING}
                    y={CARD_PADDING + 9}
                    fontSize={10.5}
                    fontWeight={700}
                    fill={titleText}
                  >
                    {cluster.label} · {roleLabel}
                  </text>
                  {card.rows.map((row, rowIdx) => (
                    <g
                      key={`row-${rowIdx}`}
                      transform={`translate(0, ${
                        CARD_PADDING + 18 + rowIdx * CHIP_ROW_HEIGHT
                      })`}
                    >
                      {row.map((chip) => (
                        <g key={chip.key} transform={`translate(${chip.x}, 0)`}>
                          <circle cx={3} cy={-3} r={2.5} fill={chip.dotBg} />
                          <text
                            x={8}
                            y={0}
                            fontSize={9.5}
                            fontWeight={600}
                            fill={bodyText}
                          >
                            {chip.label}
                          </text>
                        </g>
                      ))}
                    </g>
                  ))}
                </g>
              ) : (
                showLabel && (
                  <g transform={`translate(${-pillW / 2}, ${-discR - 42})`}>
                    <rect
                      width={pillW}
                      height={24}
                      rx={12}
                      fill={isSel ? accentDeep : cardBg}
                      stroke={isSel ? accentDeep : cardStroke}
                      strokeWidth={1}
                    />
                    <circle
                      cx={10}
                      cy={12}
                      r={3}
                      fill={
                        isSel
                          ? '#ffffff'
                          : activeSignalColor ?? neutralDisc
                      }
                    />
                    <text
                      x={pillW / 2 + 5}
                      y={15.5}
                      textAnchor="middle"
                      fontSize={11}
                      fontWeight={600}
                      fill={isSel ? '#ffffff' : titleText}
                    >
                      {pillLabel}
                    </text>
                  </g>
                )
              )}
            </g>
          );
        })}
      </svg>

      {/* Lightweight fallback zoom controls */}
      <div className="absolute bottom-3 right-3 z-20 flex gap-1 rounded-full border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] p-1 text-[var(--dp-text)] shadow-sm lg:hidden">
        <button
          type="button"
          onClick={() => onZoomChange(clampMapZoom(zoom + MAP_SVG_ZOOM_STEP))}
          aria-label="Zoom in"
          className="h-7 w-7 rounded-full text-xs font-semibold hover:bg-[var(--dp-inset-bg)] cursor-pointer"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => onZoomChange(clampMapZoom(zoom - MAP_SVG_ZOOM_STEP))}
          aria-label="Zoom out"
          className="h-7 w-7 rounded-full text-xs font-semibold hover:bg-[var(--dp-inset-bg)] cursor-pointer"
        >
          -
        </button>
      </div>
    </div>
  );
}
