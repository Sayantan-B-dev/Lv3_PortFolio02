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
      className="h-full w-full"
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
      <div className="relative aspect-[3/4] w-full overflow-hidden border-2 border-[#181818] bg-[#f4f1ea]">
        {showImage ? (
          <img
            src={frame.image}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setImageFailed(true)}
            className="h-full w-full object-cover grayscale"
          />
        ) : (
          <PosterArt variant={index % 4} />
        )}
        <span className="absolute left-2 top-2 border border-[#181818] bg-[#f4f1ea] px-1.5 py-0.5 font-mono text-[0.65rem] font-bold text-[#181818]">
          {String(index + 1).padStart(2, "0")}
        </span>
      </div>
      <p className="mt-2 text-sm font-bold leading-tight text-[#181818]">
        {frame.caption}
      </p>
      {frame.subcaption ? (
        <p className="mt-0.5 text-xs leading-5 text-[#181818]/65">
          {frame.subcaption}
        </p>
      ) : null}
      {href ? (
        <p className="mt-1 font-mono text-[0.65rem] font-bold uppercase tracking-[0.16em] text-[#181818]/60">
          {CONTENT.ui.stopPanel.openLink} ↗
        </p>
      ) : null}
    </>
  );

  if (!href) {
    return <div className="block w-full text-left">{body}</div>;
  }

  return (
    <button
      type="button"
      onClick={() => onOpenLink(href)}
      className="group block w-full rounded-sm text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#181818] hover:-translate-y-0.5"
    >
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
    <article className="border border-[#181818]/30 bg-[#f7f5ef] p-3">
      <h4 className="text-sm font-bold text-[#181818]">{note.label}</h4>
      <p className="mt-1 text-sm leading-6 text-[#181818]/80">
        {note.message}
      </p>
      {note.links?.length ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {note.links.map((link) => (
            <button
              key={`${note.id}-${link.href}`}
              type="button"
              onClick={() => onOpenLink(link.href)}
              className="border border-[#181818]/40 px-2 py-1 font-mono text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[#181818] transition hover:bg-[#181818] hover:text-[#f4f1ea] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#181818]"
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
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <section
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="stop-title"
        onClick={(event) => event.stopPropagation()}
        className="relative max-h-full w-full max-w-5xl overflow-y-auto rounded-lg border-2 border-[#181818] bg-[#f2efe7] p-4 text-[#181818] shadow-[0_24px_80px_rgba(0,0,0,0.45)] outline-none sm:p-7"
      >
        <header className="flex items-start justify-between gap-4 border-b-2 border-[#181818] pb-4">
          <div>
            <p className="font-mono text-[0.68rem] font-bold uppercase tracking-[0.26em] text-[#181818]/70">
              Stop {String(stop.number).padStart(2, "0")} · {stop.room.eyebrow}
            </p>
            <h2
              id="stop-title"
              className="mt-1 font-display text-3xl leading-tight sm:text-4xl"
            >
              {stop.room.title}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#181818]/75">
              {stop.room.intro}
            </p>
          </div>
          <div className="flex shrink-0 items-start gap-3">
            {stamped ? (
              <div
                aria-label={strings.stamp}
                className="stamp-seal hidden h-16 w-16 flex-col items-center justify-center rounded-full border-2 border-[#181818] text-center leading-none sm:flex"
              >
                <span className="font-display text-xl">
                  {String(stop.number).padStart(2, "0")}
                </span>
                <span className="mt-1 font-mono text-[0.5rem] font-bold uppercase tracking-[0.12em]">
                  {strings.stamp}
                </span>
              </div>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label={strings.close}
              className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[#181818] text-xl leading-none transition hover:bg-[#181818] hover:text-[#f4f1ea] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#181818]"
            >
              ×
            </button>
          </div>
        </header>

        <div className="mt-5 grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          <section aria-label={strings.frames}>
            <h3 className="text-[0.68rem] font-bold uppercase tracking-[0.24em]">
              {strings.frames}
            </h3>
            <div
              className={`mt-3 grid gap-4 ${
                frames.length === 1
                  ? "max-w-xs grid-cols-1"
                  : "grid-cols-2 sm:grid-cols-3"
              }`}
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
            <h3 className="text-[0.68rem] font-bold uppercase tracking-[0.24em]">
              {strings.notes}
            </h3>
            <div className="mt-3 space-y-3">
              {notes.map((note) => (
                <Note key={note.id} note={note} onOpenLink={onOpenLink} />
              ))}
            </div>
          </section>
        </div>

        <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#181818] pt-4">
          <p className="font-mono text-[0.65rem] font-bold uppercase tracking-[0.18em] text-[#181818]/60">
            Stop {stop.number} of {STOP_COUNT} ·{" "}
            {stop.side > 0 ? "right" : "left"} side of the road
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onClose}
              className="border-2 border-[#181818] px-4 py-2 text-[0.72rem] font-bold uppercase tracking-[0.16em] transition hover:bg-[#181818] hover:text-[#f4f1ea] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#181818]"
            >
              {strings.walkOn}
            </button>
            <button
              type="button"
              onClick={() => onTravel(next.id)}
              className="border-2 border-[#181818] bg-[#181818] px-4 py-2 text-[0.72rem] font-bold uppercase tracking-[0.16em] text-[#f4f1ea] transition hover:bg-[#f4f1ea] hover:text-[#181818] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#181818]"
            >
              {strings.nextStop}: {next.room.title}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
