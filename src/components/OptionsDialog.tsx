"use client";

import { useEffect, useRef } from "react";
import { CONTENT } from "@/content/config";
import { LINKS } from "@/content/portfolio";
import type { RoomContent } from "@/content/rooms";
import type { SpaceId } from "@/content/models";
import type { CameraLook } from "@/scene/RoadControls";
import type { QualityLevel } from "@/scene/SceneRoot";
import { MouseIcon } from "./ClickHint";
import { InstallApp } from "./InstallApp";
import { MusicControls } from "./MusicControls";
import { ProfileAvatar, ProfileFacts } from "./ProfileCard";

type OptionsDialogProps = {
  room: RoomContent;
  open: boolean;
  sensitivity: number;
  moveSpeed: number;
  fov: number;
  quality: QualityLevel;
  sky: SpaceId;
  coarsePointer: boolean;
  cameraLookRef: { current: CameraLook };
  musicTitle: string;
  musicPlaying: boolean;
  musicMuted: boolean;
  musicVolume: number;
  musicCurrentTime: number;
  musicDuration: number;
  onMusicPrevious: () => void;
  onMusicTogglePlay: () => void;
  onMusicNext: () => void;
  onMusicToggleMute: () => void;
  onMusicVolumeChange: (value: number) => void;
  onMusicSeek: (value: number) => void;
  onSensitivityChange: (value: number) => void;
  onMoveSpeedChange: (value: number) => void;
  onFovChange: (value: number) => void;
  onQualityChange: (value: QualityLevel) => void;
  onSkyChange: (value: SpaceId) => void;
  onRecentre: () => void;
  onReset: () => void;
  onClose: () => void;
};

type SliderRowProps = {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
};

function SliderRow({
  label,
  value,
  display,
  min,
  max,
  step,
  onChange,
}: SliderRowProps) {
  return (
    <label className="block text-xs">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-white/80">{label}</span>
        <span className="font-mono text-[0.8rem] text-white/55">
          {display}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-2 h-6 w-full accent-white"
      />
    </label>
  );
}

const QUALITY_OPTIONS: QualityLevel[] = ["low", "balanced", "high"];
const SKY_OPTIONS: SpaceId[] = [
  "space1",
  "space2",
  "space3",
  "space4",
  "space5",
  "space6",
];

const secondaryButton =
  "min-h-11 rounded-md border border-white/20 px-4 py-2 text-[0.8rem] uppercase tracking-[0.16em] text-white/75 transition hover:border-white hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

export function OptionsDialog({
  room,
  open,
  sensitivity,
  moveSpeed,
  fov,
  quality,
  sky,
  coarsePointer,
  cameraLookRef,
  musicTitle,
  musicPlaying,
  musicMuted,
  musicVolume,
  musicCurrentTime,
  musicDuration,
  onMusicPrevious,
  onMusicTogglePlay,
  onMusicNext,
  onMusicToggleMute,
  onMusicVolumeChange,
  onMusicSeek,
  onSensitivityChange,
  onMoveSpeedChange,
  onFovChange,
  onQualityChange,
  onSkyChange,
  onRecentre,
  onReset,
  onClose,
}: OptionsDialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) panelRef.current?.focus();
  }, [open]);

  if (!open) return null;

  const controls = CONTENT.ui.menu.controlList;

  return (
    <div
      className="absolute inset-0 z-30 flex items-start justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="options-title"
        onClick={(event) => event.stopPropagation()}
        className="glass relative my-auto w-full max-w-5xl rounded-lg p-4 text-white outline-none sm:p-6"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={CONTENT.ui.menu.close}
          className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-md border border-white/20 text-xl leading-none text-white/80 transition hover:border-white hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          ×
        </button>

        <header className="pr-12">
          <p className="text-[0.75rem] font-semibold uppercase tracking-[0.4em] text-white">
            {room.eyebrow}
          </p>
          <h2
            id="options-title"
            className={`mt-2 font-display ${coarsePointer ? "text-2xl" : "text-3xl"}`}
          >
            {room.title}
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-white/70">
            {room.intro}
          </p>
        </header>

        <div className="mt-5 grid gap-6 md:grid-cols-3 md:gap-0 md:divide-x md:divide-white/10">
          <section aria-labelledby="options-profile" className="md:pr-6">
            <h3
              id="options-profile"
              className="text-[0.75rem] font-semibold uppercase tracking-[0.28em] text-white"
            >
              {CONTENT.ui.menu.profile}
            </h3>

            <div className="mt-3 flex flex-col items-center gap-3">
              <div
                className={`shrink-0 overflow-hidden rounded-md bg-black/80 grayscale ${
                  coarsePointer ? "h-36 w-36" : "h-48 w-48 sm:h-56 sm:w-56"
                }`}
              >
                <ProfileAvatar lookRef={cameraLookRef} interactive />
              </div>
              <p className="text-[0.75rem] uppercase tracking-[0.16em] text-white/35">
                {CONTENT.ui.menu.dragAvatar}
              </p>
              <img
                src={LINKS.photo}
                alt={CONTENT.profile.name}
                loading="lazy"
                decoding="async"
                className="aspect-[16/10] w-full max-w-56 rounded-md object-cover object-top grayscale"
              />
              <ProfileFacts className="w-full max-w-56 text-sm leading-5" />
              <a
                href={LINKS.resume}
                download
                className={secondaryButton}
              >
                {CONTENT.ui.menu.resume}
              </a>
            </div>
          </section>

          <section aria-labelledby="options-settings" className="md:px-6">
            <h3
              id="options-settings"
              className="text-[0.75rem] font-semibold uppercase tracking-[0.28em] text-white"
            >
              {CONTENT.ui.menu.settings}
            </h3>

            <div className="mt-3 space-y-4">
              <SliderRow
                label={CONTENT.ui.menu.lookSensitivity}
                value={sensitivity}
                display={`${sensitivity.toFixed(2)}×`}
                min={0.25}
                max={2.5}
                step={0.05}
                onChange={onSensitivityChange}
              />
              <SliderRow
                label={
                  coarsePointer
                    ? CONTENT.ui.menu.walkSpeedCoarse
                    : CONTENT.ui.menu.wasdSpeed
                }
                value={moveSpeed}
                display={`${moveSpeed.toFixed(1)} m/s`}
                min={1.2}
                max={6}
                step={0.1}
                onChange={onMoveSpeedChange}
              />
              <SliderRow
                label={CONTENT.ui.menu.fieldOfView}
                value={fov}
                display={`${fov}°`}
                min={40}
                max={90}
                step={1}
                onChange={onFovChange}
              />

              <div className="text-xs">
                <span className="text-white/80">
                  {CONTENT.ui.menu.quality}
                </span>
                <div
                  role="group"
                  aria-label={CONTENT.ui.menu.quality}
                  className="mt-2 grid grid-cols-3 gap-1 rounded-md border border-white/15 p-1"
                >
                  {QUALITY_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => onQualityChange(option)}
                      aria-pressed={quality === option}
                      className={`min-h-9 rounded-sm px-2 text-[0.72rem] uppercase tracking-[0.12em] transition ${
                        quality === option
                          ? "bg-white text-black"
                          : "text-white/65 hover:text-white"
                      }`}
                    >
                      {CONTENT.ui.menu.qualityLevels[option]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="text-xs">
                <span className="text-white/80">
                  {CONTENT.ui.menu.sky}
                </span>
                <div
                  role="group"
                  aria-label={CONTENT.ui.menu.sky}
                  className="mt-2 grid grid-cols-3 gap-1 rounded-md border border-white/15 p-1"
                >
                  {SKY_OPTIONS.map((option, index) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => onSkyChange(option)}
                      aria-pressed={sky === option}
                      className={`min-h-9 rounded-sm px-2 text-[0.72rem] uppercase tracking-[0.12em] transition ${
                        sky === option
                          ? "bg-white text-black"
                          : "text-white/65 hover:text-white"
                      }`}
                    >
                      {CONTENT.ui.menu.skyLevels(index)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onRecentre}
                className={secondaryButton}
              >
                {CONTENT.ui.menu.recentre}
              </button>
              <button type="button" onClick={onReset} className={secondaryButton}>
                {CONTENT.ui.menu.reset}
              </button>
            </div>

            <div className="mt-4 empty:hidden">
              <InstallApp />
            </div>
          </section>

          <section aria-labelledby="options-controls" className="md:pl-6">
            <h3
              id="options-controls"
              className="text-[0.75rem] font-semibold uppercase tracking-[0.28em] text-white"
            >
              {CONTENT.ui.menu.controls}
            </h3>

            {coarsePointer ? (
              <ul className="mt-3 space-y-2 text-xs leading-5 text-white/70">
                {Object.values(CONTENT.ui.menu.touchControls).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : (
              <ul className="mt-3 space-y-2 text-xs leading-5 text-white/70">
                <li>
                  <span className="font-semibold text-white">{controls.walkKeys}</span> {controls.walk} ·{" "}
                  <span className="font-semibold text-white">{controls.runKeys}</span> {controls.run}
                </li>
                <li>
                  <span className="font-semibold text-white">{controls.jumpKeys}</span> {controls.jump} ·{" "}
                  <span className="font-semibold text-white">{controls.crouchKeys}</span> {controls.crouch}
                </li>
                <li>
                  <span className="font-semibold text-white">{controls.lookKeys}</span> {controls.look} ·{" "}
                  {controls.lookFine}
                </li>
                <li>
                  <span className="font-semibold text-white">{controls.enterKeys}</span> {controls.enter}
                </li>
                <li>
                  <span className="font-semibold text-white">{controls.mapKeys}</span> {controls.map}
                </li>
                <li>
                  <span className="font-semibold text-white">{controls.interactKeys}</span> {controls.interact}
                </li>
                <li>
                  <span className="font-semibold text-white">{controls.noteKeys}</span> {controls.note}
                </li>
                <li>
                  <span className="font-semibold text-white">{controls.menuKeys}</span> {controls.menu}
                </li>
              </ul>
            )}

            <p className="mt-4 flex flex-wrap items-center justify-center gap-2 rounded-md border border-white/30 bg-white/10 px-3 py-2 text-center text-xs font-medium tracking-wide text-white">
              {coarsePointer ? (
                CONTENT.ui.menu.tapOutside
              ) : (
                <>
                  <MouseIcon className="h-4 w-3 text-white/80" />
                  {CONTENT.ui.menu.clickOutside} ·{" "}
                  <span className="font-semibold text-white">{controls.menuKeys}</span>{" "}
                  {CONTENT.ui.menu.closeWithEsc}
                </>
              )}
            </p>
          </section>
        </div>

        <footer className="mt-5 border-t border-white/10 pt-4">
          <MusicControls
            title={musicTitle}
            playing={musicPlaying}
            muted={musicMuted}
            volume={musicVolume}
            currentTime={musicCurrentTime}
            duration={musicDuration}
            onPrevious={onMusicPrevious}
            onTogglePlay={onMusicTogglePlay}
            onNext={onMusicNext}
            onToggleMute={onMusicToggleMute}
            onVolumeChange={onMusicVolumeChange}
            onSeek={onMusicSeek}
          />
        </footer>
      </div>
    </div>
  );
}
