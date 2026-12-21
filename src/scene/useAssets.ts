"use client";

import { useEffect, useState } from "react";
import { START_ROOM, type RoomId } from "@/content/rooms";
import {
  getAssetState,
  getWorldAssetState,
  preloadAssets,
  preloadWorld,
  subscribeAssets,
  subscribeWorldAssets,
  type AssetState,
  type WorldAssetState,
} from "./assets";

/** One preload pass for the whole app, with progress shared through a store. */
export function useAssets(
  startRoom: RoomId = START_ROOM,
  enabled = true,
) {
  const [state, setState] = useState<AssetState>(getAssetState);

  useEffect(() => subscribeAssets(setState), []);

  useEffect(() => {
    if (enabled) void preloadAssets(startRoom);
  }, [enabled, startRoom]);

  return state;
}

/** Lightweight gate for the paper world: player model plus display font. */
export function useWorldAssets(enabled = true) {
  const [state, setState] = useState<WorldAssetState>(getWorldAssetState);

  useEffect(() => subscribeWorldAssets(setState), []);

  useEffect(() => {
    if (enabled) void preloadWorld();
  }, [enabled]);

  return state;
}
