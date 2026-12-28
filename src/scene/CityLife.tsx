"use client";

import { softDisc } from "./paperTextures";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from "three";
import {
  GLOBE_RADIUS,
  isNearStopZone,
  RING_RADIUS,
  ROAD_LATITUDE,
  STOP_CLEAR_ANGLE,
  surfaceBasis,
  surfacePoint,
} from "@/content/road";

const TURN = Math.PI * 2;
const ROAD_RADIUS = GLOBE_RADIUS + 0.26;
const PAVEMENT_RADIUS = GLOBE_RADIUS + 0.245;
const LANE_OFFSET = 1.45;
const CAR_SPEED = 6.2;
const CAR_WHEEL_RADIUS = 0.33;
const PED_SIDEWALK = 4.15;
const PEDESTRIAN_COUNT = 14;

const CAR_COLORS = [
  "#d94c3d",
  "#e7b23a",
  "#3d7ea6",
  "#e8e5dc",
  "#2f3c4a",
  "#4f8f5b",
  "#b8bcc2",
  "#e07a2e",
];

const CLOTH_COLORS = [
  "#d95f4a",
  "#3f7fa6",
  "#4f9d6a",
  "#e0b04a",
  "#7a5ca8",
  "#2f8f89",
  "#d96b86",
  "#ece7dc",
  "#34495e",
];

const PANTS_COLORS = ["#2b3440", "#3f3a36", "#1f2933", "#4a463f", "#314a5e"];
const SKIN_COLORS = ["#f0c7a4", "#d9a47a", "#a8714f", "#7b4a2f", "#e8b88f"];

type CarState = {
  angle: number;
  direction: 1 | -1;
  speed: number;
  color: string;
};

type PedState = {
  angle: number;
  localSide: 1 | -1;
  direction: 1 | -1;
  speed: number;
  phase: number;
  cloth: string;
  pants: string;
  skin: string;
};

type LampState = {
  angle: number;
  localSide: 1 | -1;
};

function createCars(): CarState[] {
  return Array.from({ length: 8 }, (_, index) => ({
    angle: 0.3 + (index * TURN) / 8,
    direction: index % 2 === 0 ? 1 : -1,
    speed: CAR_SPEED,
    color: CAR_COLORS[index % CAR_COLORS.length],
  }));
}

function createPeds(): PedState[] {
  return Array.from({ length: PEDESTRIAN_COUNT }, (_, index) => ({
    angle: 0.2 + (index * TURN) / PEDESTRIAN_COUNT + (index % 3) * 0.05,
    localSide: index % 2 === 0 ? 1 : -1,
    direction: index % 4 < 2 ? 1 : -1,
    speed: 1.15 + ((index * 3) % 5) * 0.08,
    phase: index * 1.7,
    cloth: CLOTH_COLORS[index % CLOTH_COLORS.length],
    pants: PANTS_COLORS[index % PANTS_COLORS.length],
    skin: SKIN_COLORS[index % SKIN_COLORS.length],
  }));
}

function createLamps(): LampState[] {
  const list: LampState[] = [];

  for (const localSide of [1, -1] as const) {
    const stopSide = (-localSide) as 1 | -1;
    const count = 14;
    for (let index = 0; index < count; index += 1) {
      const angle =
        ((index + (localSide === 1 ? 0.15 : 0.65)) / count) * TURN;
      if (isNearStopZone(angle, stopSide, STOP_CLEAR_ANGLE + 0.02)) continue;
      list.push({ angle, localSide });
    }
  }

  return list;
}

function roadQuaternion(angle: number, latitude: number) {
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

export function CityLife({ paused }: { paused: boolean }) {
  const bodiesRef = useRef<InstancedMesh>(null);
  const cabinsRef = useRef<InstancedMesh>(null);
  const wheelsRef = useRef<InstancedMesh>(null);
  const torsosRef = useRef<InstancedMesh>(null);
  const headsRef = useRef<InstancedMesh>(null);
  const armsRef = useRef<InstancedMesh>(null);
  const legsRef = useRef<InstancedMesh>(null);
  const polesRef = useRef<InstancedMesh>(null);
  const fixturesRef = useRef<InstancedMesh>(null);
  const shadows = useRef<InstancedMesh>(null);
  const reduced = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)"), []);

  const cars = useMemo(createCars, []);
  const peds = useMemo(createPeds, []);
  const lamps = useMemo(createLamps, []);

  const geometries = useMemo(() => {
    const wheel = new CylinderGeometry(
      CAR_WHEEL_RADIUS,
      CAR_WHEEL_RADIUS,
      0.24,
      10,
    );
    wheel.rotateZ(Math.PI / 2);

    const arm = new BoxGeometry(0.11, 0.58, 0.13);
    arm.translate(0, -0.29, 0);
    const leg = new BoxGeometry(0.15, 0.84, 0.17);
    leg.translate(0, -0.42, 0);
    const pole = new CylinderGeometry(0.055, 0.075, 4.2, 8);
    pole.translate(0, 2.1, 0);

    return {
      carBody: new BoxGeometry(1.8, 0.5, 4.1),
      carCabin: new BoxGeometry(1.58, 0.46, 2.05),
      wheel,
      torso: new BoxGeometry(0.38, 0.56, 0.22),
      head: new SphereGeometry(0.14, 10, 8),
      arm,
      leg,
      pole,
      fixture: new BoxGeometry(0.64, 0.12, 0.26),
    };
  }, []);

  const materials = useMemo(
    () => ({
      carBody: new MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.42,
        metalness: 0.18,
      }),
      carCabin: new MeshStandardMaterial({
        color: "#1b2530",
        roughness: 0.22,
        metalness: 0.35,
      }),
      wheel: new MeshStandardMaterial({
        color: "#141518",
        roughness: 0.92,
      }),
      cloth: new MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.88,
      }),
      skin: new MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.78,
      }),
      pants: new MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.9,
      }),
      pole: new MeshStandardMaterial({
        color: "#242b31",
        roughness: 0.55,
        metalness: 0.45,
      }),
      lamp: new MeshStandardMaterial({
        color: "#fff2c9",
        emissive: "#ffc56e",
        emissiveIntensity: 1.4,
        roughness: 0.35,
      }),
    }),
    [],
  );

  const temps = useMemo(
    () => ({
      rootMatrix: new Matrix4(),
      localMatrix: new Matrix4(),
      partMatrix: new Matrix4(),
      spinMatrix: new Matrix4(),
      shadowCar: new Vector3(2.8, 5.2, 1),
      shadowPed: new Vector3(0.95, 0.85, 1),
      position: new Vector3(),
      quaternion: new Quaternion(),
      yaw: new Quaternion(),
      scale: new Vector3(1, 1, 1),
      basis: new Matrix4(),
      up: new Vector3(),
      forward: new Vector3(),
      left: new Vector3(),
      axis: new Vector3(0, 1, 0),
    }),
    [],
  );

  useEffect(() => {
    const tint = new Color();
    const bodies = bodiesRef.current;
    if (bodies) {
      cars.forEach((car, index) => {
        bodies.setColorAt(index, tint.set(car.color));
      });
      if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    }

    const torsos = torsosRef.current;
    const heads = headsRef.current;
    const arms = armsRef.current;
    const legs = legsRef.current;
    peds.forEach((ped, index) => {
      if (torsos) torsos.setColorAt(index, tint.set(ped.cloth));
      if (heads) heads.setColorAt(index, tint.set(ped.skin));
      if (arms) {
        arms.setColorAt(index * 2, tint.set(ped.cloth));
        arms.setColorAt(index * 2 + 1, tint.set(ped.cloth));
      }
      if (legs) {
        legs.setColorAt(index * 2, tint.set(ped.pants));
        legs.setColorAt(index * 2 + 1, tint.set(ped.pants));
      }
    });
    for (const mesh of [torsos, heads, arms, legs]) {
      if (mesh?.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    const dynamic = [
      shadows.current,
      bodiesRef.current,
      cabinsRef.current,
      wheelsRef.current,
      torsosRef.current,
      headsRef.current,
      armsRef.current,
      legsRef.current,
    ];
    for (const mesh of dynamic) {
      mesh?.instanceMatrix.setUsage(DynamicDrawUsage);
    }
  }, [cars, peds]);

  useEffect(() => {
    const poles = polesRef.current;
    const fixtures = fixturesRef.current;
    if (!poles || !fixtures) return;

    const position = new Vector3();
    const scale = new Vector3(1, 1, 1);
    const rootMatrix = new Matrix4();
    const localMatrix = new Matrix4();
    const partMatrix = new Matrix4();

    lamps.forEach((lamp, index) => {
      const rootX = lamp.localSide * 5.25;
      const latitude = ROAD_LATITUDE + rootX / GLOBE_RADIUS;
      const point = surfacePoint(
        lamp.angle,
        latitude,
        PAVEMENT_RADIUS - 0.004,
      );
      position.set(point[0], point[1], point[2]);
      rootMatrix.compose(
        position,
        roadQuaternion(lamp.angle, latitude),
        scale,
      );
      poles.setMatrixAt(index, rootMatrix);

      localMatrix.makeTranslation(-lamp.localSide * 0.34, 4.14, 0);
      partMatrix.multiplyMatrices(rootMatrix, localMatrix);
      fixtures.setMatrixAt(index, partMatrix);
    });

    poles.instanceMatrix.needsUpdate = true;
    fixtures.instanceMatrix.needsUpdate = true;
  }, [lamps]);

  const setRoot = (angle: number, latitude: number, radius: number, yaw: number) => {
    const { up, forward } = surfaceBasis(angle, latitude);
    temps.up.set(up[0], up[1], up[2]);
    temps.forward.set(forward[0], forward[1], forward[2]);
    temps.left.crossVectors(temps.up, temps.forward).normalize();
    temps.basis.makeBasis(temps.left, temps.up, temps.forward);
    temps.quaternion.setFromRotationMatrix(temps.basis);
    if (yaw !== 0) {
      temps.quaternion.multiply(
        temps.yaw.setFromAxisAngle(temps.axis, yaw),
      );
    }
    const point = surfacePoint(angle, latitude, radius);
    temps.position.set(point[0], point[1], point[2]);
    temps.rootMatrix.compose(temps.position, temps.quaternion, temps.scale);
  };

  useFrame((_, delta) => {
    const dt = paused || reduced.matches ? 0 : Math.min(delta, 0.05);

    const bodies = bodiesRef.current;
    const cabins = cabinsRef.current;
    const wheels = wheelsRef.current;
    if (bodies && cabins && wheels) {
      cars.forEach((car, index) => {
        const rootX = -car.direction * LANE_OFFSET;
        const latitude = ROAD_LATITUDE + rootX / GLOBE_RADIUS;
        const laneRadius = ROAD_RADIUS * Math.cos(latitude);
        car.angle += (car.direction * car.speed * dt) / laneRadius;
        const spin = car.direction * car.angle * laneRadius / CAR_WHEEL_RADIUS;
        setRoot(
          car.angle,
          latitude,
          ROAD_RADIUS,
          car.direction === 1 ? 0 : Math.PI,
        );

        temps.localMatrix.makeRotationX(-Math.PI / 2).scale(temps.shadowCar).setPosition(0, 0.012, 0);
        temps.partMatrix.multiplyMatrices(temps.rootMatrix, temps.localMatrix);
        shadows.current?.setMatrixAt(index, temps.partMatrix);

        temps.localMatrix.makeTranslation(0, 0.63, 0);
        temps.partMatrix.multiplyMatrices(temps.rootMatrix, temps.localMatrix);
        bodies.setMatrixAt(index, temps.partMatrix);

        temps.localMatrix.makeTranslation(0, 1.07, -0.18);
        temps.partMatrix.multiplyMatrices(temps.rootMatrix, temps.localMatrix);
        cabins.setMatrixAt(index, temps.partMatrix);

        const wheelPositions = [
          [-0.9, CAR_WHEEL_RADIUS, 1.28],
          [0.9, CAR_WHEEL_RADIUS, 1.28],
          [-0.9, CAR_WHEEL_RADIUS, -1.28],
          [0.9, CAR_WHEEL_RADIUS, -1.28],
        ];
        wheelPositions.forEach(([x, y, z], wheelIndex) => {
          temps.localMatrix
            .makeTranslation(x, y, z)
            .multiply(temps.spinMatrix.makeRotationX(spin));
          temps.partMatrix.multiplyMatrices(
            temps.rootMatrix,
            temps.localMatrix,
          );
          wheels.setMatrixAt(index * 4 + wheelIndex, temps.partMatrix);
        });
      });

      bodies.instanceMatrix.needsUpdate = true;
      cabins.instanceMatrix.needsUpdate = true;
      wheels.instanceMatrix.needsUpdate = true;
    }

    const torsos = torsosRef.current;
    const heads = headsRef.current;
    const arms = armsRef.current;
    const legs = legsRef.current;
    if (torsos && heads && arms && legs) {
      peds.forEach((ped, index) => {
        ped.angle += (ped.direction * ped.speed * dt) / RING_RADIUS;
        ped.phase += ped.speed * dt * 4.8;

        const rootX = ped.localSide * PED_SIDEWALK;
        const latitude = ROAD_LATITUDE + rootX / GLOBE_RADIUS;
        const bob = Math.abs(Math.sin(ped.phase)) * 0.025;
        setRoot(
          ped.angle,
          latitude,
          PAVEMENT_RADIUS + bob,
          ped.direction === 1 ? 0 : Math.PI,
        );

        temps.localMatrix.makeRotationX(-Math.PI / 2).scale(temps.shadowPed).setPosition(0, 0.009 - bob, 0);
        temps.partMatrix.multiplyMatrices(temps.rootMatrix, temps.localMatrix);
        shadows.current?.setMatrixAt(cars.length + index, temps.partMatrix);

        temps.localMatrix.makeTranslation(0, 1.15, 0);
        temps.partMatrix.multiplyMatrices(temps.rootMatrix, temps.localMatrix);
        torsos.setMatrixAt(index, temps.partMatrix);

        temps.localMatrix.makeTranslation(0, 1.56, 0);
        temps.partMatrix.multiplyMatrices(temps.rootMatrix, temps.localMatrix);
        heads.setMatrixAt(index, temps.partMatrix);

        const swing = Math.sin(ped.phase) * 0.55;
        for (let limb = 0; limb < 2; limb += 1) {
          const side = limb === 0 ? -1 : 1;
          temps.localMatrix
            .makeTranslation(side * 0.235, 1.35, 0)
            .multiply(
              temps.spinMatrix.makeRotationX(limb === 0 ? swing : -swing),
            );
          temps.partMatrix.multiplyMatrices(
            temps.rootMatrix,
            temps.localMatrix,
          );
          arms.setMatrixAt(index * 2 + limb, temps.partMatrix);

          temps.localMatrix
            .makeTranslation(side * 0.105, 0.86, 0)
            .multiply(
              temps.spinMatrix.makeRotationX(limb === 0 ? -swing : swing),
            );
          temps.partMatrix.multiplyMatrices(
            temps.rootMatrix,
            temps.localMatrix,
          );
          legs.setMatrixAt(index * 2 + limb, temps.partMatrix);
        }
      });

      torsos.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
      arms.instanceMatrix.needsUpdate = true;
      legs.instanceMatrix.needsUpdate = true;
      if (shadows.current) shadows.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      <instancedMesh ref={shadows} args={[undefined, undefined, cars.length + peds.length]}
        frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={softDisc()} color="#231b28" transparent
          opacity={0.62} depthWrite={false} />
      </instancedMesh>
      <instancedMesh
        ref={bodiesRef}
        args={[geometries.carBody, materials.carBody, cars.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={cabinsRef}
        args={[geometries.carCabin, materials.carCabin, cars.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={wheelsRef}
        args={[geometries.wheel, materials.wheel, cars.length * 4]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={torsosRef}
        args={[geometries.torso, materials.cloth, peds.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={headsRef}
        args={[geometries.head, materials.skin, peds.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={armsRef}
        args={[geometries.arm, materials.cloth, peds.length * 2]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={legsRef}
        args={[geometries.leg, materials.pants, peds.length * 2]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={polesRef}
        args={[geometries.pole, materials.pole, lamps.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={fixturesRef}
        args={[geometries.fixture, materials.lamp, lamps.length]}
        frustumCulled={false}
      />
    </group>
  );
}
