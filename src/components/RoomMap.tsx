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
      className="map-overlay"
      onClick={onClose}
    >
      <section
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={strings.title}
        className="glass map-panel"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="map-header">
          <div>
            <p className="map-eyebrow">{strings.eyebrow}</p>
            <h2 className="map-title">{strings.title}</h2>
            <p className="map-hint">{strings.hint}</p>
            <p className="map-collected">
              {stamps.length >= ROOM_ORDER.length
                ? strings.complete
                : strings.collected(stamps.length, ROOM_ORDER.length)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={strings.close}
            className="map-close"
          >
            Esc
          </button>
        </div>

        <ol className="map-list">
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
                  className={`map-stop${active ? " is-active" : ""}`}
                >
                  <span className="map-stop-number" aria-hidden="true">
                    {String(stop.number).padStart(2, "0")}
                  </span>
                  <span className="map-stop-title">{room.title}</span>
                  <span className="map-stop-status">
                    {active ? strings.youAreHere : strings.travel}
                  </span>
                  <span
                    className={`map-stamp${stamped ? " is-stamped" : ""}`}
                  >
                    <span aria-hidden className="map-stamp-dot" />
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
