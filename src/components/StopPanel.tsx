"use client";

import { useEffect, useRef, useState } from "react";
import { CONTENT } from "@/content/config";
import {
  ROAD_STOPS,
  STOP_COUNT,
  getStop,
  type RoadStop,
} from "@/content/road";
import type { FrameContent, NoteContent, RoomId } from "@/content/rooms";

type StopPanelProps = {
  stop: RoadStop;
  stamped: boolean;
  onClose: () => void;
  onOpenLink: (href: string) => void;
  onTravel: (id: RoomId) => void;
};

function PosterArt({ variant }: { variant: number }) {
  return (
    <svg
      viewBox="0 0 300 400"
      aria-hidden
      className="poster-art-svg"
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="300" height="400" fill="#f4f1ea" />
      {variant === 0 ? (
        <>
          <circle cx="210" cy="140" r="82" fill="#181818" />
          <circle cx="210" cy="140" r="46" fill="#f4f1ea" />
        </>
      ) : null}
      {variant === 1 ? (
        <>
          <path
            d="M80 250 A110 110 0 0 1 250 130"
            fill="none"
            stroke="#181818"
            strokeWidth="26"
          />
          <rect x="60" y="285" width="180" height="18" fill="#181818" />
        </>
      ) : null}
      {variant === 2 ? (
        <g fill="#181818">
          {[0, 1, 2, 3, 4, 5].map((bar) => (
            <rect
              key={bar}
              x={70 + bar * 32}
              y={70}
              width="14"
              height="220"
              transform="rotate(-18 150 180)"
            />
          ))}
        </g>
      ) : null}
      {variant === 3 ? (
        <>
          <path d="M150 70 L250 270 L50 270 Z" fill="#181818" />
          <circle cx="150" cy="205" r="38" fill="#f4f1ea" />
        </>
      ) : null}
    </svg>
  );
}

function Poster({
  frame,
  index,
  onOpenLink,
}: {
  frame: FrameContent;
  index: number;
  onOpenLink: (href: string) => void;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = Boolean(frame.image) && !imageFailed;
  const href = frame.href;

  const body = (
    <>
      <div className="poster-frame">
        {showImage ? (
          <img
            src={frame.image}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setImageFailed(true)}
            className="poster-image"
          />
        ) : (
          <PosterArt variant={index % 4} />
        )}
        <span className="poster-number">
          {String(index + 1).padStart(2, "0")}
        </span>
      </div>
      <p className="poster-caption">{frame.caption}</p>
      {frame.subcaption ? (
        <p className="poster-subcaption">{frame.subcaption}</p>
      ) : null}
      {href ? (
        <p className="poster-link-hint">{CONTENT.ui.stopPanel.openLink} ↗</p>
      ) : null}
    </>
  );

  if (!href) {
    return <div className="poster-static">{body}</div>;
  }

  return (
    <button data-sfx="handled" type="button" onClick={() => onOpenLink(href)} className="poster-button">
      {body}
    </button>
  );
}

function Note({
  note,
  onOpenLink,
}: {
  note: NoteContent;
  onOpenLink: (href: string) => void;
}) {
  return (
    <article className="stop-note">
      <h4 className="stop-note-title">{note.label}</h4>
      <p className="stop-note-message">{note.message}</p>
      {note.links?.length ? (
        <div className="stop-note-links">
          {note.links.map((link) => (
            <button
              data-sfx="handled"
              key={`${note.id}-${link.href}`}
              type="button"
              onClick={() => onOpenLink(link.href)}
              className="stop-note-link"
            >
              {link.label} ↗
            </button>
          ))}
        </div>
      ) : null}
    </article>
  );
}

export function StopPanel({
  stop,
  stamped,
  onClose,
  onOpenLink,
  onTravel,
}: StopPanelProps) {
  const panelRef = useRef<HTMLElement>(null);
  const strings = CONTENT.ui.stopPanel;
  const frames = stop.room.frames;
  const notes = stop.room.notes;
  const next = getStop(ROAD_STOPS[(stop.index + 1) % ROAD_STOPS.length].id);

  useEffect(() => {
    panelRef.current?.focus();
  }, [stop.id]);

  return (
    <div
      className="stop-overlay"
      onClick={onClose}
    >
      <section
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="stop-title"
        onClick={(event) => event.stopPropagation()}
        className="stop-panel"
      >
        <header className="stop-header">
          <div>
            <p className="stop-kicker">
              Stop {String(stop.number).padStart(2, "0")} · {stop.room.eyebrow}
            </p>
            <h2 id="stop-title" className="stop-title">
              {stop.room.title}
            </h2>
            <p className="stop-intro">{stop.room.intro}</p>
          </div>
          <div className="stop-header-actions">
            {stamped ? (
              <div
                aria-label={strings.stamp}
                className="stamp-seal stop-stamp"
              >
                <span className="stop-stamp-number">
                  {String(stop.number).padStart(2, "0")}
                </span>
                <span className="stop-stamp-label">{strings.stamp}</span>
              </div>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label={strings.close}
              className="stop-close"
            >
              ×
            </button>
          </div>
        </header>

        <div className="stop-body">
          <section aria-label={strings.frames}>
            <h3 className="stop-section-title">{strings.frames}</h3>
            <div
              className={`stop-frames${frames.length === 1 ? " is-single" : ""}`}
            >
              {frames.map((frame, index) => (
                <Poster
                  key={frame.id}
                  frame={frame}
                  index={index}
                  onOpenLink={onOpenLink}
                />
              ))}
            </div>
          </section>

          <section aria-label={strings.notes}>
            <h3 className="stop-section-title">{strings.notes}</h3>
            <div className="stop-notes">
              {notes.map((note) => (
                <Note key={note.id} note={note} onOpenLink={onOpenLink} />
              ))}
            </div>
          </section>
        </div>

        <footer className="stop-footer">
          <p className="stop-footer-meta">
            Stop {stop.number} of {STOP_COUNT} ·{" "}
            {stop.side > 0 ? "right" : "left"} side of the road
          </p>
          <div className="stop-footer-actions">
            <button type="button" onClick={onClose} className="stop-button">
              {strings.walkOn}
            </button>
            <button
              data-sfx="handled"
              type="button"
              onClick={() => onTravel(next.id)}
              className="stop-button stop-button-primary"
            >
              {strings.nextStop}: {next.room.title}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
