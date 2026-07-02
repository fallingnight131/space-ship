// space.js — everything outside the windows: layered drifting starfield,
// a shader-built planet with terminator, sliding clouds, atmosphere rim and
// night-side city lights, nebula billboards, and a sun sprite.
// The ship "flies" by slowly rotating the sky around it (parallax via
// different rates per layer).
import * as THREE from 'three';
import { makeNebulaSprite, makeSunSprite } from './textures.js';

// ------------------------------------------------------------- shaders ----
const NOISE_GLSL = /* glsl */`
  vec3 hash3(vec3 p) {
    p = vec3(dot(p, vec3(127.1, 311.7, 74.7)),
             dot(p, vec3(269.5, 183.3, 246.1)),
             dot(p, vec3(113.5, 271.9, 124.6)));
    return fract(sin(p) * 43758.5453123);
  }
  float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash3(i + vec3(0,0,0)).x, hash3(i + vec3(1,0,0)).x, u.x),
          mix(hash3(i + vec3(0,1,0)).x, hash3(i + vec3(1,1,0)).x, u.x), u.y),
      mix(mix(hash3(i + vec3(0,0,1)).x, hash3(i + vec3(1,0,1)).x, u.x),
          mix(hash3(i + vec3(0,1,1)).x, hash3(i + vec3(1,1,1)).x, u.x), u.y),
      u.z);
  }
  float fbm(vec3 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise3(p); p *= 2.03; a *= 0.5; }
    return v;
  }
`;

function makePlanet(radius) {
  const surfaceMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(1, 0.2, 0).normalize() },
    },
    vertexShader: /* glsl */`
      varying vec3 vNormal;
      varying vec3 vObjNormal;
      varying vec3 vWorldPos;
      void main() {
        vNormal = normalize(mat3(modelMatrix) * normal);
        vObjNormal = normal;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vNormal;
      varying vec3 vObjNormal;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uSunDir;
      ${NOISE_GLSL}
      void main() {
        vec3 n = normalize(vNormal);
        vec3 v = normalize(cameraPosition - vWorldPos);
        // slow surface rotation
        float ra = uTime * 0.016;
        mat3 rot = mat3(cos(ra), 0.0, sin(ra), 0.0, 1.0, 0.0, -sin(ra), 0.0, cos(ra));
        vec3 sp = rot * normalize(vObjNormal);

        float continents = fbm(sp * 2.6 + 13.7);
        float detail = fbm(sp * 9.0 + 4.2);
        float land = smoothstep(0.5, 0.56, continents + detail * 0.12);
        float shore = smoothstep(0.46, 0.5, continents + detail * 0.12);

        vec3 oceanDeep = vec3(0.016, 0.10, 0.14);
        vec3 oceanShallow = vec3(0.05, 0.28, 0.30);
        vec3 lowland = vec3(0.23, 0.30, 0.16);
        vec3 highland = vec3(0.46, 0.38, 0.24);
        vec3 ice = vec3(0.75, 0.82, 0.85);

        vec3 col = mix(oceanDeep, oceanShallow, shore);
        vec3 landCol = mix(lowland, highland, smoothstep(0.3, 0.75, detail));
        col = mix(col, landCol, land);
        float lat = abs(sp.y);
        col = mix(col, ice, smoothstep(0.78, 0.9, lat + detail * 0.05));

        // lighting with soft terminator
        float ndl = dot(n, normalize(uSunDir));
        float day = smoothstep(-0.12, 0.25, ndl);
        float spec = pow(max(dot(reflect(-normalize(uSunDir), n), v), 0.0), 24.0)
                   * (1.0 - land) * 0.35;

        // night side: faint city lights on land
        float cities = step(0.86, noise3(sp * 40.0)) * land
                     * smoothstep(0.35, 0.75, detail) * (1.0 - day);
        vec3 nightCol = col * 0.012 + vec3(1.0, 0.62, 0.28) * cities * 0.7;

        vec3 lit = col * (0.12 + 1.25 * day) + vec3(spec) * day;

        // atmosphere rim (stronger near terminator/limb)
        float fres = pow(1.0 - max(dot(n, v), 0.0), 2.6);
        vec3 atmo = vec3(0.30, 0.65, 0.85) * fres * (day * 1.5 + 0.06);

        vec3 outCol = mix(nightCol, lit, day) + atmo;
        gl_FragColor = vec4(outCol, 1.0);
      }
    `,
  });

  const cloudMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: surfaceMat.uniforms.uSunDir.value },
    },
    vertexShader: surfaceMat.vertexShader,
    fragmentShader: /* glsl */`
      varying vec3 vNormal;
      varying vec3 vObjNormal;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uSunDir;
      ${NOISE_GLSL}
      void main() {
        vec3 n = normalize(vNormal);
        vec3 v = normalize(cameraPosition - vWorldPos);
        // cloud band sliding: features cross the disc in ~70s
        float ra = uTime * 0.045;
        mat3 rot = mat3(cos(ra), 0.0, sin(ra), 0.0, 1.0, 0.0, -sin(ra), 0.0, cos(ra));
        vec3 sp = rot * normalize(vObjNormal);
        float bands = sp.y * 3.0;
        float q = fbm(sp * 3.4 + vec3(0.0, bands * 0.35, 0.0) + 7.3);
        float cl = fbm(sp * 5.2 + q * 1.4 + vec3(uTime * 0.004, 0.0, 0.0));
        float alpha = smoothstep(0.48, 0.72, cl) * 0.92;
        float ndl = dot(n, normalize(uSunDir));
        float day = smoothstep(-0.1, 0.3, ndl);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 2.0);
        vec3 col = vec3(0.98, 0.98, 1.0) * (0.06 + 1.15 * day);
        col += vec3(0.4, 0.7, 0.9) * fres * day * 0.4;
        gl_FragColor = vec4(col, alpha * max(day, 0.035));
      }
    `,
  });

  const haloMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uSunDir: { value: surfaceMat.uniforms.uSunDir.value },
    },
    vertexShader: /* glsl */`
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vNormal = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      uniform vec3 uSunDir;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 v = normalize(cameraPosition - vWorldPos);
        // BackSide: normals face away; the glow hugs the limb
        float rim = pow(max(dot(n, v), 0.0), 5.0);
        float day = smoothstep(-0.3, 0.4, dot(-n, normalize(uSunDir)));
        vec3 col = vec3(0.35, 0.7, 0.95) * rim * (0.25 + day * 1.3);
        gl_FragColor = vec4(col, rim);
      }
    `,
  });

  const planet = new THREE.Group();
  const surf = new THREE.Mesh(new THREE.SphereGeometry(radius, 72, 48), surfaceMat);
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.014, 64, 40), cloudMat);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.06, 48, 32), haloMat);
  planet.add(surf, clouds, halo);
  [surfaceMat, cloudMat, haloMat].forEach((m) => { m.fog = false; });
  return { planet, mats: [surfaceMat, cloudMat] };
}

// --------------------------------------------------------------- stars ----
function makeStarShell(count, radius, seed, sizeMul = 1) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const phase = new Float32Array(count);
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const tint = new THREE.Color();
  for (let i = 0; i < count; i++) {
    // uniform on sphere
    const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    pos[i * 3] = r * Math.cos(a) * radius;
    pos[i * 3 + 1] = u * radius;
    pos[i * 3 + 2] = r * Math.sin(a) * radius;
    const t = rnd();
    if (t < 0.72) tint.setHSL(0.6, 0.08 + rnd() * 0.1, 0.82 + rnd() * 0.18);
    else if (t < 0.9) tint.setHSL(0.08 + rnd() * 0.05, 0.35, 0.78);
    else tint.setHSL(0.52 + rnd() * 0.06, 0.5, 0.75);
    const boost = rnd() < 0.04 ? 2.2 : 1.0;
    col[i * 3] = tint.r * boost; col[i * 3 + 1] = tint.g * boost; col[i * 3 + 2] = tint.b * boost;
    size[i] = (0.7 + Math.pow(rnd(), 2.5) * 2.6) * sizeMul;
    phase[i] = rnd() * Math.PI * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 } },
    vertexShader: /* glsl */`
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = aColor;
        vTwinkle = 0.78 + 0.22 * sin(uTime * (0.6 + aPhase * 0.23) + aPhase * 7.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        float a = smoothstep(0.5, 0.12, d);
        gl_FragColor = vec4(vColor * vTwinkle, a);
      }
    `,
  });
  return new THREE.Points(g, mat);
}

// ------------------------------------------------------------ assembly ----
export function buildSpace(scene) {
  const root = new THREE.Group();
  scene.add(root);

  const sunPos = new THREE.Vector3(1500, 260, -420);
  const sunDir = sunPos.clone().normalize();

  // star shells rotating at slightly different speeds -> parallax drift
  const shells = [];
  const shellSpecs = [
    { n: 3400, r: 2050, w: 0.0120, seed: 12345, mul: 1.0 },
    { n: 2100, r: 2350, w: 0.0085, seed: 54321, mul: 0.9 },
    { n: 1200, r: 2650, w: 0.0058, seed: 99991, mul: 0.8 },
  ];
  const driftAxis = new THREE.Vector3(0.13, 1, 0.09).normalize();
  for (const spec of shellSpecs) {
    const g = new THREE.Group();
    const pts = makeStarShell(spec.n, spec.r, spec.seed, spec.mul);
    g.add(pts);
    root.add(g);
    shells.push({ group: g, w: spec.w, mat: pts.material });
  }

  // planet — big presence off the cockpit's port bow
  const { planet, mats: planetMats } = makePlanet(300);
  const planetGroup = new THREE.Group();
  planet.position.set(-620, 130, -1450);
  planetGroup.add(planet);
  root.add(planetGroup);
  // light the planet by its actual direction to the sun (it sits well
  // off-axis, so the origin-based direction gets the terminator wrong)
  const sunDirPlanet = sunPos.clone().sub(planet.position).normalize();
  for (const m of planetMats) m.uniforms.uSunDir.value.copy(sunDirPlanet);

  // a small moon
  const moonMat = new THREE.MeshStandardMaterial({ color: 0x9a948c, roughness: 0.95, fog: false });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(38, 24, 16), moonMat);
  moon.position.set(-160, 240, -1250);
  planetGroup.add(moon);
  // a real directional light for the moon would leak into the interior, so
  // bake its sun side into the material instead
  moonMat.onBeforeCompile = (sh) => {
    sh.uniforms.uSunDir = { value: sunDirPlanet };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSunDir;varying vec3 vWN;')
      .replace('#include <lights_fragment_begin>',
        'float sunFace = clamp(dot(normalize(vWN), uSunDir), 0.0, 1.0);\n#include <lights_fragment_begin>')
      .replace('#include <opaque_fragment>',
        'outgoingLight = diffuseColor.rgb * (0.03 + sunFace * 1.15);\n#include <opaque_fragment>');
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWN;')
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvWN = normalize(mat3(modelMatrix) * normal);');
  };

  // nebula billboards on the slowest shell
  const nebulae = [
    { hue: 0.52, seed: 8, size: 1500, pos: new THREE.Vector3(-2100, 300, 500), op: 0.5 },
    { hue: 0.86, seed: 15, size: 1100, pos: new THREE.Vector3(-1500, -500, 1600), op: 0.38 },
    { hue: 0.58, seed: 23, size: 1250, pos: new THREE.Vector3(800, 650, 2100), op: 0.4 },
    { hue: 0.05, seed: 31, size: 850, pos: new THREE.Vector3(2100, -250, 900), op: 0.28 },
  ];
  for (const n of nebulae) {
    const mat = new THREE.SpriteMaterial({
      map: makeNebulaSprite({ hue: n.hue, seed: n.seed }),
      transparent: true, opacity: n.op, depthWrite: false, fog: false,
      blending: THREE.AdditiveBlending,
    });
    const spr = new THREE.Sprite(mat);
    spr.position.copy(n.pos);
    spr.scale.setScalar(n.size);
    shells[2].group.add(spr);
  }

  // the sun: hot sprite + wide halo (visible from the starboard porthole)
  {
    const core = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeSunSprite(256), transparent: true, depthWrite: false, fog: false,
      blending: THREE.AdditiveBlending, color: new THREE.Color(2.6, 2.3, 1.85), toneMapped: false,
    }));
    core.position.copy(sunPos);
    core.scale.setScalar(200);
    shells[1].group.add(core);
  }

  function update(dt, time) {
    for (const s of shells) {
      s.group.rotateOnAxis(driftAxis, s.w * dt);
      s.mat.uniforms.uTime.value = time;
    }
    planetGroup.rotateOnAxis(driftAxis, 0.0011 * dt);
    for (const m of planetMats) m.uniforms.uTime.value = time;
  }
  function setPixelRatio(pr) {
    for (const s of shells) s.mat.uniforms.uPixelRatio.value = pr;
  }

  return { root, update, setPixelRatio, sunDir, sunPos };
}
