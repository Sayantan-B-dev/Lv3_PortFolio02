# Task Log

Legend: `[*]` done / in place, `[ ]` pending.

## Objective
Black-and-white hand-cut paper-art portfolio: endless looping road around a globe, 7 roadside dioramas. Keep music/PWA/menu/stats/profile; remove cats/cinema. Dummy GIF paths wired for later media.

## Decisions
- Roadside dioramas; globe/stops static, camera moves around the ring.
- Layered grayscale paper; dark HUD with white/gray accents (no gold `#c99b52`).
- Intro loads only `player.glb` + display font; dummy GIFs absent, tests skip `/images/gifs/`.
- Legacy room files kept unused; `SceneRoot` no longer imports them.
- AGENTS: read/update this log as work progresses; no proactive lint/build; header-only commits.

## Done
- [*] Installed global skills (`~/.agents/skills`: papercraft, r3f-*, threejs-*, scroll-world, find-skills).
- [*] `src/content/road.ts`: globe/road constants, `ROAD_STOPS`, camera/stop helpers.
- [*] `src/scene/paperTextures.ts`: cached canvas textures (globe, road, poster, sign, intro, paper).
- [*] `src/content/rooms.ts`: dummy GIF paths, home hero frame, new playground copy, `playground.video` removed.
- [*] `src/scene/PaperWorld.tsx`: globe, road bands, 7 dioramas, billboard signs, clouds, sun, lights.
- [*] `src/scene/RoadControls.tsx`: ring camera pose, yaw/pitch, pointer lock, mouse look, WASD/arrows, touch sticks, stop focus, E/click.
- [*] `src/components/StopPanel.tsx`: paper panel with procedural posters, notes, links, next-stop travel.
- [*] `src/scene/assets.ts` + `src/scene/useAssets.ts`: `preloadWorld` / `useWorldAssets` (player model + fonts).
- [*] `src/content/config.ts`: paper/route copy, stop-panel strings, monochrome theme metadata (old keys kept for legacy files).
- [*] `src/scene/SceneRoot.tsx`: rewritten for road flow (world assets, road controls, stop panel, map travel, HUD).
- [*] `AGENTS.md`: added rule to read/update `log_task.md`.

## Game feel pass (latest)
- [*] `RoadControls`: walk bob and sway from real distance walked, landing dip on jump, all off under `prefers-reduced-motion`.
- [*] `useStamps`: each opened stop gets a stamp, saved in `localStorage`; HUD squares light per stamp, route map marks stamped stops, stop panel shows an ink seal, map reports the road complete at 7/7.
- [*] HUD wayfinding: next stop, distance in 5 m steps and lap, fed by `onRouteChange`.
- [*] Travel now flashes a paper wipe and names the arriving stop.
- [*] Intro shows name, kicker and controls instead of a generic wait line.
- Note: `npm run test` still fails on the old `fetch_file_index.json` checks; the app no longer reads that index and `scripts/build-file-index.mjs` lists removed models. Not touched yet.

## In Progress / Next
- [*] UI monochrome pass: `globals.css`, `page.tsx`, `layout.tsx`, `IntroOverlay`, `PauseOverlay`, `ClickHint`, `OptionsDialog`, `RoomMap`, `ProfileCard`, `StatsMonitor`, `MusicControls`, `InstallApp`, `OrientationGate`, `TouchJoystick`, `NoteCard` (legacy).
- [*] Branding: `SITE.name = "Sayantan Bharati Portfolio"`, `shortName = "SBP"`, manifest categories, offline title; removed all `<kbd>` elements and old birthday-era copy.
- [*] `OptionsDialog`: removed jump row, added map line, grayscale avatar/photo; `RoomMap` route markers; `ProfileCard` grayscale avatar.
- [*] `useSfx`: removed unused oiia/cat sound loading.
- [*] Jump + crouch in `RoadControls` (Space jump, C/Ctrl crouch, vertical velocity/gravity, touch buttons).
- [*] Gun viewmodel + shooting removed on request; click/E opens focused stop again.
- [*] Environment: grayscale Earth globe texture, asphalt-like road texture.
- [*] Environment props: city-only loop with trees, city buildings all around and birds; village houses/animals/NPCs removed.
- [*] Fixed prop basis handedness so buildings and trees stand square to the ground.
- [*] Dense city: rendered with `InstancedMesh` groups to keep draw calls low. Parked cars removed.
- [*] Road markings: crosswalks at stops, yellow chevrons along the road.
- [*] Removed side-road branches and waypoints; the road is one clean loop again.
- [*] Dense colour city: instanced houses, city blocks, towers, trees and bushes fill both roadsides; globe, road, facades, signs and lights recoloured.
- [*] Sky selector in settings: `space1`..`space6` GLB backdrops loaded through `ensureWorldModel`.
- [*] `RoadCats`: 96 cats (54 on low tier) in a crowd around the whole loop; two orange models only (cat-box + limca-cat, black cat removed); random wander plus strong flee from the player, separation pass so cats never overlap; cat-box head/ears/paws moved by a vertex shader, other models use their clips.
- [*] Road look: plain blue globe, mono gray road, no white edge lines, no crosswalks/chevrons.
- [*] Profile card is much smaller; `Y` key switches to a random sky; sky follows the player and stays upright.
- [*] Profile: 3D avatar replaced by `/profile/me.webp` in card and menu; intro no longer waits for `player.glb`.
- [*] Updated `src/tests/rooms.test.ts` for GIF placeholders / removed `playground.video`.
- [*] `npx tsc --noEmit` passed after the cat/road/profile changes; `npm run test` still has the 3 pre-existing missing-file failures.
- [ ] Add `src/tests/road.test.ts` coverage for jump/shoot/road math if needed.
- [ ] Update `DESIGN.md` and AGENTS "Current implementation map".
- [ ] Manual smoke test in browser; commit when complete (header-only message).

## Key Files
- World: `src/content/road.ts`, `src/scene/paperTextures.ts`, `src/scene/PaperWorld.tsx`, `src/scene/RoadControls.tsx`.
- Flow: `src/scene/SceneRoot.tsx`, `src/components/StopPanel.tsx`, `src/scene/assets.ts`, `src/scene/useAssets.ts`.
- Content/UI: `src/content/rooms.ts`, `src/content/config.ts`, `src/components/*`, `src/app/globals.css`, `src/app/page.tsx`.
- Tests/docs: `src/tests/rooms.test.ts`, `src/tests/road.test.ts` (new), `DESIGN.md`, `AGENTS.md`.

## Notes / Known Issues
- `PaperWorld` stop layout: platform r=3.35, backdrop 6.2x4.6, posters 1.5x2.1, sign 5.2x2.6; `STOP_SIDE_OFFSET = ROAD_WIDTH/2+3.6`; sign anchor h=6.4.
- `RoadControls` uses `GLOBE_RADIUS` for base Y; expects refs for travelled/look/lock/move inputs.
- Dummy `/images/gifs/*.gif` files are intentionally absent; `StopPanel` falls back to procedural SVG posters on image error.
- `public/fetch_file_index.json` not regenerated; no new public files added.
- UI colors/copy are still mostly old until the pass above; no tests run since edits.

## 2026-12-22 City models pass
- [*] `src/scene/cityModels.ts`: loads the new GLB packs, cuts them into merged per-material pieces, instanced on fixed slots. Rows never overlap; all buildings face the road by their widest facade (quarter turns).
- [*] Trees (3 types) on the verge off the road, sunk into the ground; houses/pack buildings/skyline fill both sides densely.
- [*] Road band uses the asphalt tile extracted from `low_road.glb` (`public/images/road-asphalt.jpg`), loaded in the world intro; pavement strips added.
- [*] `low_road.glb` and `lowpoly_city_street_pack...glb` only contribute a texture / 3 buildings; the rest are unused.
- Note: `scripts/build-file-index.mjs` was already broken (lists removed models); index not regenerated.

## 2026-12-24 City density and life pass
- [*] Removed the street pack model and its `CITY_MODELS.street` reference.
- [*] `cityModels.ts`: buildings now fill the whole globe in curved rows on both sides of the road, with stop clearance only near the road, varied tints/types, no same-type neighbors within a ring, and bases sunk below the pavement.
- [*] `CityLife.tsx`: added instanced two-way cars with spinning wheels, articulated walking pedestrians, and pavement lamps.
- [*] Soft drifting sprite clouds in `PaperWorld.tsx` using procedural `cloudTexture` in `paperTextures.ts`; city life pauses with the scene and respects reduced motion.
- [*] Verified with `npx tsc --noEmit` and a headful Chrome orbit smoke test (no runtime errors). Stats at 1280x800 dev: about 151 draws, 685k triangles, 49 FPS. Lint/build not run per project rule.

## 2026-12-28 Atmosphere
- Added haze, sun glow, instanced contact shadows and lane-based wheel rotation. Low quality skips dust and asphalt detail.
- TypeScript and preview HTTP 200 passed. 32 tests passed, three legacy room asset tests failed on missing models. Browser unavailable for visual and FPS checks.

## 2026-12-28 Road and checkpoints
- Replaced traffic and generic boards with planted verges, seven sculptures, compact labels and forward chevrons. Sprint blur skips Low and reduced motion.
- TypeScript and HTTP 200 passed. 32 tests passed, three legacy model checks failed. Browser preview unavailable.

## Wind and reflective stops
- Added counterflow dust, wind lines, shader tree sway and animated metallic sculptures. TypeScript and HTTP 200 passed. Same three legacy asset failures. Browser unavailable.
- Uncommitted per request. Ambient motion continues without pointer lock. Increased sway, wind and cloud speed. Maple cutout masks 52,585 pale pixels. TypeScript, diff check and HTTP 200 passed. Browser unavailable.
- Uncommitted. Shared globe shade texture for static scenery, instanced cat/player contact shadows, varied drifting dust, layered noise clouds and sun halo. TypeScript, diff and HTTP 200 passed. 32/35 tests passed with same asset failures. Visual/FPS checks unavailable.
- Restored mixed cat models with paw-height sampling, visible spawn pair, block hands, pet and toss. Added randomized pebbles, stronger tree shadows, animated stops, C guide, M menu, R map, Ctrl crouch and Y procedural night. Removed six sky models. No commit requested.
- Simulated both cat pickups, squish and 6.7 m landings using local GLBs. TypeScript and HTTP 200 passed. Same three missing legacy asset failures. No browser visual check.
- Uncommitted. Four tapered neon arcs rise only with close aim. Shared focus gate for clicks, taps and E. Reduced dust and pebbles, faded threads, brick tree borders, longer arms and 2.4 s petting.
- 35 focus simulations and both cat interactions passed. TypeScript, diff and HTTP 200 passed. Same three legacy asset failures. Browser visuals unverified.
- Fixed ring uniforms on the live shader material, sped up ambient motion, reduced crosshair to 2px and added rounded textured bricks and noisy stones. Fiber applyProps simulation plus 35 focus checks, types, diff and HTTP 200 passed. Three legacy asset tests still fail. No commit.
- Restored 13 referenced room assets in e822760 and indexed the current player for both tiers. Regenerated 37 entries. All 35 tests, TypeScript, HTTP 200 and diff checks passed. Browser host unavailable for visual and FPS checks.
