import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import type { GeoProjection } from "d3-geo";
import type { RegionConfig } from "../../constants/regions";
import { projectToShapeCoords } from "../../lib/geo-projection";
import {
  type GeoFeatureCollection,
  isDetachedIslandPolygon,
  isExcludedIslandFeature,
  loadRegionGeoJson,
} from "../../lib/landmass-bounds";

interface RegionSlabMeshProps {
  region: RegionConfig;
  projection: GeoProjection;
  isDark?: boolean;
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

export function RegionSlabMesh({
  region,
  projection,
  isDark = false,
}: RegionSlabMeshProps) {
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
      if (isExcludedIslandFeature(feature)) continue;
      const polygons =
        feature.geometry.type === "Polygon"
          ? [feature.geometry.coordinates as number[][][]]
          : (feature.geometry.coordinates as number[][][][]);

      for (const polygon of polygons) {
        if (isDetachedIslandPolygon(polygon)) continue;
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

    // Zero-texture top-surface gradient: colour every cap vertex from its
    // normalised latitude (local +Y is north after the -90deg X rotation).
    let northY = Number.NEGATIVE_INFINITY;
    let southY = Number.POSITIVE_INFINITY;
    for (const geo of geos) {
      geo.computeBoundingBox();
      const box = geo.boundingBox;
      if (!box) continue;
      northY = Math.max(northY, box.max.y);
      southY = Math.min(southY, box.min.y);
    }

    if (geos.length > 0 && Number.isFinite(northY) && Number.isFinite(southY)) {
      const northColor = new THREE.Color(isDark ? "#1C1D21" : "#FBF7F1");
      const southColor = new THREE.Color(isDark ? "#121316" : "#E7DFD3");
      const vertexColor = new THREE.Color();
      const span = Math.max(1e-6, northY - southY);

      for (const geo of geos) {
        const position = geo.getAttribute("position");
        const colors = new Float32Array(position.count * 3);
        for (let i = 0; i < position.count; i += 1) {
          const t = THREE.MathUtils.clamp(
            (northY - position.getY(i)) / span,
            0,
            1
          );
          vertexColor.copy(northColor).lerp(southColor, t);
          colors[i * 3] = vertexColor.r;
          colors[i * 3 + 1] = vertexColor.g;
          colors[i * 3 + 2] = vertexColor.b;
        }
        geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      }
    }

    return { districtGeometries: geos, outlineGeometry: outline };
  }, [geoData, projection, region.slabDepth, isDark]);

  useEffect(() => {
    return () => {
      districtGeometries.forEach((g) => g.dispose());
      outlineGeometry?.dispose();
    };
  }, [districtGeometries, outlineGeometry]);

  const topMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        vertexColors: true,
        emissive: isDark ? "#0b0c10" : "#fbf7f1",
        emissiveIntensity: isDark ? 0.05 : 0.08,
        roughness: 0.92,
        metalness: 0.02,
      }),
    [isDark]
  );

  const sideWallMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: isDark ? "#0f1013" : "#D6CCBE",
        roughness: 0.9,
        metalness: 0.03,
      }),
    [isDark]
  );

  const slabMaterials = useMemo(
    () => [topMaterial, sideWallMaterial],
    [topMaterial, sideWallMaterial]
  );

  const outlineMaterial = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: isDark ? "#7D7164" : "#8A7C6B",
        transparent: true,
        opacity: isDark ? 0.85 : 0.8,
      }),
    [isDark]
  );

  useEffect(() => {
    return () => {
      topMaterial.dispose();
      sideWallMaterial.dispose();
      outlineMaterial.dispose();
    };
  }, [topMaterial, sideWallMaterial, outlineMaterial]);

  if (districtGeometries.length === 0) return null;

  return (
    <group rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      {districtGeometries.map((geo, idx) => (
        <mesh
          key={idx}
          geometry={geo}
          material={slabMaterials}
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
