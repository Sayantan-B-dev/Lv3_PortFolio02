"use client";

import { PerspectiveCamera, PointerLockControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Group,
  MathUtils,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Raycaster,
  Vector2,
  Vector3,
  type PerspectiveCamera as ThreePerspectiveCamera,
} from "three";
import type { PointerLockControls as PointerLockControlsImpl } from "three-stdlib";
import {
  CAMERA_START_ANGLE,
  EYE_HEIGHT,
  GLOBE_RADIUS,
  RING_RADIUS,
  ROAD_LATITUDE,
  ROAD_STOPS,
  clampLateral,
  nearestStop,
  stopSignAnchor,
} from "@/content/road";
import type { RoomId } from "@/content/rooms";

const SPRINT_MULTIPLIER = 1.8;
const CROUCH_MULTIPLIER = 0.55;
const CROUCH_EYE_HEIGHT = 1.05;
const JUMP_SPEED = 6.4;
const GRAVITY = 18;
/** Radians per second at full right-stick deflection. */
const LOOK_STICK_SPEED = 2.4;
const MOUSE_SENSITIVITY = 0.0022;
const PITCH_LIMIT = 1.15;
const FOCUS_RANGE = 17;
const FOCUS_HEIGHT = 3.4;
const AIM_THRESHOLD = 0.9;
/** Chrome silently ignores lock requests for ~1s after Esc released the pointer. */
const LOCK_COOLDOWN_MS = 1300;
const SPLASH_DURATION = 7;
const SPLASH_RADIUS = 0.42;
const SPLASH_DISTANCE = 8;
const MAX_SPLASHES = 12;
const CENTER = new Vector2(0, 0);

export type CameraLook = {
  yaw: number;
  pitch: number;
};

const UP_LOCAL = new Vector3(0, 1, 0);
const RIGHT_LOCAL = new Vector3(1, 0, 0);
const MOVE_CODES = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ShiftLeft",
  "ShiftRight",
  "KeyC",
  "ControlLeft",
]);

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

type Splash = {
  id: number;
  position: [number, number, number];
  quaternion: Quaternion;
};

type RoadControlsProps = {
  travelledRef: { current: number };
  onEnter: (id: RoomId) => void;
  onFocusChange: (id: RoomId | null) => void;
  onStopChange: (id: RoomId) => void;
  onLockChange: (locked: boolean) => void;
  onShoot?: () => void;
  sensitivity: number;
  moveSpeed: number;
  recentreKey: number;
  paused: boolean;
  fov: number;
  onWalkChange?: (walking: boolean) => void;
  cameraLookRef: { current: CameraLook };
  lockRequestRef: { current: ((force?: boolean) => void) | null };
  shootRequestRef: { current: (() => void) | null };
  touchActionRef: {
    current: {
      jump: () => void;
      crouch: (active: boolean) => void;
    } | null;
  };
  moveInputRef: { current: { x: number; z: number } };
  lookInputRef: { current: { x: number; z: number } };
};

function SplashMark({
  splash,
  onDone,
}: {
  splash: Splash;
  onDone: (id: number) => void;
}) {
  const groupRef = useRef<Group>(null);
  const materialRef = useRef<MeshBasicMaterial>(null);
  const startedAt = useRef(performance.now());
  const finished = useRef(false);

  useFrame(() => {
    const group = groupRef.current;
    const material = materialRef.current;
    if (!group || !material) return;

    const age = (performance.now() - startedAt.current) / 1000;
    if (age >= SPLASH_DURATION) {
      if (!finished.current) {
        finished.current = true;
        onDone(splash.id);
      }
      return;
    }

    const progress = age / SPLASH_DURATION;
    material.opacity = 0.9 * (1 - progress);
    group.scale.setScalar(0.9 + progress * 0.35);
  });

  return (
    <group
      ref={groupRef}
      position={splash.position}
      quaternion={splash.quaternion}
    >
      <mesh raycast={() => null}>
        <circleGeometry args={[SPLASH_RADIUS, 20]} />
        <meshBasicMaterial
          ref={materialRef}
          color="#0a0a0a"
          transparent
          opacity={0.9}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {[
        [0.42, 0.22, 0.12],
        [-0.38, 0.3, 0.1],
        [0.2, -0.4, 0.13],
        [-0.28, -0.32, 0.08],
        [0.52, -0.18, 0.07],
      ].map(([x, y, r], index) => (
        <mesh key={index} position={[x, y, 0.001]} raycast={() => null}>
          <circleGeometry args={[r, 12]} />
          <meshBasicMaterial
            color="#0a0a0a"
            transparent
            opacity={0.9}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

export function RoadControls({
  travelledRef,
  onEnter,
  onFocusChange,
  onStopChange,
  onLockChange,
  onShoot,
  sensitivity,
  moveSpeed,
  recentreKey,
  paused,
  fov,
  onWalkChange,
  cameraLookRef,
  lockRequestRef,
  shootRequestRef,
  touchActionRef,
  moveInputRef,
  lookInputRef,
}: RoadControlsProps) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const cameraRef = useRef<ThreePerspectiveCamera>(null);
  const controlsRef = useRef<PointerLockControlsImpl>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const pausedRef = useRef(paused);
  const yawRef = useRef(0);
  const pitchRef = useRef(0);
  const lateralRef = useRef(0);
  const focusedStopRef = useRef<RoomId | null>(null);
  const currentStopRef = useRef<RoomId | null>(null);
  const lastUnlockAt = useRef(0);
  const walkingRef = useRef(false);
  const walkChangeRef = useRef(onWalkChange);
  const verticalOffsetRef = useRef(0);
  const verticalVelocityRef = useRef(0);
  const eyeHeightRef = useRef(EYE_HEIGHT);
  const splashIdRef = useRef(0);
  const [splashes, setSplashes] = useState<Splash[]>([]);

  const supportsPointerLock = useMemo(
    () =>
      typeof document !== "undefined" &&
      "pointerLockElement" in document &&
      window.matchMedia("(pointer: fine)").matches,
    [],
  );

  // The camera basis, rebuilt every frame without allocating.
  const basis = useMemo(() => new Matrix4(), []);
  const baseQuaternion = useMemo(() => new Quaternion(), []);
  const yawQuaternion = useMemo(() => new Quaternion(), []);
  const pitchQuaternion = useMemo(() => new Quaternion(), []);
  const lookDirection = useMemo(() => new Vector3(), []);
  const toStop = useMemo(() => new Vector3(), []);
  const rightVec = useMemo(() => new Vector3(), []);
  const upVec = useMemo(() => new Vector3(), []);
  const backVec = useMemo(() => new Vector3(), []);
  const raycaster = useMemo(() => new Raycaster(), []);
  const shootForward = useMemo(() => new Vector3(), []);

  useEffect(() => {
    pausedRef.current = paused;
    if (!paused) return;
    keysRef.current = {};
    if (!walkingRef.current) return;
    walkingRef.current = false;
    walkChangeRef.current?.(false);
  }, [paused]);

  useEffect(() => {
    walkChangeRef.current = onWalkChange;
  }, [onWalkChange]);

  useEffect(() => {
    return () => {
      if (!walkingRef.current) return;
      walkingRef.current = false;
      walkChangeRef.current?.(false);
    };
  }, []);

  const handleLock = useCallback(() => onLockChange(true), [onLockChange]);
  const handleUnlock = useCallback(() => {
    lastUnlockAt.current = Date.now();
    onLockChange(false);
  }, [onLockChange]);

  const requestLock = useCallback(
    (force = false) => {
      const controls = controlsRef.current;
      if (!supportsPointerLock || !controls || document.pointerLockElement) {
        return;
      }
      if (!force && Date.now() - lastUnlockAt.current < LOCK_COOLDOWN_MS) {
        return;
      }

      const element = controls.domElement;
      if (!element) return;

      try {
        const request: unknown = element.requestPointerLock();
        if (request instanceof Promise) request.catch(() => {});
      } catch {
        // Pointer lock needs a user gesture; the next click tries again.
      }
    },
    [supportsPointerLock],
  );

  useEffect(() => {
    lockRequestRef.current = requestLock;
    return () => {
      lockRequestRef.current = null;
    };
  }, [lockRequestRef, requestLock]);

  const tryEnter = useCallback(() => {
    const stop = focusedStopRef.current;
    if (stop) onEnter(stop);
  }, [onEnter]);

  const removeSplash = useCallback((id: number) => {
    setSplashes((previous) => previous.filter((splash) => splash.id !== id));
  }, []);

  const fire = useCallback(() => {
    onShoot?.();
    const camera = cameraRef.current;
    if (!camera) return;

    raycaster.setFromCamera(CENTER, camera);
    const hits = raycaster.intersectObjects(scene.children, true);
    const hit = hits.find((item) => item.distance > 0.2 && item.distance < 120);
    if (typeof hit?.object.userData?.stopId === "string") {
      onEnter(hit.object.userData.stopId as RoomId);
      return;
    }

    camera.getWorldDirection(shootForward);
    const point = hit
      ? hit.point.clone().addScaledVector(shootForward, -0.02)
      : camera.position.clone().addScaledVector(shootForward, SPLASH_DISTANCE);
    const id = splashIdRef.current++;
    setSplashes((previous) => [
      ...previous.slice(-(MAX_SPLASHES - 1)),
      {
        id,
        position: [point.x, point.y, point.z],
        quaternion: camera.quaternion.clone(),
      },
    ]);
  }, [onEnter, onShoot, raycaster, scene, shootForward]);

  useEffect(() => {
    shootRequestRef.current = fire;
    return () => {
      shootRequestRef.current = null;
    };
  }, [fire, shootRequestRef]);

  useEffect(() => {
    touchActionRef.current = {
      jump: () => {
        if (pausedRef.current) return;
        if (
          verticalOffsetRef.current <= 0.001 &&
          !keysRef.current.KeyC &&
          !keysRef.current.ControlLeft
        ) {
          verticalVelocityRef.current = JUMP_SPEED;
        }
      },
      crouch: (active: boolean) => {
        keysRef.current.KeyC = active;
      },
    };
    return () => {
      touchActionRef.current = null;
    };
  }, [touchActionRef]);

  useEffect(() => {
    yawRef.current = 0;
    pitchRef.current = 0;
    lateralRef.current = 0;
    cameraLookRef.current.yaw = 0;
    cameraLookRef.current.pitch = 0;
    focusedStopRef.current = null;
    onFocusChange(null);
  }, [recentreKey, onFocusChange, cameraLookRef]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (pausedRef.current) return;

      if (event.code === "Space") {
        event.preventDefault();
        if (
          !event.repeat &&
          verticalOffsetRef.current <= 0.001 &&
          !keysRef.current.KeyC &&
          !keysRef.current.ControlLeft
        ) {
          verticalVelocityRef.current = JUMP_SPEED;
        }
        return;
      }

      if (event.code === "KeyE" && focusedStopRef.current) {
        event.preventDefault();
        tryEnter();
        return;
      }

      if (MOVE_CODES.has(event.code)) {
        event.preventDefault();
        keysRef.current[event.code] = true;
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (MOVE_CODES.has(event.code)) keysRef.current[event.code] = false;
    };

    const clearKeys = () => {
      keysRef.current = {};
      if (!walkingRef.current) return;
      walkingRef.current = false;
      walkChangeRef.current?.(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", clearKeys);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", clearKeys);
    };
  }, [tryEnter]);

  // Mouse look runs only while the pointer is locked, so the menu and panels
  // keep a normal cursor.
  useEffect(() => {
    const handleMouseMove = (event: MouseEvent) => {
      if (!document.pointerLockElement) return;
      yawRef.current -= event.movementX * MOUSE_SENSITIVITY * sensitivity;
      pitchRef.current = clamp(
        pitchRef.current - event.movementY * MOUSE_SENSITIVITY * sensitivity,
        -PITCH_LIMIT,
        PITCH_LIMIT,
      );
    };

    document.addEventListener("mousemove", handleMouseMove);
    return () => document.removeEventListener("mousemove", handleMouseMove);
  }, [sensitivity]);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (pausedRef.current) return;

      const target = event.target;
      const onCanvas =
        target instanceof Element &&
        (target === gl.domElement || target.contains(gl.domElement));
      if (!onCanvas) return;

      if (document.pointerLockElement) {
        fire();
        return;
      }

      requestLock();
    };

    window.addEventListener("click", handleClick);
    return () => window.removeEventListener("click", handleClick);
  }, [fire, gl, requestLock]);

  useFrame((_, delta) => {
    const camera = cameraRef.current;
    if (!camera) return;

    const step = Math.min(delta, 0.05);
    const look = lookInputRef.current;

    if (!pausedRef.current && (look.x || look.z)) {
      yawRef.current -= look.x * LOOK_STICK_SPEED * sensitivity * step;
      pitchRef.current = clamp(
        pitchRef.current + look.z * LOOK_STICK_SPEED * 0.7 * sensitivity * step,
        -PITCH_LIMIT,
        PITCH_LIMIT,
      );
    }

    const keys = keysRef.current;
    const stick = moveInputRef.current;
    const forwardInput = clamp(
      (keys.KeyW || keys.ArrowUp ? 1 : 0) -
        (keys.KeyS || keys.ArrowDown ? 1 : 0) +
        stick.z,
      -1,
      1,
    );
    const strafeInput = clamp(
      (keys.KeyD || keys.ArrowRight ? 1 : 0) -
        (keys.KeyA || keys.ArrowLeft ? 1 : 0) +
        stick.x,
      -1,
      1,
    );

    const yaw = yawRef.current;
    const cosYaw = Math.cos(yaw);
    const sinYaw = Math.sin(yaw);
    const crouching =
      !pausedRef.current && Boolean(keys.KeyC || keys.ControlLeft);
    const targetEye = crouching ? CROUCH_EYE_HEIGHT : EYE_HEIGHT;
    eyeHeightRef.current = MathUtils.damp(
      eyeHeightRef.current,
      targetEye,
      12,
      step,
    );

    if (!pausedRef.current) {
      verticalVelocityRef.current -= GRAVITY * step;
      verticalOffsetRef.current += verticalVelocityRef.current * step;
      if (verticalOffsetRef.current <= 0) {
        verticalOffsetRef.current = 0;
        verticalVelocityRef.current = 0;
      }
    }

    const eyeHeight = eyeHeightRef.current + verticalOffsetRef.current;
    const sprint = keys.ShiftLeft || keys.ShiftRight ? SPRINT_MULTIPLIER : 1;
    const startTravelled = travelledRef.current;
    const startLateral = lateralRef.current;

    if (!pausedRef.current && (forwardInput || strafeInput)) {
      const tangent = forwardInput * cosYaw + strafeInput * sinYaw;
      const lateral = -forwardInput * sinYaw + strafeInput * cosYaw;
      const distance =
        moveSpeed * sprint * (crouching ? CROUCH_MULTIPLIER : 1) * step;

      travelledRef.current += tangent * distance;
      lateralRef.current = clampLateral(
        lateralRef.current + lateral * distance,
      );
    }

    const travelled = travelledRef.current;
    const theta = CAMERA_START_ANGLE + travelled / RING_RADIUS;
    const cosLat = Math.cos(ROAD_LATITUDE);
    const sinLat = Math.sin(ROAD_LATITUDE);
    const sin = Math.sin(theta);
    const cos = Math.cos(theta);
    const lateral = lateralRef.current;

    const baseX = RING_RADIUS * sin;
    const baseY = GLOBE_RADIUS * sinLat;
    const baseZ = RING_RADIUS * cos;
    const upX = cosLat * sin;
    const upY = sinLat;
    const upZ = cosLat * cos;
    const rightX = sinLat * sin;
    const rightY = -cosLat;
    const rightZ = sinLat * cos;

    camera.position.set(
      baseX + rightX * lateral + upX * eyeHeight,
      baseY + rightY * lateral + upY * eyeHeight,
      baseZ + rightZ * lateral + upZ * eyeHeight,
    );

    rightVec.set(rightX, rightY, rightZ);
    upVec.set(upX, upY, upZ);
    backVec.set(-cos, 0, sin);
    basis.makeBasis(rightVec, upVec, backVec);
    baseQuaternion.setFromRotationMatrix(basis);
    yawQuaternion.setFromAxisAngle(UP_LOCAL, yaw);
    pitchQuaternion.setFromAxisAngle(RIGHT_LOCAL, pitchRef.current);
    camera.quaternion
      .copy(baseQuaternion)
      .multiply(yawQuaternion)
      .multiply(pitchQuaternion);

    cameraLookRef.current.yaw = yaw;
    cameraLookRef.current.pitch = pitchRef.current;

    const walking =
      !pausedRef.current &&
      (Math.abs(travelledRef.current - startTravelled) > 0.0005 ||
        Math.abs(lateralRef.current - startLateral) > 0.0005);
    if (walking !== walkingRef.current) {
      walkingRef.current = walking;
      walkChangeRef.current?.(walking);
    }

    const current = nearestStop(travelledRef.current);
    if (current.id !== currentStopRef.current) {
      currentStopRef.current = current.id;
      onStopChange(current.id);
    }

    camera.getWorldDirection(lookDirection);

    let focused: RoomId | null = null;
    let bestDot = AIM_THRESHOLD;

    for (const stop of ROAD_STOPS) {
      const anchor = stopSignAnchor(stop, FOCUS_HEIGHT);
      toStop.set(anchor[0], anchor[1], anchor[2]).sub(camera.position);
      const distance = toStop.length();
      if (distance >= FOCUS_RANGE) continue;

      const dot = lookDirection.dot(toStop.normalize());
      if (dot > bestDot) {
        bestDot = dot;
        focused = stop.id;
      }
    }

    if (focused !== focusedStopRef.current) {
      focusedStopRef.current = focused;
      onFocusChange(focused);
    }
  });

  return (
    <>
      <PerspectiveCamera
        ref={cameraRef}
        makeDefault
        fov={fov}
        near={0.08}
        far={900}
      />

      {supportsPointerLock ? (
        <PointerLockControls
          ref={controlsRef}
          selector="#pointer-lock-managed-by-the-canvas"
          pointerSpeed={0}
          onLock={handleLock}
          onUnlock={handleUnlock}
        />
      ) : null}

      {splashes.map((splash) => (
        <SplashMark key={splash.id} splash={splash} onDone={removeSplash} />
      ))}
    </>
  );
}
