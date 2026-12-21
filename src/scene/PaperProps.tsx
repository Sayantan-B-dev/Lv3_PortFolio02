"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Group, Matrix4, Quaternion, Vector3 } from "three";
import {
  ROAD_LATITUDE,
  surfaceBasis,
  surfacePoint,
} from "@/content/road";
import { facadeTexture } from "./paperTextures";

const INK = "#181818";
const PAPER_DARK = "#d8d4ca";
const CHARCOAL = "#333331";

function seeded(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

/**
 * Places an object on the globe with local Y along the surface normal, so
 * buildings and trees stand square to the ground instead of leaning.
 */
function surfacePose(angle: number, latitude: number) {
  const position = surfacePoint(angle, latitude);
  const { up, forward } = surfaceBasis(angle, latitude);
  const upVector = new Vector3(...up);
  const forwardVector = new Vector3(...forward);
  const leftVector = new Vector3()
    .crossVectors(upVector, forwardVector)
    .normalize();
  const quaternion = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(leftVector, upVector, forwardVector),
  );
  return { position, quaternion };
}

function Tree({
  angle,
  latitude,
  scale,
  variant,
}: {
  angle: number;
  latitude: number;
  scale: number;
  variant: number;
}) {
  const pose = useMemo(() => surfacePose(angle, latitude), [angle, latitude]);
  const pine = variant % 2 === 0;

  return (
    <group
      position={pose.position}
      quaternion={pose.quaternion}
      scale={scale}
    >
      <mesh position={[0, 1.1, 0]}>
        <cylinderGeometry args={[0.16, 0.22, 2.2, 7]} />
        <meshStandardMaterial color="#3a3835" roughness={1} />
      </mesh>
      {pine ? (
        <>
          <mesh position={[0, 2.5, 0]}>
            <coneGeometry args={[1.25, 2.6, 8]} />
            <meshStandardMaterial color="#4a4844" roughness={1} />
          </mesh>
          <mesh position={[0, 3.8, 0]}>
            <coneGeometry args={[0.95, 2.2, 8]} />
            <meshStandardMaterial color="#5b5954" roughness={1} />
          </mesh>
        </>
      ) : (
        <>
          <mesh position={[0, 2.8, 0]}>
            <sphereGeometry args={[1.25, 12, 9]} />
            <meshStandardMaterial color="#6f6d68" roughness={1} />
          </mesh>
          <mesh position={[0.75, 2.5, 0.2]}>
            <sphereGeometry args={[0.78, 10, 8]} />
            <meshStandardMaterial color="#5b5954" roughness={1} />
          </mesh>
          <mesh position={[-0.7, 2.6, -0.15]}>
            <sphereGeometry args={[0.82, 10, 8]} />
            <meshStandardMaterial color="#7c7a74" roughness={1} />
          </mesh>
        </>
      )}
    </group>
  );
}

function CityBuilding({
  angle,
  latitude,
  width,
  depth,
  height,
  variant,
}: {
  angle: number;
  latitude: number;
  width: number;
  depth: number;
  height: number;
  variant: number;
}) {
  const pose = useMemo(() => surfacePose(angle, latitude), [angle, latitude]);
  const facade = useMemo(() => facadeTexture(variant % 3), [variant]);
  const antenna = variant % 2 === 0;

  return (
    <group position={pose.position} quaternion={pose.quaternion}>
      <mesh position={[0, 0.15, 0]}>
        <boxGeometry args={[width + 0.35, 0.3, depth + 0.35]} />
        <meshBasicMaterial color={INK} />
      </mesh>
      <mesh position={[0, height / 2 + 0.2, 0]}>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial map={facade} color="#ffffff" roughness={1} />
      </mesh>
      <mesh position={[0, height + 0.45, 0]}>
        <boxGeometry args={[width * 0.72, 0.5, depth * 0.72]} />
        <meshBasicMaterial color={CHARCOAL} />
      </mesh>
      {antenna ? (
        <mesh position={[width * 0.18, height + 1.8, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 2.4, 6]} />
          <meshBasicMaterial color={INK} />
        </mesh>
      ) : (
        <mesh position={[0, height + 1.1, 0]}>
          <boxGeometry args={[width * 0.34, 0.9, depth * 0.34]} />
          <meshBasicMaterial color={PAPER_DARK} />
        </mesh>
      )}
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

export function PaperProps() {
  const { trees, buildings, birds } = useMemo(() => {
    const random = seeded(503);
    const treeList: {
      angle: number;
      latitude: number;
      scale: number;
      variant: number;
    }[] = [];
    for (let index = 0; index < 34; index += 1) {
      const north = index % 2 === 0;
      const angle = index * 2.399963 + 0.2;
      const latitude = north
        ? ROAD_LATITUDE + 0.44 + random() * 0.46
        : ROAD_LATITUDE - 0.44 - random() * 0.46;
      treeList.push({
        angle,
        latitude,
        scale: 0.85 + random() * 0.7,
        variant: index,
      });
    }

    const buildingList: {
      angle: number;
      latitude: number;
      width: number;
      depth: number;
      height: number;
      variant: number;
    }[] = [];
    for (let index = 0; index < 22; index += 1) {
      const north = index % 2 === 0;
      buildingList.push({
        angle: 0.12 + (index / 22) * 6.0 + random() * 0.08,
        latitude: north
          ? ROAD_LATITUDE + 0.46 + random() * 0.12
          : ROAD_LATITUDE - 0.46 - random() * 0.12,
        width: 2.2 + random() * 1.1,
        depth: 2.2 + random() * 1.1,
        height: 7.5 + random() * 6.5,
        variant: index,
      });
    }

    const birdList = Array.from({ length: 8 }, (_, index) => ({
      offset: index * 0.52,
      radius: 42 + (index % 4) * 3,
      height: 17 + (index % 5) * 3.2,
      speed: 0.14 + (index % 3) * 0.03,
    }));

    return {
      trees: treeList,
      buildings: buildingList,
      birds: birdList,
    };
  }, []);

  return (
    <group>
      {trees.map((tree, index) => (
        <Tree key={`tree-${index}`} {...tree} />
      ))}
      {buildings.map((building, index) => (
        <CityBuilding key={`building-${index}`} {...building} />
      ))}
      {birds.map((bird, index) => (
        <Bird key={`bird-${index}`} {...bird} />
      ))}
    </group>
  );
}
