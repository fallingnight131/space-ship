# SS VAGRANT — deck walk

A small first-person walk through the interior of a light freighter in flight.
Everything is procedural: no downloaded models or textures — canvas-painted
PBR maps, kit-bashed primitive geometry, shader planet and starfield.

## Run

```bash
npm install
npm run dev        # then open http://localhost:5173 and click to board
```

WASD move · mouse look · **E** interact (bed / galley cooktop / bathroom sink) · ESC releases the pointer.

## Tools

```bash
node tools/shot.mjs          # build + headless screenshots of 9 viewpoints -> shots/
node tools/shot.mjs --rest   # same, in rest-cycle lighting
node tools/verify.mjs        # functional check of the three interactions
```

Both tools use the system Chrome at `/Applications/Google Chrome.app`.

## Layout

`src/textures.js` canvas texture factory · `src/ship.js` interior + lighting rig ·
`src/space.js` starfield/planet/nebulae · `src/player.js` controls + collision ·
`src/interact.js` raycast interactions · `src/post.js` GTAO/bloom/ACES/grain ·
`src/hud.js` DOM overlay · `src/main.js` assembly.

See `PROGRESS.md` for the build log.
