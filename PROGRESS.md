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
Status: not yet screenshotted.
