// main.js — assembly: renderer, environment, modules, game loop, debug hooks.
import * as THREE from 'three';
import { buildShip } from './ship.js';
import { buildSpace } from './space.js';
import { buildPost } from './post.js';
import { Player } from './player.js';
import { Interactions } from './interact.js';
import { Hud } from './hud.js';
import { QualityController } from './quality.js';

const params = new URLSearchParams(location.search);
const SHOT_MODE = params.has('shot');

// ------------------------------------------------------------- renderer ----
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x01030a);
scene.fog = new THREE.FogExp2(0x0d1218, 0.052);

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.08, 4200);

// --------------------------------------------------- environment (PMREM) ----
// A tiny procedural "light room" in the ship's palette, baked to PMREM so
// the metals have something believable to reflect.
{
  const envScene = new THREE.Scene();
  const add = (color, intensity, w, h, x, y, z, lookOrigin = true) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) }),
    );
    m.position.set(x, y, z);
    if (lookOrigin) m.lookAt(0, 0, 0);
    envScene.add(m);
  };
  envScene.background = new THREE.Color(0x101214);
  add(0xffeedd, 2.8, 6, 2, 0, 5, 0);        // warm key overhead
  add(0x9aa2ac, 0.85, 7, 4, -6, 1.5, -1);   // neutral wall bounce
  add(0x8a929c, 0.75, 7, 4, 6, 1.5, 1);     // neutral wall bounce
  add(0x53e6d6, 1.1, 4, 0.6, -5, 2.4, 3);   // teal strip accent
  add(0xff9a50, 1.0, 2.5, 0.6, 4.5, 1.0, -3); // orange practical accent
  add(0x8fb6dd, 1.0, 4, 3, 2, 1.5, 5);      // cool window
  add(0x272a2e, 0.8, 8, 8, 0, -4.5, 0);     // floor bounce
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0.06).texture;
  pmrem.dispose();
}

// --------------------------------------------------------------- modules ----
const hud = new Hud();
const ship = buildShip(scene);
const space = buildSpace(scene);
space.setPixelRatio(renderer.getPixelRatio());

const hemi = new THREE.HemisphereLight(0xa8b4c4, 0x2c2620, 0.32);
scene.add(hemi);
ship.lighting.hemi = hemi;

const player = new Player(camera, renderer.domElement, ship.colliders);
const interactions = new Interactions({
  camera, interactables: ship.interactables, hud, lighting: ship.lighting, player,
});
const post = buildPost(renderer, scene, camera);
const quality = new QualityController({ renderer, post, space, hud, shotMode: SHOT_MODE });

// boot overlay → pointer lock
document.getElementById('boot').addEventListener('click', () => player.lock());
player.onLockChange = (locked) => {
  if (locked) hud.hideBoot();
  else if (!SHOT_MODE) hud.showBoot();
};
if (SHOT_MODE) { hud.hideBoot(); }

// intro fade from black
hud.fadeTo(0, SHOT_MODE ? 60 : 1800);

// ----------------------------------------------------------------- loop ----
const clock = new THREE.Clock();
let time = 0;
let frames = 0;
let fpsWindow = [];

renderer.info.autoReset = false;
function frame() {
  renderer.info.reset();
  const dt = Math.min(clock.getDelta(), 0.05);
  time += dt;
  player.update(dt, time);
  ship.update(dt, time);
  space.update(dt, time);
  interactions.update(dt);
  hud.tick(dt);
  post.render(dt, time);
  quality.tick(dt);
  frames++;
  fpsWindow.push(performance.now());
  if (fpsWindow.length > 240) fpsWindow.shift();
}
renderer.setAnimationLoop(frame);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  quality.resize();
});

// ------------------------------------------------------------ debug hooks ----
const gl = renderer.getContext();
const dbgInfo = gl.getExtension('WEBGL_debug_renderer_info');
// log which GPU the browser picked (renderer requests 'high-performance',
// so dual-GPU machines should report the discrete card here)
if (dbgInfo) console.info('[vagrant] GPU:', gl.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL));
window.__demo = {
  ready: false,
  gl: dbgInfo ? gl.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL) : 'unknown',
  setCam(x, y, z, tx, ty, tz) { player.setPose(x, y, z, tx, ty, tz); },
  setMode(mode, secs = 0.1) { ship.lighting.setMode(mode, secs); },
  info() {
    return {
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      pixelRatio: renderer.getPixelRatio(),
      quality: quality.mode,
    };
  },
  sampleFPS(seconds = 3) {
    return new Promise((resolve) => {
      const start = frames;
      setTimeout(() => resolve((frames - start) / seconds), seconds * 1000);
    });
  },
  interact(id) {
    const item = ship.interactables.find((i) => i.id === id);
    if (item) interactions.run(item);
  },
  interactionLabel(id) {
    const item = ship.interactables.find((i) => i.id === id);
    return item ? (typeof item.label === 'function' ? item.label() : item.label) : null;
  },
  interactionState(id) {
    const item = ship.interactables.find((i) => i.id === id);
    return item && item.getState ? item.getState() : null;
  },
  setQuality(mode) { quality.setMode(mode); },
  scene,
  post,
  quality,
  player,
  hoverLabel: () => {
    if (!interactions.hover) return null;
    return typeof interactions.hover.label === 'function'
      ? interactions.hover.label()
      : interactions.hover.label;
  },
  lightT: () => ship.lighting.t,
  toastText: () => document.getElementById('toast').textContent,
  forceHoverCheck() {
    // interactions normally require pointer lock; emulate for the harness
    player.locked = true;
    interactions.update(0.016);
    player.locked = false;
    return this.hoverLabel();
  },
};
// flag ready once shaders have compiled and a few frames have rendered
setTimeout(() => {
  renderer.compile(scene, camera);
  requestAnimationFrame(() => { window.__demo.ready = true; });
}, 400);
