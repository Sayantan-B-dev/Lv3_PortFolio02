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

## 2026-12-28 | Road, checkpoints and cat interactions

### What changed

- Replaced cars, pedestrians and flat checkpoint boards with planted verges, forward chevrons and seven metallic sculptures. Each stop has its own animation and a compact label.
- Four tapered neon arcs spin at each base. They rise smoothly when the visitor is within 4.5 m along the route, within 8.6 m of the focus point and aiming at the stop. The same checks govern opening by click, tap or E. The animation now updates the mounted shader material.
- Added warmer daylight, haze, a sun halo, layered moving clouds, wind streaks and fine dust blowing against the route. Trees sway, maple leaves use a white-background cutout, and ambient motion continues when the mouse is unlocked.
- Added procedural road detail, textured pebbles, rounded brick borders around thin trees, baked building and tree shadows, and moving contact shadows for cats and the player. Low quality reduces particles, clouds and cats and skips sprint blur and fine asphalt maps.
- Replaced six space backdrops with daylight and a cloudless night sky featuring stars, constellation lines and a glowing crescent. Daylight is the default.
- Restored both orange and boxed cats. Ground placement uses sampled animation poses. Two cats start ahead of the visitor. Block hands support pickup, a 2.4-second petting animation and a forward toss with a feet-first landing.
- Restored 13 missing room models from Git history. Both quality tiers use the current player model. Regenerated the 37-entry preload index.

### Controls

- WASD or arrows move, Shift runs, Space jumps and left Ctrl crouches. Click the scene to capture the mouse. The aiming dot is 2 px wide.
- Aim nearby and press E to pick up a cat or open a checkpoint. Left-click pets a held cat or opens a focused checkpoint. Right-click tosses a held cat.
- C toggles the controls guide, M opens or closes the menu, R toggles the route map and Y switches day and night. Esc closes a panel or releases the mouse.
- Touch uses the movement and look sticks, nearby cat buttons and checkpoint taps. Night mode is available in the menu.

### Verification and history

- All 35 project tests, TypeScript and Git whitespace checks passed. The local preview returned HTTP 200.
- Local simulations covered 35 checkpoint focus cases, mounted shader values and pickup, petting and landing for both cat models. Browser visuals and integrated-GPU performance remain unverified because the browser host was unavailable.
- Commits in order were `f55fa9d` (atmosphere), `7463a8f` (road and sculptures), `27e0182` (wind and reflections), `e822760` (room assets) and `af91147` (interactions and day/night scene).

## 2026-12-28 | Initial scene loading and device quality

- [*] Expanded the road intro gate to wait for the road texture, display font, city buildings/trees, and both cat models before WebGL mounts; model decoding is sequential to limit peak memory.
- [*] Low tier devices skip the two heaviest tree models; tier selection now uses memory, CPU count, data saver and connection speed rather than treating every touch device as low tier.
- [*] Automatic renderer quality now selects low, balanced or high based on hardware resources and software rendering.
- [*] `npm.cmd run test`: all 35 tests passed; `npx.cmd tsc --noEmit` passed; `git diff --check` passed.
- [*] Committed together as `06c81fc` with a header-only message.

## 2026-12-28 | Production portrait and planted roadside bushes

- [*] Profile portrait is eagerly loaded from the public asset URL; a static import was later reverted because Vercel Turbopack rejects this valid WebP during decoding.
- [*] Added the three user-provided bush models in consecutive thirds of the loop, behind the trees near building fronts; all three are in the initial scene preload on every quality tier.
- [*] Increased building sink into the globe and placed bushes at a 0.65 m ground sink.
- [*] All 35 project tests and `npx.cmd tsc --noEmit` passed; production build completed with a static prerender.
- [*] Rechecked tests, typecheck and `git diff --check` after the final placement adjustment.
- [*] Committed as `18db845`; the third bush asset is removed in the hedge update below.

## 2026-12-28 | Continuous hedge around stations

- [*] Replaced the three-model thirds with a dense hedge: `bush.glb` and `stylized_bush.glb` each cover half the loop on both road sides.
- [*] Removed `stylized_bush_v1.glb` from disk and the model list. Station-side hedge paths bend around the back of each circular base, keeping the front open; the opposite side stays continuous.
- [*] All 35 tests, TypeScript and `git diff --check` passed. A live visual check was blocked because the browser host is unavailable.
- [*] Committed as `575de40` with a header-only message.

## 2026-12-28 | Vercel portrait build fix

- [*] Kept the portrait on its eager `/profile/me.webp` URL so Turbopack serves it from `public/` without decoding it during bundling.
- [*] `npm.cmd run build` passed; all 35 project tests and `git diff --check` passed.
- [*] Committed as `05943f2` with a header-only message.

## 2026-12-29 | Scene and interface sound effects

- [*] Added pick-up, pet, throw, station, link-interaction and general control-click sounds; all effects including walking and travel are set to 80% volume.
- [*] Cat sounds play only for successful actions. The station uses its sci-fi sound; links use `interact.mp3`; normal UI controls use `clicksoundeffect.mp3`.
- [*] Added all eight active SFX to the initial loading progress and removed unused audio files.
- [*] All 35 project tests, TypeScript and `git diff --check` passed.
- [*] Committed as `f911d12` with a header-only message.

## 2026-12-29 | Site metadata and icons

- [*] Updated site metadata and replaced the app/PWA icons with the supplied favicon set; removed the outdated maskable icon.
- [*] Committed as `bf9a42a` with a header-only message.

## 2026-12-29 | Sound controls and checkpoint alarm

- [*] Added a menu slider for all SFX, persisted its setting, set its default to 30%, and set default root music volume to 5%.
- [*] Added `scifi-alarm.mp3` for active checkpoint focus, with a soft fade in/out and 10% volume at the default SFX setting.
- [*] Committed as `23e2fb2` with a header-only message.

## 2026-12-29 | Music playlist filenames

- [*] Renamed the six public music tracks to `music1.mp3` through `music6.mp3`; the folder-based playlist picks up the new paths and order automatically.
- [*] Committed as `4ad3a38` with a header-only message.

## 2026-12-29 | Cat pickup interaction

- [*] Clicking a nearby, directly viewed cat picks it up using the same check as E. Left click pets a held cat; the pickup prompt is smaller.
- [*] Committed as `b30434d` with a header-only message.

## 2026-12-29 | Profile portrait

- [*] Switched the menu and profile card portrait to `public/images/high_upper_body.jpeg` and refreshed the asset index.
- [*] Committed as `2b3be61` with a header-only message.
- [*] All 35 tests, TypeScript and `git diff --check` passed.
