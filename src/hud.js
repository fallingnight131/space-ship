// hud.js — DOM overlay: crosshair, interaction prompt, ship-status readout,
// transient toasts and the black fade layer used by sleep/refresh.
export class Hud {
  constructor() {
    this.el = {
      crosshair: document.getElementById('crosshair'),
      prompt: document.getElementById('prompt'),
      promptText: document.getElementById('prompt-text'),
      status: document.getElementById('status'),
      toast: document.getElementById('toast'),
      fade: document.getElementById('fade'),
      boot: document.getElementById('boot'),
      quality: document.getElementById('quality'),
    };
    // ship clock: minutes since 00:00, day 1 at 07:42
    this.minutes = 7 * 60 + 42;
    this.day = 34;
    this.energy = 62;
    this.hygiene = 48;
    this.toastTimer = null;
    this.statusDirty = true;
    this.renderStatus();
  }

  setPrompt(label) {
    if (label) {
      this.el.promptText.textContent = label;
      this.el.prompt.classList.add('on');
      this.el.crosshair.classList.add('hot');
    } else {
      this.el.prompt.classList.remove('on');
      this.el.crosshair.classList.remove('hot');
    }
  }

  toast(msg, ms = 3200) {
    this.el.toast.textContent = msg;
    this.el.toast.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.el.toast.classList.remove('on'), ms);
  }

  fadeTo(opacity, ms) {
    const f = this.el.fade;
    f.style.transition = `opacity ${ms}ms ease`;
    // force a reflow so back-to-back fades restart the transition
    void f.offsetWidth;
    f.style.opacity = String(opacity);
    return new Promise((res) => setTimeout(res, ms));
  }

  hideBoot() { this.el.boot.classList.add('off'); }
  showBoot() { this.el.boot.classList.remove('off'); }

  setQuality(label) { this.el.quality.textContent = `F2 // ${label}`; }

  addHours(h) {
    this.minutes += h * 60;
    while (this.minutes >= 24 * 60) { this.minutes -= 24 * 60; this.day += 1; }
    this.statusDirty = true;
  }

  tick(dt) {
    // ship time: 1 game minute per 1.6 real seconds
    this._acc = (this._acc || 0) + dt;
    if (this._acc > 1.6) {
      this._acc -= 1.6;
      this.minutes = (this.minutes + 1) % (24 * 60);
      this.energy = Math.max(5, this.energy - 0.12);
      this.hygiene = Math.max(5, this.hygiene - 0.08);
      this.statusDirty = true;
    }
    if (this.statusDirty) this.renderStatus();
  }

  renderStatus() {
    const hh = String(Math.floor(this.minutes / 60)).padStart(2, '0');
    const mm = String(Math.floor(this.minutes % 60)).padStart(2, '0');
    const bar = (v) => {
      const n = Math.round(v / 12.5);
      return '▮'.repeat(n) + '▯'.repeat(8 - n);
    };
    const e = this.energy, hy = this.hygiene;
    this.el.status.innerHTML =
      `<span class="dim">SS VAGRANT &nbsp;//&nbsp; DAY ${this.day} &nbsp;//&nbsp;</span> ${hh}:${mm} <span class="dim">SHIP TIME</span><br>` +
      `<span class="dim">DRIVE</span> ${this.drive || 'CRUISE'} &nbsp; <span class="dim">O2</span> 98% &nbsp; ` +
      `<span class="dim">ENERGY</span> <span${e < 30 ? ' class="amber"' : ''}>${bar(e)}</span> &nbsp; ` +
      `<span class="dim">HYG</span> <span${hy < 30 ? ' class="amber"' : ''}>${bar(hy)}</span>`;
    this.statusDirty = false;
  }
}
