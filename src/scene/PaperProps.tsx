"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
} from "three";
import {
  CAMERA_START_ANGLE,
  GLOBE_RADIUS,
  ROAD_LATITUDE,
  ROAD_STOPS,
  ROAD_WIDTH,
  surfaceBasis,
  surfacePoint,
  wrapAngle,
} from "@/content/road";
import { facadeTexture } from "./paperTextures";

const INK = "#181818";
const CHARCOAL = "#333331";

const ROOF_COLORS = [
  "#c0563f",
  "#8e4b3a",
  "#3d5a80",
  "#5b6c5d",
  "#7a5240",
  "#4a4e69",
  "#b5654a",
  "#6d597a",
];
const FOLIAGE_COLORS = [
  "#3f7d4e",
  "#4f9358",
  "#2f6b44",
  "#6aa35b",
  "#3d8b63",
  "#7fb069",
  "#5a9e4b",
];
const BUSH_COLORS = ["#4a8f52", "#5fa55b", "#3f7d4e", "#6db36a"];

function seeded(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function nearStop(angle: number, side: 1 | -1, tolerance: number) {
  return ROAD_STOPS.some(
    (stop) =>
      stop.side === side &&
      Math.abs(wrapAngle(angle - stop.angle)) <= tolerance,
  );
}

/** Surface frame: local Y is up, local Z runs along the road. */
function surfaceQuaternion(angle: number, latitude: number) {
  const { up, forward } = surfaceBasis(angle, latitude);
  const upVector = new Vector3(...up);
  const forwardVector = new Vector3(...forward);
  const leftVector = new Vector3()
    .crossVectors(upVector, forwardVector)
    .normalize();
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(leftVector, upVector, forwardVector),
  );
}

/**
 * Builds one transform on the globe. `lift` moves the centre above the ground
 * along the surface normal, so boxes sit on the ground and roofs sit on walls.
 */
function poseMatrix(
  angle: number,
  side: 1 | -1,
  offset: number,
  width: number,
  height: number,
  depth: number,
  lift: number,
  yaw = 0,
) {
  const latitude = ROAD_LATITUDE - (side * offset) / GLOBE_RADIUS;
  const { up } = surfaceBasis(angle, latitude);
  const [x, y, z] = surfacePoint(angle, latitude);
  const position = new Vector3(x, y, z).addScaledVector(
    new Vector3(...up),
    lift,
  );
  const quaternion = surfaceQuaternion(angle, latitude);
  if (yaw) quaternion.multiply(new Quaternion().setFromAxisAngle(UP, yaw));
  return new Matrix4().compose(
    position,
    quaternion,
    new Vector3(depth, height, width),
  );
}

const UP = new Vector3(0, 1, 0);

function createInstanced(
  geometry: BufferGeometry,
  material: MeshStandardMaterial | MeshBasicMaterial,
  matrices: Matrix4[],
  colors?: Color[],
) {
  const mesh = new InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
  if (colors) colors.forEach((color, index) => mesh.setColorAt(index, color));
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

function RoadMarkings({ chevrons }: { chevrons: number[] }) {
  const white = useMemo(
    () => new MeshBasicMaterial({ color: "#ffffff" }),
    [],
  );
  const yellow = useMemo(
    () => new MeshBasicMaterial({ color: "#ffd75e" }),
    [],
  );

  useEffect(
    () => () => {
      white.dispose();
      yellow.dispose();
    },
    [white, yellow],
  );

  const crosswalks = useMemo(
    () => ROAD_STOPS.map((stop) => stop.angle - 0.035),
    [],
  );

  return (
    <group>
      {crosswalks.map((angle, index) => {
        const latitude = ROAD_LATITUDE;
        const [x, y, z] = surfacePoint(angle, latitude);
        const quaternion = surfaceQuaternion(angle, latitude);
        return (
          <group
            key={`crosswalk-${index}`}
            position={[x, y, z]}
            quaternion={quaternion}
          >
            {Array.from({ length: 6 }, (_, bar) => (
              <mesh key={bar} position={[0, 0.08, (bar - 2.5) * 0.62]} material={white}>
                <boxGeometry args={[ROAD_WIDTH - 1.4, 0.025, 0.32]} />
              </mesh>
            ))}
            <mesh position={[0, 0.08, -2.2]} material={white}>
              <boxGeometry args={[ROAD_WIDTH - 1.4, 0.025, 0.16]} />
            </mesh>
          </group>
        );
      })}

      {chevrons.map((angle, index) => {
        const latitude = ROAD_LATITUDE;
        const [x, y, z] = surfacePoint(angle, latitude);
        const quaternion = surfaceQuaternion(angle, latitude);
        return (
          <group
            key={`chevron-${index}`}
            position={[x, y, z]}
            quaternion={quaternion}
          >
            <mesh position={[-0.24, 0.08, 0]} rotation={[0, 0.55, 0]} material={yellow}>
              <boxGeometry args={[0.16, 0.025, 0.86]} />
            </mesh>
            <mesh position={[0.24, 0.08, 0]} rotation={[0, -0.55, 0]} material={yellow}>
              <boxGeometry args={[0.16, 0.025, 0.86]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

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

function City() {
  const meshes = useMemo(() => {
    const random = seeded(503);

    const buildingMatrices: Matrix4[][] = [[], [], []];
    const houseMatrices: Matrix4[][] = [[], [], []];
    const buildingRoofMatrices: Matrix4[] = [];
    const buildingRoofColors: Color[] = [];
    const houseRoofMatrices: Matrix4[] = [];
    const houseRoofColors: Color[] = [];
    const pineTrunkMatrices: Matrix4[] = [];
    const pineTopMatrices: Matrix4[] = [];
    const roundTrunkMatrices: Matrix4[] = [];
    const roundTopMatrices: Matrix4[] = [];
    const roundTopColors: Color[] = [];
    const bushMatrices: Matrix4[] = [];
    const bushColors: Color[] = [];

    const stopTolerance = 0.19;

    // Verge greenery right beside the road.
    for (const side of [1, -1] as const) {
      const vergeCount = 112;
      for (let index = 0; index < vergeCount; index += 1) {
        const angle =
          CAMERA_START_ANGLE + ((index + random() * 0.6) / vergeCount) * Math.PI * 2;
        if (nearStop(angle, side, 0.16)) continue;
        const offset = ROAD_WIDTH / 2 + 0.85 + random() * 0.35;
        if (index % 3 === 0) {
          const scale = 0.72 + random() * 0.45;
          const matrix = poseMatrix(
            angle,
            side,
            offset,
            1,
            1,
            1,
            0,
            random() * Math.PI * 2,
          ).scale(new Vector3(scale, scale, scale));
          if (random() > 0.45) {
            pineTrunkMatrices.push(matrix.clone());
            pineTopMatrices.push(matrix.clone());
          } else {
            roundTrunkMatrices.push(matrix.clone());
            roundTopMatrices.push(matrix.clone());
            roundTopColors.push(
              new Color(FOLIAGE_COLORS[Math.floor(random() * FOLIAGE_COLORS.length)]),
            );
          }
        } else if (index % 3 === 1) {
          const scale = 0.55 + random() * 0.45;
          bushMatrices.push(
            poseMatrix(angle, side, offset + random() * 0.4, 1, 1, 1, 0.2)
              .scale(new Vector3(scale, scale * 0.85, scale)),
          );
          bushColors.push(
            new Color(BUSH_COLORS[Math.floor(random() * BUSH_COLORS.length)]),
          );
        }
      }

      // First row: colourful houses.
      const houseCount = 56;
      for (let index = 0; index < houseCount; index += 1) {
        const angle =
          CAMERA_START_ANGLE + ((index + random() * 0.45) / houseCount) * Math.PI * 2;
        if (nearStop(angle, side, stopTolerance)) continue;
        const width = 2.6 + random() * 1.2;
        const depth = 2.4 + random() * 1.0;
        const height = 2.6 + random() * 1.6;
        const offset = ROAD_WIDTH / 2 + 1.9 + depth / 2 + random() * 0.4;
        const yaw = (random() - 0.5) * 0.14;
        buildingVariantPush(houseMatrices, Math.floor(random() * 3), angle, side, offset, width, height, depth, height / 2, yaw);
        const roofHeight = 1.1 + random() * 0.7;
        houseRoofMatrices.push(
          poseMatrix(angle, side, offset, width * 1.05, roofHeight, depth * 1.05, height, yaw),
        );
        houseRoofColors.push(
          new Color(ROOF_COLORS[Math.floor(random() * ROOF_COLORS.length)]),
        );
      }

      // Second row: medium city blocks.
      const cityCount = 46;
      for (let index = 0; index < cityCount; index += 1) {
        const angle =
          CAMERA_START_ANGLE + ((index + 0.4 + random() * 0.35) / cityCount) * Math.PI * 2;
        if (nearStop(angle, side, stopTolerance + 0.04)) continue;
        const width = 3.2 + random() * 1.6;
        const depth = 3.0 + random() * 1.4;
        const height = 6.5 + random() * 8;
        const offset = ROAD_WIDTH / 2 + 5.4 + depth / 2 + random() * 0.8;
        const yaw = (random() - 0.5) * 0.1;
        buildingVariantPush(buildingMatrices, Math.floor(random() * 3), angle, side, offset, width, height, depth, height / 2, yaw);
        buildingRoofMatrices.push(
          poseMatrix(angle, side, offset, width * 0.8, 0.45, depth * 0.8, height + 0.22, yaw),
        );
        buildingRoofColors.push(
          new Color(ROOF_COLORS[Math.floor(random() * ROOF_COLORS.length)]),
        );
      }

      // Third row: taller skyline blocks with stepped tops.
      const towerCount = 38;
      for (let index = 0; index < towerCount; index += 1) {
        const angle =
          CAMERA_START_ANGLE + ((index + 0.25 + random() * 0.4) / towerCount) * Math.PI * 2;
        if (nearStop(angle, side, stopTolerance + 0.05)) continue;
        const width = 3.6 + random() * 1.8;
        const depth = 3.6 + random() * 1.6;
        const height = 11 + random() * 12;
        const offset = ROAD_WIDTH / 2 + 9.6 + depth / 2 + random() * 1.2;
        const yaw = (random() - 0.5) * 0.08;
        const variant = Math.floor(random() * 3);
        buildingVariantPush(buildingMatrices, variant, angle, side, offset, width, height, depth, height / 2, yaw);
        buildingRoofMatrices.push(
          poseMatrix(angle, side, offset, width * 0.76, 0.5, depth * 0.76, height + 0.25, yaw),
        );
        buildingRoofColors.push(
          new Color(ROOF_COLORS[Math.floor(random() * ROOF_COLORS.length)]),
        );
        if (index % 3 === 0) {
          const topHeight = height * 0.3;
          buildingVariantPush(
            buildingMatrices,
            variant,
            angle,
            side,
            offset,
            width * 0.62,
            topHeight,
            depth * 0.62,
            height + topHeight / 2,
            yaw,
          );
        }
      }

      // Park belt behind the skyline.
      for (let index = 0; index < 54; index += 1) {
        const angle =
          CAMERA_START_ANGLE + ((index + random() * 0.7) / 54) * Math.PI * 2;
        const offset = ROAD_WIDTH / 2 + 15.5 + random() * 6;
        const scale = 0.8 + random() * 0.65;
        const matrix = poseMatrix(angle, side, offset, 1, 1, 1, 0, random() * Math.PI * 2).scale(
          new Vector3(scale, scale, scale),
        );
        if (random() > 0.4) {
          pineTrunkMatrices.push(matrix.clone());
          pineTopMatrices.push(matrix.clone());
        } else {
          roundTrunkMatrices.push(matrix.clone());
          roundTopMatrices.push(matrix.clone());
          roundTopColors.push(
            new Color(FOLIAGE_COLORS[Math.floor(random() * FOLIAGE_COLORS.length)]),
          );
        }
      }
    }

    const geometries: BufferGeometry[] = [];
    const materials: (MeshStandardMaterial | MeshBasicMaterial)[] = [];
    const created: InstancedMesh[] = [];

    const boxGeometry = new BoxGeometry(1, 1, 1);
    const roofGeometry = new ConeGeometry(0.72, 1, 4);
    roofGeometry.rotateY(Math.PI / 4);
    roofGeometry.translate(0, 0.5, 0);
    const pineTrunkGeometry = new CylinderGeometry(0.16, 0.22, 1.8, 6);
    pineTrunkGeometry.translate(0, 0.9, 0);
    const pineTopGeometry = new ConeGeometry(1.15, 2.7, 7);
    pineTopGeometry.translate(0, 2.75, 0);
    const roundTrunkGeometry = pineTrunkGeometry.clone();
    const roundTopGeometry = new SphereGeometry(1.28, 10, 8);
    roundTopGeometry.translate(0, 2.7, 0);
    const bushGeometry = new SphereGeometry(0.62, 9, 7);
    bushGeometry.translate(0, 0.42, 0);
    geometries.push(
      boxGeometry,
      roofGeometry,
      pineTrunkGeometry,
      pineTopGeometry,
      roundTrunkGeometry,
      roundTopGeometry,
      bushGeometry,
    );

    for (let variant = 0; variant < 6; variant += 1) {
      const material = new MeshStandardMaterial({
        map: facadeTexture(variant),
        roughness: 0.92,
        metalness: 0,
      });
      materials.push(material);
      const lists =
        variant < 3
          ? buildingMatrices[variant]
          : houseMatrices[variant - 3];
      if (lists.length > 0) {
        created.push(createInstanced(boxGeometry, material, lists));
      }
    }

    const roofMaterial = new MeshStandardMaterial({ roughness: 1 });
    materials.push(roofMaterial);
    if (houseRoofMatrices.length > 0) {
      created.push(
        createInstanced(roofGeometry, roofMaterial, houseRoofMatrices, houseRoofColors),
      );
    }
    if (buildingRoofMatrices.length > 0) {
      created.push(
        createInstanced(boxGeometry, roofMaterial, buildingRoofMatrices, buildingRoofColors),
      );
    }

    const trunkMaterial = new MeshStandardMaterial({ color: "#6b4a35", roughness: 1 });
    const foliageMaterial = new MeshStandardMaterial({ roughness: 1 });
    const pineMaterial = new MeshStandardMaterial({ color: "#2f6b44", roughness: 1 });
    const bushMaterial = new MeshStandardMaterial({ roughness: 1 });
    materials.push(trunkMaterial, foliageMaterial, pineMaterial, bushMaterial);

    if (pineTrunkMatrices.length > 0) {
      created.push(createInstanced(pineTrunkGeometry, trunkMaterial, pineTrunkMatrices));
      created.push(createInstanced(pineTopGeometry, pineMaterial, pineTopMatrices));
    }
    if (roundTrunkMatrices.length > 0) {
      created.push(createInstanced(roundTrunkGeometry, trunkMaterial, roundTrunkMatrices));
      created.push(
        createInstanced(roundTopGeometry, foliageMaterial, roundTopMatrices, roundTopColors),
      );
    }
    if (bushMatrices.length > 0) {
      created.push(createInstanced(bushGeometry, bushMaterial, bushMatrices, bushColors));
    }

    return { created, geometries, materials };
  }, []);

  useEffect(
    () => () => {
      for (const mesh of meshes.created) mesh.dispose();
      for (const geometry of meshes.geometries) geometry.dispose();
      for (const material of meshes.materials) material.dispose();
    },
    [meshes],
  );

  return (
    <group>
      {meshes.created.map((mesh, index) => (
        <primitive key={index} object={mesh} />
      ))}
    </group>
  );
}

function buildingVariantPush(
  lists: Matrix4[][],
  variant: number,
  angle: number,
  side: 1 | -1,
  offset: number,
  width: number,
  height: number,
  depth: number,
  lift: number,
  yaw: number,
) {
  lists[variant].push(
    poseMatrix(angle, side, offset, width, height, depth, lift, yaw),
  );
}

export function PaperProps() {
  const { chevrons, birds } = useMemo(() => {
    const chevronList = Array.from(
      { length: 14 },
      (_, index) =>
        CAMERA_START_ANGLE + ((index + 0.5) / 14) * Math.PI * 2,
    );
    const birdList = Array.from({ length: 10 }, (_, index) => ({
      offset: index * 0.42,
      radius: 42 + (index % 4) * 3,
      height: 17 + (index % 5) * 3.2,
      speed: 0.14 + (index % 3) * 0.03,
    }));
    return { chevrons: chevronList, birds: birdList };
  }, []);

  return (
    <group>
      <RoadMarkings chevrons={chevrons} />
      <City />
      {birds.map((bird, index) => (
        <Bird key={`bird-${index}`} {...bird} />
      ))}
    </group>
  );
}
