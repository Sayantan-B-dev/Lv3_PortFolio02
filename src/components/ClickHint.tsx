"use client";

import { CONTENT } from "@/content/config";

type ClickHintProps = {
  label?: string;
};

/** The little mouse glyph used wherever the backdrop resumes the room. */
export function MouseIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 13 19"
      fill="none"
      aria-hidden="true"
      className={`mouse-icon ${className}`}
    >
      <rect
        x="0.7"
        y="0.7"
        width="11.6"
        height="17.6"
        rx="5.8"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path d="M6.5 0.7v5.4" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="6.5" cy="4.2" r="1.6" fill="currentColor" />
    </svg>
  );
}

/**
 * The mouse cue outside a panel: it says that the backdrop itself resumes the
 * room, which is the only way back once the pointer has been released.
 */
export function ClickHint({
  label = CONTENT.ui.clickHint.default,
}: ClickHintProps) {
  return (
    <div className="click-hint">
      <div className="glass-chip click-hint-chip">
        <MouseIcon />
        {label}
      </div>
    </div>
  );
}
