"use client";

import { CONTENT } from "@/content/config";

type IntroOverlayProps = {
  visible: boolean;
  /** 0–100. */
  progress: number;
  completed: number;
  total: number;
  current: string;
};

/**
 * The HTML half of the intro: plain markup and CSS shown while every room's
 * models and photos are downloaded. It is the only mandatory wait, so the bar
 * reports real progress and the current file rather than an indeterminate spinner.
 *
 * The bar is split into one segment per file in the preload index, so each
 * completed file lights up its own section instead of a single smooth fill.
 */
export function IntroOverlay({
  visible,
  progress,
  completed,
  total,
  current,
}: IntroOverlayProps) {
  const rounded = Math.min(100, Math.max(0, Math.round(progress)));
  const filledSegments = Math.min(total, completed);
  const segmentCount = total;

  return (
    <div
      aria-hidden={!visible}
      className={`intro-overlay${visible ? " is-visible" : ""}`}
    >
      <p className="intro-role">{CONTENT.profile.role}</p>
      <h1 className="intro-name">{CONTENT.profile.name}</h1>
      <p className="intro-kicker">{CONTENT.ui.intro.kicker}</p>

      <div
        className="intro-progress"
        role="progressbar"
        aria-label={CONTENT.ui.intro.ariaLabel}
        aria-valuemin={0}
        aria-valuemax={segmentCount}
        aria-valuenow={completed}
      >
        <div className="intro-segments">
          {Array.from({ length: segmentCount }, (_, i) => (
            <div
              key={i}
              className={`intro-segment${i < filledSegments ? " is-filled" : ""}`}
              style={{
                flex: 1,
                transitionDelay: i < filledSegments ? `${i * 8}ms` : "0ms",
              }}
            />
          ))}
        </div>

        <div className="intro-meta">
          <span>{rounded}%</span>
          <span>{CONTENT.ui.intro.assets(completed, total)}</span>
        </div>

        <p className="intro-current">
          {current ||
            (rounded >= 100
              ? CONTENT.ui.intro.starting
              : CONTENT.ui.intro.preparing)}
        </p>
      </div>

      <p className="intro-hint">{CONTENT.ui.intro.hint}</p>
    </div>
  );
}
