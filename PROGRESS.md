# PROGRESS — SS Vagrant deck-walk demo

Autonomous build loop: **build → screenshot → judge vs rubric → fix → commit → repeat.**

## Stopping condition

Stop when one full screenshot review (the 9-shot set in `tools/shot.mjs`, plus a
rest-cycle shot) passes **every** rubric line below with no new regressions, AND
the perf budget holds (≥55 fps headless on real GPU, ≤220 draw calls, ≤1.5M tris).

## Rubric (from claude.md, expanded into checkable lines)

- [ ] R1 Lighting: deliberate key/fill/accent per room; warm practicals vs cool space light; emissives genuinely glow.
- [ ] R2 Post: ACES + bloom tuned (no blowout), AO visibly grounding objects, vignette + grain subtle, corridor fog depth.
- [ ] R3 Materials: ≥3 distinct PBR families readable (worn metal / painted panel / fabric-rubber); roughness variation visible; metals reflect env.
- [ ] R4 Palette: cohesive off-white hull + orange accents + teal practicals; nothing default-gray.
- [ ] R5 No large bare surfaces: every wall/ceiling/floor has panels, seams, grime, greebles, pipes or grates.
- [ ] R6 Space view: parallax starfield drift visible in ~5s; planet with atmo rim + sliding clouds (60–90s); nebulae present.
- [ ] R7 Interior layout reads as used Star-Wars freighter: corridor + cockpit + quarters + galley + bathroom, kit-bashed detail.
- [ ] R8 Interactions: bed / galley / bathroom raycast prompts + effects work (verified via `__demo.interact`).
- [ ] R9 Perf: budget above.

## Iterations

### it-0 — scaffold + full first pass (2026-07-02)

Everything written in one pass: modules (`textures/ship/space/player/interact/post/hud/main`),
procedural canvas PBR texture sets, kit-bash geometry merged per material,
day/rest lighting rig, GTAO+bloom+ACES+grain post stack, star shells + shader
planet, puppeteer screenshot harness (`tools/shot.mjs`).

### it-1 — first screenshots (2026-07-02)

Harness fixes: puppeteer Chromium download failed → system Chrome via
`executablePath`; `URL.pathname` percent-encoded the 代码 dir → `fileURLToPath`.
GL = ANGLE Metal (Apple M4), 60 fps. Review: corridor bones excellent; but
brushed-metal read as **wood grain** everywhere, panel grime = soot clouds,
custom env map tinted all metals green-teal, bathroom mirror bloom blowout,
blanket stripes read as picnic table, rib chamfer beams rotated wrong.

### it-2 — material + lighting repairs

Metal streaks −70%, grime rebuilt as seam-hugging + corner soot + drips,
neutral env with warm/teal accents only, glass/mirror toned down, spot
retargeted, seat fabric desaturated, porthole ring slimmed, star/nebula
density up, soft dust sprites. Review: corridor+quarters+galley now solid;
cockpit too dark; mirror still blown (point light 0.4 m in front of it —
direct specular); porthole ring plate no longer covered the square wall hole.

### it-3 — cockpit glow + fixes

Porthole hole 0.66 m + plate 0.5 m; footwell teal strips + stronger fill in
cockpit; mirror light moved to ceiling, roughness up → blowout gone; teal trim
band in bathroom; folded-bunk straps/louver. Verified all interactions via
`tools/verify.mjs` (hover prompts, eat toast, sleep rest-cycle t→0→day,
refresh) — 8/8 PASS. Star drift confirmed visible in 5 s (drift-t0/t5 pair).
Planet terminator was lit from the wrong side — shader used origin-based sun
direction; now uses planet→sun. planet-close pose reframed: full disc + moon
through the raked viewport. fps 60 (vsync), ~87k tris, ≤240 calls incl. AO+shadow passes.
