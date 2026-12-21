"use client";

import { useCallback, useEffect, useRef } from "react";

const WALK_URL = "/sfx/cs2-walking-sfx.mp3";
const DOOR_URL = "/sfx/fnaf-4-door-opening.mp3";
const BOOK_URL = "/sfx/book-opening.mp3";

function replay(audio: HTMLAudioElement | null) {
  if (!audio) return;
  audio.currentTime = 0;
  void audio.play().catch(() => {});
}

export function useSfx() {
  const walkRef = useRef<HTMLAudioElement | null>(null);
  const doorRef = useRef<HTMLAudioElement | null>(null);
  const bookRef = useRef<HTMLAudioElement | null>(null);
  const walkingActive = useRef(false);

  useEffect(() => {
    const walk = new Audio(WALK_URL);
    walk.preload = "auto";
    walk.loop = true;
    walk.volume = 0.55;

    const door = new Audio(DOOR_URL);
    door.preload = "auto";
    door.volume = 0.54;

    const book = new Audio(BOOK_URL);
    book.preload = "auto";
    book.volume = 0.7;

    walkRef.current = walk;
    doorRef.current = door;
    bookRef.current = book;
    if (walkingActive.current) void walk.play().catch(() => {});

    return () => {
      walk.pause();
      door.pause();
      book.pause();
      walkRef.current = null;
      doorRef.current = null;
      bookRef.current = null;
    };
  }, []);

  const setWalkingActive = useCallback((active: boolean) => {
    if (walkingActive.current === active) return;

    walkingActive.current = active;
    const audio = walkRef.current;
    if (!audio) return;

    if (active) {
      void audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, []);

  const playDoor = useCallback(() => replay(doorRef.current), []);
  const playBook = useCallback(() => replay(bookRef.current), []);

  return { setWalkingActive, playDoor, playBook };
}
