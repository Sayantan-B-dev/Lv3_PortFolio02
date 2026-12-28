"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SFX } from "@/content/sounds";

type SoundName = keyof typeof SFX;

export const DEFAULT_SFX_VOLUME = 0.3;
const SFX_VOLUME_KEY = "kg-sfx-volume";

function readSfxVolume() {
  if (typeof window === "undefined") return DEFAULT_SFX_VOLUME;
  try {
    const saved = window.localStorage.getItem(SFX_VOLUME_KEY);
    if (saved === null) return DEFAULT_SFX_VOLUME;
    const value = Number(saved);
    return Number.isFinite(value)
      ? Math.min(1, Math.max(0, value))
      : DEFAULT_SFX_VOLUME;
  } catch {
    return DEFAULT_SFX_VOLUME;
  }
}

function replay(audio: HTMLAudioElement | undefined) {
  if (!audio) return;
  audio.currentTime = 0;
  void audio.play().catch(() => {});
}

export function useSfx() {
  const sounds = useRef<Partial<Record<SoundName, HTMLAudioElement>>>({});
  const walkingActive = useRef(false);
  const [alarmActive, setAlarmActiveState] = useState(false);
  const [volume, setVolumeState] = useState(readSfxVolume);
  const play = useCallback((name: SoundName) => replay(sounds.current[name]), []);

  useEffect(() => {
    const created = Object.fromEntries(
      Object.entries(SFX).map(([name, url]) => {
        const audio = new Audio(url);
        audio.preload = "auto";
        audio.volume = name === "alarm" ? 0 : DEFAULT_SFX_VOLUME;
        audio.loop = name === "walk" || name === "alarm";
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

  useEffect(() => {
    for (const [name, audio] of Object.entries(sounds.current)) {
      if (name !== "alarm") audio.volume = volume;
    }
    try {
      window.localStorage.setItem(SFX_VOLUME_KEY, String(volume));
    } catch {
      // Sound volume still applies for this session when storage is unavailable.
    }
  }, [volume]);

  useEffect(() => {
    const alarm = sounds.current.alarm;
    if (!alarm) return;

    const target = alarmActive
      ? Math.min(1, (volume / DEFAULT_SFX_VOLUME) * 0.1)
      : 0;
    if (alarmActive && alarm.paused) void alarm.play().catch(() => {});

    let frame = 0;
    let previousTime = 0;
    const duration = target > alarm.volume ? 900 : 1500;
    const start = alarm.volume;
    const animate = (time: number) => {
      if (!previousTime) previousTime = time;
      const progress = Math.min(1, (time - previousTime) / duration);
      alarm.volume = start + (target - start) * progress;
      if (progress < 1) {
        frame = requestAnimationFrame(animate);
      } else if (target === 0) {
        alarm.pause();
      }
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [alarmActive, volume]);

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

  const setVolume = useCallback((nextVolume: number) => {
    setVolumeState(Math.min(1, Math.max(0, nextVolume)));
  }, []);

  const setAlarmActive = useCallback((active: boolean) => {
    setAlarmActiveState(active);
  }, []);

  return {
    setWalkingActive,
    setAlarmActive,
    volume,
    setVolume,
    playDoor: useCallback(() => play("door"), [play]),
    playStation: useCallback(() => play("station"), [play]),
    playPick: useCallback(() => play("pick"), [play]),
    playPet: useCallback(() => play("pet"), [play]),
    playThrow: useCallback(() => play("throw"), [play]),
    playInteract: useCallback(() => play("interact"), [play]),
  };
}
