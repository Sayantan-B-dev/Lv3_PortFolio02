"use client";

import { useEffect, useRef } from "react";
import { CONTENT } from "@/content/config";
import { ROOMS, ROOM_ORDER, type RoomId } from "@/content/rooms";
import { getStop } from "@/content/road";

type RoomMapProps = {
  current: RoomId;
  stamps: readonly RoomId[];
  onSelect: (room: RoomId) => void;
  onClose: () => void;
};

/** Full-screen room map; every node teleports straight to that room. */
export function RoomMap({
  current,
  stamps,
  onSelect,
  onClose,
}: RoomMapProps) {
  const panelRef = useRef<HTMLElement>(null);
  const strings = CONTENT.ui.map;

  useEffect(() => {
    const first = panelRef.current?.querySelector<HTMLButtonElement>(
      "button[aria-current]",
    );
    (first ?? panelRef.current)?.focus();
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <section
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={strings.title}
        className="glass w-full max-w-2xl rounded-lg p-5 outline-none sm:p-7"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[0.62rem] uppercase tracking-[0.32em] text-white/80">
              {strings.eyebrow}
            </p>
            <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">
              {strings.title}
            </h2>
            <p className="mt-1 text-xs text-white/80">{strings.hint}</p>
            <p className="mt-2 text-[0.65rem] uppercase tracking-[0.2em] text-white/60">
              {stamps.length >= ROOM_ORDER.length
                ? strings.complete
                : strings.collected(stamps.length, ROOM_ORDER.length)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={strings.close}
            className="rounded-md border border-white/25 px-3 py-2 text-xs text-white transition hover:border-white/60 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Esc
          </button>
        </div>

        <ol className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ROOM_ORDER.map((id) => {
            const room = ROOMS[id];
            const stop = getStop(id);
            const active = id === current;
            const stamped = stamps.includes(id);
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => onSelect(id)}
                  aria-current={active ? "location" : undefined}
                  className={`group flex h-full w-full flex-col items-start gap-1 rounded-md border px-3 py-3 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                    active
                      ? "border-white/70 bg-white/15"
                      : "border-white/18 bg-black/20 hover:border-white/55 hover:bg-white/5"
                  }`}
                >
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-full border border-white/35 text-[0.65rem] font-bold text-white"
                    aria-hidden="true"
                  >
                    {String(stop.number).padStart(2, "0")}
                  </span>
                  <span className="text-sm font-bold leading-tight text-white">
                    {room.title}
                  </span>
                  <span className="text-[0.65rem] uppercase tracking-[0.16em] text-white/75">
                    {active ? strings.youAreHere : strings.travel}
                  </span>
                  <span
                    className={`mt-auto flex items-center gap-1 text-[0.6rem] uppercase tracking-[0.14em] ${
                      stamped ? "text-white" : "text-white/40"
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`inline-block h-1.5 w-1.5 rounded-full ${
                        stamped ? "bg-white" : "bg-white/25"
                      }`}
                    />
                    {stamped ? strings.stamped : strings.unvisited}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
