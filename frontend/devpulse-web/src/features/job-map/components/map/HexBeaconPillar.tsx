import type { GeoProjection } from 'd3-geo';
import { latLngToWorld } from '../../lib/geo-projection';
import type { HubCluster } from '../../types/job';

interface HexBeaconPillarProps {
  cluster: HubCluster;
  projection: GeoProjection;
  worldX?: number;
  worldZ?: number;
  slabTopY: number;
  isSelected: boolean;
  isHovered: boolean;
  onSelect: (cluster: HubCluster) => void;
  onHoverChange: (clusterId: string | null) => void;
}

export function getBeaconHeight(totalRoles: number): number {
  return Math.min(0.78, Math.max(0.24, 0.2 + Math.sqrt(totalRoles) * 0.095));
}

/**
 * Minimalist 3D matte dark-charcoal hexagonal beacon pillar scaled by open job volume.
 */
export function HexBeaconPillar({
  cluster,
  projection,
  worldX,
  worldZ,
  slabTopY,
  isSelected,
  isHovered,
  onSelect,
  onHoverChange,
}: HexBeaconPillarProps) {
  const [projX, projY, projZ] = latLngToWorld(
    projection,
    cluster.lat,
    cluster.lng,
    slabTopY + 0.012,
  );
  const x = worldX ?? projX;
  const y = projY;
  const z = worldZ ?? projZ;

  const height = getBeaconHeight(cluster.totalRoles);
  const radius = isSelected ? 0.092 : isHovered ? 0.086 : 0.078;

  const bodyColor = isSelected
    ? '#0F172A'
    : isHovered
      ? '#1E293B'
      : '#272D38';
  const topCapColor = isSelected
    ? '#10B981'
    : cluster.hasRecommendedMatch
      ? '#334155'
      : '#3B4252';

  return (
    <group position={[x, y, z]}>
      {/* Soft ambient ground pad */}
      <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[radius * 1.6, 6]} />
        <meshBasicMaterial
          color={isSelected ? '#10B981' : '#64748B'}
          transparent
          opacity={isSelected ? 0.26 : 0.12}
          depthWrite={false}
        />
      </mesh>

      {isSelected && (
        <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[radius * 1.42, radius * 1.98, 24]} />
          <meshBasicMaterial color="#10B981" transparent opacity={0.7} />
        </mesh>
      )}

      {/* Matte dark-charcoal 6-sided hexagonal beacon pillar */}
      <mesh
        position={[0, height / 2, 0]}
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
        <cylinderGeometry args={[radius * 0.94, radius, height, 6]} />
        <meshStandardMaterial
          color={bodyColor}
          roughness={0.72}
          metalness={0.08}
        />
      </mesh>

      {/* Crisp beveled top cap */}
      <mesh position={[0, height + 0.012, 0]} castShadow>
        <cylinderGeometry args={[radius * 0.88, radius * 0.95, 0.024, 6]} />
        <meshStandardMaterial
          color={topCapColor}
          roughness={0.55}
          metalness={0.12}
        />
      </mesh>
    </group>
  );
}
