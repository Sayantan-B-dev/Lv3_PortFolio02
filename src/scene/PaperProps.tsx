"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Group, Matrix4, Quaternion, Vector3 } from "three";
import {
  CAMERA_START_ANGLE,
  GLOBE_RADIUS,
  ROAD_BRANCHES,
  ROAD_LATITUDE,
  ROAD_STOPS,
  ROAD_WIDTH,
  surfaceBasis,
  surfacePoint,
  wrapAngle,
} from "@/content/road";
import { facadeTexture } from "./paperTextures";

const INK = "#181818";
const PAPER = "#f2efe7";
const PAPER_DARK = "#d8d4ca";
const CHARCOAL = "#333331";
const CAR_COLORS = ["#f2efe7", "#d8d4ca", "#8f8d86", "#5b5954", "#333331"];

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

function nearBranch(angle: number, side: 1 | -1, tolerance: number) {
  return ROAD_BRANCHES.some(
    (branch) =>
      branch.side === side &&
      Math.abs(wrapAngle(angle - branch.angle)) <= tolerance,
  );
}

function nearStop(angle: number, tolerance: number) {
  return ROAD_STOPS.some(
    (stop) => Math.abs(wrapAngle(angle - stop.angle)) <= tolerance,
  );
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

function Bush({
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
  const color = variant % 3 === 0 ? "#4a4844" : variant % 3 === 1 ? "#5b5954" : "#6f6d68";

  return (
    <group
      position={pose.position}
      quaternion={pose.quaternion}
      scale={scale}
    >
      <mesh position={[0, 0.42, 0]} scale={[1.15, 0.8, 0.95]}>
        <sphereGeometry args={[0.62, 10, 7]} />
        <meshStandardMaterial color={color} roughness={1} />
      </mesh>
      <mesh position={[0.5, 0.34, 0.18]} scale={[0.8, 0.72, 0.8]}>
        <sphereGeometry args={[0.48, 9, 7]} />
        <meshStandardMaterial color="#5b5954" roughness={1} />
      </mesh>
      <mesh position={[-0.42, 0.3, -0.2]} scale={[0.78, 0.68, 0.78]}>
        <sphereGeometry args={[0.46, 9, 7]} />
        <meshStandardMaterial color="#7c7a74" roughness={1} />
      </mesh>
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
  const tiered = variant % 3 === 0;
  const mainHeight = tiered ? height * 0.76 : height;
  const topHeight = tiered ? height * 0.24 : 0;

  return (
    <group position={pose.position} quaternion={pose.quaternion}>
      <mesh position={[0, 0.15, 0]}>
        <boxGeometry args={[width + 0.35, 0.3, depth + 0.35]} />
        <meshBasicMaterial color={INK} />
      </mesh>
      <mesh position={[0, mainHeight / 2 + 0.2, 0]}>
        <boxGeometry args={[width, mainHeight, depth]} />
        <meshStandardMaterial map={facade} color="#ffffff" roughness={1} />
      </mesh>
      {tiered ? (
        <mesh position={[0, mainHeight + topHeight / 2 + 0.2, 0]}>
          <boxGeometry args={[width * 0.64, topHeight, depth * 0.64]} />
          <meshStandardMaterial map={facade} color="#ffffff" roughness={1} />
        </mesh>
      ) : null}
      <mesh position={[0, height + 0.45, 0]}>
        <boxGeometry
          args={[
            (tiered ? width * 0.46 : width * 0.72),
            0.5,
            (tiered ? depth * 0.46 : depth * 0.72),
          ]}
        />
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

function ParkedCar({
  angle,
  latitude,
  variant,
  scale,
}: {
  angle: number;
  latitude: number;
  variant: number;
  scale: number;
}) {
  const pose = useMemo(() => surfacePose(angle, latitude), [angle, latitude]);
  const color = CAR_COLORS[variant % CAR_COLORS.length];
  const van = variant % 4 === 0;
  const length = van ? 4.8 : 3.9;
  const bodyHeight = van ? 1.0 : 0.62;

  return (
    <group
      position={pose.position}
      quaternion={pose.quaternion}
      scale={scale}
    >
      <mesh position={[0, 0.35 + bodyHeight / 2, 0]}>
        <boxGeometry args={[1.8, bodyHeight, length]} />
        <meshStandardMaterial color={color} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.38 + bodyHeight + (van ? 0.34 : 0.28), van ? -0.35 : -0.12]}>
        <boxGeometry args={[1.58, van ? 0.62 : 0.52, van ? 2.8 : 1.85]} />
        <meshBasicMaterial color={CHARCOAL} />
      </mesh>
      <mesh position={[0, 0.4 + bodyHeight + (van ? 0.66 : 0.55), van ? -0.35 : -0.12]}>
        <boxGeometry args={[1.48, 0.12, van ? 2.6 : 1.7]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.36 + bodyHeight * 0.55, length / 2 - 0.02]}>
        <boxGeometry args={[1.4, 0.18, 0.08]} />
        <meshBasicMaterial color={PAPER} />
      </mesh>
      <mesh position={[0, 0.36 + bodyHeight * 0.55, -length / 2 + 0.02]}>
        <boxGeometry args={[1.4, 0.18, 0.08]} />
        <meshBasicMaterial color={INK} />
      </mesh>
      {[
        [-0.94, 1.25],
        [0.94, 1.25],
        [-0.94, -1.25],
        [0.94, -1.25],
      ].map(([x, z], index) => (
        <mesh
          key={index}
          position={[x, 0.34, z]}
          rotation={[0, 0, Math.PI / 2]}
        >
          <cylinderGeometry args={[0.34, 0.34, 0.22, 10]} />
          <meshBasicMaterial color={INK} />
        </mesh>
      ))}
    </group>
  );
}

function RoadMarkings({
  crosswalks,
  chevrons,
  waypoints,
}: {
  crosswalks: number[];
  chevrons: number[];
  waypoints: number[];
}) {
  return (
    <group>
      {crosswalks.map((angle, index) => {
        const pose = surfacePose(angle, ROAD_LATITUDE);
        return (
          <group
            key={`crosswalk-${index}`}
            position={pose.position}
            quaternion={pose.quaternion}
          >
            {Array.from({ length: 6 }, (_, bar) => (
              <mesh key={bar} position={[0, 0.06, (bar - 2.5) * 0.62]}>
                <boxGeometry args={[ROAD_WIDTH - 1.4, 0.025, 0.32]} />
                <meshBasicMaterial color={PAPER} />
              </mesh>
            ))}
            <mesh position={[0, 0.06, -2.2]}>
              <boxGeometry args={[ROAD_WIDTH - 1.4, 0.025, 0.16]} />
              <meshBasicMaterial color={PAPER} />
            </mesh>
          </group>
        );
      })}

      {chevrons.map((angle, index) => {
        const pose = surfacePose(angle, ROAD_LATITUDE);
        return (
          <group
            key={`chevron-${index}`}
            position={pose.position}
            quaternion={pose.quaternion}
          >
            <mesh position={[-0.24, 0.06, 0]} rotation={[0, 0.55, 0]}>
              <boxGeometry args={[0.16, 0.025, 0.86]} />
              <meshBasicMaterial color={PAPER} />
            </mesh>
            <mesh position={[0.24, 0.06, 0]} rotation={[0, -0.55, 0]}>
              <boxGeometry args={[0.16, 0.025, 0.86]} />
              <meshBasicMaterial color={PAPER} />
            </mesh>
          </group>
        );
      })}

      {waypoints.map((angle, index) => {
        const pose = surfacePose(angle, ROAD_LATITUDE);
        return (
          <group
            key={`waypoint-${index}`}
            position={pose.position}
            quaternion={pose.quaternion}
          >
            <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.95, 1.18, 28]} />
              <meshBasicMaterial color={PAPER} />
            </mesh>
            <mesh position={[0, 0.062, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.22, 16]} />
              <meshBasicMaterial color={PAPER} />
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

export function PaperProps() {
  const { trees, bushes, buildings, cars, birds, crosswalks, chevrons, waypoints } =
    useMemo(() => {
      const random = seeded(503);
      const treeList: {
        angle: number;
        latitude: number;
        scale: number;
        variant: number;
      }[] = [];
      for (let index = 0; index < 44; index += 1) {
        const north = index % 2 === 0;
        const angle = index * 2.399963 + 0.2;
        const side: 1 | -1 = north ? -1 : 1;
        if (nearBranch(angle, side, 0.09)) continue;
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

      const bushList: {
        angle: number;
        latitude: number;
        scale: number;
        variant: number;
      }[] = [];
      for (let index = 0; index < 52; index += 1) {
        const north = index % 2 === 0;
        const angle = index * 2.399963 + 0.9;
        const side: 1 | -1 = north ? -1 : 1;
        if (nearBranch(angle, side, 0.07) || nearStop(angle, 0.075)) continue;
        const latitude = north
          ? ROAD_LATITUDE + 0.27 + random() * 0.16
          : ROAD_LATITUDE - 0.27 - random() * 0.16;
        bushList.push({
          angle,
          latitude,
          scale: 0.75 + random() * 0.55,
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
      for (let index = 0; index < 34; index += 1) {
        const north = index % 2 === 0;
        const side: 1 | -1 = north ? -1 : 1;
        const angle = 0.12 + (index / 34) * 6.0 + random() * 0.08;
        if (nearBranch(angle, side, 0.13)) continue;
        buildingList.push({
          angle,
          latitude: north
            ? ROAD_LATITUDE + 0.46 + random() * 0.12
            : ROAD_LATITUDE - 0.46 - random() * 0.12,
          width: 2.0 + random() * 1.4,
          depth: 2.0 + random() * 1.4,
          height: 6.5 + random() * 8.5,
          variant: index,
        });
      }

      const carList: {
        angle: number;
        latitude: number;
        variant: number;
        scale: number;
      }[] = [];
      for (let index = 0; index < 18; index += 1) {
        const side: 1 | -1 = index % 2 === 0 ? 1 : -1;
        const angle = 0.05 + random() * 6.2;
        if (nearBranch(angle, side, 0.08) || nearStop(angle, 0.065)) continue;
        carList.push({
          angle,
          latitude:
            ROAD_LATITUDE - (side * (ROAD_WIDTH / 2 - 0.95)) / GLOBE_RADIUS,
          variant: index,
          scale: 0.9 + random() * 0.16,
        });
      }

      const birdList = Array.from({ length: 8 }, (_, index) => ({
        offset: index * 0.52,
        radius: 42 + (index % 4) * 3,
        height: 17 + (index % 5) * 3.2,
        speed: 0.14 + (index % 3) * 0.03,
      }));

      const crosswalkList = ROAD_STOPS.map((stop) => stop.angle - 0.035);
      const chevronList = Array.from(
        { length: 14 },
        (_, index) =>
          CAMERA_START_ANGLE + ((index + 0.5) / 14) * Math.PI * 2,
      );
      const waypointList = ROAD_BRANCHES.map((branch) => branch.angle);

      return {
        trees: treeList,
        bushes: bushList,
        buildings: buildingList,
        cars: carList,
        birds: birdList,
        crosswalks: crosswalkList,
        chevrons: chevronList,
        waypoints: waypointList,
      };
    }, []);

  return (
    <group>
      <RoadMarkings
        crosswalks={crosswalks}
        chevrons={chevrons}
        waypoints={waypoints}
      />
      {trees.map((tree, index) => (
        <Tree key={`tree-${index}`} {...tree} />
      ))}
      {bushes.map((bush, index) => (
        <Bush key={`bush-${index}`} {...bush} />
      ))}
      {buildings.map((building, index) => (
        <CityBuilding key={`building-${index}`} {...building} />
      ))}
      {cars.map((car, index) => (
        <ParkedCar key={`car-${index}`} {...car} />
      ))}
      {birds.map((bird, index) => (
        <Bird key={`bird-${index}`} {...bird} />
      ))}
    </group>
  );
}
