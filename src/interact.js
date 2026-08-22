// interact.js — center-screen raycast, shared feedback and data-driven actions.
import * as THREE from 'three';

const REACH = 2.7;

export class Interactions {
  constructor({ camera, interactables, hud, lighting, player }) {
    this.camera = camera;
    this.items = interactables;
    this.hud = hud;
    this.lighting = lighting;
    this.player = player;
    this.ray = new THREE.Raycaster();
    this.ray.far = REACH;
    this.hover = null;
    this.busy = false;
    this.meshIndex = new Map();
    this.instanceIndex = new Map();
    this.baseEmissive = new Map();
    for (const item of this.items) {
      for (const m of item.meshes) {
        if (item.instanceId == null) {
          this.meshIndex.set(m, item);
        } else {
          if (!this.instanceIndex.has(m)) this.instanceIndex.set(m, new Map());
          this.instanceIndex.get(m).set(item.instanceId, item);
        }
      }
      for (const m of item.mats || []) {
        if (!this.baseEmissive.has(m)) this.baseEmissive.set(m, m.emissiveIntensity || 0);
      }
    }
    this.allMeshes = [...new Set(this.items.flatMap((i) => i.meshes))];

    document.addEventListener('keydown', (e) => {
      if (e.code === 'KeyE' && this.hover && !this.busy && this.player.locked) {
        this.run(this.hover);
      }
    });
  }

  update(dt) {
    if (this.busy || !this.player.locked) {
      this.setHover(null);
    } else {
      this.ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
      const hits = this.ray.intersectObjects(this.allMeshes, false);
      if (!hits.length) {
        this.setHover(null);
      } else {
        const hit = hits[0];
        const instances = this.instanceIndex.get(hit.object);
        this.setHover(instances ? instances.get(hit.instanceId) : this.meshIndex.get(hit.object));
      }
    }
    // ease highlight glows
    for (const item of this.items) {
      for (const m of item.mats || []) {
        const base = this.baseEmissive.get(m) || 0;
        const target = base + (item === this.hover ? 0.45 : 0);
        m.emissiveIntensity += (target - m.emissiveIntensity) * Math.min(1, dt * 10);
      }
    }
  }

  setHover(item) {
    if (item === this.hover) return;
    this.hover = item;
    const label = item && (typeof item.label === 'function' ? item.label() : item.label);
    this.hud.setPrompt(label || null);
  }

  async run(item) {
    this.busy = true;
    this.hud.setPrompt(null);
    this.hover = null;
    this.playFeedback();
    try {
      if (item.action) await item.action({ hud: this.hud, lighting: this.lighting, player: this.player });
      else if (item.id === 'bed') await this.sleep();
      else if (item.id === 'galley') await this.eat();
      else if (item.id === 'bath') await this.refresh();
    } finally {
      this.busy = false;
    }
  }

  playFeedback() {
    try {
      this.audio ||= new (window.AudioContext || window.webkitAudioContext)();
      const now = this.audio.currentTime;
      const osc = this.audio.createOscillator();
      const gain = this.audio.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.055);
      gain.gain.setValueAtTime(0.025, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      osc.connect(gain).connect(this.audio.destination);
      osc.start(now); osc.stop(now + 0.075);
    } catch { /* audio feedback is optional */ }
  }

  async sleep() {
    const { hud, lighting, player } = this;
    player.enabled = false;
    await hud.fadeTo(1, 1300);
    lighting.setMode('rest', 0.2);           // wake up in the rest cycle
    hud.addHours(8);
    hud.energy = Math.min(100, hud.energy + 55);
    await new Promise((r) => setTimeout(r, 900));
    hud.toast('+8 HOURS PASS', 4200);
    await hud.fadeTo(0, 1500);
    player.enabled = true;
    await new Promise((r) => setTimeout(r, 3800));
    lighting.setMode('day', 7);              // practicals ramp back up
  }

  async eat() {
    const { hud } = this;
    hud.energy = Math.min(100, hud.energy + 30);
    hud.statusDirty = true;
    hud.toast('YOU EAT. ENERGY RESTORED.');
  }

  async refresh() {
    const { hud, player } = this;
    player.enabled = false;
    await hud.fadeTo(1, 900);
    hud.hygiene = 100;
    hud.statusDirty = true;
    await new Promise((r) => setTimeout(r, 600));
    hud.toast('REFRESHED.');
    await hud.fadeTo(0, 1000);
    player.enabled = true;
  }
}
