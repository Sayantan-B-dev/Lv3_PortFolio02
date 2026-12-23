"use client";

import { Canvas, useThree } from "@react-three/fiber";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { setConsoleFunction } from "three";
import type { MusicTrack } from "@/content/music";
import { CONTENT } from "@/content/config";
import { START_ROOM, type RoomId } from "@/content/rooms";
import type { SpaceId } from "@/content/models";
import { APPROACH_DISTANCE, ROAD_STOPS, getStop, type RoadStop } from "@/content/road";
import { IntroOverlay } from "@/components/IntroOverlay";
import { OptionsDialog } from "@/components/OptionsDialog";
import { OrientationGate, useTouchPortrait } from "@/components/OrientationGate";
import { PauseOverlay } from "@/components/PauseOverlay";
import { ProfileCard } from "@/components/ProfileCard";
import { RoomMap } from "@/components/RoomMap";
import { StopPanel } from "@/components/StopPanel";
import { RenderMetricsBridge, StatsMonitor } from "@/components/StatsMonitor";
import { TouchJoystick } from "@/components/TouchJoystick";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useWorldAssets } from "@/scene/useAssets";
import { useMusic } from "@/scene/useMusic";
import { useSfx } from "@/scene/useSfx";
import { useStamps } from "@/scene/useStamps";
import { PaperWorld } from "./PaperWorld";
import {
  RoadControls,
  type CameraLook,
  type RouteAhead,
} from "./RoadControls";

export type QualityLevel = "low" | "balanced" | "high";

/** Quality only trades resolution, antialiasing, and shader precision. */
const QUALITY_PROFILES: Record<
  QualityLevel,
  {
    dpr: [number, number];
    antialias: boolean;
    precision: "highp" | "mediump";
  }
> = {
  low: { dpr: [0.75, 0.75], antialias: false, precision: "mediump" },
  balanced: { dpr: [1, 1], antialias: true, precision: "highp" },
  high: { dpr: [1.25, 1.5], antialias: true, precision: "highp" },
};

const DEFAULT_SENSITIVITY = 0.7;
const DEFAULT_MOVE_SPEED = 4.2;
/** A thumb on glass wants a firmer stick and a quicker walk than a mouse. */
const TOUCH_SENSITIVITY = 1;
const TOUCH_MOVE_SPEED = 4.5;
const DEFAULT_FOV = 80;
const SKY_IDS: readonly SpaceId[] = [
  "space1",
  "space2",
  "space3",
  "space4",
  "space5",
  "space6",
];

function isCoarsePointer() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(pointer: coarse)").matches
  );
}

function defaultSensitivity() {
  return isCoarsePointer() ? TOUCH_SENSITIVITY : DEFAULT_SENSITIVITY;
}

function defaultMoveSpeed() {
  return isCoarsePointer() ? TOUCH_MOVE_SPEED : DEFAULT_MOVE_SPEED;
}

type WebGLStatus = "checking" | "ready" | "unsupported";

function detectQuality(): QualityLevel {
  if (typeof window === "undefined") return "balanced";

  const memory = (navigator as Navigator & { deviceMemory?: number })
    .deviceMemory;
  const cores = navigator.hardwareConcurrency ?? 4;
  const coarse = window.matchMedia("(pointer: coarse)").matches;

  if (!coarse && (memory ?? 6) >= 4 && cores > 4 && !isSoftwareRenderer()) {
    return "balanced";
  }

  return "low";
}

type WebGLProbe = {
  ok: boolean;
  renderer: string;
};

let cachedProbe: WebGLProbe | null = null;

function probeWebGL(): WebGLProbe {
  if (cachedProbe) return cachedProbe;

  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) {
      cachedProbe = { ok: false, renderer: "" };
      return cachedProbe;
    }

    const extension = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(
      extension
        ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER),
    );

    cachedProbe = { ok: true, renderer };
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    cachedProbe = { ok: false, renderer: "" };
  }

  return cachedProbe;
}

function isSoftwareRenderer() {
  return /swiftshader|llvmpipe|software|basic render/i.test(
    probeWebGL().renderer,
  );
}

function supportsWebGL() {
  return probeWebGL().ok;
}

let cachedWebGLStatus: WebGLStatus | null = null;

function getWebGLStatus(): WebGLStatus {
  if (cachedWebGLStatus) return cachedWebGLStatus;
  cachedWebGLStatus = supportsWebGL() ? "ready" : "unsupported";
  return cachedWebGLStatus;
}

function subscribeToWebGLStatus() {
  return () => {};
}

function getServerWebGLStatus(): WebGLStatus {
  return "checking";
}

let cachedQuality: QualityLevel | null = null;

function getDetectedQuality(): QualityLevel {
  if (!cachedQuality) cachedQuality = detectQuality();
  return cachedQuality;
}

function subscribeToQuality() {
  return () => {};
}

function getServerQuality(): QualityLevel {
  return "balanced";
}

// three r183 deprecates Clock, but @react-three/fiber 9 still builds one per
// Canvas (the world and the profile preview), so the console carries a notice
// we cannot act on. three's own console hook lets us drop that line and keep
// every other three.js warning and error.
const CLOCK_DEPRECATION = "THREE.Clock: This module has been deprecated";

setConsoleFunction((type, message, ...params) => {
  if (message.startsWith(CLOCK_DEPRECATION)) return;
  if (type === "error") console.error(message, ...params);
  else if (type === "warn") console.warn(message, ...params);
  else console.log(message, ...params);
});

type SceneRootProps = {
  musicTracks: readonly MusicTrack[];
};

export default function SceneRoot({ musicTracks }: SceneRootProps) {
  const [activeStop, setActiveStop] = useState<RoomId>(START_ROOM);
  const [focusedStopId, setFocusedStopId] = useState<RoomId | null>(null);
  const [openStopId, setOpenStopId] = useState<RoomId | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [introFaded, setIntroFaded] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [sensitivity, setSensitivity] = useState(defaultSensitivity);
  const [moveSpeed, setMoveSpeed] = useState(defaultMoveSpeed);
  const [fov, setFov] = useState(DEFAULT_FOV);
  const [qualityOverride, setQualityOverride] =
    useState<QualityLevel | null>(null);
  const [sky, setSky] = useState<SpaceId>("space1");
  const [recentreKey, setRecentreKey] = useState(0);
  const [mapOpen, setMapOpen] = useState(false);
  const [wipeKey, setWipeKey] = useState(0);
  const [arrival, setArrival] = useState<{
    id: RoomId;
    key: number;
  } | null>(null);
  const [route, setRoute] = useState<RouteAhead | null>(null);

  const travelledRef = useRef(0);
  const mapOpenRef = useRef(false);
  const openStopRef = useRef<RoomId | null>(null);
  const cameraLookRef = useRef<CameraLook>({ yaw: 0, pitch: 0 });
  const moveInputRef = useRef({ x: 0, z: 0 });
  const lookInputRef = useRef({ x: 0, z: 0 });
  const lockRequestRef = useRef<((force?: boolean) => void) | null>(null);
  const touchActionRef = useRef<{
    jump: () => void;
    crouch: (active: boolean) => void;
  } | null>(null);
  const lastUnlockAt = useRef(0);
  const introTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const portraitSeen = useRef(false);

  const webglStatus = useSyncExternalStore(
    subscribeToWebGLStatus,
    getWebGLStatus,
    getServerWebGLStatus,
  );
  const detectedQuality = useSyncExternalStore(
    subscribeToQuality,
    getDetectedQuality,
    getServerQuality,
  );
  const quality = qualityOverride ?? detectedQuality;
  const portrait = useTouchPortrait();
  const assets = useWorldAssets(webglStatus === "ready" && !portrait);
  const assetsReady = assets.ready;
  const music = useMusic(musicTracks, assetsReady);
  const { setWalkingActive, playDoor, playBook } = useSfx();
  const { stamps, stamp } = useStamps();

  useEffect(() => {
    if (portrait) {
      portraitSeen.current = true;
      return;
    }
    if (!portraitSeen.current) return;

    portraitSeen.current = false;
    if (
      document.fullscreenElement ||
      (document as Document & { webkitFullscreenElement?: Element | null })
        .webkitFullscreenElement
    ) {
      return;
    }
    window.location.reload();
  }, [portrait]);

  const coarsePointer = isCoarsePointer();
  const paused =
    optionsOpen ||
    mapOpen ||
    openStopId !== null ||
    (!coarsePointer && !isLocked);

  const openMap = useCallback(() => {
    if (mapOpenRef.current || openStopRef.current) return;
    mapOpenRef.current = true;
    setMapOpen(true);
    setFocusedStopId(null);
    if (document.pointerLockElement) document.exitPointerLock();
  }, []);

  const closeMap = useCallback(() => {
    if (!mapOpenRef.current) return;
    mapOpenRef.current = false;
    setMapOpen(false);
    lockRequestRef.current?.(true);
  }, []);

  const openStop = useCallback(
    (id: RoomId) => {
      if (openStopRef.current || mapOpenRef.current) return;
      playBook();
      stamp(id);
      openStopRef.current = id;
      setOpenStopId(id);
      setFocusedStopId(null);
      if (document.pointerLockElement) document.exitPointerLock();
    },
    [playBook, stamp],
  );

  const closeStop = useCallback(() => {
    if (!openStopRef.current) return;
    openStopRef.current = null;
    setOpenStopId(null);
    lockRequestRef.current?.(true);
  }, []);

  const travelTo = useCallback(
    (target: RoomId) => {
      openStopRef.current = null;
      setOpenStopId(null);
      mapOpenRef.current = false;
      setMapOpen(false);
      setFocusedStopId(null);
      playDoor();
      setWipeKey((key) => key + 1);
      setArrival((current) => ({
        id: target,
        key: (current?.key ?? 0) + 1,
      }));
      travelledRef.current = getStop(target).distance - APPROACH_DISTANCE;
      setActiveStop(target);
      setRecentreKey((key) => key + 1);
      lockRequestRef.current?.(true);
    },
    [playDoor],
  );

  const handleMapSelect = useCallback(
    (target: RoomId) => {
      if (target === activeStop) {
        mapOpenRef.current = false;
        setMapOpen(false);
        setRecentreKey((key) => key + 1);
        lockRequestRef.current?.(true);
        return;
      }
      travelTo(target);
    },
    [activeStop, travelTo],
  );

  useEffect(() => {
    return () => {
      if (introTimer.current) clearTimeout(introTimer.current);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "m" || event.key === "M") {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const target = event.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable)
        ) {
          return;
        }
        if (optionsOpen || openStopRef.current) return;

        event.preventDefault();
        if (mapOpenRef.current) closeMap();
        else openMap();
        return;
      }

      if (event.key === "y" || event.key === "Y") {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const target = event.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable)
        ) {
          return;
        }
        event.preventDefault();
        setSky((current) => {
          const choices = SKY_IDS.filter((id) => id !== current);
          return choices[Math.floor(Math.random() * choices.length)];
        });
        return;
      }

      if (event.key !== "Escape") return;

      if (openStopRef.current) {
        event.preventDefault();
        closeStop();
        return;
      }

      if (mapOpenRef.current) {
        event.preventDefault();
        closeMap();
        return;
      }

      if (document.pointerLockElement) return;
      if (Date.now() - lastUnlockAt.current < 600) return;

      event.preventDefault();

      if (optionsOpen) {
        setOptionsOpen(false);
        return;
      }

      setOptionsOpen(true);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeMap, closeStop, openMap, optionsOpen]);

  const stop = getStop(activeStop);
  const focusedStop = focusedStopId ? getStop(focusedStopId) : null;
  const openStopData = openStopId ? getStop(openStopId) : null;

  const handleSceneWarm = useCallback(() => {
    setSceneReady(true);
    if (introTimer.current) clearTimeout(introTimer.current);
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    introTimer.current = setTimeout(
      () => setIntroFaded(true),
      reduceMotion ? 60 : 560,
    );
  }, []);

  const handleLockChange = useCallback((locked: boolean) => {
    setIsLocked(locked);
    if (locked) return;

    lastUnlockAt.current = Date.now();
    if (openStopRef.current || mapOpenRef.current) return;
    setOptionsOpen(true);
  }, []);

  const handleOpenLink = useCallback((href: string) => {
    if (document.pointerLockElement) document.exitPointerLock();
    if (href.startsWith("mailto:")) {
      window.location.href = href;
      return;
    }
    window.open(href, "_blank", "noopener,noreferrer");
  }, []);

  const handleCloseOptions = useCallback(() => {
    setOptionsOpen(false);
    lockRequestRef.current?.(true);
  }, []);

  const movementHint = CONTENT.ui.hud.movementFine;

  if (portrait) {
    return (
      <div
        className="relative h-full w-full"
        data-quality={quality}
        onContextMenu={(event) => event.preventDefault()}
      >
        <OrientationGate />
      </div>
    );
  }

  return (
    <div
      className="relative h-full w-full"
      data-quality={quality}
      onContextMenu={(event) => event.preventDefault()}
    >
      {webglStatus === "unsupported" ? (
        <WebGLFallback />
      ) : (
        <>
          {webglStatus === "ready" && assetsReady ? (
            <ErrorBoundary fallback={<WebGLFallback />}>
              <Canvas
                id="world-canvas"
                shadows={false}
                dpr={QUALITY_PROFILES[quality].dpr}
                gl={{
                  antialias: QUALITY_PROFILES[quality].antialias,
                  precision: QUALITY_PROFILES[quality].precision,
                  powerPreference: "high-performance",
                }}
                fallback={<WebGLFallback />}
              >
                <Warmup onWarm={handleSceneWarm} />
                <PaperWorld
                  focusedStopId={focusedStopId}
                  onOpenStop={openStop}
                  paused={paused}
                  sky={sky}
                />
                <RoadControls
                  travelledRef={travelledRef}
                  onEnter={openStop}
                  onFocusChange={setFocusedStopId}
                  onStopChange={setActiveStop}
                  onRouteChange={setRoute}
                  onLockChange={handleLockChange}
                  sensitivity={sensitivity}
                  moveSpeed={moveSpeed}
                  recentreKey={recentreKey}
                  paused={paused}
                  fov={fov}
                  onWalkChange={setWalkingActive}
                  cameraLookRef={cameraLookRef}
                  lockRequestRef={lockRequestRef}
                  touchActionRef={touchActionRef}
                  moveInputRef={moveInputRef}
                  lookInputRef={lookInputRef}
                />
                <RenderMetricsBridge />
              </Canvas>
            </ErrorBoundary>
          ) : (
            <LoadingWorld stop={stop} />
          )}

          {sceneReady ? (
            <div
              className={`pointer-events-none absolute inset-0 z-20 ${
                coarsePointer ? "hud-pad-touch" : "hud-pad-pointer"
              }`}
            >
              <header className="flex items-start justify-between gap-2">
                <div
                  className={`glass-chip rounded-lg ${
                    coarsePointer ? "px-2.5 py-1.5" : "px-4 py-3"
                  }`}
                >
                  <WorldHeader stop={stop} compact={coarsePointer} />
                </div>

                <div className="flex flex-col items-end gap-1.5">
                  <div
                    className={`glass-chip flex flex-col items-end rounded-lg ${
                      coarsePointer ? "gap-1 px-2 py-1.5" : "gap-1.5 px-3 py-2"
                    }`}
                  >
                    <ol
                      className={`flex items-center ${
                        coarsePointer ? "gap-1.5" : "gap-2"
                      }`}
                      aria-label={CONTENT.ui.hud.roomProgressAria}
                    >
                      {ROAD_STOPS.map((roadStop) => {
                        const active = roadStop.id === activeStop;
                        const visited = stamps.includes(roadStop.id);
                        return (
                        <li
                          key={roadStop.id}
                          aria-current={active ? "step" : undefined}
                        >
                          <span className="sr-only">
                            {roadStop.room.title}
                          </span>
                          <span
                            aria-hidden
                            className={`block rounded-sm transition-colors ${
                              coarsePointer ? "h-1 w-4" : "h-1.5 w-6"
                            } ${
                              active
                                ? "bg-white"
                                : visited
                                  ? "bg-white/70"
                                  : "bg-white/25"
                            }`}
                          />
                        </li>
                        );
                      })}
                    </ol>
                    <p
                      className={`font-medium uppercase tracking-[0.24em] text-white/55 ${
                        coarsePointer ? "text-[0.65rem]" : "text-[0.75rem]"
                      }`}
                    >
                      {CONTENT.ui.hud.roomOf(
                        stop.index + 1,
                        ROAD_STOPS.length,
                      )}{" · "}
                      {CONTENT.ui.hud.stamped(stamps.length, ROAD_STOPS.length)}
                    </p>
                    {route ? (
                      <p
                        className={`font-medium uppercase tracking-[0.18em] text-white/45 ${
                          coarsePointer ? "text-[0.6rem]" : "text-[0.7rem]"
                        }`}
                      >
                        {CONTENT.ui.hud.nextStop(
                          getStop(route.nextStop).room.title,
                          route.metres,
                        )}
                        {route.lap > 1
                          ? ` · ${CONTENT.ui.hud.lap(route.lap)}`
                          : null}
                      </p>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    onClick={openMap}
                    aria-label={CONTENT.ui.map.openAria}
                    className={`pointer-events-auto glass-chip rounded-md font-semibold uppercase tracking-[0.2em] text-white/80 transition hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                      coarsePointer
                        ? "px-2.5 py-1.5 text-[0.6rem]"
                        : "px-3 py-2 text-[0.68rem]"
                    }`}
                  >
                    {CONTENT.ui.map.open}
                  </button>
                </div>
              </header>

              {isLocked || (coarsePointer && !paused) ? (
                <div
                  aria-hidden
                  className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white ring-4 ring-black/40"
                />
              ) : null}

              {focusedStop && !paused ? (
                <div className="glass-chip absolute left-1/2 top-[56%] w-max max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-md px-4 py-2 text-center text-sm font-medium text-white shadow-lg">
                  {coarsePointer ? (
                    <>Tap {focusedStop.room.title} to open</>
                  ) : (
                    <>
                      {CONTENT.ui.hud.doorPress}{" "}
                      <span className="font-semibold">E</span>{" "}
                      {CONTENT.ui.hud.doorToEnter} {focusedStop.room.title}
                    </>
                  )}
                </div>
              ) : null}

              {coarsePointer ? (
                <>
                  <div className="pointer-events-auto absolute hud-thumb-left">
                    <TouchJoystick
                      inputRef={moveInputRef}
                      label={CONTENT.ui.touch.move}
                      disabled={paused}
                    />
                  </div>

                  <div className="pointer-events-auto absolute bottom-28 right-20 z-30 flex flex-col gap-2">
                    <button
                      type="button"
                      disabled={paused}
                      onPointerDown={(event) => {
                        event.preventDefault();
                        touchActionRef.current?.jump();
                      }}
                      className="h-12 w-14 rounded-lg border border-white/50 bg-black/45 text-[0.6rem] font-bold uppercase tracking-[0.14em] text-white backdrop-blur transition active:scale-95 disabled:opacity-40"
                    >
                      {CONTENT.ui.touch.jump}
                    </button>
                    <button
                      type="button"
                      disabled={paused}
                      onPointerDown={(event) => {
                        event.preventDefault();
                        touchActionRef.current?.crouch(true);
                      }}
                      onPointerUp={() => touchActionRef.current?.crouch(false)}
                      onPointerCancel={() => touchActionRef.current?.crouch(false)}
                      onPointerLeave={() => touchActionRef.current?.crouch(false)}
                      className="h-12 w-14 rounded-lg border border-white/50 bg-black/45 text-[0.6rem] font-bold uppercase tracking-[0.14em] text-white backdrop-blur transition active:scale-95 disabled:opacity-40"
                    >
                      {CONTENT.ui.touch.crouch}
                    </button>
                  </div>

                  <div className="absolute hud-thumb-right flex items-end gap-3">
                    <div className="pointer-events-auto">
                      <TouchJoystick
                        inputRef={lookInputRef}
                        label={CONTENT.ui.touch.look}
                        disabled={paused}
                      />
                    </div>
                    <div className="pointer-events-auto">
                      <ProfileCard
                        onOpenOptions={() => setOptionsOpen(true)}
                        compact
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div className="absolute inset-x-0 bottom-0 flex items-end gap-3 hud-bottom-bar">
                  <div className="hidden shrink-0 lg:block lg:w-80">
                    <StatsMonitor />
                  </div>

                  <div className="flex flex-1 flex-col items-center gap-3">
                    <p className="glass-chip hidden rounded-md px-3 py-1 text-center text-xs tracking-wide text-white/70 sm:block">
                      {movementHint}
                    </p>
                  </div>

                  <div className="w-56 shrink-0 sm:w-64 lg:w-80">
                    <ProfileCard onOpenOptions={() => setOptionsOpen(true)} />
                  </div>
                </div>
              )}
            </div>
          ) : null}

          <IntroOverlay
            visible={!sceneReady}
            progress={assets.percent}
            completed={assets.completed}
            total={assets.count}
            current={assets.current}
          />

          {wipeKey > 0 ? (
            <div key={wipeKey} aria-hidden className="travel-wipe" />
          ) : null}

          {arrival ? (
            <div
              key={arrival.key}
              aria-hidden
              onAnimationEnd={() => setArrival(null)}
              className="arrival-card"
            >
              <p className="font-mono text-[0.6rem] font-bold uppercase tracking-[0.3em] text-[#181818]/70">
                Stop {String(getStop(arrival.id).number).padStart(2, "0")}
              </p>
              <p className="mt-1 font-display text-2xl leading-none text-[#181818] sm:text-3xl">
                {getStop(arrival.id).room.title}
              </p>
            </div>
          ) : null}

          {openStopData ? (
            <StopPanel
              stop={openStopData}
              stamped={stamps.includes(openStopData.id)}
              onClose={closeStop}
              onOpenLink={handleOpenLink}
              onTravel={travelTo}
            />
          ) : null}

          {sceneReady &&
          introFaded &&
          !optionsOpen &&
          !mapOpen &&
          !openStopId &&
          !isLocked &&
          !coarsePointer ? (
            <PauseOverlay
              onResume={() => lockRequestRef.current?.()}
              onOpenMenu={() => setOptionsOpen(true)}
            />
          ) : null}

          {sceneReady && mapOpen ? (
            <RoomMap
              current={activeStop}
              stamps={stamps}
              onSelect={handleMapSelect}
              onClose={closeMap}
            />
          ) : null}

          {sceneReady ? (
            <OptionsDialog
              room={stop.room}
              open={optionsOpen}
              sensitivity={sensitivity}
              moveSpeed={moveSpeed}
              fov={fov}
              quality={quality}
              sky={sky}
              coarsePointer={coarsePointer}
              musicTitle={music.track.title}
              musicPlaying={music.playing}
              musicMuted={music.muted}
              musicVolume={music.volume}
              musicCurrentTime={music.currentTime}
              musicDuration={music.duration}
              onMusicPrevious={music.previous}
              onMusicTogglePlay={music.togglePlay}
              onMusicNext={music.next}
              onMusicToggleMute={music.toggleMute}
              onMusicVolumeChange={music.setVolume}
              onMusicSeek={music.seek}
              onSensitivityChange={setSensitivity}
              onMoveSpeedChange={setMoveSpeed}
              onFovChange={setFov}
              onQualityChange={setQualityOverride}
              onSkyChange={setSky}
              onRecentre={() => setRecentreKey((key) => key + 1)}
              onReset={() => {
                setSensitivity(defaultSensitivity());
                setMoveSpeed(defaultMoveSpeed());
                setFov(DEFAULT_FOV);
                setQualityOverride(null);
                setSky("space1");
              }}
              onClose={handleCloseOptions}
            />
          ) : null}
        </>
      )}
    </div>
  );
}

function Warmup({ onWarm }: { onWarm: () => void }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);

  useEffect(() => {
    try {
      gl.compile(scene, camera);
    } catch {
      // Compilation is best-effort; the first real frame reports the error.
    }

    let frame = 0;
    let raf = 0;
    const tick = () => {
      frame += 1;
      if (frame >= 3) {
        onWarm();
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [gl, scene, camera, onWarm]);

  return null;
}

function WorldHeader({
  stop,
  compact = false,
}: {
  stop: RoadStop;
  compact?: boolean;
}) {
  return (
    <>
      <p
        className={`font-semibold uppercase text-white ${
          compact
            ? "text-[0.65rem] tracking-[0.2em]"
            : "text-[0.75rem] tracking-[0.32em]"
        }`}
      >
        {CONTENT.profile.role}
      </p>
      <p
        className={`text-white/65 ${
          compact ? "mt-0.5 text-[0.7rem]" : "mt-1 text-sm"
        }`}
      >
        {stop.room.eyebrow}
      </p>
      <p
        className={`mt-0.5 font-display leading-tight text-white ${
          compact ? "text-sm" : "text-lg"
        }`}
      >
        {stop.room.title}
      </p>
    </>
  );
}

function LoadingWorld({ stop }: { stop: RoadStop }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-[#dedbd2] px-6 text-center text-[#181818]">
      <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#181818]/60">
        {stop.room.eyebrow}
      </p>
      <p className="font-display text-3xl">{stop.room.title}</p>
    </div>
  );
}

function WebGLFallback() {
  return (
    <div className="flex h-full flex-col items-center justify-center bg-[#181818] px-6 text-center text-white">
      <div className="max-w-sm space-y-3">
        <p className="font-display text-3xl">WebGL is unavailable</p>
        <p className="text-sm leading-6 text-white/70">
          This experience needs WebGL. Enable hardware acceleration or try a
          current browser, then reload the page.
        </p>
      </div>
    </div>
  );
}
