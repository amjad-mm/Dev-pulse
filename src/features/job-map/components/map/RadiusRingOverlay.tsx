import type { GeoProjection } from 'd3-geo';
import { kmToWorldRadius, latLngToWorld } from '../../lib/geo-projection';

interface RadiusRingOverlayProps {
  projection: GeoProjection;
  centerLat: number;
  centerLng: number;
  radiusKm: number;
  slabTopY: number;
}

export function RadiusRingOverlay({
  projection,
  centerLat,
  centerLng,
  radiusKm,
  slabTopY,
}: RadiusRingOverlayProps) {
  const [x, y, z] = latLngToWorld(
    projection,
    centerLat,
    centerLng,
    slabTopY + 0.02,
  );
  const worldRadius = Math.max(
    0.2,
    kmToWorldRadius(projection, centerLat, centerLng, radiusKm),
  );
  const borderInner = Math.max(0.05, worldRadius - 0.022);

  return (
    <group position={[x, y, z]}>
      {/* Soft mint proximity zone disc */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[worldRadius, 64]} />
        <meshBasicMaterial
          color="#10B981"
          transparent
          opacity={0.11}
          depthWrite={false}
        />
      </mesh>

      {/* Crisp subtle proximity perimeter ring */}
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[borderInner, worldRadius, 64]} />
        <meshBasicMaterial
          color="#10B981"
          transparent
          opacity={0.6}
          depthWrite={false}
        />
      </mesh>

      {/* Center focal anchor */}
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.044, 20]} />
        <meshBasicMaterial color="#10B981" />
      </mesh>
    </group>
  );
}
