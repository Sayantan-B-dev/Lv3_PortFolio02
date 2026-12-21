"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { Group, Matrix4, Quaternion, Vector3 } from "three";
import {
  CAMERA_START_ANGLE,
  GLOBE_RADIUS,
  MAX_LATERAL,
  RING_RADIUS,
  ROAD_LATITUDE,
  surfaceBasis,
  surfacePoint,
  travelDelta,
} from "@/content/road";
import { MODELS } from "@/content/models";
import { Model } from "@/components/Model";
import { ensureWorldModel } from "./assets";

const CAT_COUNT = 8;
const CAT_HEIGHT = 0.72;
const HOVER_HEIGHT = 0.18;
const MAX_SPEED = 0.85;
const STEER = 1.6;
const DRAG = 1.8;

type CatState = {
  travelled: number;
  lateral: number;
  targetTravelled: number;
  targetLateral: number;
  vTravelled: number;
  vLateral: number;
  retargetAt: number;
  speed: number;
  phase: number;
};

function seeded(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function createCats(): CatState[] {
  const random = seeded(0xca75);
  const loop = Math.PI * 2 * RING_RADIUS;

  return Array.from({ length: CAT_COUNT }, (_, index) => {
    const travelled = ((index + 0.35) / CAT_COUNT) * loop + random() * 4;
    return {
      travelled,
      lateral: (random() - 0.5) * (MAX_LATERAL * 1.6),
      targetTravelled: travelled,
      targetLateral: 0,
      vTravelled: 0,
      vLateral: 0,
      retargetAt: random() * 2,
      speed: 0.4 + random() * 0.45,
      phase: random() * Math.PI * 2,
    };
  });
}

function chooseTarget(cat: CatState, time: number) {
  const span = 5 + Math.random() * 10;
  cat.targetTravelled = cat.travelled + (Math.random() - 0.5) * span * 2;
  cat.targetLateral = (Math.random() - 0.5) * (MAX_LATERAL * 1.5);
  cat.retargetAt = time + 3 + Math.random() * 4;
}

export function RoadCats() {
  const cats = useRef(createCats());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      ensureWorldModel(MODELS.catBox),
      ensureWorldModel(MODELS.limcaCat),
    ]).then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);
  const groups = useRef<Array<Group | null>>([]);
  const upVector = useMemo(() => new Vector3(), []);
  const forwardVector = useMemo(() => new Vector3(), []);
  const leftVector = useMemo(() => new Vector3(), []);
  const positionVector = useMemo(() => new Vector3(), []);
  const baseQuaternion = useMemo(() => new Quaternion(), []);
  const yawQuaternion = useMemo(() => new Quaternion(), []);
  const basisMatrix = useMemo(() => new Matrix4(), []);
  const upAxis = useMemo(() => new Vector3(0, 1, 0), []);
  const models = useMemo(
    () =>
      Array.from({ length: CAT_COUNT }, (_, index) =>
        index % 3 === 2 ? MODELS.limcaCat : MODELS.catBox,
      ),
    [],
  );

  useFrame(({ clock }, delta) => {
    const step = Math.min(delta, 0.05);
    const time = clock.elapsedTime;

    for (let index = 0; index < cats.current.length; index += 1) {
      const cat = cats.current[index];
      const group = groups.current[index];
      if (!group) continue;

      const reached =
        Math.abs(travelDelta(cat.travelled, cat.targetTravelled)) < 0.5 &&
        Math.abs(cat.targetLateral - cat.lateral) < 0.35;
      if (time > cat.retargetAt || reached) chooseTarget(cat, time);

      const dt = travelDelta(cat.travelled, cat.targetTravelled);
      const dl = cat.targetLateral - cat.lateral;
      const distance = Math.hypot(dt, dl);
      if (distance > 0.001) {
        const pull = STEER * cat.speed * step;
        cat.vTravelled += (dt / distance) * pull;
        cat.vLateral += (dl / distance) * pull;
      }

      const damping = Math.exp(-DRAG * step);
      cat.vTravelled *= damping;
      cat.vLateral *= damping;

      const speed = Math.hypot(cat.vTravelled, cat.vLateral);
      if (speed > MAX_SPEED) {
        cat.vTravelled = (cat.vTravelled / speed) * MAX_SPEED;
        cat.vLateral = (cat.vLateral / speed) * MAX_SPEED;
      }

      cat.travelled += cat.vTravelled * step;
      cat.lateral = Math.min(
        MAX_LATERAL,
        Math.max(-MAX_LATERAL, cat.lateral + cat.vLateral * step),
      );

      const angle = CAMERA_START_ANGLE + cat.travelled / RING_RADIUS;
      const latitude = ROAD_LATITUDE - cat.lateral / GLOBE_RADIUS;
      const point = surfacePoint(angle, latitude);
      const { up, forward } = surfaceBasis(angle, latitude);

      upVector.set(up[0], up[1], up[2]);
      forwardVector.set(forward[0], forward[1], forward[2]);
      leftVector.crossVectors(upVector, forwardVector).normalize();
      basisMatrix.makeBasis(leftVector, upVector, forwardVector);
      baseQuaternion.setFromRotationMatrix(basisMatrix);

      const bob = Math.sin(time * 2.2 + cat.phase) * 0.02;
      positionVector
        .set(point[0], point[1], point[2])
        .addScaledVector(upVector, HOVER_HEIGHT + bob);
      group.position.copy(positionVector);

      // Local +Z runs along the road; local +X points to the left.
      const localX = -cat.vLateral;
      const localZ = cat.vTravelled;
      const yaw =
        Math.hypot(localX, localZ) > 0.03 ? Math.atan2(localX, localZ) : 0;
      yawQuaternion.setFromAxisAngle(upAxis, yaw);
      group.quaternion.copy(baseQuaternion).multiply(yawQuaternion);
    }
  });

  if (!ready) return null;

  return (
    <>
      {cats.current.map((_, index) => (
        <group
          key={`road-cat-${index}`}
          ref={(node) => {
            groups.current[index] = node;
          }}
        >
          <Model url={models[index]} size={CAT_HEIGHT} shadows={false} />
        </group>
      ))}
    </>
  );
}
