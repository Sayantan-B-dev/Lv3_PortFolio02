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
import { APPROACH_DISTANCE, ROAD_STOPS, getStop, type RoadStop } from "@/content/road";
import { IntroOverlay } from "@/components/IntroOverlay";
import { ControlGuide, OptionsDialog } from "@/components/OptionsDialog";
import { OrientationGate, useTouchPortrait } from "@/components/OrientationGate";
import { PauseOverlay } from "@/components/PauseOverlay";
import { ProfileCard } from "@/components/ProfileCard";
import { RoomMap } from "@/components/RoomMap";
import { StopPanel } from "@/components/StopPanel";
import { RenderMetricsBridge, StatsMonitor } from "@/components/StatsMonitor";
import { TouchJoystick } from "@/components/TouchJoystick";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useWorldAssets } from "@/scene/useAssets";
import { DEFAULT_MUSIC_VOLUME, useMusic } from "@/scene/useMusic";
import { DEFAULT_SFX_VOLUME, useSfx } from "@/scene/useSfx";
import { useStamps } from "@/scene/useStamps";
import { RoadCats, type CatAction } from "./RoadCats";
import { PaperWorld } from "./PaperWorld";
import {
  RoadControls,
  type CameraLook,
  type RouteAhead,
} from "./RoadControls";

export type QualityLevel = "low" | "balanced" | "high";

/** Low quality also skips fine surface detail and airborne dust. */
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

  if (isSoftwareRenderer() || (memory ?? (coarse ? 4 : 6)) <= 4 || cores <= 4) {
    return "low";
  }

  if (!coarse && (memory ?? 6) >= 8 && cores >= 8) return "high";

  return "balanced";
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
  const [guideOpen, setGuideOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [sensitivity, setSensitivity] = useState(defaultSensitivity);
  const [moveSpeed, setMoveSpeed] = useState(defaultMoveSpeed);
  const [fov, setFov] = useState(DEFAULT_FOV);
  const [qualityOverride, setQualityOverride] =
    useState<QualityLevel | null>(null);
  const [night, setNight] = useState(false);
  const [recentreKey, setRecentreKey] = useState(0);
  const [mapOpen, setMapOpen] = useState(false);
  const [wipeKey, setWipeKey] = useState(0);
  const [arrival, setArrival] = useState<{
    id: RoomId;
    key: number;
  } | null>(null);
  const [route, setRoute] = useState<RouteAhead | null>(null);

  const catControls = useRef<((action: CatAction) => boolean) | null>(null);
  const catPrompt = useRef<HTMLDivElement>(null);
  const travelledRef = useRef(0);
  const sprintBlur = useRef<HTMLDivElement>(null);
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
  const {
    setWalkingActive,
    setAlarmActive,
    playDoor,
    playStation,
    playPick,
    playPet,
    playThrow,
    playInteract,
    volume: sfxVolume,
    setVolume: setSfxVolume,
  } = useSfx();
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
  const panelOpen = optionsOpen || mapOpen || openStopId !== null;
  const paused = guideOpen || panelOpen || (!coarsePointer && !isLocked);

  useEffect(() => {
    setAlarmActive(Boolean(focusedStopId && !paused));
  }, [focusedStopId, paused, setAlarmActive]);

  const handleCatAction = useCallback(
    (action: CatAction) => {
      if (action === "pick") playPick();
      else if (action === "pet") playPet();
      else playThrow();
    },
    [playPet, playPick, playThrow],
  );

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
      if (paused || id !== focusedStopId || openStopRef.current || mapOpenRef.current) return;
      playStation();
      stamp(id);
      openStopRef.current = id;
      setOpenStopId(id);
      setFocusedStopId(null);
      if (document.pointerLockElement) document.exitPointerLock();
    },
    [focusedStopId, paused, playStation, stamp],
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
      const key = event.key.toLowerCase();
      if (["m", "c", "r", "y"].includes(key)) {
        if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
        const target = event.target as HTMLElement | null;
        if (target?.matches("input, textarea, select") || target?.isContentEditable) return;
        if (openStopRef.current) return;
        event.preventDefault();
        if (key === "m") {
          setGuideOpen(false);
          mapOpenRef.current = false;
          setMapOpen(false);
          setOptionsOpen(!optionsOpen);
          if (optionsOpen) lockRequestRef.current?.(true);
          else if (document.pointerLockElement) document.exitPointerLock();
        } else if (key === "y") {
          setNight((current) => !current);
        } else if (!optionsOpen && key === "r") {
          setGuideOpen(false);
          if (mapOpenRef.current) closeMap();
          else openMap();
        } else if (!optionsOpen && !mapOpenRef.current && key === "c") {
          setGuideOpen((open) => !open);
        }
        return;
      }

      if (event.key !== "Escape") return;
      if (guideOpen) {
        setGuideOpen(false);
        return;
      }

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
  }, [closeMap, closeStop, openMap, optionsOpen, guideOpen]);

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

    setGuideOpen(false);
    lastUnlockAt.current = Date.now();
    if (openStopRef.current || mapOpenRef.current) return;
    setOptionsOpen(true);
  }, []);

  const handleOpenLink = useCallback((href: string) => {
    playInteract();
    if (document.pointerLockElement) document.exitPointerLock();
    if (href.startsWith("mailto:")) {
      window.location.href = href;
      return;
    }
    window.open(href, "_blank", "noopener,noreferrer");
  }, [playInteract]);

  const handleCloseOptions = useCallback(() => {
    setOptionsOpen(false);
    lockRequestRef.current?.(true);
  }, []);

  const movementHint = CONTENT.ui.hud.movementFine;

  if (portrait) {
    return (
      <div
        className="scene-root"
        data-quality={quality}
        onContextMenu={(event) => event.preventDefault()}
      >
        <OrientationGate />
      </div>
    );
  }

  return (
    <div
      className="scene-root"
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
                  lowQuality={quality === "low"}
                  focusedStopId={focusedStopId}
                  onOpenStop={openStop}
                  paused={panelOpen}
                  night={night}
                />
                <RoadControls
                  catControls={catControls}
                  sprintBlur={sprintBlur}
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
                <RoadCats
                  paused={paused}
                  controls={catControls}
                  prompt={catPrompt}
                  onAction={handleCatAction}
                />
                <RenderMetricsBridge />
              </Canvas>
              {quality !== "low" && <div ref={sprintBlur} className="sprint-blur" aria-hidden />}
            </ErrorBoundary>
          ) : (
            <LoadingWorld stop={stop} />
          )}

          {sceneReady ? (
            <div
              className={`scene-hud ${
                coarsePointer ? "hud-pad-touch" : "hud-pad-pointer"
              }`}
            >
              <header className="hud-header">
                <div
                  className={`glass-chip hud-world-chip${
                    coarsePointer ? " is-compact" : ""
                  }`}
                >
                  <WorldHeader stop={stop} compact={coarsePointer} />
                </div>

                <div className="hud-status">
                  <div
                    className={`glass-chip hud-progress-chip${
                      coarsePointer ? " is-compact" : ""
                    }`}
                  >
                    <ol
                      className={`hud-progress-list${
                        coarsePointer ? " is-compact" : ""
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
                            className={`hud-progress-bar${
                              coarsePointer ? " is-compact" : ""
                            }${active ? " is-active" : visited ? " is-visited" : ""}`}
                          />
                        </li>
                        );
                      })}
                    </ol>
                    <p
                      className={`hud-progress-text${
                        coarsePointer ? " is-compact" : ""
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
                        className={`hud-route${
                          coarsePointer ? " is-compact" : ""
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
                    className={`glass-chip hud-map-button${
                      coarsePointer ? " is-compact" : ""
                    }`}
                  >
                    {CONTENT.ui.map.open}
                  </button>
                </div>
              </header>

              {isLocked || (coarsePointer && !paused) ? (
                <div aria-hidden className="hud-crosshair" />
              ) : null}

              <div ref={catPrompt} className="glass-chip hud-focus-prompt cat-prompt" data-mode="">
                {coarsePointer ? (
                  <>
                    <button data-sfx="handled" className="cat-pick" onClick={() => catControls.current?.("pick")}>Pick up cat</button>
                    <button data-sfx="handled" className="cat-held" onClick={() => catControls.current?.("pet")}>Pet</button>
                    <button data-sfx="handled" className="cat-held" onClick={() => catControls.current?.("throw")}>Toss</button>
                  </>
                ) : (
                  <>
                    <span className="cat-pick">E / Click &middot; Pick up cat</span>
                    <span className="cat-held">Left click &middot; Pet / Right click &middot; Toss</span>
                  </>
                )}
              </div>
              {focusedStop && !paused ? (
                <div className="glass-chip hud-focus-prompt">
                  {coarsePointer ? (
                    <>Tap {focusedStop.room.title} to open</>
                  ) : (
                    <>
                      {CONTENT.ui.hud.doorPress}{" "}
                      <span className="prompt-key">E</span>{" "}
                      {CONTENT.ui.hud.doorToEnter} {focusedStop.room.title}
                    </>
                  )}
                </div>
              ) : null}

              {coarsePointer ? (
                <>
                  <div className="hud-thumb-left">
                    <TouchJoystick
                      inputRef={moveInputRef}
                      label={CONTENT.ui.touch.move}
                      disabled={paused}
                    />
                  </div>

                  <div className="touch-actions">
                    <button
                      type="button"
                      disabled={paused}
                      onPointerDown={(event) => {
                        event.preventDefault();
                        touchActionRef.current?.jump();
                      }}
                      className="touch-action-button"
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
                      className="touch-action-button"
                    >
                      {CONTENT.ui.touch.crouch}
                    </button>
                  </div>

                  <div className="hud-thumb-right">
                    <div className="touch-control">
                      <TouchJoystick
                        inputRef={lookInputRef}
                        label={CONTENT.ui.touch.look}
                        disabled={paused}
                      />
                    </div>
                    <div className="touch-control">
                      <ProfileCard
                        onOpenOptions={() => setOptionsOpen(true)}
                        compact
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div className="hud-bottom-bar">
                  <div className="hud-stats">
                    <StatsMonitor />
                  </div>

                  <div className="hud-movement">
                    <p className="glass-chip hud-movement-hint">
                      {movementHint}
                    </p>
                  </div>

                  <div className="hud-profile">
                    <ProfileCard onOpenOptions={() => setOptionsOpen(true)} />
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {guideOpen && !panelOpen && (
            <aside className="glass control-guide" aria-label="Controls">
              <h2 className="options-heading">Controls</h2>
              <ControlGuide />
            </aside>
          )}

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
              <p className="arrival-eyebrow">
                Stop {String(getStop(arrival.id).number).padStart(2, "0")}
              </p>
              <p className="arrival-title">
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
          !guideOpen &&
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
              night={night}
              coarsePointer={coarsePointer}
              musicTitle={music.track.title}
              musicPlaying={music.playing}
              musicMuted={music.muted}
              musicVolume={music.volume}
              sfxVolume={sfxVolume}
              musicCurrentTime={music.currentTime}
              musicDuration={music.duration}
              onMusicPrevious={music.previous}
              onMusicTogglePlay={music.togglePlay}
              onMusicNext={music.next}
              onMusicToggleMute={music.toggleMute}
              onMusicVolumeChange={music.setVolume}
              onSfxVolumeChange={setSfxVolume}
              onMusicSeek={music.seek}
              onSensitivityChange={setSensitivity}
              onMoveSpeedChange={setMoveSpeed}
              onFovChange={setFov}
              onQualityChange={setQualityOverride}
              onNightChange={setNight}
              onRecentre={() => setRecentreKey((key) => key + 1)}
              onReset={() => {
                setSensitivity(defaultSensitivity());
                setMoveSpeed(defaultMoveSpeed());
                setFov(DEFAULT_FOV);
                music.setVolume(DEFAULT_MUSIC_VOLUME);
                setSfxVolume(DEFAULT_SFX_VOLUME);
                setQualityOverride(null);
                setNight(false);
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
      <p className={`world-role${compact ? " is-compact" : ""}`}>
        {CONTENT.profile.role}
      </p>
      <p className={`world-eyebrow${compact ? " is-compact" : ""}`}>
        {stop.room.eyebrow}
      </p>
      <p className={`world-title${compact ? " is-compact" : ""}`}>
        {stop.room.title}
      </p>
    </>
  );
}

function LoadingWorld({ stop }: { stop: RoadStop }) {
  return (
    <div className="loading-world">
      <p className="loading-eyebrow">{stop.room.eyebrow}</p>
      <p className="loading-title">{stop.room.title}</p>
    </div>
  );
}

function WebGLFallback() {
  return (
    <div className="webgl-fallback">
      <div className="webgl-fallback-inner">
        <p className="webgl-fallback-title">WebGL is unavailable</p>
        <p className="webgl-fallback-body">
          This experience needs WebGL. Enable hardware acceleration or try a
          current browser, then reload the page.
        </p>
      </div>
    </div>
  );
}
