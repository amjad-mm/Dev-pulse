import {
  Component,
  type ComponentRef,
  type MutableRefObject,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { GeoProjection } from 'd3-geo';
import type { RegionConfig } from '../../constants/regions';
import { repelClusterWorldPositions } from '../../lib/clustering';
import {
  createRegionProjection,
  kmToWorldRadius,
  latLngToWorld,
} from '../../lib/geo-projection';
import {
  clampPointToLandmass,
  extractProjectedPolygons,
  type GeoFeatureCollection,
  loadRegionGeoJson,
} from '../../lib/landmass-bounds';
import type { HubCluster } from '../../types/job';
import { getBeaconHeight, HexBeaconPillar } from './HexBeaconPillar';
import { KeralaSvgFallbackMap } from './KeralaSvgFallbackMap';
import { RadiusRingOverlay } from './RadiusRingOverlay';
import { RegionSlabMesh } from './RegionSlabMesh';

// @react-three/fiber v9 instantiates an internal THREE.Clock inside createStore;
// filter only that library-internal deprecation notice while keeping all other Three.js logs intact.
let threeConsoleInstalled = false;
function ensureThreeDeprecationFilter(): void {
  if (threeConsoleInstalled || typeof window === 'undefined') return;
  threeConsoleInstalled = true;
  const previousHandler = THREE.getConsoleFunction?.();
  THREE.setConsoleFunction?.((type, message, ...params) => {
    if (
      type === 'warn' &&
      typeof message === 'string' &&
      message.includes('Clock: This module has been deprecated')
    ) {
      return;
    }
    if (previousHandler) {
      previousHandler(type, message, ...params);
      return;
    }
    console[type](message, ...params);
  });
}

function isWebGLSupported(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
        canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }),
    );
  } catch {
    return false;
  }
}

class WebGLErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

export interface CameraGoal {
  position: [number, number, number];
  target: [number, number, number];
  resetToRegionDefault?: boolean;
  nonce: number;
}

interface ProjectedOverlayItem {
  id: string;
  worldPos: [number, number, number];
  screenOffset?: [number, number];
}

const _projVec = new THREE.Vector3();

function computeResponsiveCameraPos(
  region: RegionConfig,
  aspect: number,
): [number, number, number] {
  const [px, py, pz] = region.defaultCameraPos;
  const [tx, ty, tz] = region.defaultTarget;
  if (aspect >= 0.9 || aspect <= 0) {
    return [px, py, pz];
  }
  const safeAspect = Math.max(aspect, 0.42);
  const scale =
    region.id === 'all-india'
      ? Math.min(2.55, Math.max(1.0, 1.12 / safeAspect))
      : region.id === 'south-india'
        ? Math.min(2.15, Math.max(1.0, 0.95 / safeAspect))
        : Math.min(1.65, Math.max(1.0, 0.78 / safeAspect));
  return [
    tx + (px - tx) * scale,
    ty + (py - ty) * scale,
    tz + (pz - tz) * scale,
  ];
}

function OverlayProjector({
  items,
  domRefs,
}: {
  items: ProjectedOverlayItem[];
  domRefs: MutableRefObject<Map<string, HTMLDivElement>>;
}) {
  const { camera, size } = useThree();

  useFrame(() => {
    const halfW = size.width / 2;
    const halfH = size.height / 2;

    const projected: Array<{
      id: string;
      el: HTMLDivElement;
      sx: number;
      sy: number;
      w: number;
      h: number;
      hw: number;
      hh: number;
    }> = [];

    // Read layout dimensions first before mutating transforms to avoid layout thrashing
    for (const item of items) {
      const el = domRefs.current.get(item.id);
      if (!el) continue;
      _projVec.set(item.worldPos[0], item.worldPos[1], item.worldPos[2]);
      _projVec.project(camera);

      if (_projVec.z > 1) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }

      const [ox, oy] = item.screenOffset ?? [0, 0];
      const sx = _projVec.x * halfW + halfW + ox;
      const sy = -_projVec.y * halfH + halfH + oy;
      const w = el.offsetWidth || 96;
      const h = el.offsetHeight || 28;
      projected.push({
        id: item.id,
        el,
        sx,
        sy,
        w,
        h,
        hw: w / 2 + 6,
        hh: h / 2 + 5,
      });
    }

    // Iterative 2D screen-space label repulsion across ALL visible hub pills & radius-rim-label
    const marginX = 8;
    const marginTop = 10;
    const marginBottom = 14;
    const maxW = Math.max(size.width, 120);
    const maxH = Math.max(size.height, 120);

    for (let iter = 0; iter < 8; iter += 1) {
      let moved = false;
      for (let i = 0; i < projected.length; i += 1) {
        const a = projected[i];
        for (let j = i + 1; j < projected.length; j += 1) {
          const b = projected[j];
          const dx = a.sx - b.sx;
          const acy = a.sy - a.h / 2;
          const bcy = b.sy - b.h / 2;
          const dy = acy - bcy;

          const minW = a.hw + b.hw;
          const minH = a.hh + b.hh;
          const overlapX = minW - Math.abs(dx);
          const overlapY = minH - Math.abs(dy);

          if (overlapX > 0 && overlapY > 0) {
            moved = true;
            if (overlapY <= overlapX * 0.9) {
              const dirY = dy === 0 ? (i % 2 === 0 ? -1 : 1) : Math.sign(dy);
              const shiftY = overlapY * 0.55 * dirY;
              a.sy += shiftY;
              b.sy -= shiftY;
            } else {
              const dirX = dx === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dx);
              const shiftX = overlapX * 0.52 * dirX;
              a.sx += shiftX;
              b.sx -= shiftX;
            }
          }
        }
      }

      for (const entry of projected) {
        const minSx = entry.hw + marginX;
        const maxSx = Math.max(minSx, maxW - entry.hw - marginX);
        const minSy = entry.h + marginTop;
        const maxSy = Math.max(minSy, maxH - marginBottom);
        entry.sx = Math.min(maxSx, Math.max(minSx, entry.sx));
        entry.sy = Math.min(maxSy, Math.max(minSy, entry.sy));
      }

      if (!moved) break;
    }

    for (const entry of projected) {
      entry.el.style.opacity = '1';
      entry.el.style.pointerEvents = '';
      entry.el.style.transform = `translate3d(${entry.sx.toFixed(1)}px, ${entry.sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  });

  return null;
}

interface SceneContentProps {
  region: RegionConfig;
  projection: GeoProjection;
  hubs: HubCluster[];
  hubWorldPositions: Map<string, [number, number]>;
  overlayItems: ProjectedOverlayItem[];
  domRefs: MutableRefObject<Map<string, HTMLDivElement>>;
  selectedHubId: string | null;
  hoveredHubId: string | null;
  activeCenter: { lat: number; lng: number; label: string } | null;
  radiusEnabled: boolean;
  radiusKm: number;
  cameraGoal: CameraGoal | null;
  zoomStepRequest: { delta: number; nonce: number } | null;
  onSelectCluster: (cluster: HubCluster) => void;
  onHoverHubChange: (hubId: string | null) => void;
  onCameraDistanceChange: (distance: number) => void;
}

function SceneContent({
  region,
  projection,
  hubs,
  hubWorldPositions,
  overlayItems,
  domRefs,
  selectedHubId,
  hoveredHubId,
  activeCenter,
  radiusEnabled,
  radiusKm,
  cameraGoal,
  zoomStepRequest,
  onSelectCluster,
  onHoverHubChange,
  onCameraDistanceChange,
}: SceneContentProps) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const { camera, size } = useThree();
  const isAnimatingRef = useRef(false);
  const goalPosRef = useRef(new THREE.Vector3(...region.defaultCameraPos));
  const goalTargetRef = useRef(new THREE.Vector3(...region.defaultTarget));
  const lastReportedDistRef = useRef(Math.hypot(...region.defaultCameraPos));
  const prevRegionIdRef = useRef(region.id);
  const initialFramedRef = useRef(false);

  useEffect(() => {
    if (initialFramedRef.current || cameraGoal) return;
    initialFramedRef.current = true;
    const aspect = size.width / Math.max(size.height, 1);
    const pos = computeResponsiveCameraPos(region, aspect);
    camera.position.set(...pos);
    goalPosRef.current.set(...pos);
    goalTargetRef.current.set(...region.defaultTarget);
    if (controlsRef.current) {
      controlsRef.current.target.set(...region.defaultTarget);
      controlsRef.current.update();
    }
    const d = camera.position.distanceTo(goalTargetRef.current);
    lastReportedDistRef.current = d;
    onCameraDistanceChange(d);
  }, [region, size.width, size.height, camera, cameraGoal, onCameraDistanceChange]);

  useEffect(() => {
    if (prevRegionIdRef.current === region.id) return;
    prevRegionIdRef.current = region.id;
    const aspect = size.width / Math.max(size.height, 1);
    const pos = computeResponsiveCameraPos(region, aspect);
    goalPosRef.current.set(...pos);
    goalTargetRef.current.set(...region.defaultTarget);
    isAnimatingRef.current = true;
  }, [region, size.width, size.height]);

  useEffect(() => {
    if (!cameraGoal) return;
    if (cameraGoal.resetToRegionDefault) {
      const aspect = size.width / Math.max(size.height, 1);
      const pos = computeResponsiveCameraPos(region, aspect);
      goalPosRef.current.set(...pos);
      goalTargetRef.current.set(...region.defaultTarget);
    } else {
      goalPosRef.current.set(...cameraGoal.position);
      goalTargetRef.current.set(...cameraGoal.target);
    }
    isAnimatingRef.current = true;
  }, [cameraGoal, region, size.width, size.height]);

  useEffect(() => {
    if (!zoomStepRequest || !controlsRef.current) return;
    const ctrl = controlsRef.current;
    const dir = new THREE.Vector3()
      .subVectors(camera.position, ctrl.target)
      .normalize();
    const currentDist = camera.position.distanceTo(ctrl.target);
    const nextDist = THREE.MathUtils.clamp(
      currentDist + zoomStepRequest.delta,
      region.minDistance,
      region.maxDistance,
    );
    goalTargetRef.current.copy(ctrl.target);
    goalPosRef.current.copy(ctrl.target).addScaledVector(dir, nextDist);
    isAnimatingRef.current = true;
  }, [zoomStepRequest, camera, region.minDistance, region.maxDistance]);

  useFrame((_, delta) => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;

    if (isAnimatingRef.current) {
      const alpha = 1 - Math.exp(-7 * delta);
      camera.position.lerp(goalPosRef.current, alpha);
      ctrl.target.lerp(goalTargetRef.current, alpha);
      ctrl.update();

      if (
        camera.position.distanceTo(goalPosRef.current) < 0.04 &&
        ctrl.target.distanceTo(goalTargetRef.current) < 0.04
      ) {
        isAnimatingRef.current = false;
      }
    }

    const dist = camera.position.distanceTo(ctrl.target);
    if (Math.abs(dist - lastReportedDistRef.current) > 0.6) {
      lastReportedDistRef.current = dist;
      onCameraDistanceChange(dist);
    }
  });

  return (
    <>
      <color attach="background" args={['#EEF2F6']} />
      <ambientLight intensity={1.15} />
      <hemisphereLight args={['#ffffff', '#cbd5e1', 0.85]} />
      <directionalLight
        position={[7, 14, 6]}
        intensity={0.85}
        castShadow
        shadow-mapSize={[512, 512]}
        shadow-camera-near={1}
        shadow-camera-far={36}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-bias={-0.0005}
      />

      {/* Crisp architectural shadow floor */}
      <mesh
        position={[0, -0.005, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[48, 48]} />
        <shadowMaterial transparent opacity={0.16} />
      </mesh>

      <RegionSlabMesh region={region} projection={projection} />

      {radiusEnabled && activeCenter && (
        <RadiusRingOverlay
          projection={projection}
          centerLat={activeCenter.lat}
          centerLng={activeCenter.lng}
          radiusKm={radiusKm}
          slabTopY={region.slabDepth}
        />
      )}

      {hubs.map((cluster) => {
        const clamped = hubWorldPositions.get(cluster.id);
        return (
          <HexBeaconPillar
            key={cluster.id}
            cluster={cluster}
            projection={projection}
            worldX={clamped?.[0]}
            worldZ={clamped?.[1]}
            slabTopY={region.slabDepth}
            isSelected={selectedHubId === cluster.id}
            isHovered={hoveredHubId === cluster.id}
            onSelect={onSelectCluster}
            onHoverChange={onHoverHubChange}
          />
        );
      })}

      <OverlayProjector items={overlayItems} domRefs={domRefs} />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.07}
        minPolarAngle={(25 * Math.PI) / 180}
        maxPolarAngle={(60 * Math.PI) / 180}
        minAzimuthAngle={-Math.PI / 4}
        maxAzimuthAngle={Math.PI / 4}
        minDistance={region.minDistance}
        maxDistance={region.maxDistance}
        onStart={() => {
          isAnimatingRef.current = false;
        }}
      />
    </>
  );
}

interface JobMapCanvasProps {
  region: RegionConfig;
  hubs: HubCluster[];
  selectedHubId: string | null;
  activeCenter: { lat: number; lng: number; label: string } | null;
  radiusEnabled: boolean;
  radiusKm: number;
  cameraGoal: CameraGoal | null;
  zoomStepRequest: { delta: number; nonce: number } | null;
  svgZoom: number;
  onSvgZoomChange: (zoom: number) => void;
  onSelectCluster: (cluster: HubCluster) => void;
  onCameraDistanceChange: (distance: number) => void;
}

export function JobMapCanvas({
  region,
  hubs,
  selectedHubId,
  activeCenter,
  radiusEnabled,
  radiusKm,
  cameraGoal,
  zoomStepRequest,
  svgZoom,
  onSvgZoomChange,
  onSelectCluster,
  onCameraDistanceChange,
}: JobMapCanvasProps) {
  ensureThreeDeprecationFilter();

  const projection = useMemo(() => createRegionProjection(region), [region]);
  const [geoData, setGeoData] = useState<GeoFeatureCollection | null>(null);
  const [hoveredHubId, setHoveredHubId] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [webglReady] = useState(() => isWebGLSupported());
  const domRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  useEffect(() => {
    let active = true;
    void loadRegionGeoJson(region.geojsonPath).then((data) => {
      if (active) setGeoData(data);
    });
    return () => {
      active = false;
    };
  }, [region.geojsonPath]);

  const landmassPolygons = useMemo(
    () => extractProjectedPolygons(geoData, projection, 'world'),
    [geoData, projection],
  );

  const registerDomRef = useCallback(
    (id: string) => (el: HTMLDivElement | null) => {
      if (el) domRefs.current.set(id, el);
      else domRefs.current.delete(id);
    },
    [],
  );

  const hubWorldPositions = useMemo(() => {
    const rawItems = hubs.map((c) => {
      const [wx, , wz] = latLngToWorld(projection, c.lat, c.lng);
      const [cx, cz] =
        landmassPolygons.length > 0
          ? clampPointToLandmass(wx, wz, wx, wz, landmassPolygons, 0.1)
          : [wx, wz];
      return { id: c.id, x: cx, z: cz };
    });
    const minSep =
      region.id === 'all-india'
        ? 0.82
        : region.id === 'south-india'
          ? 0.62
          : 0.5;
    return repelClusterWorldPositions(rawItems, minSep, landmassPolygons, 0.1);
  }, [hubs, projection, landmassPolygons, region.id]);

  // Project crisp floating white pill labels right above the top of each hex beacon pillar
  const overlayItems = useMemo<ProjectedOverlayItem[]>(() => {
    const items: ProjectedOverlayItem[] = [];
    const baseTop = region.slabDepth + 0.012;

    for (const hub of hubs) {
      const clamped = hubWorldPositions.get(hub.id);
      const [bx, by, bz] = clamped
        ? [clamped[0], baseTop, clamped[1]]
        : latLngToWorld(projection, hub.lat, hub.lng, baseTop);
      const pillarHeight = getBeaconHeight(hub.totalRoles);
      const isBengaluru = hub.id === 'cluster-bengaluru';
      const isKerala = hub.id === 'cluster-kerala-all';
      items.push({
        id: `hub-pill-${hub.id}`,
        worldPos: [
          bx + (isBengaluru ? 0.14 : isKerala ? -0.16 : 0),
          by + pillarHeight + (isBengaluru ? 0.16 : isKerala ? 0.08 : 0.11),
          bz + (isBengaluru ? -0.1 : isKerala ? 0.12 : 0),
        ],
        screenOffset: isBengaluru
          ? [18, -10]
          : isKerala
            ? [-20, 10]
            : undefined,
      });
    }

    if (radiusEnabled && activeCenter) {
      const [rx, ry, rz] = latLngToWorld(
        projection,
        activeCenter.lat,
        activeCenter.lng,
        region.slabDepth + 0.03,
      );
      const worldR = Math.max(
        0.2,
        kmToWorldRadius(
          projection,
          activeCenter.lat,
          activeCenter.lng,
          radiusKm,
        ),
      );
      items.push({
        id: 'radius-rim-label',
        worldPos: [rx + worldR * 0.72, ry + 0.04, rz + worldR * 0.58],
      });
    }

    return items;
  }, [
    hubs,
    hubWorldPositions,
    projection,
    region.slabDepth,
    radiusEnabled,
    activeCenter,
    radiusKm,
  ]);

  const fallbackMap = (
    <KeralaSvgFallbackMap
      region={region}
      hubs={hubs}
      selectedHubId={selectedHubId}
      activeCenter={activeCenter}
      radiusEnabled={radiusEnabled}
      radiusKm={radiusKm}
      zoom={svgZoom}
      onZoomChange={onSvgZoomChange}
      onSelectCluster={onSelectCluster}
    />
  );

  if (!webglReady || contextLost) {
    return fallbackMap;
  }

  return (
    <WebGLErrorBoundary fallback={fallbackMap}>
      <div className="relative h-full w-full overflow-hidden bg-[#EEF2F6]">
        <Canvas
          shadows="percentage"
          dpr={[1, 1.5]}
          camera={{
            position: region.defaultCameraPos,
            fov: 36,
            near: 0.1,
            far: 100,
          }}
          gl={{
            antialias: true,
            powerPreference: 'default',
            toneMapping: THREE.NoToneMapping,
          }}
          onCreated={({ gl }) => {
            gl.shadowMap.type = THREE.PCFShadowMap;
            const canvas = gl.domElement;
            canvas.addEventListener('webglcontextlost', (e) => {
              e.preventDefault();
              setContextLost(true);
            });
            canvas.addEventListener('webglcontextrestored', () => {
              setContextLost(false);
            });
          }}
        >
          <SceneContent
            region={region}
            projection={projection}
            hubs={hubs}
            hubWorldPositions={hubWorldPositions}
            overlayItems={overlayItems}
            domRefs={domRefs}
            selectedHubId={selectedHubId}
            hoveredHubId={hoveredHubId}
            activeCenter={activeCenter}
            radiusEnabled={radiusEnabled}
            radiusKm={radiusKm}
            cameraGoal={cameraGoal}
            zoomStepRequest={zoomStepRequest}
            onSelectCluster={onSelectCluster}
            onHoverHubChange={setHoveredHubId}
            onCameraDistanceChange={onCameraDistanceChange}
          />
        </Canvas>

        {/* Crisp floating white pill labels above 3D Hex Beacon Pillars */}
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {hubs.map((hub) => {
            const isSel = selectedHubId === hub.id;
            const isHov = hoveredHubId === hub.id;
            return (
              <div
                key={hub.id}
                ref={registerDomRef(`hub-pill-${hub.id}`)}
                className={`pointer-events-auto absolute top-0 left-0 ${
                  isSel ? 'z-30' : isHov ? 'z-25' : 'z-10'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectCluster(hub)}
                  onMouseEnter={() => setHoveredHubId(hub.id)}
                  onMouseLeave={() =>
                    setHoveredHubId((prev) => (prev === hub.id ? null : prev))
                  }
                  aria-label={`${hub.label}, ${hub.totalRoles} open roles`}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-all cursor-pointer select-none focus-visible:outline-none ${
                    isSel
                      ? 'border-[#111827] bg-[#111827] text-white shadow-md scale-105'
                      : isHov
                        ? 'border-slate-400 bg-white text-slate-900 shadow-md scale-105'
                        : 'border-slate-200 bg-white/95 text-slate-900 shadow-sm hover:border-slate-400'
                  }`}
                >
                  <span>
                    {isSel && (
                      <span
                        className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[#10B981] align-middle"
                        aria-hidden="true"
                      />
                    )}
                    {hub.label}
                  </span>
                  <span
                    className={isSel ? 'text-slate-300' : 'text-slate-400'}
                    aria-hidden="true"
                  >
                    ·
                  </span>
                  <span className="tabular-nums">{hub.totalRoles}</span>
                </button>
              </div>
            );
          })}

          {radiusEnabled && activeCenter && (
            <div
              ref={registerDomRef('radius-rim-label')}
              className="pointer-events-none absolute top-0 left-0 whitespace-nowrap rounded-full border border-[#BBF7D0] bg-white/95 px-2.5 py-0.5 text-xs font-medium text-[#166534] shadow-xs"
            >
              {radiusKm} km radius
            </div>
          )}
        </div>
      </div>
    </WebGLErrorBoundary>
  );
}
