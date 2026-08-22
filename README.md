# SS VAGRANT — deck walk

A small first-person walk through the interior of a light freighter in flight.
Everything is procedural: no downloaded models or textures — canvas-painted
PBR maps, kit-bashed primitive geometry, shader planet and starfield.

## Run

```bash
nvm install
nvm use
npm install
npm run dev        # then open http://localhost:5173 and click to board
```

WASD move · mouse look · **E** interact · **F2** cycles quality profiles · ESC releases the pointer.

Interactive controls include the bed, galley cooktop, bathroom sink, quarters
and bathroom sliding doors, ship-lighting control, cockpit autopilot and the
engineering diagnostic panel. Controls use the same center-screen prompt and
provide visual, HUD and synthesized audio feedback.

Quality defaults to adaptive balanced mode. F2 cycles Auto, Performance,
Balanced and Cinematic; Auto adjusts render resolution conservatively while
keeping the selected material, lighting and post-processing look intact.

## Windows / Linux

Everything runs cross-platform. `npm install` may try to download puppeteer's
own Chromium; if that fails (or to skip it), use
`PUPPETEER_SKIP_DOWNLOAD=1 npm install` — the tools auto-detect an installed
Chrome, Edge or Chromium (override with the `CHROME_PATH` env var).

## GPU

The renderer requests the high-performance GPU
(`powerPreference: 'high-performance'`), so dual-GPU laptops should pick the
discrete card automatically — the chosen GPU is logged to the console as
`[vagrant] GPU: …` at boot. If Windows still assigns the integrated GPU,
set your browser to "High performance" under
*Settings → System → Display → Graphics*.

## Tools

```bash
node tools/shot.mjs          # build + headless screenshots of 9 viewpoints -> shots/
node tools/shot.mjs --rest   # same, in rest-cycle lighting
node tools/verify.mjs        # movement + interaction + rest-cycle checks
node tools/flicker-check.mjs # fixed-camera consecutive-frame stability check
```

Both use the system Chrome/Edge (see above); on Windows the harness passes
`--force_high_performance_gpu`, on macOS `--use-angle=metal`.

## Layout

`src/textures.js` canvas texture factory · `src/ship.js` interior + lighting rig ·
`src/space.js` starfield/planet/nebulae · `src/player.js` controls + collision ·
`src/interact.js` raycast interactions · `src/post.js` GTAO/bloom/ACES/grain ·
`src/hud.js` DOM overlay · `src/quality.js` adaptive quality profiles ·
`src/main.js` assembly.

See `PROGRESS.md` for the build log.
