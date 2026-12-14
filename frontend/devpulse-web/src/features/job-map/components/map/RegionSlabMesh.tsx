import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import type { GeoProjection } from "d3-geo";
import type { RegionConfig } from "../../constants/regions";
import { projectToShapeCoords } from "../../lib/geo-projection";
import {
  type GeoFeatureCollection,
  loadRegionGeoJson,
} from "../../lib/landmass-bounds";

interface RegionSlabMeshProps {
  region: RegionConfig;
  projection: GeoProjection;
}

function buildRingShape(
  ring: number[][],
  projection: GeoProjection
): THREE.Shape | null {
  if (ring.length < 3) return null;
  const shape = new THREE.Shape();
  ring.forEach(([lng, lat], idx) => {
    const [x, y] = projectToShapeCoords(projection, lng, lat);
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  return shape;
}

export function RegionSlabMesh({ region, projection }: RegionSlabMeshProps) {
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

  const { districtGeometries, outlineGeometry } = useMemo(() => {
    if (!geoData) {
      return {
        districtGeometries: [] as THREE.ExtrudeGeometry[],
        outlineGeometry: null as THREE.BufferGeometry | null,
      };
    }

    const geos: THREE.ExtrudeGeometry[] = [];
    const linePositions: number[] = [];

    for (const feature of geoData.features) {
      const polygons =
        feature.geometry.type === "Polygon"
          ? [feature.geometry.coordinates as number[][][]]
          : (feature.geometry.coordinates as number[][][][]);

      for (const polygon of polygons) {
        const outerRing = polygon[0];
        if (!outerRing || outerRing.length < 3) continue;

        const shape = buildRingShape(outerRing, projection);
        if (!shape) continue;

        for (let h = 1; h < polygon.length; h++) {
          const holeShape = buildRingShape(polygon[h], projection);
          if (holeShape) shape.holes.push(holeShape);
        }

        const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
          depth: region.slabDepth,
          bevelEnabled: true,
          bevelThickness: 0.012,
          bevelSize: 0.008,
          bevelSegments: 1,
          curveSegments: 1,
        });
        geos.push(extrudeGeo);

        const topZ = region.slabDepth + 0.017;
        for (let i = 0; i < outerRing.length - 1; i++) {
          const [x1, y1] = projectToShapeCoords(
            projection,
            outerRing[i][0],
            outerRing[i][1]
          );
          const [x2, y2] = projectToShapeCoords(
            projection,
            outerRing[i + 1][0],
            outerRing[i + 1][1]
          );
          linePositions.push(x1, y1, topZ, x2, y2, topZ);
        }
      }
    }

    const outline = new THREE.BufferGeometry();
    outline.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(linePositions, 3)
    );

    return { districtGeometries: geos, outlineGeometry: outline };
  }, [geoData, projection, region.slabDepth]);

  useEffect(() => {
    return () => {
      districtGeometries.forEach((g) => g.dispose());
      outlineGeometry?.dispose();
    };
  }, [districtGeometries, outlineGeometry]);

  const slabMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        emissive: "#f8fafc",
        emissiveIntensity: 0.12,
        roughness: 0.9,
        metalness: 0.02,
      }),
    []
  );

  const outlineMaterial = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: "#94a3b8",
        transparent: true,
        opacity: 0.78,
      }),
    []
  );

  useEffect(() => {
    return () => {
      slabMaterial.dispose();
      outlineMaterial.dispose();
    };
  }, [slabMaterial, outlineMaterial]);

  if (districtGeometries.length === 0) return null;

  return (
    <group rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      {districtGeometries.map((geo, idx) => (
        <mesh
          key={idx}
          geometry={geo}
          material={slabMaterial}
          castShadow
          receiveShadow
        />
      ))}
      {outlineGeometry && (
        <lineSegments geometry={outlineGeometry} material={outlineMaterial} />
      )}
    </group>
  );
}
