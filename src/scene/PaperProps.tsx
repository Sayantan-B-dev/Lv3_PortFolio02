"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { Group, InstancedMesh } from "three";
import { getAssetTier } from "./assets";
import {
  CITY_HEAVY_LAYERS,
  CITY_LOAD_ORDER,
  buildCityLayer,
  disposeCityLayer,
  loadCityLayer,
  type CityLayer,
  type CityPiece,
} from "./cityModels";

const INK = "#181818";
const CHARCOAL = "#333331";

function Bird({
  offset,
  radius,
  height,
  speed,
}: {
  offset: number;
  radius: number;
  height: number;
  speed: number;
}) {
  const ref = useRef<Group>(null);

  useFrame(({ clock }) => {
    const bird = ref.current;
    if (!bird) return;
    const angle = offset + clock.elapsedTime * speed;
    bird.position.set(
      Math.cos(angle) * radius,
      height + Math.sin(angle * 2.3) * 1.6,
      Math.sin(angle) * radius,
    );
    bird.rotation.y = -angle;
    bird.rotation.z = Math.sin(clock.elapsedTime * 4 + offset) * 0.35;
  });

  return (
    <group ref={ref}>
      <mesh position={[-0.42, 0, 0]} rotation={[0, 0, -0.35]}>
        <boxGeometry args={[0.9, 0.06, 0.24]} />
        <meshBasicMaterial color={INK} />
      </mesh>
      <mesh position={[0.42, 0, 0]} rotation={[0, 0, 0.35]}>
        <boxGeometry args={[0.9, 0.06, 0.24]} />
        <meshBasicMaterial color={INK} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.16, 8, 6]} />
        <meshBasicMaterial color={CHARCOAL} />
      </mesh>
    </group>
  );
}

/**
 * The city is built from the downloaded model packs: trees on the verge and in
 * the park belt, houses and blocks along both streets, and the New York
 * landmarks on the far skyline. Files arrive lightest first, so the road never
 * waits behind a 12 MB skyline.
 */
type WindProps = { wind: { value: number } };

function City({ wind }: WindProps) {
  const [pieces, setPieces] = useState<
    Partial<Record<CityLayer, CityPiece[]>>
  >({});

  useEffect(() => {
    let active = true;
    const lowTier = getAssetTier() === "low";

    void (async () => {
      for (const layer of CITY_LOAD_ORDER) {
        if (!active) return;
        if (lowTier && CITY_HEAVY_LAYERS.includes(layer)) continue;

        const loaded = await loadCityLayer(layer);
        if (!active) return;
        if (loaded.length === 0) continue;

        setPieces((previous) => ({ ...previous, [layer]: loaded }));
        // Give the browser a frame between two large merges.
        await new Promise((resolve) => setTimeout(resolve, 60));
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const meshes = useMemo(() => {
    const created: InstancedMesh[] = [];
    for (const layer of CITY_LOAD_ORDER) {
      const loaded = pieces[layer];
      if (!loaded) continue;
      const meshes = buildCityLayer(layer, loaded);
      if (layer !== "city") {
        for (const mesh of meshes) {
          if (Array.isArray(mesh.material)) continue;
          const foliage = mesh.material.clone();
          foliage.onBeforeCompile = (shader) => {
            shader.uniforms.windTime = wind;
            shader.vertexShader = "uniform float windTime;\n" + shader.vertexShader.replace(
              "#include <project_vertex>",
              `
              vec3 root = instanceMatrix[3].xyz;
              vec3 breeze = normalize(vec3(-root.z, 0., root.x));
              float phase = windTime * 1.8 + dot(root, vec3(.31, .13, .24));
              float sway = .034 * sin(phase) + .014 * sin(phase * 1.73);
              float flutter = .009 * sin(windTime * 6. + dot(position, vec3(4., 7., 3.)));
              vec3 localWind = breeze * mat3(instanceMatrix);
              transformed += normalize(localWind) * max(position.y, 0.) * (.04 + sway + flutter);
              #include <project_vertex>
              `,
            );
          };
          mesh.material = foliage;
          mesh.userData.windMaterial = foliage;
        }
      }
      created.push(...meshes);
    }
    return created;
  }, [pieces, wind]);

  useEffect(() => () => {
    for (const mesh of meshes) mesh.userData.windMaterial?.dispose();
    disposeCityLayer(meshes);
  }, [meshes]);

  return (
    <group>
      {meshes.map((mesh, index) => (
        <primitive key={`${mesh.name}-${index}`} object={mesh} />
      ))}
    </group>
  );
}

export function PaperProps({ wind }: WindProps) {
  const birds = useMemo(
    () =>
      Array.from({ length: 10 }, (_, index) => ({
        offset: index * 0.42,
        radius: 42 + (index % 4) * 3,
        height: 17 + (index % 5) * 3.2,
        speed: 0.14 + (index % 3) * 0.03,
      })),
    [],
  );

  return (
    <group>
      <City wind={wind} />
      {birds.map((bird, index) => (
        <Bird key={`bird-${index}`} {...bird} />
      ))}
    </group>
  );
}
