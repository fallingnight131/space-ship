// post.js — the render stack that sells the look: MSAA render target,
// GTAO, bloom, ACES tone mapping, then stable grain + vignette on top.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const GrainVignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    uGrain: { value: 0.018 },
    uVignette: { value: 0.36 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform float uGrain;
    uniform float uVignette;
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }
    void main() {
      vec4 col = texture2D(tDiffuse, vUv);
      // Screen-space grain stays temporally stable. Animating this hash every
      // frame made otherwise static panels crawl by 4–6 RGB levels, which read
      // as geometry/z-fighting during play. The lower amplitude keeps texture
      // in broad gradients without reintroducing shimmer.
      float g = hash(vUv * vec2(1920.0, 1080.0)) - 0.5;
      float lum = dot(col.rgb, vec3(0.299, 0.587, 0.114));
      col.rgb += g * uGrain * (1.0 - lum * 0.6);
      // vignette
      float r = distance(vUv, vec2(0.5)) * 1.35;
      col.rgb *= 1.0 - smoothstep(0.55, 1.25, r) * uVignette;
      gl_FragColor = col;
    }
  `,
};

export function buildPost(renderer, scene, camera) {
  const size = renderer.getSize(new THREE.Vector2());
  const pr = renderer.getPixelRatio();
  const w = size.x * pr, h = size.y * pr;

  const target = new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  const composer = new EffectComposer(renderer, target);

  composer.addPass(new RenderPass(scene, camera));

  const gtao = new GTAOPass(scene, camera, w, h);
  gtao.updateGtaoMaterial({
    radius: 0.32,
    distanceExponent: 1.5,
    thickness: 1.0,
    scale: 1.2,
    samples: 12,
    distanceFallOff: 1.0,
  });
  gtao.updatePdMaterial({
    lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 3, rings: 2, samples: 8,
  });
  gtao.blendIntensity = 0.9;
  composer.addPass(gtao);

  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.33, 0.5, 1.0);
  composer.addPass(bloom);

  composer.addPass(new OutputPass());

  const grain = new ShaderPass(GrainVignetteShader);
  composer.addPass(grain);

  return {
    composer,
    bloom,
    gtao,
    render(dt) {
      composer.render(dt);
    },
    setQuality(profile, updateKernel = false) {
      gtao.enabled = profile.gtao;
      gtao.blendIntensity = profile.aoIntensity;
      bloom.strength = profile.bloom;
      if (updateKernel && profile.gtao) {
        gtao.updateGtaoMaterial({ samples: profile.gtaoSamples });
      }
    },
    setSize(width, height, pixelRatio) {
      const W = width * pixelRatio, H = height * pixelRatio;
      composer.setSize(W, H);
      gtao.setSize(W, H);
      bloom.setSize(W, H);
    },
  };
}
