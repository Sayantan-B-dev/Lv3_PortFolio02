"use client";

import { useCallback, useEffect, useState } from "react";
import { ROOM_ORDER, type RoomId } from "@/content/rooms";

/**
 * A stop's stamp is the small reward for opening it. The set survives reloads,
 * so a returning visitor can see the road already partly explored.
 */
const STORAGE_KEY = "paper-road.stamps";

function readStamps(): RoomId[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return ROOM_ORDER.filter((id) => parsed.includes(id));
  } catch {
    return [];
  }
}

export function useStamps() {
  const [stamps, setStamps] = useState<readonly RoomId[]>([]);

  useEffect(() => {
    setStamps(readStamps());
  }, []);

  const stamp = useCallback((id: RoomId) => {
    setStamps((current) => {
      if (current.includes(id)) return current;
      const next = [...current, id];
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Private mode blocks storage; the stamp still counts for this visit.
      }
      return next;
    });
  }, []);

  return { stamps, stamp };
}
