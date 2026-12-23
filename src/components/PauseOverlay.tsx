"use client";

import type { MouseEvent } from "react";
import { CONTENT } from "@/content/config";
import { ClickHint } from "./ClickHint";

type PauseOverlayProps = {
  onResume: () => void;
  onOpenMenu: () => void;
};

export function PauseOverlay({ onResume, onOpenMenu }: PauseOverlayProps) {
  const keepPanelClicks = (event: MouseEvent<HTMLDivElement>) =>
    event.stopPropagation();

  return (
    <div
      className="pause-overlay"
      onClick={onResume}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={CONTENT.ui.pause.ariaLabel}
        onClick={keepPanelClicks}
        className="glass pause-panel"
      >
        <p className="pause-eyebrow">{CONTENT.ui.pause.eyebrow}</p>
        <p className="pause-title">{CONTENT.ui.pause.title}</p>
        <p className="pause-body">{CONTENT.ui.pause.body}</p>

        <div className="pause-actions">
          <button type="button" onClick={onResume} className="pause-resume">
            {CONTENT.ui.pause.resume}
          </button>
          <button
            type="button"
            onClick={onOpenMenu}
            className="glass-chip pause-menu"
          >
            {CONTENT.ui.pause.menu}
          </button>
        </div>
      </div>

      <ClickHint />
    </div>
  );
}
