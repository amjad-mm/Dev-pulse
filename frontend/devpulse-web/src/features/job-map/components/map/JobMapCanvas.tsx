import {
  Component,
  type ComponentRef,
  type MutableRefObject,
  type ReactNode,
  memo,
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
import {
  getHubBreakdown,
  type HubSignalBreakdownItem,
  MAP_SIGNALS,
  type MapSignalKey,
} from '../../lib/job-signals';
import { wheelZoomScale } from '../../lib/map-zoom';
import { useIsDarkTheme } from '../../hooks/use-is-dark-theme';
import type { HubCluster, MapLod } from '../../types/job';
import { getBeaconLabelLift, HexBeaconPillar } from './HexBeaconPillar';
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
  /** Extra screen-space gap between the pill's bottom edge and its projected anchor. */
  labelGap?: number;
}

/** Keeps hub pills cleanly above their disc beacon at every zoom level. */
const HUB_LABEL_GAP_PX = 12;

interface SceneZoomApi {
  zoomByWheel: (
    deltaY: number,
    ctrlKey: boolean,
    clientX: number,
    clientY: number,
  ) => void;
}

const _projVec = new THREE.Vector3();

function computeResponsiveCameraPos(
  region: RegionConfig,
  aspect: number,
  viewportHeight = 0,
): [number, number, number] {
  const [px, py, pz] = region.defaultCameraPos;
  const [tx, ty, tz] = region.defaultTarget;
  if (aspect <= 0) {
    return [px, py, pz];
  }
  let scale = 1;
  if (aspect < 0.9) {
    const safeAspect = Math.max(aspect, 0.42);
    scale =
      region.id === 'all-india'
        ? Math.min(2.55, Math.max(1.0, 1.12 / safeAspect))
        : region.id === 'south-india'
          ? Math.min(2.15, Math.max(1.0, 0.95 / safeAspect))
          : Math.min(1.65, Math.max(1.0, 0.78 / safeAspect));
  } else if (viewportHeight > 0 && viewportHeight < 480) {
    // Compact inline map panes need extra breathing room so the top signal
    // bar, bottom region switcher and zoom HUD never cover map pins.
    scale =
      region.id === 'all-india'
        ? 1.08
        : region.id === 'south-india'
          ? 1.05
          : 1.05;
  }
  if (scale === 1) {
    return [px, py, pz];
  }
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
      gap: number;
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
        gap: item.labelGap ?? 0,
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
          const acy = a.sy - a.gap - a.h / 2;
          const bcy = b.sy - b.gap - b.h / 2;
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
        const minSy = entry.h + entry.gap + marginTop;
        const maxSy = Math.max(minSy, maxH - marginBottom);
        entry.sx = Math.min(maxSx, Math.max(minSx, entry.sx));
        entry.sy = Math.min(maxSy, Math.max(minSy, entry.sy));
      }

      if (!moved) break;
    }

    for (const entry of projected) {
      entry.el.style.opacity = '1';
      entry.el.style.pointerEvents = '';
      entry.el.style.transform = `translate3d(${entry.sx.toFixed(1)}px, ${entry.sy.toFixed(1)}px, 0) translate(-50%, -100%) translateY(-${entry.gap}px)`;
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
  lod: MapLod;
  activeSignal: MapSignalKey;
  signalColor: string | null;
  closingSoonHubIds: ReadonlySet<string>;
  sceneApiRef: MutableRefObject<SceneZoomApi | null>;
  onSelectCluster: (cluster: HubCluster) => void;
  onHoverHubChange: (hubId: string | null) => void;
  onCameraDistanceChange: (distance: number) => void;
  reduceMotion?: boolean;
  isDark: boolean;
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
  lod,
  activeSignal,
  signalColor,
  closingSoonHubIds,
  sceneApiRef,
  onSelectCluster,
  onHoverHubChange,
  onCameraDistanceChange,
  reduceMotion = false,
  isDark,
}: SceneContentProps) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const { camera, size, gl } = useThree();
  const invalidate = useThree((state) => state.invalidate);
  const isAnimatingRef = useRef(false);
  const goalPosRef = useRef(new THREE.Vector3(...region.defaultCameraPos));
  const goalTargetRef = useRef(new THREE.Vector3(...region.defaultTarget));
  const lastReportedDistRef = useRef(Math.hypot(...region.defaultCameraPos));
  const prevRegionIdRef = useRef(region.id);
  const initialFramedRef = useRef(false);
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const groundPlane = useMemo(
    () => new THREE.Plane(new THREE.Vector3(0, 1, 0), -region.slabDepth),
    [region.slabDepth],
  );
  const focusPointRef = useRef(new THREE.Vector3());

  const applyZoomDelta = useCallback(
    (delta: number, focus?: { clientX: number; clientY: number }) => {
      const ctrl = controlsRef.current;
      if (!ctrl) return;

      const currentDist = camera.position.distanceTo(ctrl.target);
      const nextDist = THREE.MathUtils.clamp(
        currentDist + delta,
        region.minDistance,
        region.maxDistance,
      );
      if (Math.abs(nextDist - currentDist) < 0.0005) return;

      const dir = new THREE.Vector3()
        .subVectors(camera.position, ctrl.target)
        .normalize();
      const target = new THREE.Vector3().copy(ctrl.target);

      // Wheel zoom-in converges gently toward the point under the cursor.
      if (focus && delta < 0) {
        const rect = gl.domElement.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const ndc = new THREE.Vector2(
            ((focus.clientX - rect.left) / rect.width) * 2 - 1,
            -((focus.clientY - rect.top) / rect.height) * 2 + 1,
          );
          raycaster.setFromCamera(ndc, camera);
          if (raycaster.ray.intersectPlane(groundPlane, focusPointRef.current)) {
            focusPointRef.current.x = THREE.MathUtils.clamp(
              focusPointRef.current.x,
              -9,
              9,
            );
            focusPointRef.current.z = THREE.MathUtils.clamp(
              focusPointRef.current.z,
              -9,
              9,
            );
            target.lerp(focusPointRef.current, 0.2);
          }
        }
      }

      goalTargetRef.current.copy(target);
      goalPosRef.current.copy(target).addScaledVector(dir, nextDist);
      isAnimatingRef.current = true;
      invalidate();
    },
    [
      camera,
      gl,
      groundPlane,
      invalidate,
      raycaster,
      region.maxDistance,
      region.minDistance,
    ],
  );

  const zoomByWheel = useCallback(
    (deltaY: number, ctrlKey: boolean, clientX: number, clientY: number) => {
      const ctrl = controlsRef.current;
      if (!ctrl) return;
      const currentDist = camera.position.distanceTo(ctrl.target);
      const scale = wheelZoomScale(deltaY, ctrlKey);
      const nextDist = THREE.MathUtils.clamp(
        currentDist / scale,
        region.minDistance,
        region.maxDistance,
      );
      applyZoomDelta(nextDist - currentDist, { clientX, clientY });
    },
    [
      applyZoomDelta,
      camera,
      region.maxDistance,
      region.minDistance,
    ],
  );

  useEffect(() => {
    sceneApiRef.current = { zoomByWheel };
    return () => {
      if (sceneApiRef.current?.zoomByWheel === zoomByWheel) {
        sceneApiRef.current = null;
      }
    };
  }, [sceneApiRef, zoomByWheel]);

  useEffect(() => {
    if (initialFramedRef.current || cameraGoal) return;
    initialFramedRef.current = true;
    const aspect = size.width / Math.max(size.height, 1);
    const pos = computeResponsiveCameraPos(region, aspect, size.height);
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
    const pos = computeResponsiveCameraPos(region, aspect, size.height);
    goalPosRef.current.set(...pos);
    goalTargetRef.current.set(...region.defaultTarget);
    isAnimatingRef.current = true;
  }, [region, size.width, size.height]);

  useEffect(() => {
    if (!cameraGoal) return;
    if (cameraGoal.resetToRegionDefault) {
      const aspect = size.width / Math.max(size.height, 1);
      const pos = computeResponsiveCameraPos(region, aspect, size.height);
      goalPosRef.current.set(...pos);
      goalTargetRef.current.set(...region.defaultTarget);
    } else {
      goalPosRef.current.set(...cameraGoal.position);
      goalTargetRef.current.set(...cameraGoal.target);
    }
    isAnimatingRef.current = true;
  }, [cameraGoal, region, size.width, size.height]);

  useEffect(() => {
    if (!zoomStepRequest) return;
    applyZoomDelta(zoomStepRequest.delta);
  }, [zoomStepRequest, applyZoomDelta]);

  // Demand mode needs an explicit invalidation when scene data changes.
  useEffect(() => {
    invalidate();
  }, [
    invalidate,
    region,
    hubs,
    selectedHubId,
    hoveredHubId,
    lod,
    cameraGoal,
    zoomStepRequest,
  ]);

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
      } else {
        invalidate();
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
      <color attach="background" args={[isDark ? '#121316' : '#F2ECE3']} />
      <ambientLight intensity={isDark ? 0.9 : 1.15} />
      <hemisphereLight
        args={[
          isDark ? '#cfc6b8' : '#ffffff',
          isDark ? '#0f1013' : '#d6ccbe',
          isDark ? 0.7 : 0.85,
        ]}
      />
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

      <RegionSlabMesh region={region} projection={projection} isDark={isDark} />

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
            isRevealed={lod === 'detail' || cluster.priorityTier === 'high'}
            activeSignal={activeSignal}
            signalColor={signalColor}
            hasClosingSoon={closingSoonHubIds.has(cluster.id)}
            radiusScale={region.id === 'all-india' ? 1.15 : 1}
            isDark={isDark}
            reduceMotion={reduceMotion}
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
        enableZoom={false}        dampingFactor={0.07}
        minPolarAngle={0.25}
        maxPolarAngle={0.72}
        minAzimuthAngle={-0.35}
        maxAzimuthAngle={0.35}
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
  activeSignal: MapSignalKey;
  onSvgZoomChange: (zoom: number) => void;
  onSelectCluster: (cluster: HubCluster) => void;
  onCameraDistanceChange: (distance: number) => void;
  lod: MapLod;
  reduceMotion?: boolean;
}

export const JobMapCanvas = memo(function JobMapCanvas({
  region,
  hubs,
  selectedHubId,
  activeCenter,
  radiusEnabled,
  radiusKm,
  cameraGoal,
  zoomStepRequest,
  svgZoom,
  activeSignal,
  onSvgZoomChange,
  onSelectCluster,
  onCameraDistanceChange,
  lod,
  reduceMotion = false,
}: JobMapCanvasProps) {
  ensureThreeDeprecationFilter();

  const isDark = useIsDarkTheme();
  const projection = useMemo(() => createRegionProjection(region), [region]);
  const [geoData, setGeoData] = useState<GeoFeatureCollection | null>(null);
  const [hoveredHubId, setHoveredHubId] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [webglReady] = useState(() => isWebGLSupported());
  const domRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const viewportRef = useRef<HTMLDivElement>(null);
  const sceneApiRef = useRef<SceneZoomApi | null>(null);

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

  const activeSignalColor = useMemo(() => {
    if (activeSignal === 'all') return null;
    return MAP_SIGNALS.find((meta) => meta.key === activeSignal)?.color ?? null;
  }, [activeSignal]);

  // Real per-hub signal counts computed once per hub change, never per frame.
  const hubBreakdowns = useMemo(() => {
    const map = new Map<string, HubSignalBreakdownItem[]>();
    for (const hub of hubs) {
      map.set(
        hub.id,
        getHubBreakdown(hub.pins.flatMap((pin) => pin.jobs)),
      );
    }
    return map;
  }, [hubs]);

  const closingSoonHubIds = useMemo(() => {
    const ids = new Set<string>();
    for (const [hubId, breakdown] of hubBreakdowns) {
      if (breakdown.some((item) => item.key === 'closing_soon')) {
        ids.add(hubId);
      }
    }
    return ids;
  }, [hubBreakdowns]);

  // Native, non-passive wheel lock: the browser page must never zoom or
  // scroll while the cursor is over the map viewport.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const unit =
        event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1;
      sceneApiRef.current?.zoomByWheel(
        event.deltaY * unit,
        event.ctrlKey,
        event.clientX,
        event.clientY,
      );
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  const hoveredHubBreakdown = hoveredHubId
    ? hubBreakdowns.get(hoveredHubId) ?? []
    : [];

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

  // Zoom-level priority reveal: at overview only high-priority hubs keep a
  // label; zooming in progressively reveals standard/fresher city beacons.
  const isHubLabelVisible = useCallback(
    (hub: HubCluster) =>
      lod === 'detail' ||
      hub.priorityTier === 'high' ||
      selectedHubId === hub.id ||
      hoveredHubId === hub.id,
    [lod, selectedHubId, hoveredHubId],
  );

  // Project crisp floating white pill labels right above each visible beacon
  const overlayItems = useMemo<ProjectedOverlayItem[]>(() => {
    const items: ProjectedOverlayItem[] = [];
    const baseTop = region.slabDepth + 0.012;
    const labelLift = getBeaconLabelLift();

    for (const hub of hubs) {
      if (!isHubLabelVisible(hub)) continue;
      const clamped = hubWorldPositions.get(hub.id);
      const [bx, by, bz] = clamped
        ? [clamped[0], baseTop, clamped[1]]
        : latLngToWorld(projection, hub.lat, hub.lng, baseTop);
      const isBengaluru = hub.id === 'cluster-bengaluru';
      const isKerala = hub.id === 'cluster-kerala-all';
      items.push({
        id: `hub-pill-${hub.id}`,
        worldPos: [
          bx + (isBengaluru ? 0.14 : isKerala ? -0.16 : 0),
          by + labelLift + (isBengaluru ? 0.14 : 0.08),
          bz + (isBengaluru ? -0.1 : isKerala ? 0.12 : 0),
        ],
        screenOffset: isBengaluru
          ? [18, -10]
          : isKerala
            ? [-20, -6]
            : undefined,
        labelGap: HUB_LABEL_GAP_PX,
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
    isHubLabelVisible,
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
      activeSignal={activeSignal}
      onZoomChange={onSvgZoomChange}
      onSelectCluster={onSelectCluster}
      lod={lod}
      reduceMotion={reduceMotion}
    />
  );

  if (!webglReady || contextLost) {
    return fallbackMap;
  }

  return (
    <WebGLErrorBoundary fallback={fallbackMap}>
      <div
        ref={viewportRef}
        className="relative h-full w-full overflow-hidden jm-map-viewport"
        style={{
          overscrollBehavior: 'contain',
          touchAction: 'none',
          backgroundColor: isDark ? '#121316' : '#F2ECE3',
        }}
      >
        <Canvas
          shadows="percentage"
          dpr={[1, 1.5]}
          frameloop="demand"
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
            lod={lod}
            activeSignal={activeSignal}
            signalColor={activeSignalColor}
            closingSoonHubIds={closingSoonHubIds}
            sceneApiRef={sceneApiRef}
            onSelectCluster={onSelectCluster}
            onHoverHubChange={setHoveredHubId}
            onCameraDistanceChange={onCameraDistanceChange}
            reduceMotion={reduceMotion}
            isDark={isDark}
          />
        </Canvas>

        {/* Crisp floating count pills — high-priority hubs stay labelled at overview, standard hubs reveal on zoom */}
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {hubs.map((hub) => {
            if (!isHubLabelVisible(hub)) return null;
            const isSel = selectedHubId === hub.id;
            const isHov = hoveredHubId === hub.id;
            const roleLabel = `${hub.totalRoles} ${
              hub.totalRoles === 1 ? 'role' : 'roles'
            }`;
            return (
              <div
                key={hub.id}
                ref={registerDomRef(`hub-pill-${hub.id}`)}
                className={`pointer-events-auto absolute top-0 left-0 ${
                  isSel ? 'z-30' : isHov ? 'z-25' : 'z-10'
                }`}
                onMouseEnter={() => setHoveredHubId(hub.id)}
                onMouseLeave={() =>
                  setHoveredHubId((prev) => (prev === hub.id ? null : prev))
                }
              >
                <div className="flex flex-col items-center gap-1.5">
                  {isHov && (
                    <div className="pointer-events-none w-max max-w-[240px] rounded-xl border border-[var(--dp-card-stroke)] bg-[var(--dp-card-bg)] px-3 py-2 text-left shadow-lg backdrop-blur-sm">
                      <p className="text-[11px] font-bold leading-tight text-[var(--dp-text)]">
                        {hub.label} · {roleLabel}
                      </p>
                      {hoveredHubBreakdown.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-x-2 gap-y-1">
                          {hoveredHubBreakdown.map((item) => (
                            <span
                              key={item.key}
                              className="inline-flex items-center gap-1 whitespace-nowrap text-[10px] font-semibold text-[var(--dp-text-secondary)]"
                            >
                              <span
                                className="inline-block h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: item.dotBg }}
                                aria-hidden="true"
                              />
                              <span className="tabular-nums">{item.count}</span>
                              <span>{item.label}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectCluster(hub)}
                    aria-label={`${hub.label}, ${hub.totalRoles} open roles${
                      activeSignal === 'all'
                        ? ''
                        : `, ${activeSignalColor ? `${activeSignal} view` : ''}`
                    }`}
                    className={`pointer-events-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-all cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent)] ring-offset-1 ${
                      isSel
                        ? 'border-transparent text-white shadow-md scale-105'
                        : 'border-[var(--dp-inset-border)] bg-[var(--dp-card-bg)] text-[var(--dp-text)] shadow-sm hover:border-[var(--dp-accent)]'
                    }`}
                    style={
                      isSel
                        ? {
                            backgroundColor: isDark ? '#C74A17' : '#B84214',
                            borderColor: isDark ? '#C74A17' : '#B84214',
                          }
                        : undefined
                    }
                  >
                    <span
                      className="relative inline-block h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: isSel
                          ? '#ffffff'
                          : activeSignalColor ?? (isDark ? '#B4ADA4' : '#3A3530'),
                      }}
                      aria-hidden="true"
                    >
                      {!isSel && closingSoonHubIds.has(hub.id) && (
                        <span
                          className="absolute inset-0 rounded-full animate-ping opacity-60"
                          style={{
                            backgroundColor: activeSignalColor ?? '#EF4444',
                          }}
                        />
                      )}
                    </span>
                    <span>{hub.label}</span>
                    <span
                      className={isSel ? 'text-white/80' : 'text-[var(--dp-text-secondary)]'}
                      aria-hidden="true"
                    >
                      ·
                    </span>
                    <span
                      className={`tabular-nums ${
                        isSel ? 'text-white' : 'text-[var(--dp-text-secondary)]'
                      }`}
                    >
                      {hub.totalRoles}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}

          {radiusEnabled && activeCenter && (
            <div
              ref={registerDomRef('radius-rim-label')}
              className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-full border border-success-border bg-[var(--dp-card-bg)] px-2.5 py-0.5 text-xs font-medium text-success-text shadow-xs"
            >
              {radiusKm} km radius
            </div>
          )}
        </div>
      </div>
    </WebGLErrorBoundary>
  );
});
