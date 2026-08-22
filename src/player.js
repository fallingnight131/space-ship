// player.js — pointer-lock first person: WASD, mouse look, head bob,
// capsule(circle)-vs-box collision against the ship's collider list.
import * as THREE from 'three';

const EYE = 1.7;
const RADIUS = 0.30;
const SPEED = 3.1;

export class Player {
  constructor(camera, dom, colliders) {
    this.camera = camera;
    this.dom = dom;
    this.colliders = colliders;
    this.enabled = true;    // false during fades
    this.locked = false;
    this.pos = new THREE.Vector3(0, EYE, 6.4);
    this.yaw = Math.PI;     // face down-corridor toward the cockpit
    this.pitch = 0;
    this.vel = new THREE.Vector3();
    this.keys = new Set();
    this.bobT = 0;
    this.bobAmp = 0;
    this.onLockChange = null;

    dom.ownerDocument.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
    });
    dom.ownerDocument.addEventListener('keyup', (e) => this.keys.delete(e.code));
    dom.ownerDocument.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.dom;
      if (this.onLockChange) this.onLockChange(this.locked);
    });
    dom.ownerDocument.addEventListener('mousemove', (e) => {
      if (!this.locked || !this.enabled) return;
      this.yaw -= e.movementX * 0.0021;
      this.pitch -= e.movementY * 0.0021;
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
    });
  }

  lock() { this.dom.requestPointerLock(); }

  setPose(x, y, z, tx, ty, tz) {
    this.pos.set(x, y, z);
    const d = new THREE.Vector3(tx - x, ty - y, tz - z).normalize();
    this.yaw = Math.atan2(-d.x, -d.z);
    this.pitch = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1));
    this.vel.set(0, 0, 0);
    this.bobAmp = 0;
    this.apply(0);
  }

  collide() {
    const p = this.pos;
    for (let iter = 0; iter < 3; iter++) {
      let pushed = false;
      for (const c of this.colliders) {
        if (c.enabled === false) continue;
        const cx = THREE.MathUtils.clamp(p.x, c.minX, c.maxX);
        const cz = THREE.MathUtils.clamp(p.z, c.minZ, c.maxZ);
        const dx = p.x - cx, dz = p.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= RADIUS * RADIUS) continue;
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2);
          p.x = cx + (dx / d) * RADIUS;
          p.z = cz + (dz / d) * RADIUS;
        } else {
          // center inside the box: push out along smallest penetration
          const pl = p.x - c.minX, pr = c.maxX - p.x;
          const pt = p.z - c.minZ, pb = c.maxZ - p.z;
          const m = Math.min(pl, pr, pt, pb);
          if (m === pl) p.x = c.minX - RADIUS;
          else if (m === pr) p.x = c.maxX + RADIUS;
          else if (m === pt) p.z = c.minZ - RADIUS;
          else p.z = c.maxZ + RADIUS;
        }
        pushed = true;
      }
      if (!pushed) break;
    }
  }

  update(dt, time) {
    const k = this.keys;
    let fwd = 0, str = 0;
    if (this.enabled && this.locked) {
      if (k.has('KeyW') || k.has('ArrowUp')) fwd += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) fwd -= 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) str -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) str += 1;
    }
    // forward = (-sin, 0, -cos), right = (cos, 0, -sin)
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const dir = new THREE.Vector3(-sin * fwd + cos * str, 0, -cos * fwd - sin * str);
    if (dir.lengthSq() > 1) dir.normalize();
    const target = dir.multiplyScalar(SPEED);
    const accel = 1 - Math.exp(-dt * 11);
    this.vel.x += (target.x - this.vel.x) * accel;
    this.vel.z += (target.z - this.vel.z) * accel;

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.collide();

    // head bob scaled by actual speed, plus a faint idle breath/engine sway
    const speed = Math.hypot(this.vel.x, this.vel.z);
    const speedRatio = Math.min(1, speed / SPEED);
    this.bobT += dt * (5.5 + 5.5 * speedRatio);
    this.bobAmp += (speedRatio - this.bobAmp) * Math.min(1, dt * 6);
    const bobY = Math.sin(this.bobT * 2) * 0.028 * this.bobAmp;
    const bobX = Math.cos(this.bobT) * 0.012 * this.bobAmp;
    const idleY = Math.sin(time * 1.4) * 0.006 + Math.sin(time * 4.7) * 0.0018;
    this.apply(bobY + idleY, bobX, time);
  }

  apply(bobY = 0, bobX = 0, time = 0) {
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    this.camera.position.set(
      this.pos.x + cos * bobX,
      this.pos.y + bobY,
      this.pos.z - sin * bobX,
    );
    this.camera.rotation.set(this.pitch, this.yaw, Math.sin(this.bobT) * 0.0035 * this.bobAmp + Math.sin(time * 0.9) * 0.0012, 'YXZ');
  }
}
