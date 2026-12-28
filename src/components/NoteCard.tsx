"use client";

import { useEffect } from "react";
import type { NoteContent } from "@/content/rooms";

type NoteCardProps = {
  note: NoteContent;
  onClose: () => void;
  onOpenLink: (href: string) => void;
};

/**
 * The message of a sticky note, read as a card. The pointer is free while this
 * is open, so the corner button is the real way out; Esc closes it too.
 */
export function NoteCard({ note, onClose, onOpenLink }: NoteCardProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.repeat) return;
      event.preventDefault();
      onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="note-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="note-card-label"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="glass note-panel">
        <button
          type="button"
          aria-label="Close note"
          onClick={onClose}
          className="note-close"
        >
          ×
        </button>

        <p id="note-card-label" className="note-label">
          {note.label}
        </p>
        <p className="note-message">{note.message}</p>

        {note.links?.length ? (
          <div className="note-links">
            {note.links.map((link) => (
              <button
                data-sfx="handled"
                key={`${link.label}-${link.href}`}
                type="button"
                onClick={() => onOpenLink(link.href)}
                className="note-link"
              >
                {link.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
