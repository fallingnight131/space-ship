// interact.js — center-screen raycast against the three interactables,
// hover highlight + prompt, and the three little rituals (sleep/eat/refresh).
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
    for (const item of this.items) {
      for (const m of item.meshes) this.meshIndex.set(m, item);
    }
    this.allMeshes = this.items.flatMap((i) => i.meshes);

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
      this.setHover(hits.length ? this.meshIndex.get(hits[0].object) : null);
    }
    // ease highlight glows
    for (const item of this.items) {
      const target = item === this.hover ? 0.33 : 0;
      for (const m of item.mats) {
        m.emissiveIntensity += (target - m.emissiveIntensity) * Math.min(1, dt * 10);
      }
    }
  }

  setHover(item) {
    if (item === this.hover) return;
    this.hover = item;
    this.hud.setPrompt(item ? item.label : null);
  }

  async run(item) {
    this.busy = true;
    this.hud.setPrompt(null);
    try {
      if (item.id === 'bed') await this.sleep();
      else if (item.id === 'galley') await this.eat();
      else if (item.id === 'bath') await this.refresh();
    } finally {
      this.busy = false;
    }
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
