"use client";

import { useCallback, useEffect, useRef } from "react";
import { SFX } from "@/content/sounds";

type SoundName = keyof typeof SFX;

const SFX_VOLUME = 0.8;

function replay(audio: HTMLAudioElement | undefined) {
  if (!audio) return;
  audio.currentTime = 0;
  void audio.play().catch(() => {});
}

export function useSfx() {
  const sounds = useRef<Partial<Record<SoundName, HTMLAudioElement>>>({});
  const walkingActive = useRef(false);
  const play = useCallback((name: SoundName) => replay(sounds.current[name]), []);

  useEffect(() => {
    const created = Object.fromEntries(
      Object.entries(SFX).map(([name, url]) => {
        const audio = new Audio(url);
        audio.preload = "auto";
        audio.volume = SFX_VOLUME;
        audio.loop = name === "walk";
        return [name, audio];
      }),
    ) as Record<SoundName, HTMLAudioElement>;
    sounds.current = created;

    if (walkingActive.current) void created.walk.play().catch(() => {});

    const handleClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const control = target.closest<HTMLElement>(
        "button, a, [role='button'], input[type='button'], input[type='submit'], summary",
      );
      if (!control || control.dataset.sfx === "handled") return;
      play(control.matches("a") || control.dataset.sfx === "interact" ? "interact" : "click");
    };
    document.addEventListener("click", handleClick, true);

    return () => {
      document.removeEventListener("click", handleClick, true);
      for (const audio of Object.values(created)) audio.pause();
      sounds.current = {};
    };
  }, [play]);

  const setWalkingActive = useCallback(
    (active: boolean) => {
      if (walkingActive.current === active) return;
      walkingActive.current = active;
      const walk = sounds.current.walk;
      if (!walk) return;
      if (active) void walk.play().catch(() => {});
      else walk.pause();
    },
    [],
  );

  return {
    setWalkingActive,
    playDoor: useCallback(() => play("door"), [play]),
    playStation: useCallback(() => play("station"), [play]),
    playPick: useCallback(() => play("pick"), [play]),
    playPet: useCallback(() => play("pet"), [play]),
    playThrow: useCallback(() => play("throw"), [play]),
    playInteract: useCallback(() => play("interact"), [play]),
  };
}
