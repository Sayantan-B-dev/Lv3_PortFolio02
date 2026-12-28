"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Color, DoubleSide, Group, InstancedMesh, Matrix4, Vector3 } from "three";
import { GLOBE_RADIUS, ROAD_LATITUDE, ROAD_WIDTH, surfaceBasis } from "@/content/road";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mineralSurface } from "./paperTextures";
import { paintShade } from "./groundShade";
import type { CanvasTexture } from "three";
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
type WindProps = { wind: { value: number }; shade: CanvasTexture };

const bricksPerTree = 16;

function TreeBorders({ meshes }: { meshes: InstancedMesh[] }) {
  const bricks = useRef<InstancedMesh>(null);
  const clay = useMemo(() => mineralSurface("brick"), []);
  const brickGeometry = useMemo(() => new RoundedBoxGeometry(0.208, 0.18, 0.155, 1, 0.018), []);
  useEffect(() => () => {
    clay.dispose();
    brickGeometry.dispose();
  }, [brickGeometry, clay]);
  const trees = useMemo(() => meshes.filter((mesh) => mesh.userData.thinTree), [meshes]);
  const count = trees.reduce((sum, mesh) => sum + mesh.count * bricksPerTree, 0);
  useLayoutEffect(() => {
    const border = bricks.current;
    if (!border) return;
    const matrix = new Matrix4();
    const base = new Matrix4();
    const root = new Vector3();
    const color = new Color();
    let brick = 0;
    for (const tree of trees) {
      for (let i = 0; i < tree.count; i++) {
        tree.getMatrixAt(i, matrix);
        root.setFromMatrixPosition(matrix);
        const angle = Math.atan2(root.x, root.z);
        const side = Math.sign(Math.asin(root.y / root.length()) - ROAD_LATITUDE);
        const latitude = ROAD_LATITUDE + side * (ROAD_WIDTH / 2 + 1.2) / GLOBE_RADIUS;
        const { up, forward } = surfaceBasis(angle, latitude);
        const normal = new Vector3(...up);
        const tangent = new Vector3(...forward);
        const across = new Vector3().crossVectors(normal, tangent);
        // Project the actual trunk centre onto the flat sidewalk strip.
        const pavement = (GLOBE_RADIUS + 0.245) * Math.cos(1.2 / GLOBE_RADIUS);
        root.addScaledVector(normal, pavement + 0.075 - root.dot(normal));
        base.makeBasis(across, normal, tangent).setPosition(root);
        for (let j = 0; j < bricksPerTree; j++) {
          const theta = j * Math.PI * 2 / bricksPerTree;
          matrix.makeRotationY(theta).setPosition(0.62 * Math.sin(theta), 0, 0.62 * Math.cos(theta));
          border.setMatrixAt(brick, matrix.premultiply(base));
          color.set("#a55b41").multiplyScalar(0.73 + Math.random() * 0.48);
          border.setColorAt(brick++, color);
        }
      }
    }
    border.instanceMatrix.needsUpdate = true;
    if (border.instanceColor) border.instanceColor.needsUpdate = true;
    border.computeBoundingSphere();
  }, [trees]);
  if (!count) return null;
  return (
    <instancedMesh ref={bricks} args={[brickGeometry, undefined, count]}>
      <meshStandardMaterial map={clay} bumpMap={clay} bumpScale={0.0025} roughness={0.92} />
    </instancedMesh>
  );
}

function City({ wind, shade }: WindProps) {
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
          const mapleLeaf = foliage.name === "sugar_maple_leaf";
          if (mapleLeaf) {
            foliage.side = DoubleSide;
            foliage.alphaTest = 0.5;
            foliage.customProgramCacheKey = () => "maple-cutout-wind";
          }
          foliage.onBeforeCompile = (shader) => {
            if (mapleLeaf) {
              // The maple atlas stores its background as opaque white.
              shader.fragmentShader = shader.fragmentShader.replace(
                "#include <map_fragment>",
                `
                #include <map_fragment>
                float white = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
                diffuseColor.a *= 1.0 - smoothstep(0.24, 0.58, white);
                `,
              );
            }
            shader.uniforms.windTime = wind;
            shader.vertexShader = "uniform float windTime;\n" + shader.vertexShader.replace(
              "#include <project_vertex>",
              `
              vec3 root = instanceMatrix[3].xyz;
              vec3 breeze = normalize(vec3(-root.z, 0., root.x));
              float phase = windTime * 1.8 + dot(root, vec3(.31, .13, .24));
              float sway = .082 * sin(phase) + .033 * sin(phase * 1.73);
              vec3 metres = position * length(instanceMatrix[1].xyz);
              float flutter = .024 * sin(windTime * 7. + dot(metres, vec3(4., 7., 3.)));
              transformed.y += flutter * max(position.y, 0.) * smoothstep(.6, 2., metres.y);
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

  useEffect(() => paintShade(shade, meshes), [shade, meshes]);

  useEffect(() => () => {
    for (const mesh of meshes) mesh.userData.windMaterial?.dispose();
    disposeCityLayer(meshes);
  }, [meshes]);

  return (
    <group>
      <TreeBorders meshes={meshes} />
      {meshes.map((mesh, index) => (
        <primitive key={`${mesh.name}-${index}`} object={mesh} />
      ))}
    </group>
  );
}

export function PaperProps({ wind, shade }: WindProps) {
  const birds = useMemo(
    () =>
      Array.from({ length: 10 }, (_, index) => ({
        offset: index * 0.42,
        radius: 42 + (index % 4) * 3,
        height: 17 + (index % 5) * 3.2,
        speed: 0.19 + (index % 3) * 0.04,
      })),
    [],
  );

  return (
    <group>
      <City wind={wind} shade={shade} />
      {birds.map((bird, index) => (
        <Bird key={`bird-${index}`} {...bird} />
      ))}
    </group>
  );
}
