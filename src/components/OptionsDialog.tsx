"use client";

import { useEffect, useRef } from "react";
import { CONTENT } from "@/content/config";
import { LINKS } from "@/content/portfolio";
import type { RoomContent } from "@/content/rooms";
import type { SpaceId } from "@/content/models";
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
    <label className="option-slider">
      <span className="option-slider-head">
        <span className="option-slider-label">{label}</span>
        <span className="option-slider-value">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="option-slider-input"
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

const secondaryButton = "option-button";

export function OptionsDialog({
  room,
  open,
  sensitivity,
  moveSpeed,
  fov,
  quality,
  sky,
  coarsePointer,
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
      className="options-overlay"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="options-title"
        onClick={(event) => event.stopPropagation()}
        className="glass options-dialog"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={CONTENT.ui.menu.close}
          className="options-close"
        >
          ×
        </button>

        <header className="options-header">
          <p className="options-eyebrow">{room.eyebrow}</p>
          <h2
            id="options-title"
            className={`options-title${coarsePointer ? " is-compact" : ""}`}
          >
            {room.title}
          </h2>
          <p className="options-intro">{room.intro}</p>
        </header>

        <div className="options-grid">
          <section
            aria-labelledby="options-profile"
            className="options-section-profile"
          >
            <h3 id="options-profile" className="options-heading">
              {CONTENT.ui.menu.profile}
            </h3>

            <div className="options-profile-body">
              <div
                className={`options-avatar${coarsePointer ? " is-compact" : ""}`}
              >
                <ProfileAvatar />
              </div>
              <ProfileFacts className="profile-facts-menu" />
              <a href={LINKS.resume} download className={secondaryButton}>
                {CONTENT.ui.menu.resume}
              </a>
            </div>
          </section>

          <section
            aria-labelledby="options-settings"
            className="options-section-settings"
          >
            <h3 id="options-settings" className="options-heading">
              {CONTENT.ui.menu.settings}
            </h3>

            <div className="options-settings-list">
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

              <div className="options-choice-block">
                <span className="options-choice-label">
                  {CONTENT.ui.menu.quality}
                </span>
                <div
                  role="group"
                  aria-label={CONTENT.ui.menu.quality}
                  className="options-choice-group"
                >
                  {QUALITY_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => onQualityChange(option)}
                      aria-pressed={quality === option}
                      className={`options-choice${quality === option ? " is-active" : ""}`}
                    >
                      {CONTENT.ui.menu.qualityLevels[option]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="options-choice-block">
                <span className="options-choice-label">
                  {CONTENT.ui.menu.sky}
                </span>
                <div
                  role="group"
                  aria-label={CONTENT.ui.menu.sky}
                  className="options-choice-group"
                >
                  {SKY_OPTIONS.map((option, index) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => onSkyChange(option)}
                      aria-pressed={sky === option}
                      className={`options-choice${sky === option ? " is-active" : ""}`}
                    >
                      {CONTENT.ui.menu.skyLevels(index)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="options-actions">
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

            <div className="options-install">
              <InstallApp />
            </div>
          </section>

          <section
            aria-labelledby="options-controls"
            className="options-section-controls"
          >
            <h3 id="options-controls" className="options-heading">
              {CONTENT.ui.menu.controls}
            </h3>

            {coarsePointer ? (
              <ul className="options-control-list">
                {Object.values(CONTENT.ui.menu.touchControls).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : (
              <ul className="options-control-list">
                <li>
                  <span className="option-key">{controls.walkKeys}</span>{" "}
                  {controls.walk} · <span className="option-key">{controls.runKeys}</span>{" "}
                  {controls.run}
                </li>
                <li>
                  <span className="option-key">{controls.jumpKeys}</span>{" "}
                  {controls.jump} · <span className="option-key">{controls.crouchKeys}</span>{" "}
                  {controls.crouch}
                </li>
                <li>
                  <span className="option-key">{controls.lookKeys}</span>{" "}
                  {controls.look} · {controls.lookFine}
                </li>
                <li>
                  <span className="option-key">{controls.enterKeys}</span>{" "}
                  {controls.enter}
                </li>
                <li>
                  <span className="option-key">{controls.mapKeys}</span>{" "}
                  {controls.map}
                </li>
                <li>
                  <span className="option-key">{controls.interactKeys}</span>{" "}
                  {controls.interact}
                </li>
                <li>
                  <span className="option-key">{controls.noteKeys}</span>{" "}
                  {controls.note}
                </li>
                <li>
                  <span className="option-key">{controls.menuKeys}</span>{" "}
                  {controls.menu}
                </li>
              </ul>
            )}

            <p className="options-hint">
              {coarsePointer ? (
                CONTENT.ui.menu.tapOutside
              ) : (
                <>
                  <MouseIcon className="mouse-icon-menu" />
                  {CONTENT.ui.menu.clickOutside} ·{" "}
                  <span className="option-key">{controls.menuKeys}</span>{" "}
                  {CONTENT.ui.menu.closeWithEsc}
                </>
              )}
            </p>
          </section>
        </div>

        <footer className="options-footer">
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
