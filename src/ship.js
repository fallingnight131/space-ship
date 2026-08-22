// ship.js — the SS Vagrant's interior: kit-bashed from primitives, textured by
// textures.js, merged into one mesh per material family for draw-call economy.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  makePanelSet, makeMetalSet, makeDeckSet, makeFabricSet, makeRubberSet,
  makeScreen, makeRadar, makeLabel, makeHazardStripes, makePoster,
  makeGaugeFace, makeLouver, makeSoftDot,
} from './textures.js';

// ------------------------------------------------------------------ kit ----
// Consistent texel density: project UVs from world position along the
// dominant normal axis after baking each primitive's transform.
function worldUV(geom, s) {
  const p = geom.attributes.position, n = geom.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u * s; uv[i * 2 + 1] = v * s;
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s1 = new THREE.Vector3(1, 1, 1);

class Kit {
  constructor() { this.buckets = new Map(); }
  addGeom(mat, geom, matrix) {
    geom.applyMatrix4(matrix);
    if (mat.userData.uvScale) worldUV(geom, mat.userData.uvScale);
    if (!this.buckets.has(mat)) this.buckets.set(mat, []);
    this.buckets.get(mat).push(geom);
  }
  mat4(x, y, z, rx = 0, ry = 0, rz = 0, order = 'XYZ') {
    _e.set(rx, ry, rz, order); _q.setFromEuler(_e); _v.set(x, y, z);
    return new THREE.Matrix4().compose(_v, _q, _s1);
  }
  box(mat, w, h, d, x, y, z, o = {}) {
    this.addGeom(mat, new THREE.BoxGeometry(w, h, d),
      this.mat4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ'));
  }
  boxM(mat, w, h, d, matrix) { this.addGeom(mat, new THREE.BoxGeometry(w, h, d), matrix); }
  cyl(mat, rt, rb, h, seg, x, y, z, o = {}) {
    this.addGeom(mat, new THREE.CylinderGeometry(rt, rb, h, seg),
      this.mat4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ'));
  }
  torus(mat, r, tube, x, y, z, o = {}) {
    this.addGeom(mat, new THREE.TorusGeometry(r, tube, 8, o.seg || 24),
      this.mat4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0));
  }
  ring(mat, rIn, rOut, x, y, z, o = {}) {
    this.addGeom(mat, new THREE.RingGeometry(rIn, rOut, 28),
      this.mat4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0));
  }
  sphere(mat, r, x, y, z) {
    this.addGeom(mat, new THREE.SphereGeometry(r, 10, 8), this.mat4(x, y, z));
  }
  build(group) {
    for (const [mat, geoms] of this.buckets) {
      const mesh = new THREE.Mesh(mergeGeometries(geoms, false), mat);
      mesh.castShadow = !mat.transparent;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    this.buckets.clear();
  }
}

// ------------------------------------------------------------ materials ----
function buildMaterials() {
  const std = (set, extra = {}) => {
    const tile = extra.tileMeters ?? 2.4;
    delete extra.tileMeters;
    const m = new THREE.MeshStandardMaterial({
      map: set.map,
      roughnessMap: set.roughnessMap || null,
      metalnessMap: set.metalnessMap || null,
      normalMap: set.normalMap || null,
      metalness: set.metalnessMap ? 1.0 : 0,
      roughness: 1.0,
      envMapIntensity: 0.65,
      ...extra,
    });
    m.userData.uvScale = 1 / tile;
    return m;
  };

  const M = {
    hull: std(makePanelSet({ seed: 7, base: '#d6d2c6', accentChance: 0.10, grime: 0.5, wear: 0.55 }), { tileMeters: 2.6 }),
    hullB: std(makePanelSet({ seed: 23, base: '#c4bfae', accentChance: 0.05, darkChance: 0.09, grime: 0.72, wear: 0.8 }), { tileMeters: 2.2 }),
    metal: std(makeMetalSet({ seed: 21, tone: '#8d939b' }), { metalness: 0.92, tileMeters: 1.3, envMapIntensity: 0.9 }),
    metalDark: std(makeMetalSet({ seed: 34, tone: '#4c5158' }), { metalness: 0.85, tileMeters: 1.1, envMapIntensity: 0.8 }),
    deck: std(makeDeckSet({ seed: 40 }), { tileMeters: 2.0 }),
    sheet: std(makeFabricSet({ seed: 60, color: '#d8d3c4' }), { tileMeters: 0.9 }),
    blanket: std(makeFabricSet({ seed: 61, color: '#c96a2b', stripes: '#a24f1c' }), { tileMeters: 1.1 }),
    seat: std(makeFabricSet({ seed: 62, color: '#2d3b3c' }), { tileMeters: 0.8 }),
    rubber: std(makeRubberSet({ seed: 71 }), { metalness: 0.05, tileMeters: 0.8 }),
    orange: std(makeMetalSet({ seed: 81, tone: '#c96a2b' }), { metalness: 0.55, tileMeters: 1.0 }),
    teal: std(makeMetalSet({ seed: 82, tone: '#3f9e94' }), { metalness: 0.55, tileMeters: 1.0 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xaac6d6, transparent: true, opacity: 0.065, roughness: 0.06,
      metalness: 0, envMapIntensity: 0.55, side: THREE.DoubleSide, depthWrite: false,
    }),
    mirror: new THREE.MeshStandardMaterial({ color: 0x76838c, metalness: 1, roughness: 0.22, envMapIntensity: 0.5 }),
  };

  const emis = (color, base, intensity) => new THREE.MeshStandardMaterial({
    color: base, emissive: color, emissiveIntensity: intensity, roughness: 0.4,
  });
  M.stripTeal = emis(0x53e6d6, 0x041614, 2.1);
  M.stripWarm = emis(0xffb066, 0x1c1006, 3.2);
  M.lampWhite = emis(0xdff2ff, 0x0a1214, 1.7);
  M.ledOrange = emis(0xff7a2a, 0x180a02, 3.0);
  M.ledRed = emis(0xff4034, 0x180404, 2.4);
  M.ledTeal = emis(0x35e0d0, 0x041210, 2.6);
  M.engine = emis(0x5fd8ff, 0x061418, 4.0);
  M.cookRing = emis(0xff7038, 0x1a0a04, 2.2);
  return M;
}

// ------------------------------------------------------------ the ship ----
export function buildShip(scene) {
  const M = buildMaterials();
  const kit = new Kit();
  const group = new THREE.Group();
  const colliders = [];
  const interactables = [];
  const lights = [];       // {light, day:{i,c}, rest:{i,c}}
  const emisModes = [];    // {mat, day, rest}
  const pulses = [];       // {mat, base, amp, speed, phase}
  const mechanisms = [];   // animated doors and other stateful props
  const interactionButtons = [];
  const louverTex = makeLouver();
  const hazardTex = makeHazardStripes();

  const C = (x0, z0, x1, z1) => colliders.push({
    minX: Math.min(x0, x1), maxX: Math.max(x0, x1),
    minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1),
  });
  const addLight = (light, day, rest) => {
    lights.push({ light, day, rest });
    light.intensity = day.i; light.color.setHex(day.c);
    group.add(light);
    return light;
  };
  const emisMode = (mat, day, rest) => emisModes.push({ mat, day, rest });
  emisMode(M.stripTeal, 2.1, 0.7);
  emisMode(M.stripWarm, 3.2, 0.45);
  emisMode(M.lampWhite, 1.7, 1.0);
  emisMode(M.cookRing, 2.2, 0.9);

  function decal(texture, w, h, x, y, z, o = {}) {
    const m = new THREE.MeshStandardMaterial({
      map: texture, transparent: true, alphaTest: o.alphaTest ?? 0.15,
      roughness: 0.75, metalness: 0.1, polygonOffset: true,
      polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  function screenPanel(kind, w, h, x, y, z, ry, { intensity = 1.4, rest = 0.6, seed = 5 } = {}) {
    const st = new THREE.CanvasTexture(makeScreen(kind, 512, Math.round(512 * h / w), seed));
    st.colorSpace = THREE.SRGBColorSpace;
    const sm = new THREE.MeshStandardMaterial({
      color: 0x05080a, emissive: 0xffffff, emissiveMap: st,
      emissiveIntensity: intensity, roughness: 0.25, metalness: 0.2,
    });
    emisMode(sm, intensity, rest);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(w, h), sm);
    scr.position.set(x, y, z); scr.rotation.y = ry;
    group.add(scr);
    return scr;
  }
  function interactionButton({ id, label, x, y, z, size = [0.045, 0.18, 0.13], action, getState }) {
    interactionButtons.push({ id, label, x, y, z, size, action, getState });
  }

  // ================================================================
  // CORRIDOR  x[-1.15,1.15]  z[-2.8,9.2]
  // ================================================================
  const CZ0 = -2.8, CZ1 = 9.2, CW = 1.15, WT = 0.12, CH = 2.1, CH2 = 2.5;
  const CZC = (CZ0 + CZ1) / 2, CL = CZ1 - CZ0;
  const ribsZ = [-2.55, -0.3, 1.95, 4.2, 6.6, 8.85];
  const DOOR_H = 1.98;

  // --- floor: side deck plates + center grate trench
  kit.box(M.deck, 0.72, 0.1, CL, +0.79, -0.05, CZC);
  kit.box(M.deck, 0.72, 0.1, CL, -0.79, -0.05, CZC);
  kit.box(M.metalDark, 0.9, 0.06, CL, 0, -0.17, CZC);
  kit.box(M.stripTeal, 0.045, 0.02, CL - 0.2, +0.395, -0.125, CZC);
  kit.box(M.stripTeal, 0.045, 0.02, CL - 0.2, -0.395, -0.125, CZC);
  {
    const nBars = Math.floor((CL - 0.2) / 0.095);
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.86, 0.024, 0.045), M.metalDark, nBars);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < nBars; i++) { m4.setPosition(0, -0.028, CZ0 + 0.15 + i * 0.095); inst.setMatrixAt(i, m4); }
    inst.castShadow = false; inst.receiveShadow = true;
    group.add(inst);
    kit.box(M.metal, 0.05, 0.03, CL, +0.28, -0.021, CZC);
    kit.box(M.metal, 0.05, 0.03, CL, -0.28, -0.021, CZC);
  }

  // --- walls (with door + porthole openings); tops overlap the chamfer line
  const CHT = CH + 0.08;
  function wallSeg(side, z0, z1, y0 = 0, y1 = CHT) {
    kit.box(M.hull, WT, y1 - y0, z1 - z0, side * (CW + WT / 2), (y0 + y1) / 2, (z0 + z1) / 2);
  }
  // port: porthole hole z[-1.83,-1.17], quarters door [0.7,1.65], bath door [5.55,6.35]
  wallSeg(-1, CZ0, -1.83); wallSeg(-1, -1.17, 0.7); wallSeg(-1, 1.65, 5.55); wallSeg(-1, 6.35, CZ1 + 0.06);
  wallSeg(-1, -1.83, -1.17, 0, 1.17); wallSeg(-1, -1.83, -1.17, 1.83, CHT);
  wallSeg(-1, 0.7, 1.65, DOOR_H, CHT); wallSeg(-1, 5.55, 6.35, DOOR_H, CHT);
  C(-CW - 0.6, CZ0, -CW, 0.7); C(-CW - 0.6, 1.65, -CW, 5.55); C(-CW - 0.6, 6.35, -CW, CZ1);
  // starboard: galley door [2.45,3.4], porthole hole z[6.97,7.63]
  wallSeg(+1, CZ0, 2.45); wallSeg(+1, 3.4, 6.97); wallSeg(+1, 7.63, CZ1 + 0.06);
  wallSeg(+1, 6.97, 7.63, 0, 1.17); wallSeg(+1, 6.97, 7.63, 1.83, CHT);
  wallSeg(+1, 2.45, 3.4, DOOR_H, CHT);
  C(CW, CZ0, CW + 0.6, 2.45); C(CW, 3.4, CW + 0.6, CZ1);

  // chamfered upper corners + ceiling + kick plates
  const chamW = Math.hypot(CW - 0.75, CH2 - CH) + 0.1;
  kit.box(M.hullB, chamW, 0.07, CL + 0.06, +(CW + 0.75) / 2, (CH + CH2) / 2, CZC + 0.03, { rz: Math.PI / 4 });
  kit.box(M.hullB, chamW, 0.07, CL + 0.06, -(CW + 0.75) / 2, (CH + CH2) / 2, CZC + 0.03, { rz: -Math.PI / 4 });
  kit.box(M.hullB, 1.7, 0.1, CL + 0.06, 0, CH2 + 0.05, CZC + 0.03);
  kit.box(M.rubber, 0.05, 0.24, CL + 0.06, +(CW - 0.01), 0.12, CZC + 0.03);
  kit.box(M.rubber, 0.05, 0.24, CL + 0.06, -(CW - 0.01), 0.12, CZC + 0.03);

  // --- ribs
  for (const z of ribsZ) {
    for (const s of [-1, 1]) {
      kit.box(M.metal, 0.16, CH, 0.22, s * (CW - 0.07), CH / 2, z);
      kit.box(M.metal, 0.62, 0.13, 0.22, s * (CW + 0.75) / 2 * 0.94, (CH + CH2) / 2 + 0.02, z, { rz: s * Math.PI / 4 });
      kit.box(M.metalDark, 0.22, 0.4, 0.28, s * (CW - 0.1), 0.2, z);
    }
    kit.box(M.metal, 1.62, 0.14, 0.22, 0, CH2 - 0.03, z);
    kit.box(M.stripWarm, 0.34, 0.028, 0.15, 0, CH2 - 0.114, z);
    kit.box(M.metal, 0.95, 0.028, 0.24, 0, 0.0, z); // trench cross plate
  }

  // --- ceiling: teal strips per bay + pipe spine
  for (let i = 0; i < ribsZ.length - 1; i++) {
    const z0 = ribsZ[i] + 0.22, z1 = ribsZ[i + 1] - 0.22;
    kit.box(M.stripTeal, 0.07, 0.03, z1 - z0, +0.72, CH2 - 0.015, (z0 + z1) / 2);
    kit.box(M.stripTeal, 0.07, 0.03, z1 - z0, -0.72, CH2 - 0.015, (z0 + z1) / 2);
  }
  for (const [px, pr, pm] of [[-0.30, 0.05, M.metal], [-0.14, 0.035, M.orange], [0.02, 0.035, M.metal], [0.18, 0.06, M.metalDark]]) {
    kit.cyl(pm, pr, pr, CL - 0.1, 10, px, CH2 - 0.13, CZC, { rx: Math.PI / 2 });
  }
  for (const z of [-1.5, 0.8, 3.1, 5.4, 7.7]) kit.box(M.metalDark, 0.66, 0.05, 0.06, -0.06, CH2 - 0.13, z);

  // --- corridor practicals (warm pucks, offset from the pipe spine)
  for (const z of [-1.4, 3.1, 7.6]) {
    kit.cyl(M.metalDark, 0.1, 0.12, 0.05, 12, 0.5, CH2 - 0.025, z);
    kit.cyl(M.stripWarm, 0.075, 0.075, 0.02, 12, 0.5, CH2 - 0.056, z);
    addLight(new THREE.PointLight(0xffc9a0, 5, 7, 2), { i: 5, c: 0xffc9a0 }, { i: 0.55, c: 0x3d4f86 })
      .position.set(0.4, CH2 - 0.3, z);
  }

  // --- portholes (ring + bolts + tunnel + glass)
  function portholeAssembly(side, z, y = 1.5) {
    const ry = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    kit.torus(M.metal, 0.315, 0.045, side * (CW - 0.01), y, z, { ry, seg: 28 });
    kit.ring(M.metal, 0.3, 0.5, side * (CW - 0.015), y, z, { ry });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.35;
      kit.cyl(M.metalDark, 0.019, 0.019, 0.05, 8,
        side * (CW - 0.028), y + Math.sin(a) * 0.405, z + Math.cos(a) * 0.405, { rz: Math.PI / 2 });
    }
    const tun = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.3, 0.52, 24, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x393d43, roughness: 0.6, metalness: 0.8, side: THREE.BackSide }),
    );
    tun.position.set(side * (CW + 0.12), y, z); tun.rotation.z = Math.PI / 2;
    group.add(tun);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), M.glass);
    glass.position.set(side * (CW + 0.36), y, z); glass.rotation.y = ry;
    group.add(glass);
  }
  portholeAssembly(-1, -1.5);
  portholeAssembly(+1, 7.3);

  // ================================================================
  // door frames — chunky jambs, 45° corner blocks, orange trim
  // ================================================================
  function doorFrame(cx, cz, w, h, axis) {
    const J = 0.11, D = 0.3;
    if (axis === 'z') {
      kit.box(M.metal, J, h + 0.1, D, cx - w / 2 - J / 2, (h + 0.1) / 2, cz);
      kit.box(M.metal, J, h + 0.1, D, cx + w / 2 + J / 2, (h + 0.1) / 2, cz);
      kit.box(M.metal, w + J * 2, J, D, cx, h + 0.05 + J / 2, cz);
      kit.box(M.metal, 0.3, J, D, cx - w / 2 + 0.03, h - 0.06, cz, { rz: -0.7 });
      kit.box(M.metal, 0.3, J, D, cx + w / 2 - 0.03, h - 0.06, cz, { rz: 0.7 });
      kit.box(M.orange, J + 0.02, 0.5, 0.06, cx - w / 2 - J / 2, 1.0, cz);
      kit.box(M.orange, J + 0.02, 0.5, 0.06, cx + w / 2 + J / 2, 1.0, cz);
      kit.box(M.metal, w + 0.2, 0.02, 0.34, cx, 0.01, cz);
    } else {
      kit.box(M.metal, D, h + 0.1, J, cx, (h + 0.1) / 2, cz - w / 2 - J / 2);
      kit.box(M.metal, D, h + 0.1, J, cx, (h + 0.1) / 2, cz + w / 2 + J / 2);
      kit.box(M.metal, D, J, w + J * 2, cx, h + 0.05 + J / 2, cz);
      kit.box(M.metal, D, J, 0.3, cx, h - 0.06, cz - w / 2 + 0.03, { rx: 0.7 });
      kit.box(M.metal, D, J, 0.3, cx, h - 0.06, cz + w / 2 - 0.03, { rx: -0.7 });
      kit.box(M.orange, 0.06, 0.5, J + 0.02, cx, 1.0, cz - w / 2 - J / 2);
      kit.box(M.orange, 0.06, 0.5, J + 0.02, cx, 1.0, cz + w / 2 + J / 2);
      kit.box(M.metal, 0.34, 0.02, w + 0.2, cx, 0.01, cz);
    }
  }
  doorFrame(-CW, 1.175, 0.95, DOOR_H, 'x');
  doorFrame(+CW, 2.925, 0.95, DOOR_H, 'x');
  doorFrame(-CW, 5.95, 0.8, DOOR_H, 'x');

  function pocketDoor({ id, name, x, zFrom, zTo, open, controlZ }) {
    const width = zTo - zFrom;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, DOOR_H - 0.05, width), M.hullB);
    mesh.position.set(x, DOOR_H / 2, zFrom + width / 2);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);

    const collider = { minX: x - 0.08, maxX: x + 0.08, minZ: zFrom, maxZ: zTo, enabled: true };
    colliders.push(collider);
    const door = { t: open, target: open };
    const sync = () => {
      mesh.position.z = zFrom + width / 2 - width * door.t;
      collider.maxZ = zTo - width * door.t;
      collider.enabled = collider.maxZ - collider.minZ > 0.055;
    };
    sync();
    mechanisms.push((dt) => {
      door.t += (door.target - door.t) * (1 - Math.exp(-dt * 5.5));
      if (Math.abs(door.target - door.t) < 0.001) door.t = door.target;
      sync();
    });

    interactionButton({
      id,
      label: () => `${door.target > 0.5 ? 'CLOSE' : 'OPEN'} ${name} DOOR`,
      x: x + (x < 0 ? 0.08 : -0.08), y: 1.28, z: controlZ,
      action: ({ hud }) => {
        door.target = door.target > 0.5 ? 0 : 1;
        hud.toast(`${name} DOOR // ${door.target ? 'OPENING' : 'CLOSING'}`, 1800);
      },
      getState: () => ({ open: door.t, target: door.target, blocked: collider.enabled }),
    });
    return door;
  }
  pocketDoor({ id: 'quarters-door', name: 'QUARTERS', x: -CW, zFrom: 0.7, zTo: 1.65, open: 0.8, controlZ: 1.78 });
  pocketDoor({ id: 'bath-door', name: 'BATH', x: -CW, zFrom: 5.55, zTo: 6.35, open: 0.5, controlZ: 6.47 });

  // ================================================================
  // COCKPIT  z[-7.6,-2.8]
  // ================================================================
  kit.box(M.deck, 4.6, 0.1, 4.8, 0, -0.05, -5.2);
  kit.box(M.hullB, 4.8, 0.1, 4.5, 0, 2.48, -5.0);
  // bulkhead to corridor (door x[-0.5,0.5])
  kit.box(M.hull, 1.8, CH2, WT, -1.4, CH2 / 2, CZ0);
  kit.box(M.hull, 1.8, CH2, WT, +1.4, CH2 / 2, CZ0);
  kit.box(M.hull, 1.0, CH2 - DOOR_H, WT, 0, (CH2 + DOOR_H) / 2, CZ0);
  C(-2.3, CZ0 - 0.15, -0.5, CZ0 + 0.15); C(0.5, CZ0 - 0.15, 2.3, CZ0 + 0.15);
  doorFrame(0, CZ0, 1.0, DOOR_H, 'z');
  decal(makeLabel('BRIDGE', { w: 256, h: 52 }), 0.4, 0.08, 0, 2.24, CZ0 + 0.08, {});

  // tapered side walls with rectangular windows
  function taperedWall(side) {
    const x0 = side * 2.3, z0 = CZ0, x1 = side * 1.35, z1 = -7.0;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const dir = { x: (x1 - x0) / len, z: (z1 - z0) / len };
    const yaw = Math.atan2(dir.x, dir.z);
    const place = (t, y, w, h, d, mat) => {
      kit.box(mat, w, h, d, x0 + dir.x * t, y, z0 + dir.z * t, { ry: yaw });
    };
    place(0.8, 1.25, WT, 2.5, 1.6, M.hull);
    place(3.641, 1.25, WT, 2.5, 1.482, M.hull);
    place(2.25, 0.575, WT, 1.15, 1.3, M.hull);
    place(2.25, 2.225, WT, 0.55, 1.3, M.hull);
    place(1.62, 1.55, WT + 0.1, 0.95, 0.09, M.metal);
    place(2.88, 1.55, WT + 0.1, 0.95, 0.09, M.metal);
    place(2.25, 1.985, WT + 0.1, 0.09, 1.42, M.metal);
    place(2.25, 1.115, WT + 0.1, 0.09, 1.42, M.metal);
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 0.8), M.glass);
    gm.position.set(x0 + dir.x * 2.25, 1.55, z0 + dir.z * 2.25);
    gm.rotation.y = yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
    group.add(gm);
    for (let i = 0; i < 6; i++) {
      const t = (len / 6) * (i + 0.5);
      const cx = x0 + dir.x * t, cz = z0 + dir.z * t;
      C(cx - 0.28, cz - 0.48, cx + 0.28, cz + 0.48);
    }
  }
  taperedWall(-1); taperedWall(+1);

  // front wall + raked 3-pane viewport (hole x[-1.05,1.05] y[1.05,2.2])
  const FZ = -7.06;
  kit.box(M.hullB, 2.9, 1.05, WT, 0, 0.525, FZ);
  kit.box(M.hullB, 0.4, 1.15, WT, -1.25, 1.625, FZ);
  kit.box(M.hullB, 0.4, 1.15, WT, +1.25, 1.625, FZ);
  kit.box(M.hullB, 2.9, 0.3, WT, 0, 2.35, FZ);
  C(-1.5, FZ - 0.25, 1.5, FZ + 0.25);
  {
    const rake = -0.19;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.3), M.glass);
    glass.position.set(0, 1.66, -7.18);
    glass.rotation.x = rake;
    group.add(glass);
    for (const mx of [-0.36, 0.36]) kit.box(M.metalDark, 0.07, 1.34, 0.07, mx, 1.66, -7.18, { rx: rake });
    for (const mx of [-1.08, 1.08]) kit.box(M.metal, 0.1, 1.36, 0.13, mx, 1.66, -7.18, { rx: rake });
    kit.box(M.metal, 2.26, 0.1, 0.13, 0, 2.30, -7.30, { rx: rake });
    kit.box(M.metal, 2.26, 0.1, 0.13, 0, 1.04, -7.06, { rx: rake });
    kit.box(M.hullB, 2.4, 0.05, 0.4, 0, 2.37, -7.18, { rx: 0.12 });
  }
  // exterior nose visible through the glass (kept low + steep so it reads
  // as hull falling away, not floating plates)
  kit.box(M.metalDark, 2.9, 0.16, 1.7, 0, 0.62, -8.05, { rx: -0.5 });
  kit.box(M.metalDark, 2.4, 0.14, 1.3, 0, 0.18, -8.65, { rx: -0.3 });
  kit.box(M.metalDark, 1.4, 0.1, 0.9, 0, 0.85, -7.78, { rx: -0.52 });
  kit.cyl(M.metal, 0.02, 0.02, 0.7, 6, 0.8, 1.15, -8.3, { rx: 0.3 });
  kit.cyl(M.metal, 0.015, 0.015, 0.5, 6, -0.9, 1.05, -8.2, { rx: 0.2, rz: 0.2 });

  // --- dash: three sloped console segments
  const btnMats = [M.ledOrange, M.ledTeal, M.ledRed, M.lampWhite];
  let btnSeed = 3;
  function buttons(baseM4, cols, rows, x0, z0, step = 0.055) {
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        btnSeed = (btnSeed * 16807) % 2147483647;
        const mat = btnMats[btnSeed % (btnSeed % 7 === 0 ? 4 : 2)];
        kit.boxM(mat, 0.026, 0.02, 0.026,
          new THREE.Matrix4().multiplyMatrices(baseM4, kit.mat4(x0 + i * step, 0.042, z0 + j * step)));
      }
    }
  }
  function dashSegment(cx, cz, w, ryAng, screenKind, seed) {
    const m4top = kit.mat4(cx, 0.86, cz, -0.55, ryAng, 0, 'YXZ');
    kit.boxM(M.metalDark, w, 0.06, 0.62, m4top);
    kit.boxM(M.metalDark, w, 0.9, 0.4, kit.mat4(cx, 0.42, cz + 0.13, -0.1, ryAng, 0, 'YXZ'));
    if (screenKind) {
      const st = new THREE.CanvasTexture(makeScreen(screenKind, 512, 320, seed));
      st.colorSpace = THREE.SRGBColorSpace;
      const sm = new THREE.MeshStandardMaterial({
        color: 0x05080a, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: 1.5,
        roughness: 0.25, metalness: 0.2,
      });
      emisMode(sm, 1.5, 1.5);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.27), sm);
      scr.applyMatrix4(new THREE.Matrix4().multiplyMatrices(m4top, kit.mat4(0, 0.041, -0.05, -Math.PI / 2 + 0.1, 0, 0)));
      group.add(scr);
    }
    return m4top;
  }
  const mL = dashSegment(-0.98, -6.15, 1.15, 0.62, 'sys', 11);
  const mC = dashSegment(0, -6.45, 1.05, 0, 'nav', 5);
  const mR = dashSegment(+0.98, -6.15, 1.15, -0.62, null, 0);
  C(-1.7, -7.1, 1.7, -5.8);
  buttons(mR, 6, 3, -0.28, 0.0);
  buttons(mR, 3, 2, 0.18, 0.05);
  buttons(mL, 4, 2, 0.24, 0.0);
  buttons(mC, 8, 1, -0.2, 0.2, 0.052);
  {
    let autopilot = false;
    interactionButton({
      id: 'autopilot',
      label: () => autopilot ? 'DISENGAGE AUTOPILOT' : 'ENGAGE AUTOPILOT',
      x: 0, y: 0.69, z: -5.02, size: [0.14, 0.025, 0.1],
      action: ({ hud }) => {
        autopilot = !autopilot;
        hud.drive = autopilot ? 'AUTOPILOT' : 'CRUISE';
        hud.statusDirty = true;
        hud.toast(autopilot ? 'AUTOPILOT // COURSE LOCKED' : 'AUTOPILOT // MANUAL CRUISE', 2200);
      },
    });
  }
  for (let i = 0; i < 5; i++) {
    kit.boxM(M.orange, 0.028, 0.05, 0.014,
      new THREE.Matrix4().multiplyMatrices(mL, kit.mat4(-0.4 + i * 0.06, 0.05, 0.14, 0.5, 0, 0)));
  }

  // --- center pedestal: animated radar + throttles
  kit.box(M.metalDark, 0.46, 0.62, 1.0, 0, 0.31, -5.42);
  kit.box(M.metal, 0.5, 0.05, 1.04, 0, 0.645, -5.42);
  const radar = makeRadar(256);
  {
    const rm = new THREE.MeshStandardMaterial({
      color: 0x04080a, emissive: 0xffffff, emissiveMap: radar.texture,
      emissiveIntensity: 1.6, roughness: 0.3,
    });
    emisMode(rm, 1.6, 1.6);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), rm);
    scr.position.set(0, 0.675, -5.62); scr.rotation.x = -Math.PI / 2 + 0.12;
    group.add(scr);
  }
  for (const tx of [-0.09, 0.02]) {
    kit.box(M.metalDark, 0.03, 0.006, 0.3, tx + 0.11, 0.673, -5.12);
    kit.box(M.metal, 0.018, 0.16, 0.025, tx + 0.11, 0.74, -5.16, { rx: 0.5 });
    kit.sphere(M.orange, 0.024, tx + 0.11, 0.81, -5.20);
  }
  buttons(kit.mat4(0, 0.65, -5.05), 4, 2, -0.11, 0.05, 0.06);
  C(-0.28, -5.95, 0.28, -4.9);

  // --- pilot seats
  function seat(x, z) {
    kit.cyl(M.metalDark, 0.09, 0.12, 0.34, 10, x, 0.17, z);
    kit.box(M.seat, 0.52, 0.14, 0.5, x, 0.42, z);
    kit.box(M.seat, 0.5, 0.78, 0.14, x, 0.86, z + 0.3, { rx: 0.14 });
    kit.box(M.seat, 0.32, 0.2, 0.1, x, 1.32, z + 0.38, { rx: 0.14 });
    kit.box(M.rubber, 0.09, 0.05, 0.44, x - 0.29, 0.62, z + 0.05);
    kit.box(M.rubber, 0.09, 0.05, 0.44, x + 0.29, 0.62, z + 0.05);
    kit.box(M.metalDark, 0.05, 0.3, 0.05, x - 0.29, 0.5, z + 0.22);
    kit.box(M.metalDark, 0.05, 0.3, 0.05, x + 0.29, 0.5, z + 0.22);
    C(x - 0.33, z - 0.3, x + 0.33, z + 0.45);
  }
  seat(-0.58, -5.0); seat(0.58, -5.0);

  // --- overhead switch panel
  kit.box(M.metalDark, 0.85, 0.05, 0.5, 0, 2.18, -5.7, { rx: 0.22 });
  kit.box(M.metalDark, 0.2, 0.16, 0.3, 0, 2.34, -5.65);
  buttons(kit.mat4(0, 2.15, -5.7, Math.PI + 0.22, 0, 0), 7, 3, -0.18, -0.13);
  kit.box(M.stripWarm, 0.5, 0.02, 0.05, 0, 2.42, -5.2);

  // side equipment racks behind the seats
  for (const s of [-1, 1]) {
    const yaw = s * 0.29;
    kit.box(M.metalDark, 0.6, 0.85, 0.22, s * 1.78, 1.15, -3.6, { ry: yaw });
    kit.box(M.metal, 0.56, 0.06, 0.24, s * 1.78, 1.62, -3.6, { ry: yaw });
    kit.box(M.metalDark, 0.5, 0.4, 0.26, s * 1.85, 0.5, -3.55, { ry: yaw });
  }
  screenPanel('radar', 0.34, 0.24, -1.655, 1.25, -3.565, Math.PI / 2 - 0.29, { intensity: 1.1, rest: 0.5, seed: 21 });
  decal(makeGaugeFace(128, 5), 0.14, 0.14, 1.655, 1.32, -3.5, { ry: -(Math.PI / 2 - 0.29) });
  decal(makeGaugeFace(128, 9), 0.11, 0.11, 1.652, 1.32, -3.72, { ry: -(Math.PI / 2 - 0.29) });

  // cockpit lighting: cool space fill, warm console glow, footwell strips
  addLight(new THREE.PointLight(0x9fd0ff, 3.4, 8, 2), { i: 3.4, c: 0x9fd0ff }, { i: 3.4, c: 0x9fd0ff })
    .position.set(0, 1.9, -5.9);
  addLight(new THREE.PointLight(0xff9a50, 2.4, 4.2, 2), { i: 2.4, c: 0xff9a50 }, { i: 2.4, c: 0xff9a50 })
    .position.set(0, 1.05, -6.1);
  kit.box(M.stripTeal, 1.0, 0.025, 0.04, -0.95, 0.09, -5.9, { ry: 0.62 });
  kit.box(M.stripTeal, 1.0, 0.025, 0.04, 0.95, 0.09, -5.9, { ry: -0.62 });
  kit.box(M.stripTeal, 0.9, 0.025, 0.04, 0, 0.09, -6.15);
  kit.box(M.stripTeal, 0.42, 0.025, 0.04, 0, 0.06, -4.88);
  {
    const spot = new THREE.SpotLight(0xbdd8ff, 32, 40, 0.5, 0.85, 1);
    spot.position.set(2.5, 7.5, -12.5);
    spot.target.position.set(0, 0.5, -5.4);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.bias = -0.002;
    spot.shadow.camera.near = 4; spot.shadow.camera.far = 24;
    group.add(spot.target);
    addLight(spot, { i: 30, c: 0xbdd8ff }, { i: 30, c: 0xbdd8ff });
  }

  // ================================================================
  // CREW QUARTERS  x[-4.15,-1.15]  z[0.4,4.6]
  // ================================================================
  const Q = { x0: -4.15, x1: -1.15 - WT, z0: 0.4, z1: 4.6, h: 2.6 };
  kit.box(M.deck, Q.x1 - Q.x0, 0.1, Q.z1 - Q.z0, (Q.x0 + Q.x1) / 2, -0.05, (Q.z0 + Q.z1) / 2);
  kit.box(M.hullB, Q.x1 - Q.x0 + 0.3, 0.1, Q.z1 - Q.z0 + 0.3, (Q.x0 + Q.x1) / 2, Q.h + 0.05, (Q.z0 + Q.z1) / 2);
  kit.box(M.hull, WT, Q.h, Q.z1 - Q.z0 + 0.2, Q.x0 - WT / 2 + 0.01, Q.h / 2, (Q.z0 + Q.z1) / 2);
  kit.box(M.hull, Q.x1 - Q.x0 + WT, Q.h, WT, (Q.x0 + Q.x1) / 2 - WT / 2, Q.h / 2, Q.z0 - WT / 2);
  kit.box(M.hull, Q.x1 - Q.x0 + WT, Q.h, WT, (Q.x0 + Q.x1) / 2 - WT / 2, Q.h / 2, Q.z1 + WT / 2);
  kit.box(M.hull, WT, Q.h - CHT, Q.z1 - Q.z0 + WT, -1.15 - WT / 2, (Q.h + CHT) / 2, (Q.z0 + Q.z1) / 2);
  C(Q.x0 - 0.5, Q.z0 - 0.5, Q.x0, Q.z1 + 0.5);
  C(Q.x0 - 0.5, Q.z0 - 0.5, Q.x1 + 0.6, Q.z0);
  C(Q.x0 - 0.5, Q.z1, Q.x1 + 0.6, Q.z1 + 0.5);

  // bunk + bedding (SLEEP interactable)
  kit.box(M.metalDark, 0.9, 0.4, 2.1, -3.66, 0.2, 1.87);
  kit.box(M.metal, 0.9, 0.03, 2.1, -3.66, 0.415, 1.87);
  for (const dz of [-0.5, 0.5]) {
    kit.box(M.metalDark, 0.04, 0.22, 0.8, -3.19, 0.15, 1.87 + dz);
    kit.box(M.metal, 0.012, 0.03, 0.3, -3.165, 0.15, 1.87 + dz);
  }
  {
    const bedHl = [];
    const mkHl = (base) => {
      const m = base.clone();
      m.emissive = new THREE.Color(0xff9a3d); m.emissiveIntensity = 0;
      bedHl.push(m); return m;
    };
    const mk = (w, h, d, mat, x, y, z, ry = 0, rx = 0, tile = 0.9) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      worldUV(mesh.geometry, 1 / tile);
      mesh.position.set(x, y, z); mesh.rotation.y = ry; mesh.rotation.x = rx;
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };
    const mattress = mk(0.84, 0.15, 1.98, mkHl(M.sheet), -3.66, 0.5, 1.87);
    const pillow = mk(0.5, 0.1, 0.34, mkHl(M.sheet), -3.66, 0.62, 1.02, 0.07, -0.05, 0.6);
    const blanket = mk(0.88, 0.07, 1.15, mkHl(M.blanket), -3.66, 0.56, 2.3, -0.02, 0, 1.1);
    const fold = mk(0.88, 0.05, 0.22, mkHl(M.blanket), -3.66, 0.60, 1.78, 0, 0, 1.1);
    interactables.push({
      meshes: [mattress, pillow, blanket, fold], mats: bedHl,
      label: 'SLEEP', id: 'bed', point: new THREE.Vector3(-3.66, 0.55, 1.87),
    });
  }
  C(-4.15, 0.75, -3.15, 3.0);
  // folded spare bunk on the wall + straps + chains
  kit.box(M.hullB, 0.07, 0.9, 2.0, -4.05, 1.75, 1.87);
  kit.box(M.metalDark, 0.1, 0.06, 2.06, -4.04, 1.28, 1.87);
  kit.box(M.rubber, 0.09, 0.94, 0.08, -4.045, 1.75, 1.3);
  kit.box(M.rubber, 0.09, 0.94, 0.08, -4.045, 1.75, 2.45);
  decal(louverTex, 0.5, 0.28, -4.008, 1.75, 1.87, { ry: Math.PI / 2 });
  kit.cyl(M.metal, 0.011, 0.011, 0.62, 6, -3.92, 1.9, 0.98, { rz: 0.5 });
  kit.cyl(M.metal, 0.011, 0.011, 0.62, 6, -3.92, 1.9, 2.76, { rz: 0.5 });
  // reading lamp
  kit.box(M.metalDark, 0.1, 0.05, 0.14, -4.06, 1.28, 1.05);
  kit.box(M.stripWarm, 0.07, 0.028, 0.1, -4.01, 1.26, 1.05);
  addLight(new THREE.PointLight(0xffb070, 1.6, 3.5, 2), { i: 1.6, c: 0xffb070 }, { i: 0.09, c: 0xffb070 })
    .position.set(-3.85, 1.2, 1.1);

  // lockers
  for (let i = 0; i < 3; i++) {
    const lx = -3.85 + i * 0.56;
    kit.box(M.metalDark, 0.52, 1.85, 0.4, lx, 0.925, 0.66);
    kit.box(M.metal, 0.02, 0.16, 0.02, lx + 0.19, 0.95, 0.87);
    decal(louverTex, 0.34, 0.22, lx, 1.55, 0.865, {});
    decal(makeLabel(`0${i + 1}`, { w: 64, h: 48 }), 0.09, 0.07, lx - 0.14, 1.78, 0.865, {});
  }
  C(-4.12, 0.4, -2.4, 0.9);
  // desk + stool + wall screen + clutter
  kit.box(M.hullB, 0.95, 0.05, 0.5, -3.0, 0.76, 4.3);
  kit.box(M.metalDark, 0.06, 0.76, 0.06, -3.42, 0.38, 4.44);
  kit.box(M.metalDark, 0.06, 0.76, 0.06, -2.58, 0.38, 4.44);
  kit.box(M.metalDark, 0.9, 0.06, 0.04, -3.0, 0.52, 4.53);
  kit.cyl(M.seat, 0.17, 0.19, 0.06, 14, -2.3, 0.51, 3.7);
  kit.cyl(M.metalDark, 0.05, 0.07, 0.48, 10, -2.3, 0.24, 3.7);
  kit.cyl(M.metalDark, 0.15, 0.17, 0.03, 12, -2.3, 0.015, 3.7);
  C(-3.5, 4.02, -2.5, 4.6); C(-2.5, 3.5, -2.1, 3.9);
  screenPanel('sys', 0.5, 0.33, -3.0, 1.5, 4.51, Math.PI, { intensity: 1.2, rest: 0.4, seed: 9 });
  kit.box(M.metalDark, 0.56, 0.4, 0.03, -3.0, 1.5, 4.545);
  kit.cyl(M.hullB, 0.035, 0.03, 0.09, 10, -2.75, 0.83, 4.25);
  kit.box(M.metalDark, 0.14, 0.012, 0.2, -3.2, 0.79, 4.22, { ry: 0.4 });
  kit.box(M.metalDark, 0.42, 0.3, 0.42, -3.9, 0.15, 3.95, { ry: 0.2 });
  decal(hazardTex, 0.36, 0.09, -3.88, 0.31, 3.74, { ry: 0.2 });
  kit.box(M.seat, 1.25, 0.02, 0.85, -2.7, 0.011, 2.5, { ry: 0.12 });
  decal(makePoster(), 0.62, 0.83, -1.285, 1.55, 3.4, { ry: -Math.PI / 2 });
  // ceiling light
  kit.box(M.metalDark, 0.9, 0.04, 0.6, -2.65, Q.h - 0.02, 2.5);
  kit.box(M.stripWarm, 0.8, 0.02, 0.5, -2.65, Q.h - 0.048, 2.5);
  addLight(new THREE.PointLight(0xffe0c0, 3.4, 6, 2), { i: 3.4, c: 0xffe0c0 }, { i: 0.18, c: 0x4a5f8a })
    .position.set(-2.65, Q.h - 0.35, 2.5);
  interactionButton({
    id: 'light-control',
    label: () => lighting.mode === 'day' ? 'DIM SHIP LIGHTS' : 'RESTORE SHIP LIGHTS',
    x: -1.31, y: 1.38, z: 1.86,
    action: ({ hud }) => {
      const rest = lighting.mode === 'day';
      lighting.setMode(rest ? 'rest' : 'day', 1.2);
      hud.toast(rest ? 'LIGHTING // REST CYCLE' : 'LIGHTING // DUTY CYCLE', 2200);
    },
  });
  decal(makeLabel('CREW QTRS', { w: 280, h: 52 }), 0.4, 0.075, -CW + 0.02, 2.24, 1.175, { ry: Math.PI / 2 });

  // ================================================================
  // GALLEY  x[1.15,4.15]  z[1.6,5.8]
  // ================================================================
  const G = { x0: 1.15 + WT, x1: 4.15, z0: 1.6, z1: 5.8, h: 2.6 };
  kit.box(M.deck, G.x1 - G.x0, 0.1, G.z1 - G.z0, (G.x0 + G.x1) / 2, -0.05, (G.z0 + G.z1) / 2);
  kit.box(M.hullB, G.x1 - G.x0 + 0.3, 0.1, G.z1 - G.z0 + 0.3, (G.x0 + G.x1) / 2, G.h + 0.05, (G.z0 + G.z1) / 2);
  kit.box(M.hull, WT, G.h, G.z1 - G.z0 + 0.2, G.x1 + WT / 2 - 0.01, G.h / 2, (G.z0 + G.z1) / 2);
  kit.box(M.hull, G.x1 - G.x0 + WT, G.h, WT, (G.x0 + G.x1) / 2 + WT / 2, G.h / 2, G.z0 - WT / 2);
  kit.box(M.hull, G.x1 - G.x0 + WT, G.h, WT, (G.x0 + G.x1) / 2 + WT / 2, G.h / 2, G.z1 + WT / 2);
  kit.box(M.hull, WT, G.h - CHT, G.z1 - G.z0 + WT, 1.15 + WT / 2, (G.h + CHT) / 2, (G.z0 + G.z1) / 2);
  C(G.x1, G.z0 - 0.5, G.x1 + 0.5, G.z1 + 0.5);
  C(G.x0 - 0.6, G.z0 - 0.5, G.x1 + 0.5, G.z0);
  C(G.x0 - 0.6, G.z1, G.x1 + 0.5, G.z1 + 0.5);

  // counter run
  kit.box(M.metalDark, 0.6, 0.84, 3.0, 3.82, 0.44, 3.6);
  kit.box(M.metal, 0.68, 0.05, 3.1, 3.8, 0.895, 3.6);
  kit.box(M.rubber, 0.56, 0.09, 2.96, 3.84, 0.045, 3.6);
  for (let i = 0; i < 4; i++) {
    const cz = 2.5 + i * 0.72;
    kit.box(M.metalDark, 0.03, 0.62, 0.64, 3.505, 0.48, cz);
    kit.box(M.metal, 0.014, 0.14, 0.02, 3.487, 0.62, cz + 0.22);
  }
  C(3.4, 2.05, 4.15, 5.85);
  // sink
  kit.box(M.rubber, 0.42, 0.02, 0.36, 3.7, 0.921, 2.62);
  kit.cyl(M.metal, 0.018, 0.022, 0.3, 8, 3.98, 1.05, 2.62);
  kit.cyl(M.metal, 0.014, 0.014, 0.3, 8, 3.85, 1.19, 2.62, { rz: Math.PI / 2 });
  kit.sphere(M.metal, 0.02, 3.7, 1.19, 2.62);
  // cooktop — EAT interactable
  {
    const plateM = new THREE.MeshStandardMaterial({
      color: 0x111417, roughness: 0.18, metalness: 0.4,
      emissive: 0xff9a3d, emissiveIntensity: 0,
    });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.02, 0.62), plateM);
    plate.position.set(3.72, 0.932, 4.0);
    const ringM1 = M.cookRing.clone();
    const ringM2 = M.cookRing.clone(); ringM2.emissiveIntensity = 0.55;
    emisMode(ringM1, 2.2, 0.9); emisMode(ringM2, 0.55, 0.3);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.014, 6, 24), ringM1);
    ring1.position.set(3.72, 0.945, 3.85); ring1.rotation.x = Math.PI / 2;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.014, 6, 24), ringM2);
    ring2.position.set(3.72, 0.945, 4.18); ring2.rotation.x = Math.PI / 2;
    [plate, ring1, ring2].forEach((m) => { m.castShadow = m.receiveShadow = true; group.add(m); });
    interactables.push({
      meshes: [plate, ring1, ring2], mats: [plateM],
      label: 'EAT', id: 'galley', point: new THREE.Vector3(3.72, 0.93, 4.0),
    });
    kit.cyl(M.metalDark, 0.09, 0.085, 0.1, 14, 3.72, 1.0, 3.85);
    kit.cyl(M.metal, 0.012, 0.012, 0.16, 6, 3.72, 1.05, 3.7, { rx: Math.PI / 2 });
    for (let i = 0; i < 3; i++) kit.cyl(M.rubber, 0.016, 0.02, 0.035, 8, 3.53, 0.86, 3.75 + i * 0.16, { rz: Math.PI / 2 });
  }
  // backsplash + utensil rail
  kit.box(M.metal, 0.04, 0.7, 3.0, 4.12, 1.27, 3.6);
  kit.cyl(M.metal, 0.012, 0.012, 2.2, 8, 4.05, 1.5, 3.6, { rx: Math.PI / 2 });
  for (const uz of [2.9, 3.3, 3.9, 4.3]) kit.box(M.metalDark, 0.02, 0.22, 0.06, 4.06, 1.38, uz);
  // overhead cabinets + under-cabinet strip
  kit.box(M.metalDark, 0.42, 0.62, 3.0, 3.94, 2.0, 3.6);
  for (let i = 0; i < 3; i++) {
    kit.box(M.hullB, 0.035, 0.54, 0.92, 3.71, 2.0, 2.62 + i * 0.98);
    kit.box(M.metal, 0.014, 0.02, 0.2, 3.69, 1.78, 2.62 + i * 0.98);
  }
  kit.box(M.stripWarm, 0.05, 0.025, 2.9, 3.76, 1.67, 3.6);
  addLight(new THREE.PointLight(0xffc890, 1.5, 3, 2), { i: 1.5, c: 0xffc890 }, { i: 0.12, c: 0xffc890 })
    .position.set(3.7, 1.4, 3.6);
  // fridge / cryo unit
  kit.box(M.metalDark, 0.62, 1.86, 0.62, 3.8, 0.93, 5.45);
  kit.box(M.metal, 0.03, 1.2, 0.06, 3.47, 1.0, 5.3);
  kit.box(M.ledTeal, 0.02, 0.04, 0.08, 3.47, 1.7, 5.45);
  decal(louverTex, 0.4, 0.18, 3.8, 0.22, 5.13, {});
  // table + stools
  kit.cyl(M.metalDark, 0.05, 0.05, 0.72, 10, 2.3, 0.36, 4.8);
  kit.cyl(M.metalDark, 0.3, 0.34, 0.04, 16, 2.3, 0.02, 4.8);
  kit.box(M.hullB, 0.95, 0.05, 0.85, 2.3, 0.75, 4.8);
  kit.box(M.orange, 0.99, 0.02, 0.89, 2.3, 0.72, 4.8);
  C(1.85, 4.4, 2.75, 5.2);
  for (const [sx, sz] of [[1.75, 3.9], [2.85, 3.9]]) {
    kit.cyl(M.seat, 0.17, 0.15, 0.07, 12, sx, 0.5, sz);
    kit.cyl(M.metalDark, 0.04, 0.05, 0.46, 8, sx, 0.23, sz);
    kit.cyl(M.metalDark, 0.14, 0.16, 0.03, 10, sx, 0.015, sz);
    C(sx - 0.19, sz - 0.19, sx + 0.19, sz + 0.19);
  }
  // shelves + instanced ration cans
  kit.box(M.metal, 1.15, 0.035, 0.3, 2.2, 1.32, 1.78);
  kit.box(M.metal, 1.15, 0.035, 0.3, 2.2, 1.74, 1.78);
  kit.cyl(M.metal, 0.008, 0.008, 1.1, 6, 2.2, 1.46, 1.94, { rz: Math.PI / 2 });
  kit.cyl(M.metal, 0.008, 0.008, 1.1, 6, 2.2, 1.88, 1.94, { rz: Math.PI / 2 });
  {
    const cans = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.15, 12),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.6 }), 11);
    const palette = [0xc96a2b, 0x3f9e94, 0xd6d2c6, 0x8d939b, 0xb8442e];
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 11; i++) {
      const shelf = i < 6 ? 1.415 : 1.835;
      m4.setPosition(1.72 + (i % 6) * 0.17 + ((i * 7) % 3) * 0.012, shelf, 1.80);
      cans.setMatrixAt(i, m4);
      cans.setColorAt(i, new THREE.Color(palette[i % palette.length]));
    }
    cans.castShadow = true; cans.receiveShadow = true;
    group.add(cans);
  }
  kit.box(M.hullB, 0.2, 0.26, 0.2, 2.85, 1.47, 1.8);
  // menu screen on shared wall + ceiling light
  screenPanel('menu', 0.52, 0.37, 1.15 + WT + 0.035, 1.5, 4.6, Math.PI / 2, { intensity: 1.4, rest: 0.6, seed: 4 });
  kit.box(M.metalDark, 0.04, 0.43, 0.58, 1.15 + WT + 0.012, 1.5, 4.6);
  kit.box(M.metalDark, 0.9, 0.04, 0.6, 2.5, G.h - 0.02, 3.7);
  kit.box(M.stripWarm, 0.8, 0.02, 0.5, 2.5, G.h - 0.048, 3.7);
  addLight(new THREE.PointLight(0xfff0dc, 4.2, 6.5, 2), { i: 4.2, c: 0xfff0dc }, { i: 0.16, c: 0x53628f })
    .position.set(2.5, G.h - 0.35, 3.7);
  decal(makeLabel('GALLEY', { w: 256, h: 56 }), 0.42, 0.09, CW - 0.02, 2.24, 2.925, { ry: -Math.PI / 2 });

  // ================================================================
  // BATHROOM  x[-3.35,-1.15]  z[5.4,7.4]
  // ================================================================
  const B = { x0: -3.35, x1: -1.15 - WT, z0: 5.4, z1: 7.4, h: 2.35 };
  kit.box(M.deck, B.x1 - B.x0, 0.1, B.z1 - B.z0, (B.x0 + B.x1) / 2, -0.05, (B.z0 + B.z1) / 2);
  kit.box(M.hullB, B.x1 - B.x0 + 0.3, 0.1, B.z1 - B.z0 + 0.3, (B.x0 + B.x1) / 2, B.h + 0.05, (B.z0 + B.z1) / 2);
  kit.box(M.hullB, WT, B.h, B.z1 - B.z0 + 0.2, B.x0 - WT / 2 + 0.01, B.h / 2, (B.z0 + B.z1) / 2);
  kit.box(M.hullB, B.x1 - B.x0 + WT, B.h, WT, (B.x0 + B.x1) / 2 - WT / 2, B.h / 2, B.z0 - WT / 2);
  kit.box(M.hullB, B.x1 - B.x0 + WT, B.h, WT, (B.x0 + B.x1) / 2 - WT / 2, B.h / 2, B.z1 + WT / 2);
  kit.box(M.hull, WT, 2.5 - CHT, B.z1 - B.z0 + WT, -1.15 - WT / 2, (2.5 + CHT) / 2, (B.z0 + B.z1) / 2);
  C(B.x0 - 0.5, B.z0 - 0.5, B.x0, B.z1 + 0.5);
  C(B.x0 - 0.5, B.z0 - 0.6, B.x1 + 0.6, B.z0);
  C(B.x0 - 0.5, B.z1, B.x1 + 0.6, B.z1 + 0.5);

  // toilet
  kit.box(M.hullB, 0.34, 0.44, 0.5, -3.12, 0.22, 6.6);
  kit.cyl(M.hullB, 0.185, 0.21, 0.07, 16, -3.0, 0.475, 6.6);
  kit.cyl(M.rubber, 0.12, 0.12, 0.014, 16, -3.0, 0.508, 6.6);
  kit.box(M.hullB, 0.12, 0.5, 0.4, -3.28, 0.62, 6.6);
  kit.cyl(M.metal, 0.025, 0.025, 0.3, 8, -3.25, 0.95, 6.6);
  kit.box(M.metal, 0.06, 0.02, 0.16, -3.0, 0.53, 6.32);
  C(-3.35, 6.3, -2.75, 6.9);
  // sink — REFRESH interactable
  {
    const basinM = new THREE.MeshStandardMaterial({
      color: 0xc9c4b6, roughness: 0.35, metalness: 0.1,
      emissive: 0xff9a3d, emissiveIntensity: 0,
    });
    const basin = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.34), basinM);
    basin.position.set(-2.35, 0.86, 5.66);
    const bowl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x1c1e21, roughness: 0.3 }));
    bowl.position.set(-2.35, 0.955, 5.66);
    const faucetM = new THREE.MeshStandardMaterial({ color: 0xb8bec4, roughness: 0.25, metalness: 1 });
    const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.22), faucetM);
    faucet.position.set(-2.35, 1.05, 5.52);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.16), faucetM);
    spout.position.set(-2.35, 1.15, 5.58); spout.rotation.x = Math.PI / 2;
    [basin, bowl, faucet, spout].forEach((m) => { m.castShadow = m.receiveShadow = true; group.add(m); });
    interactables.push({
      meshes: [basin, bowl, faucet, spout], mats: [basinM],
      label: 'REFRESH', id: 'bath', point: new THREE.Vector3(-2.35, 0.9, 5.66),
    });
  }
  C(-2.6, 5.4, -2.1, 5.92);
  // mirror + light bar + extras
  {
    const mir = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.56), M.mirror);
    // Keep a real depth gap from the frame face. The old 0.5 mm separation
    // fell inside depth-buffer precision at oblique viewing angles.
    mir.position.set(-2.35, 1.52, 5.455);
    group.add(mir);
    kit.box(M.metal, 0.5, 0.64, 0.035, -2.35, 1.52, 5.425);
  }
  kit.box(M.lampWhite, 0.4, 0.035, 0.05, -2.35, 1.9, 5.47);
  addLight(new THREE.PointLight(0xdcecff, 1.3, 3.6, 2), { i: 1.3, c: 0xdcecff }, { i: 0.2, c: 0xdcecff })
    .position.set(-2.25, 2.05, 6.5);
  // teal trim band around the room
  kit.box(M.teal, 0.02, 0.06, B.z1 - B.z0 - 0.1, B.x0 + 0.07, 1.06, (B.z0 + B.z1) / 2);
  kit.box(M.teal, B.x1 - B.x0 - 0.1, 0.06, 0.02, (B.x0 + B.x1) / 2, 1.06, B.z0 + 0.07);
  kit.box(M.teal, B.x1 - B.x0 - 0.1, 0.06, 0.02, (B.x0 + B.x1) / 2, 1.06, B.z1 - 0.07);
  kit.cyl(M.metal, 0.012, 0.012, 0.4, 8, -1.34, 1.2, 6.9, { rx: Math.PI / 2 });
  kit.box(M.sheet, 0.035, 0.5, 0.34, -1.36, 0.95, 6.9);
  kit.box(M.metal, 0.5, 0.03, 0.14, -3.26, 1.4, 6.05);
  kit.cyl(M.hullB, 0.032, 0.032, 0.12, 8, -3.2, 1.48, 6.0);
  kit.cyl(M.teal, 0.028, 0.028, 0.1, 8, -3.32, 1.47, 6.12);
  kit.cyl(M.metalDark, 0.14, 0.14, 0.03, 12, -2.25, B.h - 0.018, 6.4);
  decal(louverTex, 0.2, 0.2, -2.25, B.h - 0.036, 6.4, { rx: Math.PI / 2 });
  decal(makeLabel('WC', { w: 96, h: 56 }), 0.16, 0.09, -CW + 0.02, 2.24, 5.95, { ry: Math.PI / 2 });

  // ================================================================
  // AFT BULKHEAD — engineering door with reactor-glow window
  // ================================================================
  kit.box(M.hull, 2.9, CH2 + 0.2, WT, 0, (CH2 + 0.2) / 2, CZ1 + WT / 2);
  C(-1.5, CZ1, 1.5, CZ1 + 0.4);
  doorFrame(0, CZ1, 1.1, 2.1, 'z');
  kit.box(M.metalDark, 0.55, 2.06, 0.08, -0.278, 1.05, CZ1 - 0.04);
  kit.box(M.metalDark, 0.55, 2.06, 0.08, +0.278, 1.05, CZ1 - 0.04);
  kit.box(M.metal, 0.06, 2.06, 0.1, 0, 1.05, CZ1 - 0.04);
  kit.torus(M.metal, 0.15, 0.028, 0.28, 1.6, CZ1 - 0.085, { seg: 22 });
  {
    const glowM = M.ledOrange.clone(); glowM.emissiveIntensity = 2.8;
    emisMode(glowM, 2.8, 2.8);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.14, 22), glowM);
    glow.position.set(0.28, 1.6, CZ1 - 0.078); glow.rotation.y = Math.PI;
    group.add(glow);
    pulses.push({ mat: glowM, base: 2.8, amp: 0.45, speed: 1.7, phase: 0 });
  }
  addLight(new THREE.PointLight(0xff8038, 1.3, 3.4, 2), { i: 1.3, c: 0xff8038 }, { i: 1.3, c: 0xff8038 })
    .position.set(0, 1.5, CZ1 - 0.5);
  interactionButton({
    id: 'engineering-diagnostic', label: 'RUN ENGINE DIAGNOSTIC',
    x: 0.56, y: 1.22, z: CZ1 - 0.105, size: [0.15, 0.18, 0.025],
    action: async ({ hud }) => {
      hud.toast('ENGINE CORE // DIAGNOSTIC RUNNING', 1100);
      await new Promise((resolve) => setTimeout(resolve, 900));
      hud.toast('ENGINE CORE // NOMINAL · 97.4%', 2600);
    },
  });
  decal(makeLabel('ENGINEERING', { w: 320, h: 48, color: '#e8b46a' }), 0.52, 0.078, 0, 2.3, CZ1 - 0.09, {});
  decal(hazardTex, 1.2, 0.13, 0, 0.09, CZ1 - 0.09, {});
  for (const [px, pc] of [[-0.85, M.metal], [-0.68, M.orange], [0.8, M.metalDark]]) {
    kit.cyl(pc, 0.045, 0.045, 2.3, 10, px, 1.15, CZ1 - 0.14);
    kit.sphere(pc, 0.06, px, 2.32, CZ1 - 0.14);
    kit.cyl(pc, 0.045, 0.045, 0.55, 10, px, 2.32, CZ1 - 0.42, { rx: Math.PI / 2 });
  }
  kit.torus(M.orange, 0.09, 0.018, -0.68, 1.35, CZ1 - 0.24, { seg: 16 });
  kit.cyl(M.orange, 0.013, 0.013, 0.17, 6, -0.68, 1.35, CZ1 - 0.24, { rz: Math.PI / 2 });
  kit.cyl(M.orange, 0.013, 0.013, 0.17, 6, -0.68, 1.35, CZ1 - 0.24);

  // ================================================================
  // corridor wall greebles
  // ================================================================
  // port: conduit run + junction box (bay z 2..4.1)
  for (const [py, pm] of [[1.68, M.metal], [1.79, M.orange], [1.9, M.metal]]) {
    kit.cyl(pm, 0.032, 0.032, 3.4, 8, -CW + 0.06, py, 3.5, { rx: Math.PI / 2 });
  }
  for (const cz of [2.3, 3.2, 4.1]) kit.box(M.metalDark, 0.07, 0.34, 0.05, -CW + 0.06, 1.79, cz);
  kit.box(M.metalDark, 0.14, 0.42, 0.3, -CW + 0.08, 1.25, 2.7);
  kit.box(M.ledTeal, 0.02, 0.03, 0.05, -CW + 0.16, 1.38, 2.62);
  kit.cyl(M.metalDark, 0.022, 0.022, 1.05, 8, -CW + 0.08, 0.52, 2.7);
  decal(makeLabel('J-BOX 4', { w: 200, h: 40 }), 0.2, 0.04, -CW + 0.165, 1.12, 2.7, { ry: Math.PI / 2 });
  // intercom by quarters door
  kit.box(M.metalDark, 0.07, 0.24, 0.18, -CW + 0.045, 1.42, 0.42);
  decal(louverTex, 0.12, 0.1, -CW + 0.085, 1.46, 0.42, { ry: Math.PI / 2 });
  kit.box(M.ledOrange, 0.02, 0.03, 0.03, -CW + 0.085, 1.3, 0.38);
  // starboard bay 1: standpipe + valve + gauges
  kit.cyl(M.metal, 0.05, 0.05, CH2, 10, CW - 0.1, CH2 / 2, -0.85);
  kit.torus(M.orange, 0.11, 0.02, CW - 0.26, 1.35, -0.85, { ry: Math.PI / 2, seg: 18 });
  kit.cyl(M.metal, 0.012, 0.012, 0.2, 6, CW - 0.26, 1.35, -0.85, { rx: Math.PI / 2 });
  kit.cyl(M.metal, 0.012, 0.012, 0.2, 6, CW - 0.26, 1.35, -0.85);
  kit.sphere(M.metalDark, 0.035, CW - 0.26, 1.35, -0.85);
  kit.cyl(M.metalDark, 0.09, 0.09, 0.05, 14, CW - 0.125, 1.78, -0.55, { rz: Math.PI / 2 });
  kit.cyl(M.metalDark, 0.075, 0.075, 0.05, 14, CW - 0.125, 1.78, -1.1, { rz: Math.PI / 2 });
  decal(makeGaugeFace(128, 3), 0.16, 0.16, CW - 0.155, 1.78, -0.55, { ry: -Math.PI / 2 });
  decal(makeGaugeFace(128, 8), 0.13, 0.13, CW - 0.155, 1.78, -1.1, { ry: -Math.PI / 2 });
  kit.cyl(M.metal, 0.018, 0.018, 0.45, 6, CW - 0.11, 1.55, -0.82, { rz: 0.5, rx: 0.5 });
  // starboard: sys screen near galley door
  screenPanel('sys', 0.4, 0.26, CW - 0.075, 1.5, 1.6, -Math.PI / 2, { intensity: 1.3, rest: 0.5, seed: 14 });
  kit.box(M.metalDark, 0.05, 0.32, 0.46, CW - 0.045, 1.5, 1.6);
  // extinguisher near bathroom
  {
    const extM = new THREE.MeshStandardMaterial({ color: 0xb8442e, roughness: 0.45, metalness: 0.2 });
    const ext = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.46, 12), extM);
    ext.position.set(-CW + 0.14, 0.62, 4.75);
    ext.castShadow = ext.receiveShadow = true;
    group.add(ext);
    kit.box(M.metalDark, 0.06, 0.06, 0.2, -CW + 0.08, 0.62, 4.75);
    kit.cyl(M.metal, 0.018, 0.018, 0.12, 6, -CW + 0.14, 0.9, 4.75, { rz: 0.4 });
    decal(makeLabel('FIRE', { w: 96, h: 40, color: '#e05038' }), 0.12, 0.05, -CW + 0.05, 1.05, 4.75, { ry: Math.PI / 2 });
  }
  // starboard aft: cable bundle + ladder to dorsal hatch
  for (const cy of [2.0, 2.06]) kit.cyl(M.rubber, 0.018, 0.018, 4.4, 6, CW - 0.06, cy, 6.6, { rx: Math.PI / 2 });
  for (const cz of [4.8, 5.9, 7.0, 8.2]) kit.box(M.metalDark, 0.06, 0.1, 0.05, CW - 0.06, 2.03, cz);
  {
    const lz = 8.45;
    for (const s of [-0.18, 0.18]) kit.cyl(M.metal, 0.02, 0.02, 2.3, 8, CW - 0.14, 1.15, lz + s);
    for (let i = 0; i < 6; i++) kit.cyl(M.metal, 0.014, 0.014, 0.36, 6, CW - 0.14, 0.3 + i * 0.37, lz, { rx: Math.PI / 2 });
    kit.torus(M.metalDark, 0.28, 0.05, 0.4, CH2 + 0.02, lz, { rx: Math.PI / 2, seg: 20 });
    kit.cyl(M.metalDark, 0.27, 0.27, 0.04, 20, 0.4, CH2 + 0.03, lz);
    decal(makeLabel('DORSAL', { w: 200, h: 36 }), 0.24, 0.045, CW - 0.05, 1.98, 7.85, { ry: -Math.PI / 2 });
  }
  // crates aft port
  kit.box(M.metalDark, 0.56, 0.56, 0.56, -0.72, 0.28, 8.55, { ry: 0.12 });
  kit.box(M.orange, 0.4, 0.38, 0.4, -0.68, 0.76, 8.5, { ry: -0.2 });
  decal(hazardTex, 0.5, 0.1, -0.74, 0.44, 8.26, { ry: 0.12 });
  decal(makeLabel('CARGO 12', { w: 220, h: 44 }), 0.3, 0.06, -0.66, 0.18, 8.25, { ry: 0.12 });
  C(-1.05, 8.2, -0.4, 8.9);

  // ================================================================
  // EXTERIOR — visible through windows
  // ================================================================
  // starboard wing + engine nacelle (porthole z 7.3 looks +x)
  kit.box(M.metalDark, 4.4, 0.16, 2.6, 4.8, 1.0, 8.9, { ry: -0.05 });
  kit.box(M.hullB, 3.0, 0.1, 1.6, 4.3, 1.1, 8.5, { ry: -0.05 });
  kit.box(M.metalDark, 1.0, 0.35, 1.2, 5.6, 1.2, 9.3);
  kit.cyl(M.metalDark, 0.5, 0.55, 2.8, 14, 6.3, 1.35, 9.8, { rx: Math.PI / 2 });
  kit.cyl(M.metal, 0.58, 0.58, 0.3, 14, 6.3, 1.35, 11.1, { rx: Math.PI / 2 });
  {
    const eng = new THREE.Mesh(new THREE.CircleGeometry(0.46, 20), M.engine);
    eng.position.set(6.3, 1.35, 11.26);
    group.add(eng);
    pulses.push({ mat: M.engine, base: 4.0, amp: 0.8, speed: 3.1, phase: 1.3 });
    const engRing = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.035, 8, 24), M.engine);
    engRing.position.set(6.3, 1.35, 11.2);
    group.add(engRing);
    addLight(new THREE.PointLight(0x5fd8ff, 6, 4.5, 2), { i: 6, c: 0x5fd8ff }, { i: 6, c: 0x5fd8ff })
      .position.set(6.3, 1.4, 10.9);
  }
  {
    const beaconM = M.ledRed.clone();
    emisMode(beaconM, 2.4, 2.4);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), beaconM);
    beacon.position.set(6.9, 1.14, 8.4);
    group.add(beacon);
    kit.cyl(M.metalDark, 0.02, 0.02, 0.12, 6, 6.9, 1.06, 8.4);
    pulses.push({ mat: beaconM, base: 0.3, amp: 2.6, speed: 2.4, phase: 0.7, blink: true });
  }
  // port sensor mast + dish (porthole z -1.5 looks -x)
  kit.box(M.hullB, 1.7, 0.5, 2.4, -2.2, 0.35, -1.6);
  kit.cyl(M.metalDark, 0.05, 0.08, 1.9, 8, -3.1, 1.25, -1.8);
  kit.cyl(M.metal, 0.35, 0.06, 0.2, 14, -3.1, 2.25, -1.8, { rz: 0.95 });
  kit.sphere(M.metalDark, 0.07, -3.1, 2.1, -1.8);
  {
    const beaconM = M.ledRed.clone();
    emisMode(beaconM, 2.4, 2.4);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), beaconM);
    beacon.position.set(-3.1, 2.48, -1.8);
    group.add(beacon);
    pulses.push({ mat: beaconM, base: 0.25, amp: 2.8, speed: 1.55, phase: 0, blink: true });
  }

  // ================================================================
  // dust motes drifting through the practicals
  // ================================================================
  let dust = null;
  {
    const N = 240;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    const phase = new Float32Array(N);
    const zones = [
      { x0: -1.05, x1: 1.05, z0: -2.6, z1: 9.0, w: 0.45 },
      { x0: -2.2, x1: 2.2, z0: -7.0, z1: -3.0, w: 0.2 },
      { x0: -4.0, x1: -1.3, z0: 0.6, z1: 4.4, w: 0.18 },
      { x0: 1.3, x1: 4.0, z0: 1.8, z1: 5.6, w: 0.17 },
    ];
    for (let i = 0; i < N; i++) {
      let r = Math.random(), zone = zones[0];
      for (const z of zones) { if (r < z.w) { zone = z; break; } r -= z.w; }
      base[i * 3] = zone.x0 + Math.random() * (zone.x1 - zone.x0);
      base[i * 3 + 1] = 0.3 + Math.random() * 2.0;
      base[i * 3 + 2] = zone.z0 + Math.random() * (zone.z1 - zone.z0);
      phase[i] = Math.random() * Math.PI * 2;
    }
    pos.set(base);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dm = new THREE.PointsMaterial({
      color: 0xffe8cc, size: 0.014, transparent: true, opacity: 0.3,
      map: makeSoftDot(64), depthWrite: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: true,
    });
    dust = new THREE.Points(g, dm);
    dust.userData = { base, phase };
    group.add(dust);
  }

  // ================================================================
  // lighting mode system (day <-> rest cycle)
  // ================================================================
  // environment IBL brightens everything regardless of point lights, so the
  // rest cycle must dim it too. Per-material envMapIntensity mutations don't
  // reach the diffuse IBL term in three r185; scene.environmentIntensity is
  // the knob that actually works.
  const lighting = {
    mode: 'day', t: 1, speed: 1,
    hemi: null,
    setMode(mode, seconds = 1.5) {
      this.mode = mode;
      this.speed = 1 / Math.max(0.05, seconds);
    },
    update(dt) {
      const target = this.mode === 'day' ? 1 : 0;
      const k = 1 - Math.exp(-dt * this.speed * 3);
      this.t += (target - this.t) * k;
      const t = this.t;
      const ca = new THREE.Color(), cb = new THREE.Color();
      for (const L of lights) {
        L.light.intensity = L.rest.i + (L.day.i - L.rest.i) * t;
        ca.setHex(L.rest.c); cb.setHex(L.day.c);
        L.light.color.copy(ca).lerp(cb, t);
      }
      for (const E of emisModes) {
        E.mat.emissiveIntensity = E.rest + (E.day - E.rest) * t;
      }
      scene.environmentIntensity = 0.13 + 0.87 * t;
      if (this.hemi) this.hemi.intensity = 0.012 + 0.308 * t;
    },
  };

  // per-frame ship animation
  let radarAcc = 0;
  function update(dt, time) {
    radarAcc += dt;
    if (radarAcc > 0.12) { radar.update(time); radarAcc = 0; }
    for (const p of pulses) {
      const s = Math.sin(time * p.speed + p.phase);
      p.mat.emissiveIntensity = p.blink
        ? (s > 0.55 ? p.base + p.amp : p.base)
        : p.base + s * p.amp * 0.5;
    }
    if (dust) {
      const pos = dust.geometry.attributes.position;
      const { base, phase } = dust.userData;
      for (let i = 0; i < pos.count; i++) {
        const ph = phase[i] + time * 0.11;
        pos.array[i * 3] = base[i * 3] + Math.sin(ph * 1.7) * 0.09;
        pos.array[i * 3 + 1] = base[i * 3 + 1] + Math.sin(ph) * 0.16;
        pos.array[i * 3 + 2] = base[i * 3 + 2] + Math.cos(ph * 1.3) * 0.09;
      }
      pos.needsUpdate = true;
    }
    for (const updateMechanism of mechanisms) updateMechanism(dt);
    lighting.update(dt);
  }

  // All control buttons share one draw call. Raycasting still resolves the
  // individual instance so each control keeps its own label and action.
  if (interactionButtons.length) {
    const mat = M.ledTeal.clone();
    mat.emissiveIntensity = 1.15;
    const inst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1), mat, interactionButtons.length,
    );
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < interactionButtons.length; i++) {
      const def = interactionButtons[i];
      matrix.compose(
        new THREE.Vector3(def.x, def.y, def.z),
        new THREE.Quaternion(),
        new THREE.Vector3(...def.size),
      );
      inst.setMatrixAt(i, matrix);
      interactables.push({
        id: def.id, label: def.label, meshes: [inst], mats: [],
        action: def.action, getState: def.getState, instanceId: i,
      });
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = inst.receiveShadow = true;
    group.add(inst);
  }

  kit.build(group);
  scene.add(group);
  return { group, colliders, interactables, lighting, update, materials: M };
}
