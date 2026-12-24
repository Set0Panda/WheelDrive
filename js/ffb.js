// EXPERIMENTAL force feedback for the Logitech G29, over WebHID (Chrome / Edge).
// The Gamepad API has no force feedback for wheels, so this writes Logitech's
// "classic" slot commands straight to the wheel's output report.
// Off by default; the player has to pick the wheel in a browser prompt first.
import { clamp } from './input.js';

const VID = 0x046d, PID = 0xc24f, SIZE = 16; // this G29 declares a 16-byte output report
const MAX = 0.6; // never ask for more than 60% of the motor

export class ForceFeedback {
  constructor(cfg = {}) {
    this.cfg = cfg; this.dev = null; this.busy = false; this.last = 0; this.status = 'Not connected';
    this.supported = !!navigator.hid;
    if (!this.supported) { this.status = 'This browser has no WebHID. Use Chrome or Edge.'; return; }
    navigator.hid.addEventListener('disconnect', (e) => { if (e.device === this.dev) { this.dev = null; this.status = 'Wheel unplugged'; } });
    navigator.hid.addEventListener('connect', () => this.restore());
    addEventListener('pagehide', () => this.stop());
  }
  wanted(d) { return d.vendorId === VID && d.productId === PID && d.collections.some((c) => c.usagePage === 1 && c.usage === 4); }
  async restore() { // wheels allowed earlier need no second prompt
    if (!this.supported || this.dev) return;
    try { const d = (await navigator.hid.getDevices()).find((x) => this.wanted(x)); if (d) await this.open(d); } catch { this.status = 'Not allowed on this page'; }
  }
  async connect() {
    if (!this.supported) return;
    try {
      const picked = await navigator.hid.requestDevice({ filters: [{ vendorId: VID, productId: PID, usagePage: 1, usage: 4 }] });
      const d = picked.find((x) => this.wanted(x));
      if (d) await this.open(d); else if (!this.dev) this.status = 'No wheel was chosen';
    } catch (e) { this.status = `Could not connect: ${e.message}`; }
  }
  async open(d) {
    try {
      if (!d.opened) await d.open();
      this.dev = d; this.status = 'Connected';
      if (!this.cfg.spring) await this.send([0xf5]); // the wheel's own centring spring would fight the game's forces
    } catch (e) { this.dev = null; this.status = `Could not open the wheel: ${e.message}`; }
  }
  async send(bytes) {
    if (!this.dev) return;
    const b = new Uint8Array(SIZE); b.set(bytes); this.busy = true;
    try { await this.dev.sendReport(0, b); } catch (e) { this.dev = null; this.status = `The wheel refused the command: ${e.message}`; } finally { this.busy = false; }
  }
  async spring(on) { this.cfg.spring = on; await this.send([on ? 0x14 : 0xf5]); }
  stop() { if (this.dev && this.active) { this.active = false; this.send([0x13]); } }
  // f: -1..1, positive pushes the wheel to the right
  update(f, cfg, now) {
    if (!this.dev) return;
    if (!cfg.on) { this.stop(); return; }
    if (this.busy || now - this.last < 14) return;
    this.last = now; this.active = true;
    const v = clamp(f * cfg.strength * (cfg.flip ? -1 : 1), -MAX, MAX);
    this.send([0x11, 0x08, Math.round(0x80 - v * 0x7f), 0x80]);
  }
}
