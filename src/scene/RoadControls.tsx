"use client";

import { PerspectiveCamera, PointerLockControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  MathUtils,
  Matrix4,
  Quaternion,
  Vector3,
  type PerspectiveCamera as ThreePerspectiveCamera,
} from "three";
import type { PointerLockControls as PointerLockControlsImpl } from "three-stdlib";
import {
  CAMERA_START_ANGLE,
  EYE_HEIGHT,
  GLOBE_RADIUS,
  LOOP_LENGTH,
  RING_RADIUS,
  ROAD_LATITUDE,
  ROAD_STOPS,
  clampLateral,
  lapNumber,
  nearestStop,
  signedDistanceTo,
  stopSignAnchor,
  type RoadStop,
} from "@/content/road";
import type { CatControls } from "./RoadCats";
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
// The platform centre is 6.8 m off the road. Limit approach along the road too.
const FOCUS_RANGE = 8.6;
const APPROACH_RANGE = 4.5;
const FOCUS_HEIGHT = 3.4;
const AIM_THRESHOLD = 0.9;
/** Chrome silently ignores lock requests for ~1s after Esc released the pointer. */
const LOCK_COOLDOWN_MS = 1300;
/** Walk bob: two footfalls per stride, small enough to read as footsteps, not shake. */
const BOB_LIFT = 0.042;
const BOB_SWAY = 0.026;
const BOB_STRIDE = 1.9;

export type CameraLook = {
  yaw: number;
  pitch: number;
};

export type RouteAhead = {
  nextStop: RoomId;
  /** Rounded to 5 m so the HUD updates a few times a second, not every frame. */
  metres: number;
  lap: number;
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
  "ControlLeft",
]);

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

type RoadControlsProps = {
  catControls: CatControls;
  travelledRef: { current: number };
  sprintBlur: { current: HTMLDivElement | null };
  onEnter: (id: RoomId) => void;
  onFocusChange: (id: RoomId | null) => void;
  onStopChange: (id: RoomId) => void;
  onRouteChange?: (route: RouteAhead) => void;
  onLockChange: (locked: boolean) => void;
  sensitivity: number;
  moveSpeed: number;
  recentreKey: number;
  paused: boolean;
  fov: number;
  onWalkChange?: (walking: boolean) => void;
  cameraLookRef: { current: CameraLook };
  lockRequestRef: { current: ((force?: boolean) => void) | null };
  touchActionRef: {
    current: {
      jump: () => void;
      crouch: (active: boolean) => void;
    } | null;
  };
  moveInputRef: { current: { x: number; z: number } };
  lookInputRef: { current: { x: number; z: number } };
};

export function RoadControls({
  travelledRef,
  sprintBlur,
  catControls,
  onEnter,
  onFocusChange,
  onStopChange,
  onRouteChange,
  onLockChange,
  sensitivity,
  moveSpeed,
  recentreKey,
  paused,
  fov,
  onWalkChange,
  cameraLookRef,
  lockRequestRef,
  touchActionRef,
  moveInputRef,
  lookInputRef,
}: RoadControlsProps) {
  const gl = useThree((state) => state.gl);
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
  const routeChangeRef = useRef(onRouteChange);
  const routeTimerRef = useRef(0);
  const routeKeyRef = useRef("");
  const verticalOffsetRef = useRef(0);
  const verticalVelocityRef = useRef(0);
  const eyeHeightRef = useRef(EYE_HEIGHT);
  const bobPhaseRef = useRef(0);
  const bobWeightRef = useRef(0);
  const landingDipRef = useRef(0);

  const reduceMotion = useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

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
    routeChangeRef.current = onRouteChange;
  }, [onRouteChange]);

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

  useEffect(() => {
    touchActionRef.current = {
      jump: () => {
        if (pausedRef.current) return;
        if (
          verticalOffsetRef.current <= 0.001 &&
          !keysRef.current.touchCrouch &&
          !keysRef.current.ControlLeft
        ) {
          verticalVelocityRef.current = JUMP_SPEED;
        }
      },
      crouch: (active: boolean) => {
        keysRef.current.touchCrouch = active;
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
          !keysRef.current.touchCrouch &&
          !keysRef.current.ControlLeft
        ) {
          verticalVelocityRef.current = JUMP_SPEED;
        }
        return;
      }

      if (event.code === "KeyE" && catControls.current?.("pick")) {
        event.preventDefault();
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
  }, [tryEnter, catControls]);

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
        const stop = focusedStopRef.current;
        if (stop) onEnter(stop);
        return;
      }

      requestLock();
    };

    const handleCatClick = (event: MouseEvent) => {
      if (pausedRef.current || !document.pointerLockElement) return;
      if (event.type === "pointerdown" && event.button !== 2) return;
      if (event.type === "click" && event.button !== 0) return;
      const handled = event.type === "pointerdown"
        ? catControls.current?.("throw")
        : catControls.current?.("pick") || catControls.current?.("pet");
      if (handled) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    window.addEventListener("pointerdown", handleCatClick, true);
    window.addEventListener("click", handleCatClick, true);
    window.addEventListener("click", handleClick);
    return () => {
      window.removeEventListener("pointerdown", handleCatClick, true);
      window.removeEventListener("click", handleCatClick, true);
      window.removeEventListener("click", handleClick);
    };
  }, [catControls, gl, onEnter, requestLock]);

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
      !pausedRef.current && Boolean(keys.touchCrouch || keys.ControlLeft);
    const targetEye = crouching ? CROUCH_EYE_HEIGHT : EYE_HEIGHT;
    eyeHeightRef.current = MathUtils.damp(
      eyeHeightRef.current,
      targetEye,
      12,
      step,
    );

    if (!pausedRef.current) {
      const fallSpeed = -verticalVelocityRef.current;
      verticalVelocityRef.current -= GRAVITY * step;
      verticalOffsetRef.current += verticalVelocityRef.current * step;
      if (verticalOffsetRef.current <= 0) {
        if (fallSpeed > 1 && !reduceMotion) {
          landingDipRef.current = Math.min(0.1, fallSpeed * 0.013);
        }
        verticalOffsetRef.current = 0;
        verticalVelocityRef.current = 0;
      }
    }

    const eyeHeight = eyeHeightRef.current + verticalOffsetRef.current;
    const sprint = keys.ShiftLeft || keys.ShiftRight ? SPRINT_MULTIPLIER : 1;
    const startTravelled = travelledRef.current;
    const startLateral = lateralRef.current;

    const travelled = startTravelled;
    const lateral = startLateral;

    if (!pausedRef.current && (forwardInput || strafeInput)) {
      const tangent = forwardInput * cosYaw + strafeInput * sinYaw;
      const sideways = -forwardInput * sinYaw + strafeInput * cosYaw;
      const distance =
        moveSpeed * sprint * (crouching ? CROUCH_MULTIPLIER : 1) * step;

      travelledRef.current += tangent * distance;
      lateralRef.current = clampLateral(
        lateralRef.current + sideways * distance,
      );
    }

    const theta = CAMERA_START_ANGLE + travelled / RING_RADIUS;
    const cosLat = Math.cos(ROAD_LATITUDE);
    const sinLat = Math.sin(ROAD_LATITUDE);
    const sin = Math.sin(theta);
    const cos = Math.cos(theta);

    const baseX = RING_RADIUS * sin;
    const baseY = GLOBE_RADIUS * sinLat;
    const baseZ = RING_RADIUS * cos;
    const upX = cosLat * sin;
    const upY = sinLat;
    const upZ = cosLat * cos;
    const rightX = sinLat * sin;
    const rightY = -cosLat;
    const rightZ = sinLat * cos;

    // The bob reads the distance actually covered this frame, so the head only
    // rises when the visitor walks and settles when they stop.
    const travelledStep = travelledRef.current - startTravelled;
    const lateralStep = lateralRef.current - startLateral;
    const distanceStep = Math.hypot(travelledStep, lateralStep);
    const walkingNow =
      !pausedRef.current && distanceStep > 0.0005 && !crouching;

    bobWeightRef.current = MathUtils.damp(
      bobWeightRef.current,
      reduceMotion || !walkingNow ? 0 : Math.min(1, distanceStep / (step * 2)),
      9,
      step,
    );
    if (walkingNow) bobPhaseRef.current += distanceStep * BOB_STRIDE;
    landingDipRef.current = MathUtils.damp(landingDipRef.current, 0, 10, step);

    const blur = sprintBlur.current;
    if (blur) {
      const active = !reduceMotion && walkingNow && sprint > 1;
      if (blur.classList.contains("active") !== active) {
        blur.classList.toggle("active", active);
      }
    }
    const bobWeight = bobWeightRef.current;
    const bobLift =
      Math.abs(Math.sin(bobPhaseRef.current)) * BOB_LIFT * bobWeight -
      landingDipRef.current;
    const bobSway = Math.sin(bobPhaseRef.current * 0.5) * BOB_SWAY * bobWeight;

    camera.position.set(
      baseX + rightX * (lateral + bobSway) + upX * (eyeHeight + bobLift),
      baseY + rightY * (lateral + bobSway) + upY * (eyeHeight + bobLift),
      baseZ + rightZ * (lateral + bobSway) + upZ * (eyeHeight + bobLift),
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

    let focused: RoomId | null = null;
    if (!pausedRef.current && Math.abs(signedDistanceTo(travelledRef.current, current)) <= APPROACH_RANGE) {
      camera.getWorldDirection(lookDirection);
      toStop.set(...stopSignAnchor(current, FOCUS_HEIGHT)).sub(camera.position);
      if (toStop.lengthSq() <= FOCUS_RANGE ** 2 && lookDirection.dot(toStop.normalize()) > AIM_THRESHOLD) {
        focused = current.id;
      }
    }

    if (focused !== focusedStopRef.current) {
      focusedStopRef.current = focused;
      onFocusChange(focused);
    }

    routeTimerRef.current += step;
    if (routeTimerRef.current < 0.3) return;
    routeTimerRef.current = 0;

    let next: RoadStop = ROAD_STOPS[0];
    let nextMetres = Number.POSITIVE_INFINITY;
    for (const stop of ROAD_STOPS) {
      const delta = signedDistanceTo(travelledRef.current, stop);
      const metres = delta > 1 ? delta : delta + LOOP_LENGTH;
      if (metres < nextMetres) {
        nextMetres = metres;
        next = stop;
      }
    }

    const metres = Math.max(5, Math.round(nextMetres / 5) * 5);
    const lap = lapNumber(travelledRef.current) + 1;
    const key = `${next.id}:${metres}:${lap}`;
    if (key === routeKeyRef.current) return;
    routeKeyRef.current = key;
    routeChangeRef.current?.({ nextStop: next.id, metres, lap });
  });

  return (
    <>
      <PerspectiveCamera
        ref={cameraRef}
        makeDefault
        fov={fov}
        near={0.08}
        far={4000}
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
    </>
  );
}
