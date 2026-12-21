"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Group, Matrix4, Mesh, Quaternion, Vector3 } from "three";
import {
  CAMERA_START_ANGLE,
  LOOP_LENGTH,
  RING_RADIUS,
  ROAD_LATITUDE,
  surfaceBasis,
  surfacePoint,
} from "@/content/road";
import { facadeTexture, paperTexture } from "./paperTextures";

const INK = "#181818";
const PAPER = "#f2efe7";
const PAPER_DARK = "#d8d4ca";
const MID = "#a9a69e";
const CHARCOAL = "#333331";

const scratchUp = new Vector3();
const scratchRight = new Vector3();
const scratchForward = new Vector3();
const scratchQuat = new Quaternion();
const scratchMatrix = new Matrix4();
const scratchPosition = new Vector3();

function seeded(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function surfacePose(angle: number, latitude: number) {
  const position = surfacePoint(angle, latitude);
  const { up, forward, right } = surfaceBasis(angle, latitude);
  const upVector = new Vector3(...up);
  const rightVector = new Vector3(...right);
  const forwardVector = new Vector3(...forward);
  const quaternion = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(rightVector, upVector, forwardVector),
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

function VillageHouse({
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
  const paper = useMemo(() => paperTexture(), []);
  const wall = variant % 2 === 0 ? PAPER : PAPER_DARK;

  return (
    <group
      position={pose.position}
      quaternion={pose.quaternion}
      scale={scale}
    >
      <mesh position={[0, 0.95, 0]}>
        <boxGeometry args={[2.6, 1.9, 2.3]} />
        <meshStandardMaterial map={paper} color={wall} roughness={1} />
      </mesh>
      <mesh position={[0, 2.45, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[2.05, 1.5, 4]} />
        <meshStandardMaterial color={CHARCOAL} roughness={1} />
      </mesh>
      <mesh position={[0.65, 3.1, -0.35]}>
        <boxGeometry args={[0.42, 1.15, 0.42]} />
        <meshBasicMaterial color={MID} />
      </mesh>
      <mesh position={[0, 0.55, 1.17]}>
        <boxGeometry args={[0.62, 1.05, 0.08]} />
        <meshBasicMaterial color={INK} />
      </mesh>
      <mesh position={[-0.78, 1.25, 1.17]}>
        <boxGeometry args={[0.5, 0.5, 0.06]} />
        <meshBasicMaterial color={INK} />
      </mesh>
      <mesh position={[0.78, 1.25, 1.17]}>
        <boxGeometry args={[0.5, 0.5, 0.06]} />
        <meshBasicMaterial color={INK} />
      </mesh>
    </group>
  );
}

function Sheep({
  angle,
  latitude,
  rotation,
  scale,
}: {
  angle: number;
  latitude: number;
  rotation: number;
  scale: number;
}) {
  const pose = useMemo(() => surfacePose(angle, latitude), [angle, latitude]);
  const quaternion = useMemo(
    () =>
      pose.quaternion
        .clone()
        .multiply(
          new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), rotation),
        ),
    [pose, rotation],
  );
  return (
    <group
      position={pose.position}
      quaternion={quaternion}
      scale={scale}
    >
      <mesh position={[0, 0.72, 0]} scale={[1.05, 0.75, 0.72]}>
        <sphereGeometry args={[0.7, 12, 9]} />
        <meshStandardMaterial color={PAPER} roughness={1} />
      </mesh>
      <mesh position={[0.78, 0.88, 0]}>
        <sphereGeometry args={[0.3, 10, 8]} />
        <meshBasicMaterial color={CHARCOAL} />
      </mesh>
      <mesh position={[0.95, 0.94, 0]}>
        <sphereGeometry args={[0.12, 8, 6]} />
        <meshBasicMaterial color={INK} />
      </mesh>
      {[
        [0.35, 0.25],
        [-0.35, 0.25],
        [0.35, -0.25],
        [-0.35, -0.25],
      ].map(([x, z], index) => (
        <mesh key={index} position={[x, 0.22, z]}>
          <cylinderGeometry args={[0.07, 0.07, 0.45, 6]} />
          <meshBasicMaterial color={CHARCOAL} />
        </mesh>
      ))}
    </group>
  );
}

function Cow({
  angle,
  latitude,
  rotation,
  scale,
}: {
  angle: number;
  latitude: number;
  rotation: number;
  scale: number;
}) {
  const pose = useMemo(() => surfacePose(angle, latitude), [angle, latitude]);
  const quaternion = useMemo(
    () =>
      pose.quaternion
        .clone()
        .multiply(
          new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), rotation),
        ),
    [pose, rotation],
  );
  return (
    <group
      position={pose.position}
      quaternion={quaternion}
      scale={scale}
    >
      <mesh position={[0, 0.95, 0]}>
        <boxGeometry args={[1.7, 0.9, 0.9]} />
        <meshStandardMaterial color={PAPER_DARK} roughness={1} />
      </mesh>
      <mesh position={[-0.35, 1.05, 0.46]}>
        <boxGeometry args={[0.55, 0.42, 0.04]} />
        <meshBasicMaterial color={INK} />
      </mesh>
      <mesh position={[0.35, 0.82, -0.46]}>
        <boxGeometry args={[0.48, 0.4, 0.04]} />
        <meshBasicMaterial color={INK} />
      </mesh>
      <mesh position={[1.05, 1.12, 0]}>
        <boxGeometry args={[0.62, 0.62, 0.62]} />
        <meshStandardMaterial color={PAPER} roughness={1} />
      </mesh>
      <mesh position={[1.34, 1.12, 0]}>
        <boxGeometry args={[0.16, 0.34, 0.48]} />
        <meshBasicMaterial color={CHARCOAL} />
      </mesh>
      {[
        [0.55, 0.28],
        [-0.55, 0.28],
        [0.55, -0.28],
        [-0.55, -0.28],
      ].map(([x, z], index) => (
        <mesh key={index} position={[x, 0.3, z]}>
          <cylinderGeometry args={[0.1, 0.1, 0.6, 6]} />
          <meshBasicMaterial color={CHARCOAL} />
        </mesh>
      ))}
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

function Npc({
  startTravelled,
  speed,
  lateral,
  coat,
  city,
  paused,
}: {
  startTravelled: number;
  speed: number;
  lateral: number;
  coat: string;
  city: boolean;
  paused: boolean;
}) {
  const groupRef = useRef<Group>(null);
  const legLeft = useRef<Mesh>(null);
  const legRight = useRef<Mesh>(null);
  const armLeft = useRef<Mesh>(null);
  const armRight = useRef<Mesh>(null);
  const travelled = useRef(startTravelled);

  useFrame(({ clock }, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const step = Math.min(delta, 0.05);
    if (!paused) {
      travelled.current = (travelled.current + speed * step) % LOOP_LENGTH;
    }

    const angle = CAMERA_START_ANGLE + travelled.current / RING_RADIUS;
    const base = surfacePoint(angle, ROAD_LATITUDE);
    const { up, forward, right } = surfaceBasis(angle, ROAD_LATITUDE);
    scratchUp.set(...up);
    scratchRight.set(...right);
    scratchForward.set(...forward);
    scratchPosition.set(...base);
    scratchPosition.addScaledVector(scratchUp, 0.02);
    scratchPosition.addScaledVector(scratchRight, lateral);
    group.position.copy(scratchPosition);
    scratchMatrix.makeBasis(scratchRight, scratchUp, scratchForward);
    scratchQuat.setFromRotationMatrix(scratchMatrix);
    group.quaternion.copy(scratchQuat);

    const swing = Math.sin(clock.elapsedTime * speed * 4.2 + startTravelled);
    group.position.addScaledVector(scratchUp, Math.abs(swing) * 0.045);
    if (legLeft.current) legLeft.current.rotation.x = swing * 0.55;
    if (legRight.current) legRight.current.rotation.x = -swing * 0.55;
    if (armLeft.current) armLeft.current.rotation.x = -swing * 0.4;
    if (armRight.current) armRight.current.rotation.x = swing * 0.4;
  });

  return (
    <group ref={groupRef}>
      <mesh ref={legLeft} position={[-0.16, 0.48, 0]}>
        <boxGeometry args={[0.18, 0.9, 0.2]} />
        <meshBasicMaterial color={CHARCOAL} />
      </mesh>
      <mesh ref={legRight} position={[0.16, 0.48, 0]}>
        <boxGeometry args={[0.18, 0.9, 0.2]} />
        <meshBasicMaterial color={CHARCOAL} />
      </mesh>
      <mesh position={[0, 1.15, 0]}>
        <boxGeometry args={[0.56, 0.72, 0.34]} />
        <meshBasicMaterial color={coat} />
      </mesh>
      <mesh position={[0, 1.62, 0]}>
        <sphereGeometry args={[0.24, 10, 8]} />
        <meshBasicMaterial color={PAPER} />
      </mesh>
      <mesh position={[0, 1.7, 0.19]}>
        <sphereGeometry args={[0.06, 6, 5]} />
        <meshBasicMaterial color={INK} />
      </mesh>
      <mesh position={[0, 1.9, 0]}>
        {city ? (
          <cylinderGeometry args={[0.24, 0.24, 0.34, 8]} />
        ) : (
          <coneGeometry args={[0.34, 0.36, 8]} />
        )}
        <meshBasicMaterial color={INK} />
      </mesh>
      <mesh ref={armLeft} position={[-0.38, 1.2, 0]}>
        <boxGeometry args={[0.14, 0.66, 0.16]} />
        <meshBasicMaterial color={coat} />
      </mesh>
      <mesh ref={armRight} position={[0.38, 1.2, 0]}>
        <boxGeometry args={[0.14, 0.66, 0.16]} />
        <meshBasicMaterial color={coat} />
      </mesh>
    </group>
  );
}

export function PaperProps({ paused }: { paused: boolean }) {
  const { trees, buildings, houses, sheep, cows, npcs, birds } = useMemo(() => {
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
        ? ROAD_LATITUDE + 0.44 + random() * 0.5
        : ROAD_LATITUDE - 0.44 - random() * 0.5;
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
    for (let index = 0; index < 13; index += 1) {
      const north = index % 2 === 0;
      buildingList.push({
        angle: 0.18 + (index / 13) * 2.8 + random() * 0.12,
        latitude: north
          ? ROAD_LATITUDE + 0.46 + random() * 0.14
          : ROAD_LATITUDE - 0.46 - random() * 0.14,
        width: 2.2 + random() * 1.1,
        depth: 2.2 + random() * 1.1,
        height: 7.5 + random() * 6.5,
        variant: index,
      });
    }

    const houseList: {
      angle: number;
      latitude: number;
      scale: number;
      variant: number;
    }[] = [];
    for (let index = 0; index < 13; index += 1) {
      const north = index % 2 === 0;
      houseList.push({
        angle: 3.35 + (index / 13) * 2.75 + random() * 0.1,
        latitude: north
          ? ROAD_LATITUDE + 0.46 + random() * 0.16
          : ROAD_LATITUDE - 0.46 - random() * 0.16,
        scale: 0.9 + random() * 0.4,
        variant: index,
      });
    }

    const sheepList: {
      angle: number;
      latitude: number;
      rotation: number;
      scale: number;
    }[] = [];
    for (let index = 0; index < 8; index += 1) {
      const north = index % 2 === 0;
      sheepList.push({
        angle: 3.5 + random() * 2.5,
        latitude: north
          ? ROAD_LATITUDE + 0.48 + random() * 0.18
          : ROAD_LATITUDE - 0.48 - random() * 0.18,
        rotation: random() * Math.PI * 2,
        scale: 0.8 + random() * 0.35,
      });
    }

    const cowList: typeof sheepList = [];
    for (let index = 0; index < 4; index += 1) {
      const north = index % 2 === 0;
      cowList.push({
        angle: 3.5 + random() * 2.4,
        latitude: north
          ? ROAD_LATITUDE + 0.5 + random() * 0.16
          : ROAD_LATITUDE - 0.5 - random() * 0.16,
        rotation: random() * Math.PI * 2,
        scale: 0.85 + random() * 0.25,
      });
    }

    const npcList: {
      startTravelled: number;
      speed: number;
      lateral: number;
      coat: string;
      city: boolean;
    }[] = [];
    for (let index = 0; index < 6; index += 1) {
      const city = index < 3;
      npcList.push({
        startTravelled: (index / 6) * LOOP_LENGTH + random() * 6,
        speed: 1.15 + (index % 3) * 0.22,
        lateral: index % 2 === 0 ? 2.15 : -2.15,
        coat: index % 3 === 0 ? CHARCOAL : index % 3 === 1 ? MID : PAPER_DARK,
        city,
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
      houses: houseList,
      sheep: sheepList,
      cows: cowList,
      npcs: npcList,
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
      {houses.map((house, index) => (
        <VillageHouse key={`house-${index}`} {...house} />
      ))}
      {sheep.map((item, index) => (
        <Sheep key={`sheep-${index}`} {...item} />
      ))}
      {cows.map((item, index) => (
        <Cow key={`cow-${index}`} {...item} />
      ))}
      {npcs.map((npc, index) => (
        <Npc key={`npc-${index}`} {...npc} paused={paused} />
      ))}
      {birds.map((bird, index) => (
        <Bird key={`bird-${index}`} {...bird} />
      ))}
    </group>
  );
}
