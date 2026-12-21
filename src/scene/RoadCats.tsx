"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AnimationMixer,
  Group,
  Matrix4,
  Mesh,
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
  surfaceBasis,
  surfacePoint,
  travelDelta,
  wrapAngle,
} from "@/content/road";
import { MODELS } from "@/content/models";
import {
  ensureWorldModel,
  getAssetTier,
  getModelAnimations,
  getPreparedModel,
} from "./assets";

const FULL_COUNT = 96;
const LOW_COUNT = 54;
const CAT_HEIGHT = 0.72;
const HOVER_HEIGHT = 0.32;
/** Beyond this distance a cat just wanders; inside it runs away from the player. */
const FLEE_RADIUS = 4.2;
/** Faster than the player's full sprint, so no cat can be caught. */
const FLEE_SPEED = 12.5;
const FLEE_MAX_SPEED = 14;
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
  hopPhase: number;
  hopFreq: number;
  modelIndex: number;
};

type CatRig = {
  root: Group;
  bounce: Group;
  mixer: AnimationMixer | null;
  materials: Mesh["material"][];
};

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
      hopPhase: random() * Math.PI * 2,
      hopFreq: 7 + random() * 5,
      // Three of four cats sit in a box (cheap mesh), one is the animated
      // orange cat model.
      modelIndex: index % 4,
    };
  });
}

function modelForIndex(modelIndex: number) {
  return modelIndex <= 2 ? MODELS.catBox : MODELS.limcaCat;
}

const BOX_RIG_KEY = "road-cat-box-rig";

export function RoadCats() {
  const camera = useThree((state) => state.camera);
  const cats = useRef<CatState[]>([]);
  const rigs = useRef<Array<CatRig | null>>([]);
  const [ready, setReady] = useState(false);

  const container = useMemo(() => new Group(), []);
  const clockUniform = useMemo(() => ({ value: 0 }), []);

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

  useEffect(() => {
    if (!ready) return;

    const count = getAssetTier() === "low" ? LOW_COUNT : FULL_COUNT;
    const states = createCats(count);
    cats.current = states;
    rigs.current = new Array(count).fill(null);

    const ownMaterials: Mesh["material"][] = [];

    states.forEach((cat, index) => {
      const url = modelForIndex(cat.modelIndex);
      const model = getPreparedModel(url, {
        size: CAT_HEIGHT,
        fit: "height",
        shadows: false,
      });
      if (!model) return;

      // The boxed cat file has no animation clip, so its head, ears and paws
      // are moved in a small vertex shader instead.
      if (url === MODELS.catBox) {
        model.traverse((node) => {
          const mesh = node as Mesh;
          if (!mesh.isMesh) return;
          const source = Array.isArray(mesh.material)
            ? mesh.material[0]
            : mesh.material;
          const material = source.clone();
          material.onBeforeCompile = (shader) => {
            shader.uniforms.uCatTime = clockUniform;
            shader.uniforms.uCatPhase = { value: cat.phase };
            shader.vertexShader =
              `uniform float uCatTime;\nuniform float uCatPhase;\n` +
              shader.vertexShader;
            shader.vertexShader = shader.vertexShader.replace(
              "#include <begin_vertex>",
              `#include <begin_vertex>
              {
                float t = uCatTime * 6.0 + uCatPhase;
                vec3 p = transformed;
                float headMask = smoothstep(29.0, 33.5, p.z);
                float earMask = smoothstep(36.5, 39.5, p.z) * smoothstep(4.5, 6.5, abs(p.x));
                float pawMask = smoothstep(12.0, 14.5, p.z) * (1.0 - smoothstep(21.0, 23.5, p.z)) * smoothstep(4.5, 6.5, abs(p.x));
                vec3 d = p - vec3(0.0, 0.0, 31.0);
                float nod = sin(t * 0.42 + 0.6) * 0.16;
                float sway = sin(t * 0.31) * 0.14;
                float ny = d.y * cos(nod) - d.z * sin(nod);
                float nz = d.y * sin(nod) + d.z * cos(nod);
                float nx = d.x * cos(sway) + nz * sin(sway);
                nz = -d.x * sin(sway) + nz * cos(sway);
                transformed = mix(p, vec3(nx, ny, 31.0 + nz), headMask);
                transformed.z += sin(t * 1.6 + sign(p.x) * 1.1) * 1.5 * earMask;
                transformed.x += sin(t * 2.2) * 0.8 * earMask * sign(p.x);
                transformed.z += abs(sin(t * 1.1 + sign(p.x) * 0.7)) * 2.0 * pawMask;
                transformed.y += sin(t * 1.3 + sign(p.x)) * 0.9 * pawMask;
              }`,
            );
          };
          material.customProgramCacheKey = () => BOX_RIG_KEY;
          material.needsUpdate = true;
          mesh.material = material;
          ownMaterials.push(material);
        });
      }

      const root = new Group();
      const bounce = new Group();
      const sizeWrap = new Group();
      sizeWrap.scale.setScalar(0.92 + ((index * 7) % 5) * 0.045);
      sizeWrap.add(model);
      bounce.add(sizeWrap);
      root.add(bounce);
      container.add(root);

      let mixer: AnimationMixer | null = null;
      const clips = getModelAnimations(url);
      if (clips.length > 0) {
        mixer = new AnimationMixer(model);
        for (const clip of clips) {
          const action = mixer.clipAction(clip);
          action.play();
          action.time = (index * 0.37) % Math.max(clip.duration, 0.01);
        }
        mixer.update(0);
      }

      rigs.current[index] = { root, bounce, mixer, materials: ownMaterials };
    });

    return () => {
      for (const rig of rigs.current) {
        if (!rig) continue;
        rig.mixer?.stopAllAction();
        if (rig.mixer) rig.mixer.uncacheRoot(rig.root);
        container.remove(rig.root);
      }
      for (const material of ownMaterials) {
        const list = Array.isArray(material) ? material : [material];
        for (const item of list) item.dispose();
      }
      rigs.current = [];
      cats.current = [];
    };
  }, [clockUniform, container, ready]);

  useFrame(({ clock }, delta) => {
    const step = Math.min(delta, 0.05);
    const time = clock.elapsedTime;
    clockUniform.value = time;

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

    for (const cat of list) {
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

      // Never let the player touch a cat: shove it out of the clear zone.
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

    // Keep the crowd from stacking on the same spot.
    for (let pass = 0; pass < 2; pass += 1) {
      for (let a = 0; a < list.length; a += 1) {
        for (let b = a + 1; b < list.length; b += 1) {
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

    for (let index = 0; index < list.length; index += 1) {
      const cat = list[index];
      const rig = rigs.current[index];
      if (!rig) continue;

      const angle = CAMERA_START_ANGLE + cat.travelled / RING_RADIUS;
      const latitude = ROAD_LATITUDE - cat.lateral / GLOBE_RADIUS;
      const point = surfacePoint(angle, latitude);
      const { up, forward } = surfaceBasis(angle, latitude);

      upVector.set(up[0], up[1], up[2]);
      forwardVector.set(forward[0], forward[1], forward[2]);
      leftVector.crossVectors(upVector, forwardVector).normalize();
      basisMatrix.makeBasis(leftVector, upVector, forwardVector);
      baseQuaternion.setFromRotationMatrix(basisMatrix);

      positionVector.set(point[0], point[1], point[2]);
      rig.root.position.copy(positionVector);

      // Local +Z runs along the road; local +X points to the left.
      const localX = -cat.vLateral;
      const localZ = cat.vTravelled;
      const speed = Math.hypot(localX, localZ);
      const yaw = speed > 0.05 ? Math.atan2(localX, localZ) : 0;
      yawQuaternion.setFromAxisAngle(upAxis, yaw);
      rig.root.quaternion.copy(baseQuaternion).multiply(yawQuaternion);

      const motion = Math.min(1, speed / 3);
      const hop =
        speed > 0.4
          ? Math.abs(Math.sin(time * cat.hopFreq + cat.hopPhase)) *
            (0.04 + 0.1 * motion)
          : 0;
      rig.bounce.position.y =
        HOVER_HEIGHT + hop + Math.sin(time * 2.2 + cat.phase) * 0.012;
      rig.bounce.rotation.x =
        Math.sin(time * cat.hopFreq + cat.hopPhase) * 0.1 * motion;
      rig.bounce.rotation.z =
        Math.sin(time * cat.hopFreq * 0.5 + cat.phase) * 0.16 * motion;

      rig.mixer?.update(step * (0.7 + motion * 1.5));
    }
  });

  return ready ? <primitive object={container} dispose={null} /> : null;
}
