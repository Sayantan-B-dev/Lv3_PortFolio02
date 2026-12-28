"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AnimationMixer,
  InstancedMesh,
  Group,
  Matrix4,
  Box3,
  MathUtils,
  Quaternion,
  Vector3,
} from "three";
import {
  CAMERA_START_ANGLE,
  GLOBE_RADIUS,
  LOOP_LENGTH,
  MAX_LATERAL,
  RING_RADIUS,
  ROAD_LATITUDE,
  ROAD_WIDTH,
  surfaceBasis,
  travelDelta,
  wrapAngle,
} from "@/content/road";
import { CatHands } from "./CatHands";
import { softDisc } from "./paperTextures";
import { MODELS } from "@/content/models";
import {
  ensureWorldModel,
  getAssetTier,
  getModelAnimations,
  getPreparedModel,
} from "./assets";

const FULL_COUNT = 56;
const LOW_COUNT = 38;
const CAT_HEIGHT = 0.82;
const PET_DURATION = 2.4;
/** Beyond this distance a cat just wanders; inside it runs away from the player. */
const FLEE_RADIUS = 2.6;
const FLEE_SPEED = 2.65;
const FLEE_MAX_SPEED = 4.2;
const PLAYER_CLEARANCE = 1.1;
const LATERAL_LIMIT = MAX_LATERAL - 0.08;
const SEPARATION = 0.7;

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

type CatRig = {
  root: Group;
  body: Group;
  mixer: AnimationMixer;
  duration: number;
  stride: number;
  feet: Float32Array;
  boxed: boolean;
};

const roadRadius = (GLOBE_RADIUS + 0.26) * Math.cos(ROAD_WIDTH / 2 / GLOBE_RADIUS);

function seeded(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function chooseWanderTarget(cat: CatState, time: number) {
  const span = 3 + Math.random() * 7;
  cat.targetTravelled = cat.travelled + (Math.random() - 0.5) * span * 2;
  cat.targetLateral = (Math.random() - 0.5) * LATERAL_LIMIT * 1.8;
  cat.retargetAt = time + 2 + Math.random() * 4;
}

function createCats(count: number): CatState[] {
  const random = seeded(0xca75);

  return Array.from({ length: count }, (_, index) => {
    const travelled =
      ((index + 0.2 + random() * 0.6) / count) * LOOP_LENGTH;
    return {
      travelled,
      lateral: (random() - 0.5) * LATERAL_LIMIT * 1.8,
      targetTravelled: travelled,
      targetLateral: 0,
      vTravelled: 0,
      vLateral: 0,
      retargetAt: random() * 2,
      speed: 0.9 + random() * 1.3,
      phase: random() * Math.PI * 2,
    };
  });
}

export type CatAction = "pick" | "pet" | "throw";
export type CatControls = { current: ((action: CatAction) => boolean) | null };

export function RoadCats({ paused, controls, prompt, onAction }: {
  paused: boolean;
  controls: CatControls;
  prompt: { current: HTMLDivElement | null };
  onAction: (action: CatAction) => void;
}) {
  const hands = useRef<Group>(null);
  const right = useRef<Group>(null);
  const interaction = useMemo(() => ({
    near: -1, held: -1, flying: -1, pet: 0, flight: 0,
    origin: new Vector3(), orientation: new Quaternion(), targetRotation: new Quaternion(), aim: new Vector3(),
    landing: new Vector3(), normal: new Vector3(), offset: new Vector3(),
  }), []);
  useEffect(() => {
    controls.current = (action) => {
      if (paused) return false;
      if (interaction.held < 0) {
        if (action !== "pick" || interaction.near < 0 || interaction.flying >= 0) return false;
        interaction.held = interaction.near;
        interaction.pet = 0;
        onAction("pick");
        return true;
      }
      if (action === "pick") return false;
      if (action === "pet" && interaction.pet <= 0) {
        interaction.pet = PET_DURATION;
        onAction("pet");
      }
      if (action === "throw") {
        interaction.flight = -1;
        onAction("throw");
      }
      return true;
    };
    return () => { controls.current = null; };
  }, [controls, interaction, onAction, paused]);
  const camera = useThree((state) => state.camera);
  const cats = useRef<CatState[]>([]);
  const shadows = useRef<InstancedMesh>(null);
  const shadowMatrix = useMemo(() => new Matrix4(), []);
  const shadowScale = useMemo(() => new Vector3(), []);
  const rigs = useRef<Array<CatRig | null>>([]);
  const [ready, setReady] = useState(false);

  const container = useMemo(() => new Group(), []);

  const upVector = useMemo(() => new Vector3(), []);
  const forwardVector = useMemo(() => new Vector3(), []);
  const leftVector = useMemo(() => new Vector3(), []);
  const positionVector = useMemo(() => new Vector3(), []);
  const baseQuaternion = useMemo(() => new Quaternion(), []);
  const yawQuaternion = useMemo(() => new Quaternion(), []);
  const basisMatrix = useMemo(() => new Matrix4(), []);
  const upAxis = useMemo(() => new Vector3(0, 1, 0), []);

  useEffect(() => {
    let active = true;
    Promise.all([ensureWorldModel(MODELS.limcaCat), ensureWorldModel(MODELS.catBox)]).then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;

    const count = getAssetTier() === "low" ? LOW_COUNT : FULL_COUNT;
    const states = createCats(count);
    // A pair on the starting straight stays visible while the visitor reads the controls.
    for (const [index, distance, lateral] of [[0, 3.8, -0.55], [1, 6.5, 1.1]]) {
      Object.assign(states[index], {
        travelled: distance, lateral, targetTravelled: distance + 1,
        targetLateral: lateral, retargetAt: 10,
      });
    }
    cats.current = states;
    rigs.current = new Array(count).fill(null);

    const samples = new Map<string, Float32Array>();
    const bounds = new Box3();
    states.forEach((cat, index) => {
      let url: string = index % 3 === 1 ? MODELS.catBox : MODELS.limcaCat;
      const options = { size: CAT_HEIGHT, fit: "height", shadows: false } as const;
      let model = getPreparedModel(url, options);
      if (!model) {
        url = url === MODELS.catBox ? MODELS.limcaCat : MODELS.catBox;
        model = getPreparedModel(url, options);
      }
      if (!model) return;
      const clip = getModelAnimations(url)[0];
      const mixer = new AnimationMixer(model);
      if (clip) mixer.clipAction(clip).play();
      // Sample the actual lowest paw once per pose, before applying world transforms.
      let feet = samples.get(url);
      if (!feet) {
        feet = new Float32Array(clip ? 48 : 1);
        samples.set(url, feet);
        for (let i = 0; i < feet.length; i++) {
          mixer.setTime(i * (clip?.duration ?? 1) / feet.length);
          model.updateMatrixWorld(true);
          feet[i] = bounds.setFromObject(model, true).min.y;
        }
      }
      const root = new Group();
      const body = new Group();
      body.add(model);
      root.add(body);
      root.scale.setScalar(0.92 + ((index * 7) % 5) * 0.045);
      container.add(root);
      rigs.current[index] = {
        root, body, mixer, feet, boxed: url === MODELS.catBox,
        duration: clip?.duration ?? 1, stride: cat.phase / (2 * Math.PI),
      };
    });
    return () => {
      for (const rig of rigs.current) {
        if (!rig) continue;
        rig.mixer.stopAllAction();
        rig.mixer.uncacheRoot(rig.mixer.getRoot());
        container.remove(rig.root);
      }
      rigs.current = [];
      cats.current = [];
    };
  }, [container, ready]);

  useFrame(({ clock }, delta) => {
    const step = paused ? 0 : Math.min(delta, 0.05);
    const time = clock.elapsedTime;

    const list = cats.current;
    if (list.length === 0) return;

    // The camera sits at the player's eye; project it back onto the road.
    const camLength = camera.position.length() || 1;
    const playerTravelled =
      wrapAngle(Math.atan2(camera.position.x, camera.position.z) - CAMERA_START_ANGLE) *
      RING_RADIUS;
    const playerLateral = -(
      Math.asin(Math.min(1, Math.max(-1, camera.position.y / camLength))) -
      ROAD_LATITUDE
    ) * GLOBE_RADIUS;

    const state = interaction;
    camera.getWorldDirection(state.aim);
    const playerAngle = Math.atan2(camera.position.x, camera.position.z);
    const frame = surfaceBasis(playerAngle);
    state.normal.set(...frame.up);
    if (state.held >= 0 && state.flight < 0) {
      const rig = rigs.current[state.held]!;
      const cat = list[state.held];
      state.origin.copy(rig.root.position);
      state.orientation.copy(rig.root.quaternion);
      const along = state.aim.dot(forwardVector.set(...frame.forward));
      const across = state.aim.dot(leftVector.set(...frame.right));
      const horizontal = Math.hypot(along, across);
      const forward = horizontal > 0.01 ? along / horizontal : 1;
      const sideways = horizontal > 0.01 ? across / horizontal : 0;
      const range = 7.5 + 1.5 * state.aim.dot(state.normal);
      cat.travelled = playerTravelled + range * forward;
      cat.lateral = MathUtils.clamp(playerLateral + range * sideways, -LATERAL_LIMIT, LATERAL_LIMIT);
      cat.vTravelled = forward;
      cat.vLateral = sideways;
      cat.retargetAt = 0;
      state.flying = state.held;
      state.held = -1;
      state.flight = 0;
    }
    if (hands.current) hands.current.visible = state.held >= 0;
    let best = 2.55;
    state.near = -1;
    for (let index = 0; index < list.length; index++) {
      if (index === state.held || index === state.flying) continue;
      const cat = list[index];
      const reached =
        Math.abs(travelDelta(cat.travelled, cat.targetTravelled)) < 0.6 &&
        Math.abs(cat.targetLateral - cat.lateral) < 0.4;
      if (time > cat.retargetAt || reached) chooseWanderTarget(cat, time);

      // Wander toward a random target.
      const wdt = travelDelta(cat.travelled, cat.targetTravelled);
      const wdl = cat.targetLateral - cat.lateral;
      const wd = Math.hypot(wdt, wdl);
      let desiredTravelled = wd > 0.01 ? (wdt / wd) * cat.speed : 0;
      let desiredLateral = wd > 0.01 ? (wdl / wd) * cat.speed : 0;

      // Repel from the player: always run away, faster when closer.
      const dt = travelDelta(playerTravelled, cat.travelled);
      const dl = cat.lateral - playerLateral;
      const distance = Math.hypot(dt, dl);
      if (distance < best && rigs.current[index] && state.held < 0 && state.flying < 0) {
        state.offset.set(...frame.forward).multiplyScalar(dt)
          .addScaledVector(leftVector.set(...frame.right), dl)
          .addScaledVector(state.normal, roadRadius + 0.36 - camLength);
        if (state.aim.dot(state.offset.normalize()) > 0.56) {
          best = distance;
          state.near = index;
        }
      }
      let fleeing = false;

      if (distance < FLEE_RADIUS) {
        fleeing = true;
        const strength = 1 - distance / FLEE_RADIUS;
        let awayT: number;
        let awayL: number;
        if (distance > 0.001) {
          awayT = dt / distance;
          awayL = dl / distance;
        } else {
          const angle = Math.random() * Math.PI * 2;
          awayT = Math.cos(angle);
          awayL = Math.sin(angle);
        }
        const weave = Math.sin(time * 6.5 + cat.phase) * 0.4 * strength;
        const fleeSpeed = FLEE_SPEED * (0.55 + 0.45 * strength);
        const fleeT = (awayT - awayL * weave) * fleeSpeed;
        const fleeL = (awayL + awayT * weave) * fleeSpeed;
        const blend = Math.min(1, strength / 0.35);
        desiredTravelled = desiredTravelled * (1 - blend) + fleeT * blend;
        desiredLateral = desiredLateral * (1 - blend) + fleeL * blend;
      }

      const response = 1 - Math.exp(-(fleeing ? 6.5 : 2.5) * step);
      cat.vTravelled += (desiredTravelled - cat.vTravelled) * response;
      cat.vLateral += (desiredLateral - cat.vLateral) * response;

      const maxSpeed = fleeing ? FLEE_MAX_SPEED : cat.speed * 1.4;
      const speed = Math.hypot(cat.vTravelled, cat.vLateral);
      if (speed > maxSpeed) {
        cat.vTravelled = (cat.vTravelled / speed) * maxSpeed;
        cat.vLateral = (cat.vLateral / speed) * maxSpeed;
      }

      cat.travelled += cat.vTravelled * step;
      cat.lateral += cat.vLateral * step;

      if (cat.lateral > LATERAL_LIMIT) {
        cat.lateral = LATERAL_LIMIT;
        cat.vLateral = -Math.abs(cat.vLateral) * 0.35;
      } else if (cat.lateral < -LATERAL_LIMIT) {
        cat.lateral = -LATERAL_LIMIT;
        cat.vLateral = Math.abs(cat.vLateral) * 0.35;
      }

      // Leave room for the first-person camera while the cat is on the ground.
      const dtNow = travelDelta(playerTravelled, cat.travelled);
      const dlNow = cat.lateral - playerLateral;
      const distNow = Math.hypot(dtNow, dlNow);
      if (distNow < PLAYER_CLEARANCE) {
        let awayT: number;
        let awayL: number;
        if (distNow > 0.001) {
          awayT = dtNow / distNow;
          awayL = dlNow / distNow;
        } else {
          const angle = Math.random() * Math.PI * 2;
          awayT = Math.cos(angle);
          awayL = Math.sin(angle);
        }
        cat.travelled = playerTravelled + awayT * PLAYER_CLEARANCE;
        cat.lateral = Math.min(
          LATERAL_LIMIT,
          Math.max(-LATERAL_LIMIT, playerLateral + awayL * PLAYER_CLEARANCE),
        );
      }
    }

    if (prompt.current) {
      const mode = paused ? "" : state.held >= 0 ? "held" : state.near >= 0 ? "near" : "";
      if (prompt.current.dataset.mode !== mode) prompt.current.dataset.mode = mode;
    }

    // Keep the crowd from stacking on the same spot.
    for (let pass = 0; pass < 2; pass += 1) {
      for (let a = 0; a < list.length; a += 1) {
        if (a === state.held || a === state.flying) continue;
        for (let b = a + 1; b < list.length; b += 1) {
          if (b === state.held || b === state.flying) continue;
          const first = list[a];
          const second = list[b];
          const dt = travelDelta(first.travelled, second.travelled);
          const dl = second.lateral - first.lateral;
          const distanceSq = dt * dt + dl * dl;
          if (
            distanceSq >= SEPARATION * SEPARATION ||
            distanceSq < 0.000001
          ) {
            continue;
          }
          const distance = Math.sqrt(distanceSq);
          const overlap = (SEPARATION - distance) / 2;
          const nT = dt / distance;
          const nL = dl / distance;
          first.travelled -= nT * overlap;
          first.lateral = Math.min(
            LATERAL_LIMIT,
            Math.max(-LATERAL_LIMIT, first.lateral - nL * overlap),
          );
          second.travelled += nT * overlap;
          second.lateral = Math.min(
            LATERAL_LIMIT,
            Math.max(-LATERAL_LIMIT, second.lateral + nL * overlap),
          );
        }
      }
    }

    const shadowMesh = shadows.current;
    let shadowCount = 0;
    // The road is a chord across the globe, so its normal stays at the centre latitude.
    const stamp = (angle: number, lateral: number, width: number, length: number) => {
      if (!shadowMesh) return;
      const { up, forward } = surfaceBasis(angle);
      upVector.set(...up);
      forwardVector.set(...forward);
      leftVector.crossVectors(upVector, forwardVector).normalize();
      positionVector.copy(upVector).multiplyScalar(roadRadius + 0.021)
        .addScaledVector(leftVector, -lateral);
      shadowMatrix.makeBasis(leftVector, forwardVector.negate(), upVector)
        .scale(shadowScale.set(width, length, 1)).setPosition(positionVector);
      shadowMesh.setMatrixAt(shadowCount++, shadowMatrix);
    };
    stamp(playerAngle, playerLateral, 0.9, 1.1);
    const offset = -0.65 * (0.88 * Math.cos(playerAngle) + 0.47 * Math.sin(playerAngle));
    stamp(playerAngle + offset / RING_RADIUS, playerLateral, 0.73, 1.65);

    for (let index = 0; index < list.length; index += 1) {
      const cat = list[index];
      const rig = rigs.current[index];
      if (!rig) continue;

      rig.root.visible = index === state.held || index === state.flying ||
        Math.abs(travelDelta(playerTravelled, cat.travelled)) < 24;
      if (!rig.root.visible) continue;
      if (index === state.held && hands.current && right.current) {
        state.pet = Math.max(0, state.pet - (paused ? 0 : step));
        const elapsed = PET_DURATION - state.pet;
        const reachWeight = MathUtils.smoothstep(Math.min(elapsed, state.pet), 0, 0.42);
        const stroke = reachWeight * Math.sin(elapsed * Math.PI * 1.65) ** 2;
        const reach = hands.current;
        reach.quaternion.copy(camera.quaternion);
        reach.position.set(0, -0.36, -0.94).applyQuaternion(camera.quaternion).add(camera.position);
        right.current.position.set(
          0.135 + 0.2 * Math.sin(reachWeight * Math.PI) - reachWeight * 0.115,
          -0.037 + reachWeight * 0.605 - stroke * 0.072,
          0.025 + reachWeight * 0.07 - stroke * 0.15,
        );
        right.current.rotation.set(0.16 * stroke, 0.42 + reachWeight * 0.17, 0);
        rig.root.position.copy(reach.position);
        rig.root.quaternion.copy(camera.quaternion);
        rig.root.scale.set(0.62 + stroke * 0.04, 0.62 - stroke * 0.07, 0.62 + stroke * 0.04);
        continue;
      }
      rig.root.scale.setScalar(0.92 + ((index * 7) % 5) * 0.045);
      const angle = CAMERA_START_ANGLE + cat.travelled / RING_RADIUS;
      const { up, forward } = surfaceBasis(angle);

      upVector.set(up[0], up[1], up[2]);
      forwardVector.set(forward[0], forward[1], forward[2]);
      leftVector.crossVectors(upVector, forwardVector).normalize();
      basisMatrix.makeBasis(leftVector, upVector, forwardVector);
      baseQuaternion.setFromRotationMatrix(basisMatrix);

      rig.root.position.copy(upVector).multiplyScalar(roadRadius - 0.006)
        .addScaledVector(leftVector, -cat.lateral);

      // Local +Z runs along the road; local +X points to the left.
      const localX = -cat.vLateral;
      const localZ = cat.vTravelled;
      const speed = Math.hypot(localX, localZ);
      const yaw = speed > 0.05 ? Math.atan2(localX, localZ) : 0;
      yawQuaternion.setFromAxisAngle(upAxis, yaw);
      rig.root.quaternion.copy(baseQuaternion).multiply(yawQuaternion);

      rig.stride = (rig.stride + step * Math.min(3.5, speed / rig.root.scale.x)) % 1;
      if (rig.boxed) {
        rig.body.rotation.y = 0.08 * Math.sin(rig.stride * 2 * Math.PI);
      } else {
        rig.mixer.setTime(rig.stride * rig.duration);
      }
      const { feet } = rig;
      const sample = rig.stride * feet.length;
      const first = Math.floor(sample);
      const next = (first + 1) % feet.length;
      rig.body.position.y = -MathUtils.lerp(feet[first], feet[next], sample - first);
      if (index === state.flying) {
        state.flight = Math.min(1, state.flight + step / 1.05);
        const t = state.flight;
        state.landing.copy(rig.root.position);
        rig.root.position.lerpVectors(state.origin, state.landing, t)
          .addScaledVector(upVector, 5.8 * t * (1 - t));
        state.targetRotation.copy(rig.root.quaternion);
        rig.root.quaternion.slerpQuaternions(state.orientation, state.targetRotation, t);
        rig.root.scale.multiplyScalar(0.65 + 0.35 * Math.min(t * 3, 1));
        if (t === 1) state.flying = -1;
        const shadowAngle = Math.atan2(rig.root.position.x, rig.root.position.z);
        const latitude = Math.asin(rig.root.position.y / rig.root.position.length());
        stamp(shadowAngle, (ROAD_LATITUDE - latitude) * GLOBE_RADIUS, 0.75, 0.95);
      } else {
        stamp(angle, cat.lateral, 0.86, 1.02);
      }
    }
    if (shadowMesh) {
      shadowMesh.count = shadowCount;
      shadowMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return ready ? (
    <>
      <CatHands hands={hands} right={right} />
      <primitive object={container} dispose={null} />
      <instancedMesh ref={shadows} args={[undefined, undefined, FULL_COUNT + 2]} frustumCulled={false}>
        <planeGeometry />
        <meshBasicMaterial map={softDisc()} color="#161625" transparent opacity={0.55} depthWrite={false} />
      </instancedMesh>
    </>
  ) : null;
}
