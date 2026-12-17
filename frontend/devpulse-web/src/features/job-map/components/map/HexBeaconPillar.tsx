import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { GeoProjection } from 'd3-geo';
import * as THREE from 'three';
import type { MapSignalKey } from '../../lib/job-signals';
import { latLngToWorld } from '../../lib/geo-projection';
import type { HubCluster, HubPriorityTier } from '../../types/job';

interface HexBeaconPillarProps {
  cluster: HubCluster;
  projection: GeoProjection;
  worldX?: number;
  worldZ?: number;
  slabTopY: number;
  isSelected: boolean;
  isHovered: boolean;
  /** When false the hub renders as a quiet disc without count prominence. */
  isRevealed?: boolean;
  activeSignal?: MapSignalKey;
  signalColor?: string | null;
  hasClosingSoon?: boolean;
  /** Multiplier for the base disc radius (e.g. 1.15 at All India national scale). */
  radiusScale?: number;
  /** Switches neutral beacons between warm stone (light) and warm obsidian (dark). */
  isDark?: boolean;
  /** Freezes the 3D halo pulse when the user asked for reduced motion. */
  reduceMotion?: boolean;
  onSelect: (cluster: HubCluster) => void;
  onHoverChange: (clusterId: string | null) => void;
}

/** Labels float clearly above the low-profile disc stack so the pin stays visible. */
export function getBeaconLabelLift(): number {
  return 0.26;
}

interface BeaconPalette {
  disc: string;
  cap: string;
  halo: string;
  discOpacity: number;
}

// Warm stone (light) / warm obsidian-stone (dark) is the only default pin
// colour: a mixed hub must never look like a "High Pay" hub just because it
// contains one high-paying role. Active/hover states use Burnt Terracotta.
function getNeutralPalette(
  tier: HubPriorityTier,
  isDark: boolean,
): BeaconPalette {
  if (isDark) {
    return {
      disc: '#9c9286',
      cap: '#e7dfd3',
      halo: '#9c9286',
      discOpacity: tier === 'high' ? 0.18 : 0.14,
    };
  }
  return {
    disc: '#3a3530',
    cap: '#a79c8e',
    halo: '#6f685f',
    discOpacity: tier === 'high' ? 0.16 : 0.12,
  };
}

function getSelectedPalette(isDark: boolean): BeaconPalette {
  return isDark
    ? {
        disc: '#E8632B',
        cap: '#F6B48C',
        halo: '#E8632B',
        discOpacity: 0.3,
      }
    : {
        disc: '#D9531E',
        cap: '#F6B48C',
        halo: '#D9531E',
        discOpacity: 0.26,
      };
}

function getHoverPalette(isDark: boolean): BeaconPalette {
  return isDark
    ? {
        disc: '#d6ccbe',
        cap: '#E8632B',
        halo: '#E8632B',
        discOpacity: 0.26,
      }
    : {
        disc: '#3a3530',
        cap: '#D9531E',
        halo: '#D9531E',
        discOpacity: 0.24,
      };
}

function getSignalPalette(
  signalColor: string | null | undefined,
  isSelected: boolean,
): BeaconPalette | null {
  if (!signalColor) return null;
  return {
    disc: signalColor,
    cap: signalColor,
    halo: signalColor,
    discOpacity: isSelected ? 0.3 : 0.22,
  };
}

/**
 * Sleek priority-tiered beacon: a low-profile layered circular disc with a
 * gentle halo. Pins stay neutral warm stone in the All view so mixed hubs never
 * falsely claim High Pay; a signal view paints every visible pin in that
 * signal's exact colour, and selection/hover use Burnt Terracotta Orange.
 */
export const HexBeaconPillar = memo(function HexBeaconPillar({
  cluster,
  projection,
  worldX,
  worldZ,
  slabTopY,
  isSelected,
  isHovered,
  isRevealed = true,
  activeSignal = 'all',
  signalColor = null,
  hasClosingSoon = false,
  radiusScale = 1,
  isDark = false,
  reduceMotion = false,
  onSelect,
  onHoverChange,
}: HexBeaconPillarProps) {
  const haloRef = useRef<THREE.Mesh>(null);
  const capRef = useRef<THREE.MeshStandardMaterial>(null);
  const invalidate = useThree((state) => state.invalidate);

  const [projX, projY, projZ] = latLngToWorld(
    projection,
    cluster.lat,
    cluster.lng,
    slabTopY + 0.012,
  );
  const x = worldX ?? projX;
  const y = projY;
  const z = worldZ ?? projZ;

  const signalPalette = getSignalPalette(signalColor, isSelected);
  const palette =
    signalPalette ??
    (isSelected
      ? getSelectedPalette(isDark)
      : isHovered
        ? getHoverPalette(isDark)
        : getNeutralPalette(cluster.priorityTier, isDark));
  // Continuous 3D pulsing is reserved for interaction so the demand-mode canvas
  // can idle at ~0% CPU/GPU. Closing-soon pins still advertise via their DOM
  // pill's CSS ping and a stronger static halo ring.
  const shouldPulse = (isSelected || isHovered) && !reduceMotion;
  const tier = cluster.priorityTier;
  const importance = isSelected || isHovered ? 1 : isRevealed ? 0.9 : 0.62;
  const radius =
    (isSelected ? 0.098 : isHovered ? 0.09 : tier === 'high' ? 0.082 : 0.07) *
    (isRevealed ? 1 : 0.86) *
    radiusScale;

  // Deterministic phase per hub so the few pulsing pins breathe out of sync.
  const pulsePhase = useMemo(() => {
    let hash = 0;
    for (let i = 0; i < cluster.id.length; i += 1) {
      hash = (hash * 31 + cluster.id.charCodeAt(i)) % 628;
    }
    return hash / 100;
  }, [cluster.id]);

  // When a pin stops being hovered/selected, it may never receive another
  // animation frame in demand mode — reset its halo here.
  useEffect(() => {
    if (shouldPulse) return;
    const halo = haloRef.current;
    if (halo) {
      halo.scale.setScalar(1);
      (halo.material as THREE.MeshBasicMaterial).opacity = 0.2;
    }
    if (capRef.current) {
      capRef.current.emissiveIntensity = tier === 'high' ? 0.45 : 0.28;
    }
    invalidate();
  }, [shouldPulse, invalidate, tier]);

  useFrame(({ clock }) => {
    if (!shouldPulse) return;
    const halo = haloRef.current;
    if (!halo) return;

    invalidate();

    const speed = tier === 'high' ? 1.5 : 0.95;
    const t = clock.getElapsedTime() * speed + pulsePhase;
    const pulse = 0.5 + 0.5 * Math.sin(t);
    const scale = 1 + pulse * (isSelected ? 0.32 : hasClosingSoon ? 0.2 : 0.16);
    halo.scale.setScalar(scale);
    const material = halo.material as THREE.MeshBasicMaterial;
    material.opacity =
      (isSelected ? 0.55 : hasClosingSoon ? 0.42 : 0.34) *
      (0.55 + 0.45 * pulse);
    if (capRef.current) {
      capRef.current.emissiveIntensity =
        (tier === 'high' || isSelected || hasClosingSoon ? 0.5 : 0.3) +
        pulse * (isSelected ? 0.35 : 0.15);
    }
  });

  return (
    <group position={[x, y, z]}>
      {/* Soft ground pad */}
      <mesh position={[0, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[radius * 2.05, 40]} />
        <meshBasicMaterial
          color={palette.halo}
          transparent
          opacity={palette.discOpacity * importance}
          depthWrite={false}
        />
      </mesh>

      {/* Gentle halo — 3D pulse only while hovered/selected */}
      <mesh
        ref={haloRef}
        position={[0, 0.006, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[radius * 1.32, radius * 1.72, 44]} />
        <meshBasicMaterial
          color={palette.halo}
          transparent
          opacity={shouldPulse ? 0.34 : hasClosingSoon ? 0.28 : 0.2}
          depthWrite={false}
        />
      </mesh>

      {/* Low-profile base disc */}
      <mesh
        position={[0, 0.02, 0]}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          onSelect(cluster);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
          onHoverChange(cluster.id);
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
          onHoverChange(null);
        }}
      >
        <cylinderGeometry args={[radius, radius * 1.08, 0.028, 40]} />
        <meshStandardMaterial
          color={palette.disc}
          roughness={0.44}
          metalness={0.18}
        />
      </mesh>

      {/* Crisp inner cap */}
      <mesh position={[0, 0.038, 0]} castShadow>
        <cylinderGeometry args={[radius * 0.54, radius * 0.6, 0.018, 40]} />
        <meshStandardMaterial
          ref={capRef}
          color={palette.cap}
          emissive={palette.cap}
          emissiveIntensity={tier === 'high' ? 0.45 : 0.28}
          roughness={0.35}
          metalness={0.2}
        />
      </mesh>

      {/* White selection ring in signal mode keeps the signal colour intact */}
      {isSelected && activeSignal !== 'all' && signalColor && (
        <mesh position={[0, 0.026, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[radius * 1.9, radius * 2.18, 48]} />
          <meshBasicMaterial
            color="#ffffff"
            transparent
            opacity={0.9}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
});
