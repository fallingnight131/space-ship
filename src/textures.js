// textures.js — every texture in the demo is generated here on 2D canvas.
// No downloaded assets: albedo / roughness / metalness / normal maps are all
// painted procedurally (value noise, fbm, seam grids, rivets, grime, decals).
import * as THREE from 'three';

// ---------------------------------------------------------------- noise ----
function hash2(x, y, seed = 0) {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const smooth = (t) => t * t * (3 - 2 * t);
function vnoise(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  const u = smooth(xf), v = smooth(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4, seed = 0) {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { v += amp * vnoise(x * f, y * f, seed + i * 7); f *= 2; amp *= 0.5; }
  return v;
}
function makeRng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// --------------------------------------------------------------- helpers ----
function canvas(size, h = size) {
  const c = document.createElement('canvas');
  c.width = size; c.height = h;
  return c;
}
function tex(c, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 8;
  return t;
}

// Height (0..255 canvas, red channel) -> tangent-space normal map.
function heightToNormal(hc, strength = 1.5) {
  const w = hc.width, h = hc.height;
  const src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const out = canvas(w, h);
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const hv = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (hv(x - 1, y) - hv(x + 1, y)) * strength;
      const dy = (hv(x, y - 1) - hv(x, y + 1)) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * w + x) * 4;
      d[i] = (dx * inv * 0.5 + 0.5) * 255;
      d[i + 1] = (dy * inv * 0.5 + 0.5) * 255;
      d[i + 2] = (inv * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

// Per-pixel noise pass painted over a canvas with a blend op.
function grain(ctx, w, h, fn) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      fn(d, i, x, y);
    }
  }
  ctx.putImageData(img, 0, 0);
}

// ------------------------------------------------------- painted panels ----
// The workhorse: off-white painted hull plating. Panel seams, rivets, accent
// blocks, scuffs down to bare metal, grime pooling near seams.
export function makePanelSet({
  size = 1024, seed = 7, base = '#d6d2c6', tint = 12,
  accent = '#c96a2b', accentChance = 0.10,
  dark = '#5a6068', darkChance = 0.05,
  grime = 0.5, wear = 0.5, texelsPerMeter = 1024 / 2.4,
} = {}) {
  const rng = makeRng(seed * 1000 + 17);
  const alb = canvas(size), rough = canvas(size), metal = canvas(size), hgt = canvas(size);
  const a = alb.getContext('2d'), r = rough.getContext('2d');
  const m = metal.getContext('2d'), g = hgt.getContext('2d');

  // ---- panel layout: recursive split
  const panels = [];
  (function split(x, y, w, h, depth) {
    const min = size / 7;
    if (depth > 4 || (w < min * 1.9 && h < min * 1.9) || (depth > 1 && rng() < 0.22)) {
      panels.push({ x, y, w, h }); return;
    }
    if (w > h) { const s = w * (0.35 + rng() * 0.3); split(x, y, s, h, depth + 1); split(x + s, y, w - s, h, depth + 1); }
    else { const s = h * (0.35 + rng() * 0.3); split(x, y, w, s, depth + 1); split(x, y + s, w, h - s, depth + 1); }
  })(0, 0, size, size, 0);

  // ---- base fills
  g.fillStyle = '#808080'; g.fillRect(0, 0, size, size);
  r.fillStyle = '#9c9c9c'; r.fillRect(0, 0, size, size); // rough ~0.61
  m.fillStyle = '#101010'; m.fillRect(0, 0, size, size);
  const baseC = new THREE.Color(base);
  for (const p of panels) {
    const v = (rng() - 0.5) * (tint / 255);
    let c = baseC.clone().offsetHSL(0, 0, v);
    let isAccent = false, isDark = false;
    const roll = rng();
    if (roll < accentChance) { c = new THREE.Color(accent).offsetHSL(0, 0, (rng() - 0.5) * 0.06); isAccent = true; }
    else if (roll < accentChance + darkChance) { c = new THREE.Color(dark).offsetHSL(0, 0, (rng() - 0.5) * 0.05); isDark = true; }
    a.fillStyle = c.getStyle(); a.fillRect(p.x, p.y, p.w, p.h);
    // slight height offset per panel
    const hh = 118 + rng() * 22;
    g.fillStyle = `rgb(${hh | 0},${hh | 0},${hh | 0})`; g.fillRect(p.x, p.y, p.w, p.h);
    const rr = isAccent ? 120 : isDark ? 135 : 145 + rng() * 30;
    r.fillStyle = `rgb(${rr | 0},${rr | 0},${rr | 0})`; r.fillRect(p.x, p.y, p.w, p.h);
    p.accent = isAccent;
  }

  // ---- seams (grooves)
  for (const p of panels) {
    a.strokeStyle = 'rgba(20,22,26,0.85)'; a.lineWidth = 3; a.strokeRect(p.x + 1.5, p.y + 1.5, p.w - 3, p.h - 3);
    a.strokeStyle = 'rgba(255,255,255,0.10)'; a.lineWidth = 1; a.strokeRect(p.x + 4.5, p.y + 4.5, p.w - 9, p.h - 9);
    g.strokeStyle = 'rgb(40,40,40)'; g.lineWidth = 3; g.strokeRect(p.x + 1.5, p.y + 1.5, p.w - 3, p.h - 3);
    r.strokeStyle = 'rgb(210,210,210)'; r.lineWidth = 3; r.strokeRect(p.x + 1.5, p.y + 1.5, p.w - 3, p.h - 3);
  }

  // ---- rivets along panel edges
  for (const p of panels) {
    if (Math.min(p.w, p.h) < size / 9 || rng() < 0.3) continue;
    const inset = 11, step = 34 + rng() * 22;
    const dots = [];
    for (let x = p.x + inset; x <= p.x + p.w - inset; x += step) { dots.push([x, p.y + inset], [x, p.y + p.h - inset]); }
    for (let y = p.y + inset + step; y <= p.y + p.h - inset - step; y += step) { dots.push([p.x + inset, y], [p.x + p.w - inset, y]); }
    for (const [x, y] of dots) {
      a.fillStyle = 'rgba(30,32,36,0.55)'; a.beginPath(); a.arc(x + 1, y + 1.5, 3.4, 0, 7); a.fill();
      a.fillStyle = 'rgba(190,192,196,0.8)'; a.beginPath(); a.arc(x, y, 2.6, 0, 7); a.fill();
      g.fillStyle = 'rgb(205,205,205)'; g.beginPath(); g.arc(x, y, 2.8, 0, 7); g.fill();
      m.fillStyle = 'rgb(190,190,190)'; m.beginPath(); m.arc(x, y, 2.6, 0, 7); m.fill();
      r.fillStyle = 'rgb(90,90,90)'; r.beginPath(); r.arc(x, y, 2.6, 0, 7); r.fill();
    }
  }

  // ---- some panels get vents / greeble details
  for (const p of panels) {
    if (p.w > size / 5 && p.h > size / 7 && rng() < 0.18) {
      const vw = p.w * 0.42, vh = Math.min(p.h * 0.3, 54);
      const vx = p.x + (p.w - vw) / 2, vy = p.y + (p.h - vh) / 2;
      a.fillStyle = 'rgba(24,27,31,0.95)'; a.fillRect(vx, vy, vw, vh);
      g.fillStyle = 'rgb(58,58,58)'; g.fillRect(vx, vy, vw, vh);
      a.strokeStyle = 'rgba(120,125,132,0.65)'; a.lineWidth = 2;
      for (let i = 1; i < 5; i++) {
        const ly = vy + (vh / 5) * i;
        a.beginPath(); a.moveTo(vx + 3, ly); a.lineTo(vx + vw - 3, ly); a.stroke();
      }
    }
  }

  // ---- scratches -> bare metal
  const nScr = 26 * wear;
  for (let i = 0; i < nScr; i++) {
    const x0 = rng() * size, y0 = rng() * size;
    const len = 20 + rng() * 130, ang = rng() * Math.PI * 2;
    const x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
    const lw = 1 + rng() * 1.6;
    for (const [ctx, style] of [
      [a, 'rgba(198,200,204,0.75)'], [m, 'rgb(210,210,210)'], [r, 'rgb(70,70,70)'],
    ]) {
      ctx.strokeStyle = style; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo((x0 + x1) / 2 + (rng() - 0.5) * 24, (y0 + y1) / 2 + (rng() - 0.5) * 24, x1, y1);
      ctx.stroke();
    }
  }
  // scuff blotches
  for (let i = 0; i < 14 * wear; i++) {
    const x = rng() * size, y = rng() * size, rad = 8 + rng() * 34;
    const gr = a.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(160,158,150,0.22)');
    gr.addColorStop(1, 'rgba(160,158,150,0)');
    a.fillStyle = gr; a.beginPath(); a.arc(x, y, rad, 0, 7); a.fill();
  }

  // ---- grime: hugs the seams and corners rather than clouding whole panels
  a.save();
  a.shadowColor = 'rgba(12,13,15,0.5)'; a.shadowBlur = 9;
  a.strokeStyle = 'rgba(16,17,20,0.28)'; a.lineWidth = 4;
  for (const p of panels) {
    a.strokeRect(p.x + 2, p.y + 2, p.w - 4, p.h - 4);
    // corner soot
    for (const [cx, cy] of [[p.x + 7, p.y + 7], [p.x + p.w - 7, p.y + 7], [p.x + 7, p.y + p.h - 7], [p.x + p.w - 7, p.y + p.h - 7]]) {
      if (rng() < 0.4) continue;
      const gr = a.createRadialGradient(cx, cy, 0, cx, cy, 14 + rng() * 22);
      gr.addColorStop(0, `rgba(18,19,22,${0.12 + grime * 0.16})`);
      gr.addColorStop(1, 'rgba(18,19,22,0)');
      a.fillStyle = gr; a.beginPath(); a.arc(cx, cy, 40, 0, 7); a.fill();
    }
  }
  a.restore();
  // drip streaks running down from fittings
  for (let i = 0; i < 26 * grime; i++) {
    const x = rng() * size, y = rng() * size, len = 24 + rng() * 70, w2 = 2 + rng() * 5;
    const gr = a.createLinearGradient(0, y, 0, y + len);
    gr.addColorStop(0, `rgba(24,25,26,${0.10 + rng() * 0.13})`);
    gr.addColorStop(1, 'rgba(24,25,26,0)');
    a.fillStyle = gr; a.fillRect(x, y, w2, len);
  }
  // faint large-scale tonal drift + rust flecks
  grain(a, size, size, (d, i, x, y) => {
    const n = fbm(x / 150, y / 150, 3, seed) * 0.7 + fbm(x / 26, y / 26, 2, seed + 3) * 0.3;
    const dirt = Math.max(0, n - 0.66) * (0.55 + grime * 0.5);
    const f = 1 - Math.min(0.16, dirt);
    d[i] *= f; d[i + 1] *= f * 0.99; d[i + 2] *= f * 0.975;
    const spec = hash2(x, y, seed + 9);
    if (spec > 0.9975) { d[i] *= 0.58; d[i + 1] *= 0.52; d[i + 2] *= 0.46; } // rust flecks
  });
  grain(r, size, size, (d, i, x, y) => {
    const n = fbm(x / 150, y / 150, 3, seed);
    const add = Math.max(0, n - 0.6) * 90 * grime;
    d[i] = Math.min(230, d[i] + add); d[i + 1] = d[i]; d[i + 2] = d[i];
  });

  const set = {
    map: tex(alb),
    roughnessMap: tex(rough, { srgb: false }),
    metalnessMap: tex(metal, { srgb: false }),
    normalMap: tex(heightToNormal(hgt, 2.2), { srgb: false }),
  };
  set.texelsPerMeter = texelsPerMeter;
  return set;
}

// ----------------------------------------------------------- worn metal ----
export function makeMetalSet({ size = 512, seed = 21, tone = '#8d939b', bands = false, texelsPerMeter = 512 / 1.3 } = {}) {
  const alb = canvas(size), rough = canvas(size), hgt = canvas(size);
  const a = alb.getContext('2d'), r = rough.getContext('2d'), g = hgt.getContext('2d');
  const base = new THREE.Color(tone);
  a.fillStyle = base.getStyle(); a.fillRect(0, 0, size, size);
  r.fillStyle = '#787878'; r.fillRect(0, 0, size, size);
  g.fillStyle = '#808080'; g.fillRect(0, 0, size, size);

  grain(a, size, size, (d, i, x, y) => {
    // faint brushed streaks + soft blotchy oxidation (kept subtle — strong
    // streaks read as wood grain under warm light)
    const streak = fbm(x / 4.5, y / 110, 3, seed) - 0.5;
    const blotch = fbm(x / 130, y / 130, 4, seed + 5) - 0.5;
    const f = 1 + streak * 0.045 + blotch * 0.07;
    d[i] *= f; d[i + 1] *= f; d[i + 2] *= f * 1.005;
    const spec = hash2(x, y, seed + 2);
    if (spec > 0.999) { const b = 1.2; d[i] *= b; d[i + 1] *= b; d[i + 2] *= b; }
  });
  grain(r, size, size, (d, i, x, y) => {
    const streak = fbm(x / 4.5, y / 110, 3, seed + 11) - 0.5;
    const blotch = fbm(x / 90, y / 90, 4, seed + 6) - 0.5;
    let v = 112 + streak * 26 + blotch * 40;
    d[i] = d[i + 1] = d[i + 2] = Math.max(60, Math.min(200, v));
  });
  if (bands) {
    // painted color-code bands for pipes
    const bandC = ['#c96a2b', '#3f9e94'];
    for (let k = 0; k < 2; k++) {
      const y0 = size * (0.18 + k * 0.5);
      a.fillStyle = bandC[k]; a.fillRect(0, y0, size, size * 0.09);
      r.fillStyle = '#8a8a8a'; r.fillRect(0, y0, size, size * 0.09);
    }
  }
  // scuffs
  const rng = makeRng(seed * 733);
  for (let i = 0; i < 18; i++) {
    const x = rng() * size, y = rng() * size, rad = 5 + rng() * 20;
    a.fillStyle = `rgba(30,32,35,${0.04 + rng() * 0.07})`;
    a.beginPath(); a.arc(x, y, rad, 0, 7); a.fill();
  }
  grain(g, size, size, (d, i, x, y) => {
    const v = 128 + (fbm(x / 60, y / 60, 3, seed + 8) - 0.5) * 26;
    d[i] = d[i + 1] = d[i + 2] = v;
  });
  return {
    map: tex(alb),
    roughnessMap: tex(rough, { srgb: false }),
    normalMap: tex(heightToNormal(hgt, 0.9), { srgb: false }),
    texelsPerMeter,
  };
}

// ------------------------------------------------------------ deck floor ----
export function makeDeckSet({ size = 1024, seed = 40, texelsPerMeter = 1024 / 2.0 } = {}) {
  const alb = canvas(size), rough = canvas(size), hgt = canvas(size);
  const a = alb.getContext('2d'), r = rough.getContext('2d'), g = hgt.getContext('2d');
  a.fillStyle = '#4d5157'; a.fillRect(0, 0, size, size);
  r.fillStyle = '#8f8f8f'; r.fillRect(0, 0, size, size);
  g.fillStyle = '#808080'; g.fillRect(0, 0, size, size);
  const rng = makeRng(seed);

  // deck plates 2x4 grid with anti-slip dot rows
  const px = 2, py = 4;
  const pw = size / px, ph = size / py;
  for (let ix = 0; ix < px; ix++) {
    for (let iy = 0; iy < py; iy++) {
      const x = ix * pw, y = iy * ph;
      const v = 0.94 + rng() * 0.12;
      a.fillStyle = `rgb(${77 * v | 0},${81 * v | 0},${87 * v | 0})`;
      a.fillRect(x + 2, y + 2, pw - 4, ph - 4);
      a.strokeStyle = 'rgba(15,17,20,0.9)'; a.lineWidth = 4; a.strokeRect(x + 2, y + 2, pw - 4, ph - 4);
      g.strokeStyle = 'rgb(50,50,50)'; g.lineWidth = 4; g.strokeRect(x + 2, y + 2, pw - 4, ph - 4);
      // anti-slip dots
      const rows = 6, cols = 3 + (ix % 2);
      for (let rr2 = 0; rr2 < rows; rr2++) {
        for (let cc = 0; cc < cols; cc++) {
          const dx = x + pw * (0.2 + 0.6 * cc / Math.max(1, cols - 1)) + (rng() - 0.5) * 3;
          const dy = y + ph * (0.15 + 0.7 * rr2 / (rows - 1));
          a.fillStyle = 'rgba(120,124,130,0.75)'; a.beginPath(); a.arc(dx, dy, 4.5, 0, 7); a.fill();
          a.fillStyle = 'rgba(20,22,25,0.5)'; a.beginPath(); a.arc(dx + 1.4, dy + 1.6, 3, 0, 7); a.fill();
          g.fillStyle = 'rgb(200,200,200)'; g.beginPath(); g.arc(dx, dy, 4.5, 0, 7); g.fill();
          r.fillStyle = 'rgb(105,105,105)'; r.beginPath(); r.arc(dx, dy, 4.5, 0, 7); r.fill();
        }
      }
    }
  }
  // foot-traffic polish along the middle + grime along edges
  grain(a, size, size, (d, i, x, y) => {
    const n = fbm(x / 150, y / 150, 4, seed + 3);
    const traffic = Math.exp(-((x - size / 2) ** 2) / (2 * (size * 0.3) ** 2));
    const f = (1 - Math.max(0, n - 0.58) * 0.75) * (1 + traffic * 0.10);
    d[i] *= f; d[i + 1] *= f; d[i + 2] *= f;
    const spec = hash2(x, y, seed + 4);
    if (spec > 0.996) { d[i] *= 0.6; d[i + 1] *= 0.6; d[i + 2] *= 0.55; }
  });
  grain(r, size, size, (d, i, x, y) => {
    const traffic = Math.exp(-((x - size / 2) ** 2) / (2 * (size * 0.3) ** 2));
    const n = fbm(x / 150, y / 150, 3, seed + 5);
    let v = d[i] - traffic * 45 + Math.max(0, n - 0.55) * 120;
    d[i] = d[i + 1] = d[i + 2] = Math.max(60, Math.min(230, v));
  });
  const metal = canvas(size);
  const mc = metal.getContext('2d');
  mc.fillStyle = '#b4b4b4'; mc.fillRect(0, 0, size, size);
  return {
    map: tex(alb),
    roughnessMap: tex(rough, { srgb: false }),
    metalnessMap: tex(metal, { srgb: false }),
    normalMap: tex(heightToNormal(hgt, 1.6), { srgb: false }),
    texelsPerMeter,
  };
}

// -------------------------------------------------------------- fabric ----
export function makeFabricSet({ size = 512, seed = 60, color = '#cfc9ba', stripes = null, texelsPerMeter = 512 / 0.9 } = {}) {
  const alb = canvas(size), rough = canvas(size), hgt = canvas(size);
  const a = alb.getContext('2d'), r = rough.getContext('2d'), g = hgt.getContext('2d');
  a.fillStyle = color; a.fillRect(0, 0, size, size);
  r.fillStyle = '#e8e8e8'; r.fillRect(0, 0, size, size);
  g.fillStyle = '#808080'; g.fillRect(0, 0, size, size);
  if (stripes) {
    a.globalAlpha = 0.45;
    a.fillStyle = stripes;
    for (let y = 24; y < size; y += 96) { a.fillRect(0, y, size, 7); a.fillRect(0, y + 13, size, 7); }
    a.globalAlpha = 1;
  }
  grain(a, size, size, (d, i, x, y) => {
    const weave = (Math.sin(x * 1.7) * 0.5 + 0.5) * 0.055 + (Math.sin(y * 1.7 + 1.3) * 0.5 + 0.5) * 0.055;
    const rumple = (fbm(x / 60, y / 60, 4, seed) - 0.5) * 0.42;
    const f = 0.93 + weave + rumple * 0.5;
    d[i] *= f; d[i + 1] *= f; d[i + 2] *= f;
  });
  grain(g, size, size, (d, i, x, y) => {
    const v = 128 + (fbm(x / 55, y / 55, 4, seed + 1) - 0.5) * 62 + Math.sin(x * 1.7) * 4 + Math.sin(y * 1.7) * 4;
    d[i] = d[i + 1] = d[i + 2] = v;
  });
  return {
    map: tex(alb),
    roughnessMap: tex(rough, { srgb: false }),
    normalMap: tex(heightToNormal(hgt, 1.2), { srgb: false }),
    texelsPerMeter,
  };
}

// soft round particle sprite (dust motes)
export function makeSoftDot(size = 64) {
  const c = canvas(size, size);
  const x = c.getContext('2d');
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  return tex(c, { repeat: false });
}

// -------------------------------------------------------------- rubber ----
export function makeRubberSet({ size = 256, seed = 71, texelsPerMeter = 256 / 0.8 } = {}) {
  const alb = canvas(size), rough = canvas(size);
  const a = alb.getContext('2d'), r = rough.getContext('2d');
  a.fillStyle = '#26282b'; a.fillRect(0, 0, size, size);
  r.fillStyle = '#d9d9d9'; r.fillRect(0, 0, size, size);
  grain(a, size, size, (d, i, x, y) => {
    const n = (fbm(x / 40, y / 40, 3, seed) - 0.5) * 0.24 + (hash2(x, y, seed) - 0.5) * 0.10;
    const f = 1 + n;
    d[i] *= f; d[i + 1] *= f; d[i + 2] *= f;
  });
  return { map: tex(alb), roughnessMap: tex(rough, { srgb: false }), texelsPerMeter };
}

// ------------------------------------------------------------- screens ----
// Fake cockpit / galley UI displays, used as emissive maps.
export function makeScreen(kind = 'nav', w = 512, h = 320, seed = 5) {
  const c = canvas(w, h);
  const x = c.getContext('2d');
  const rng = makeRng(seed * 991);
  const teal = '#39e6d0', orange = '#ff9a3d', dim = '#134b46', red = '#ff5d47';

  function frame() {
    x.fillStyle = '#04090c'; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(57,230,208,0.25)'; x.lineWidth = 2; x.strokeRect(6, 6, w - 12, h - 12);
    x.fillStyle = 'rgba(57,230,208,0.12)'; x.fillRect(6, 6, w - 12, 26);
    x.fillStyle = teal; x.font = 'bold 15px monospace';
  }
  function fakeTextRows(x0, y0, cols, rows, cw = 46) {
    for (let ry = 0; ry < rows; ry++) {
      for (let cx = 0; cx < cols; cx++) {
        if (rng() < 0.25) continue;
        x.fillStyle = rng() < 0.82 ? dim : (rng() < 0.5 ? teal : orange);
        x.fillRect(x0 + cx * cw, y0 + ry * 18, 10 + rng() * (cw - 18), 7);
      }
    }
  }

  if (kind === 'nav') {
    frame();
    x.fillText('NAV // HELIOPORT-9 TRANSIT', 16, 24);
    // orbit plot
    x.strokeStyle = 'rgba(57,230,208,0.5)';
    for (let i = 1; i <= 3; i++) { x.beginPath(); x.ellipse(w * 0.32, h * 0.58, 30 * i, 20 * i, 0.3, 0, 7); x.stroke(); }
    x.fillStyle = orange; x.beginPath(); x.arc(w * 0.32, h * 0.58, 9, 0, 7); x.fill();
    x.fillStyle = teal; x.beginPath(); x.arc(w * 0.32 + 74, h * 0.58 - 33, 3.5, 0, 7); x.fill();
    x.strokeStyle = 'rgba(255,154,61,0.75)'; x.setLineDash([5, 5]);
    x.beginPath(); x.moveTo(w * 0.32 + 74, h * 0.58 - 33); x.quadraticCurveTo(w * 0.62, h * 0.2, w * 0.9, h * 0.32); x.stroke();
    x.setLineDash([]);
    fakeTextRows(w * 0.62, h * 0.5, 3, 7, 56);
  } else if (kind === 'sys') {
    frame();
    x.fillText('SYS // POWER BUS', 16, 24);
    const bars = 8;
    for (let i = 0; i < bars; i++) {
      const bh = (0.25 + rng() * 0.7) * (h * 0.5);
      const warn = rng() > 0.85;
      x.fillStyle = warn ? red : teal;
      x.fillRect(20 + i * ((w - 40) / bars), h * 0.78 - bh, (w - 40) / bars - 10, bh);
      x.fillStyle = dim;
      x.fillRect(20 + i * ((w - 40) / bars), h * 0.8, (w - 40) / bars - 10, 5);
    }
    fakeTextRows(20, h * 0.86, 6, 2, 78);
  } else if (kind === 'menu') {
    frame();
    x.fillText('GALLEY // RATION CYCLER', 16, 24);
    const rows = ['PROTEIN LOAF', 'CAF (HOT)', 'NUTRIPASTE 3', 'HYDRATE', 'RATION BAR D'];
    x.font = '13px monospace';
    rows.forEach((t, i) => {
      const y = 60 + i * 30;
      x.fillStyle = i === 1 ? orange : teal;
      x.fillText((i === 1 ? '> ' : '  ') + t, 24, y);
      x.fillStyle = dim; x.fillRect(w - 130, y - 10, 100, 8);
    });
  } else if (kind === 'radar') {
    frame();
    x.fillText('SCOPE // LONG RANGE', 16, 24);
    const cx = w * 0.38, cy = h * 0.58, R = h * 0.34;
    x.strokeStyle = 'rgba(57,230,208,0.45)'; x.lineWidth = 1.5;
    for (let i = 1; i <= 3; i++) { x.beginPath(); x.arc(cx, cy, R * i / 3, 0, 7); x.stroke(); }
    x.beginPath(); x.moveTo(cx - R, cy); x.lineTo(cx + R, cy); x.moveTo(cx, cy - R); x.lineTo(cx, cy + R); x.stroke();
    for (let i = 0; i < 5; i++) {
      const a2 = rng() * 7, r2 = R * (0.2 + rng() * 0.75);
      x.fillStyle = rng() < 0.7 ? teal : orange;
      x.beginPath(); x.arc(cx + Math.cos(a2) * r2, cy + Math.sin(a2) * r2, 3, 0, 7); x.fill();
    }
    fakeTextRows(w * 0.68, h * 0.3, 2, 8, 60);
  }
  return c;
}

// Animated radar: returns { canvas, texture, update(t) }
export function makeRadar(size = 256) {
  const c = canvas(size, size);
  const x = c.getContext('2d');
  const t0 = Math.random() * 10;
  const texRef = new THREE.CanvasTexture(c);
  texRef.colorSpace = THREE.SRGBColorSpace;
  function draw(t) {
    x.fillStyle = '#04090c'; x.fillRect(0, 0, size, size);
    const cx = size / 2, cy = size / 2, R = size * 0.42;
    x.strokeStyle = 'rgba(57,230,208,0.4)'; x.lineWidth = 1.5;
    for (let i = 1; i <= 3; i++) { x.beginPath(); x.arc(cx, cy, R * i / 3, 0, 7); x.stroke(); }
    x.beginPath(); x.moveTo(cx - R, cy); x.lineTo(cx + R, cy); x.moveTo(cx, cy - R); x.lineTo(cx, cy + R); x.stroke();
    const ang = (t + t0) * 1.1;
    const grad = x.createConicGradient ? x.createConicGradient(ang, cx, cy) : null;
    if (grad) {
      grad.addColorStop(0, 'rgba(57,230,208,0.5)');
      grad.addColorStop(0.12, 'rgba(57,230,208,0)');
      grad.addColorStop(1, 'rgba(57,230,208,0)');
      x.fillStyle = grad; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
    }
    x.strokeStyle = 'rgba(57,230,208,0.9)';
    x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R); x.stroke();
    // blips
    for (let i = 0; i < 4; i++) {
      const ba = i * 1.9 + 0.6, br = R * (0.3 + 0.2 * i % 0.6 + 0.2);
      const bx = cx + Math.cos(ba) * br, by = cy + Math.sin(ba) * br;
      let da = ((ang - ba) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      const glow = Math.max(0, 1 - da / 2.2);
      x.fillStyle = i === 2 ? `rgba(255,154,61,${0.25 + glow * 0.75})` : `rgba(57,230,208,${0.2 + glow * 0.8})`;
      x.beginPath(); x.arc(bx, by, 3.2, 0, 7); x.fill();
    }
    texRef.needsUpdate = true;
  }
  draw(0);
  return { canvas: c, texture: texRef, update: draw };
}

// ------------------------------------------------------------- decals ----
export function makeLabel(text, { w = 256, h = 64, color = '#cfd3d6', sub = null, border = true } = {}) {
  const c = canvas(w, h);
  const x = c.getContext('2d');
  x.clearRect(0, 0, w, h);
  if (border) { x.strokeStyle = color; x.lineWidth = 3; x.strokeRect(3, 3, w - 6, h - 6); }
  x.fillStyle = color;
  x.font = `bold ${sub ? h * 0.38 : h * 0.5}px monospace`;
  x.textAlign = 'center'; x.textBaseline = sub ? 'alphabetic' : 'middle';
  x.fillText(text, w / 2, sub ? h * 0.48 : h / 2);
  if (sub) { x.font = `${h * 0.2}px monospace`; x.fillText(sub, w / 2, h * 0.78); }
  // wear: knock holes in it
  const rng = makeRng(text.length * 977 + w);
  const img = x.getImageData(0, 0, w, h); const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const px = (i / 4) % w, py = (i / 4 / w) | 0;
    if (fbm(px / 30, py / 30, 3, 44) > 0.66 && rng() < 0.75) d[i + 3] *= 0.25;
  }
  x.putImageData(img, 0, 0);
  const t = tex(c, { repeat: false });
  return t;
}

export function makeHazardStripes({ w = 256, h = 64 } = {}) {
  const c = canvas(w, h);
  const x = c.getContext('2d');
  x.fillStyle = '#c9a02b'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#1c1e21';
  for (let i = -1; i < w / 32 + 1; i++) {
    x.beginPath();
    x.moveTo(i * 32, h); x.lineTo(i * 32 + 16, h); x.lineTo(i * 32 + 16 + h, 0); x.lineTo(i * 32 + h, 0);
    x.closePath(); x.fill();
  }
  grain(x, w, h, (d, i, px, py) => {
    const n = fbm(px / 40, py / 40, 3, 12);
    const f = 1 - Math.max(0, n - 0.55) * 0.9;
    d[i] *= f; d[i + 1] *= f; d[i + 2] *= f;
  });
  return tex(c);
}

export function makePoster() {
  const w = 384, h = 512;
  const c = canvas(w, h);
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#132b3d'); g.addColorStop(0.6, '#28506b'); g.addColorStop(1, '#c96a2b');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  // ringed planet
  x.fillStyle = '#e8b46a'; x.beginPath(); x.arc(w * 0.5, h * 0.42, 88, 0, 7); x.fill();
  x.strokeStyle = 'rgba(240,220,190,0.9)'; x.lineWidth = 10;
  x.beginPath(); x.ellipse(w * 0.5, h * 0.42, 150, 40, -0.35, 0, 7); x.stroke();
  x.strokeStyle = 'rgba(240,220,190,0.35)'; x.lineWidth = 20;
  x.beginPath(); x.ellipse(w * 0.5, h * 0.42, 185, 52, -0.35, 0, 7); x.stroke();
  x.fillStyle = '#0e1c28';
  x.beginPath(); x.arc(w * 0.5 - 30, h * 0.42 - 22, 88, 0, 7); x.globalAlpha = 0.35; x.fill(); x.globalAlpha = 1;
  // stars
  for (let i = 0; i < 60; i++) {
    x.fillStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.6})`;
    x.fillRect(Math.random() * w, Math.random() * h * 0.7, 2, 2);
  }
  x.fillStyle = '#f2e8d8'; x.textAlign = 'center';
  x.font = 'bold 44px monospace'; x.fillText('AURELIA', w / 2, h * 0.78);
  x.font = '18px monospace'; x.fillStyle = '#f0c896';
  x.fillText('OUTER RIM TOURS', w / 2, h * 0.85);
  x.font = '12px monospace'; x.fillStyle = 'rgba(240,232,216,0.7)';
  x.fillText('SEE THE RINGS BEFORE THE RUSH', w / 2, h * 0.9);
  grain(x, w, h, (d, i, px, py) => {
    const n = fbm(px / 60, py / 60, 3, 31);
    const f = 1 - Math.max(0, n - 0.6) * 0.5;
    d[i] *= f; d[i + 1] *= f; d[i + 2] *= f;
  });
  return tex(c, { repeat: false });
}

export function makeGaugeFace(size = 128, seed = 3) {
  const c = canvas(size, size);
  const x = c.getContext('2d');
  x.fillStyle = '#dcd8cc'; x.beginPath(); x.arc(size / 2, size / 2, size / 2 - 2, 0, 7); x.fill();
  x.strokeStyle = '#1e2124'; x.lineWidth = 3; x.beginPath(); x.arc(size / 2, size / 2, size / 2 - 3, 0, 7); x.stroke();
  const rng = makeRng(seed * 51);
  // tick marks
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (Math.PI * 1.5 * i) / 10;
    const r0 = size * 0.34, r1 = size * 0.42;
    x.strokeStyle = i > 7 ? '#b33a26' : '#22262a'; x.lineWidth = i % 5 === 0 ? 3 : 1.5;
    x.beginPath();
    x.moveTo(size / 2 + Math.cos(a) * r0, size / 2 + Math.sin(a) * r0);
    x.lineTo(size / 2 + Math.cos(a) * r1, size / 2 + Math.sin(a) * r1);
    x.stroke();
  }
  const na = Math.PI * 0.75 + Math.PI * 1.5 * (0.3 + rng() * 0.45);
  x.strokeStyle = '#c9502e'; x.lineWidth = 3;
  x.beginPath(); x.moveTo(size / 2, size / 2);
  x.lineTo(size / 2 + Math.cos(na) * size * 0.36, size / 2 + Math.sin(na) * size * 0.36); x.stroke();
  x.fillStyle = '#22262a'; x.beginPath(); x.arc(size / 2, size / 2, 4, 0, 7); x.fill();
  return tex(c, { repeat: false });
}

// Soft round nebula sprite (also used for the sun glow).
export function makeNebulaSprite({ size = 512, hue = 0.52, seed = 8, bright = 0.8 } = {}) {
  const c = canvas(size, size);
  const x = c.getContext('2d');
  const img = x.createImageData(size, size);
  const d = img.data;
  const col = new THREE.Color().setHSL(hue, 0.7, 0.6);
  const col2 = new THREE.Color().setHSL((hue + 0.11) % 1, 0.8, 0.5);
  for (let y = 0; y < size; y++) {
    for (let px = 0; px < size; px++) {
      const nx = px / size - 0.5, ny = y / size - 0.5;
      const r = Math.sqrt(nx * nx + ny * ny) * 2;
      const falloff = Math.max(0, 1 - r);
      const n = fbm(px / 90 + seed, y / 90, 5, seed);
      const n2 = fbm(px / 38 + 40, y / 38, 4, seed + 2);
      const dens = Math.pow(falloff, 1.6) * Math.max(0, n - 0.32) * 2 * bright;
      const mix = Math.min(1, Math.max(0, n2 * 1.4 - 0.3));
      const i = (y * size + px) * 4;
      d[i] = (col.r * (1 - mix) + col2.r * mix) * 255;
      d[i + 1] = (col.g * (1 - mix) + col2.g * mix) * 255;
      d[i + 2] = (col.b * (1 - mix) + col2.b * mix) * 255;
      d[i + 3] = Math.min(255, dens * 255);
    }
  }
  x.putImageData(img, 0, 0);
  return tex(c, { repeat: false });
}

export function makeSunSprite(size = 256) {
  const c = canvas(size, size);
  const x = c.getContext('2d');
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,252,240,1)');
  g.addColorStop(0.08, 'rgba(255,244,214,1)');
  g.addColorStop(0.25, 'rgba(255,214,150,0.5)');
  g.addColorStop(0.6, 'rgba(255,190,120,0.12)');
  g.addColorStop(1, 'rgba(255,180,100,0)');
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  // cross flare
  const flare = x.createLinearGradient(0, size / 2, size, size / 2);
  flare.addColorStop(0, 'rgba(255,240,210,0)');
  flare.addColorStop(0.5, 'rgba(255,240,210,0.5)');
  flare.addColorStop(1, 'rgba(255,240,210,0)');
  x.fillStyle = flare; x.fillRect(0, size / 2 - 2, size, 4);
  return tex(c, { repeat: false });
}

// Louvered vent decal (dark slats), alpha-tested.
export function makeLouver({ w = 256, h = 128 } = {}) {
  const c = canvas(w, h);
  const x = c.getContext('2d');
  x.fillStyle = '#15181b'; x.fillRect(0, 0, w, h);
  for (let y = 8; y < h - 6; y += 16) {
    x.fillStyle = 'rgba(150,156,164,0.75)'; x.fillRect(8, y, w - 16, 4);
    x.fillStyle = 'rgba(0,0,0,0.9)'; x.fillRect(8, y + 4, w - 16, 9);
  }
  x.strokeStyle = 'rgba(140,146,152,0.9)'; x.lineWidth = 5; x.strokeRect(2.5, 2.5, w - 5, h - 5);
  return tex(c, { repeat: false });
}
