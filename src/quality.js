// quality.js — selectable quality profiles plus conservative adaptive DPR.
const PROFILES = {
  performance: {
    label: 'PERFORMANCE', maxDpr: 1.0, minScale: 0.72,
    gtao: false, gtaoSamples: 6, aoIntensity: 0, bloom: 0.2, shadows: false,
  },
  balanced: {
    label: 'BALANCED', maxDpr: 1.35, minScale: 0.78,
    gtao: true, gtaoSamples: 8, aoIntensity: 0.72, bloom: 0.29, shadows: true,
  },
  cinematic: {
    label: 'CINEMATIC', maxDpr: 1.75, minScale: 1,
    gtao: true, gtaoSamples: 12, aoIntensity: 0.9, bloom: 0.33, shadows: true,
  },
};

export class QualityController {
  constructor({ renderer, post, space, hud, shotMode = false }) {
    this.renderer = renderer;
    this.post = post;
    this.space = space;
    this.hud = hud;
    this.shotMode = shotMode;
    this.mode = shotMode ? 'cinematic' : (localStorage.getItem('vagrant-quality') || 'auto');
    if (this.mode !== 'auto' && !PROFILES[this.mode]) this.mode = 'auto';
    this.scale = 1;
    this.acc = 0;
    this.frames = 0;
    this.goodWindows = 0;
    this.apply(true);

    if (!shotMode) {
      document.addEventListener('keydown', (e) => {
        if (e.code !== 'F2' || e.repeat) return;
        e.preventDefault();
        const modes = ['auto', 'performance', 'balanced', 'cinematic'];
        this.setMode(modes[(modes.indexOf(this.mode) + 1) % modes.length]);
      });
    }
  }

  get profileName() { return this.mode === 'auto' ? 'balanced' : this.mode; }
  get config() { return PROFILES[this.profileName]; }

  setMode(mode) {
    if (mode !== 'auto' && !PROFILES[mode]) return;
    this.mode = mode;
    this.scale = 1;
    this.goodWindows = 0;
    localStorage.setItem('vagrant-quality', mode);
    this.apply(true);
    this.hud.toast(`QUALITY // ${this.displayLabel()}`, 1800);
  }

  displayLabel() {
    const prefix = this.mode === 'auto' ? 'AUTO' : this.config.label;
    return `${prefix} · ${Math.round(this.scale * 100)}%`;
  }

  apply(profileChanged = false) {
    const cfg = this.config;
    const dpr = Math.min(window.devicePixelRatio || 1, cfg.maxDpr) * this.scale;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = cfg.shadows;
    this.post.setQuality(cfg, profileChanged);
    this.post.setSize(window.innerWidth, window.innerHeight, dpr);
    this.space.setPixelRatio(dpr);
    this.hud.setQuality(this.displayLabel());
  }

  resize() { this.apply(false); }

  tick(dt) {
    if (this.mode !== 'auto' || this.shotMode) return;
    this.acc += dt;
    this.frames++;
    if (this.acc < 2) return;
    const fps = this.frames / this.acc;
    this.acc = 0;
    this.frames = 0;
    const cfg = this.config;
    let next = this.scale;
    if (fps < 48 && this.scale > cfg.minScale) {
      next = Math.max(cfg.minScale, this.scale - 0.1);
      this.goodWindows = 0;
    } else if (fps > 58 && this.scale < 1) {
      this.goodWindows++;
      if (this.goodWindows >= 3) {
        next = Math.min(1, this.scale + 0.05);
        this.goodWindows = 0;
      }
    } else {
      this.goodWindows = 0;
    }
    if (next !== this.scale) {
      this.scale = next;
      this.apply(false);
    }
  }
}
