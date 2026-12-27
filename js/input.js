// Reads the wheel (Gamepad API) and the keyboard, and turns both into one
// control state. Nothing here touches the DOM apart from key listeners.

const STORE = 'wheeldrive.settings.v1';
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export const BUTTONS = [
  ['shiftUp', 'Shift up'], ['shiftDown', 'Shift down'], ['handbrake', 'Handbrake'],
  ['indLeft', 'Left indicator'], ['indRight', 'Right indicator'], ['lookLeft', 'Look left'], ['lookRight', 'Look right'],
  ['lights', 'Headlights'], ['wipers', 'Wipers'],
  ['camera', 'Change camera'], ['reset', 'Back to the road'], ['pause', 'Start / pause'],
  ['repeat', 'Repeat the instruction'], ['cruise', 'Cruise control'], ['volUp', 'Volume up'], ['volDown', 'Volume down'],
  ['g1', 'Gear 1'], ['g2', 'Gear 2'], ['g3', 'Gear 3'], ['g4', 'Gear 4'],
  ['g5', 'Gear 5'], ['g6', 'Gear 6'], ['gR', 'Reverse gear'],
];
export const AXES = [['steer', 'Steering'], ['throttle', 'Throttle'], ['brake', 'Brake'], ['clutch', 'Clutch']];

// City steering: degrees of wheel, end to end, for full lock when crawling and at speed.
// Light needs little turning to park, and firms up so the car stays calm on fast roads.
export const CITY = { light: [330, 620], medium: [540, 760], real: [900, 900] };

const TUNING = { range: 900, lock: 540, linearity: 1, steerDz: 0, pedalDz: 0.03, brakeFull: 1 };
export const GRACE = 0.5; // seconds a wheel may vanish before it counts as unplugged

// Logitech G29 (VID 046D, PID C24F). Axis numbers follow from its HID report
// (X, Y, Z, Rz); which pedal is which can be redone on the setup screen.
const G29 = {
  axes: {
    steer: { kind: 'axis', i: 0, center: 0, invert: false },
    throttle: { kind: 'axis', i: 2, rest: 1, full: -1 },
    brake: { kind: 'axis', i: 5, rest: 1, full: -1 },
    clutch: { kind: 'axis', i: 1, rest: 1, full: -1 },
  },
  buttons: { shiftUp: 4, shiftDown: 5, handbrake: 0, camera: 3, reset: 2, pause: 9, indLeft: 7, indRight: 6, lookLeft: 11, lookRight: 10, lights: 1, wipers: null, cruise: 8, repeat: 23, volUp: 19, volDown: 20,
    g1: 12, g2: 13, g3: 14, g4: 15, g5: 16, g6: 17, gR: 18 },
};
const PAD = {
  axes: {
    steer: { kind: 'axis', i: 0, center: 0, invert: false },
    throttle: { kind: 'button', i: 7 },
    brake: { kind: 'button', i: 6 },
  },
  buttons: { shiftUp: 5, shiftDown: 4, handbrake: 0, camera: 3, reset: 1, pause: 9, indLeft: 14, indRight: 15, lookLeft: 10, lookRight: 11, lights: 2, wipers: 8 },
};

// An ordinary gamepad: left stick and triggers to drive, right stick to look. The bumpers are its paddles.
const GAMEPAD = { axes: PAD.axes, buttons: { shiftUp: 5, shiftDown: 4, handbrake: 0, camera: 3, reset: 1, pause: 9, indLeft: 14, indRight: 15, lookLeft: null, lookRight: null, lights: 12, wipers: 13, repeat: 2, cruise: 8, volUp: null, volDown: null } };

// In PlayStation 4 mode (c260) the same wheel sends different signals. G HUB switches it to the normal mode when it is plugged in.
export const isPs4 = (id) => /046d/i.test(id) && /c260/i.test(id);
export const isG29 = (id) => !isPs4(id) && (/046d/i.test(id) && /c24f/i.test(id) || /\bG29\b/i.test(id));
const sameWheel = (a, b) => a === b || isG29(a) && isG29(b); // the browser may name it differently after a replug
const G29_NAMES = { 0: 'Cross', 1: 'Square', 2: 'Circle', 3: 'Triangle', 4: 'Right paddle', 5: 'Left paddle', 6: 'R2', 7: 'L2', 8: 'Share', 9: 'Options', 10: 'R3', 11: 'L3', 19: '+', 20: '-', 21: 'Dial right', 22: 'Dial left', 23: 'Dial centre' };
// Pedals, shifters and handbrakes with their own USB plug are joined on to the wheel: their controls count from 100, 200 and so on.
const SLOT = 100, OFF = { pressed: false, value: 0 };
const shortId = (id) => (id || '').replace(/\s*\((?:STANDARD GAMEPAD )?Vendor.*$/i, '').slice(0, 28) || 'second device';
export const where = (pad, i) => (i < SLOT ? '' : ` on ${shortId(pad.slots?.[Math.floor(i / SLOT) - 1] ?? undefined)}`);
export const buttonName = (pad, i) => (i == null ? 'not set' : (isG29(pad.id) && G29_NAMES[i]) || (isGamepad(pad) && (isSony(pad.id) ? SONY : XBOX)[i]) || `button ${i % SLOT}${where(pad, i)}`);
const DPAD = { 12: 'D-pad up', 13: 'D-pad down', 14: 'D-pad left', 15: 'D-pad right' };
const XBOX = { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 8: 'View', 9: 'Menu', 10: 'left stick press', 11: 'right stick press', ...DPAD }, SONY = { 0: 'Cross', 1: 'Circle', 2: 'Square', 3: 'Triangle', 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2', 8: 'Share', 9: 'Options', 10: 'L3', 11: 'R3', ...DPAD };
export const isGamepad = (pad) => pad?.mapping === 'standard' && !looksLikeWheel(pad.id);
const isSony = (id) => /054c|dualsense|dualshock|playstation|^wireless controller/i.test(id);
export const deviceName = (pad) => (isG29(pad.id) ? 'Logitech G29' : !isGamepad(pad) ? pad.id : isSony(pad.id) ? 'PlayStation gamepad' : /xbox|xinput|045e/i.test(pad.id) ? 'Xbox gamepad' : shortId(pad.id));
const PART = /pedal|shifter|hand ?brake/i; // sold on their own: never the wheel itself
export const looksLikeWheel = (id) => isG29(id) || !PART.test(id) && /wheel|racing|driving force|thrustmaster|fanatec|clubsport|podium|moza|simagic|simucube|asetek|cammus|pxn|\bG(25|27|920|923)\b|\bT(80|128|150|248|300|500|818)|\bTMX\b|vendor: (044f|0eb7|346e)/i.test(id);

export function defaultProfile(pad) {
  const base = isG29(pad.id) && pad.axes.length > 5 ? G29 : isGamepad(pad) ? GAMEPAD : pad.mapping === 'standard' ? PAD : { axes: {}, buttons: {} };
  const p = structuredClone(base);
  p.tuning = { ...TUNING };
  if (base === GAMEPAD) Object.assign(p.tuning, { range: 90, lock: 90, linearity: 1.6, steerDz: 0.1 });
  return p;
}

// Settings from an older version, or damaged ones, must never stop the game.
function repair(p, pad) {
  const obj = (o) => o && typeof o === 'object'; if (!obj(p) || !obj(p.axes) || !obj(p.buttons)) return defaultProfile(pad);
  if (!obj(p.tuning)) p.tuning = {}; for (const k in TUNING) if (!Number.isFinite(p.tuning[k])) p.tuning[k] = TUNING[k];
  for (const k in p.axes) { const b = p.axes[k]; if (!obj(b) || !Number.isInteger(b.i) || (b.kind === 'axis' && !(k === 'steer' ? Number.isFinite(b.center) : Number.isFinite(b.rest) && Number.isFinite(b.full)))) delete p.axes[k]; }
  for (const k in p.buttons) if (!Number.isInteger(p.buttons[k])) p.buttons[k] = null;
  if (p.extra && !Array.isArray(p.extra)) delete p.extra;
  return p;
}

export function steerNorm(b, v) {
  // Each side is scaled on its own, so an off-centre rest position still reaches full lock.
  const n = v >= b.center ? (v - b.center) / Math.max(0.05, 1 - b.center) : (v - b.center) / Math.max(0.05, 1 + b.center);
  return clamp(b.invert ? -n : n, -1, 1);
}

export function pedalValue(b, v, dz) {
  const span = b.full - b.rest;
  if (Math.abs(span) < 0.01) return 0;
  const n = clamp((v - b.rest) / span, 0, 1);
  return clamp((n - dz) / (1 - 2 * dz), 0, 1); // dead zone at both ends: 0 and 100% are always reachable
}

export function steerCurve(norm, t) {
  const deg = norm * t.range / 2;
  let s = clamp(deg / (t.lock / 2), -1, 1);
  const m = Math.abs(s);
  s = m <= t.steerDz ? 0 : Math.sign(s) * (m - t.steerDz) / (1 - t.steerDz);
  return Math.sign(s) * Math.pow(Math.abs(s), t.linearity);
}

// Works out which control the player is moving during assignment.
export class Detector {
  // `ignore` is the steering axis: while a pedal is being assigned the player is
  // usually still turning the wheel back to straight.
  constructor(pad, what, ignore = -1) {
    this.what = what; // 'steer' | 'pedal' | 'button'
    this.ignore = ignore;
    this.base = [...pad.axes];
    this.prev = [...pad.axes];
    this.btn = pad.buttons.map((b) => b.pressed);
    this.cand = -1;
    this.stable = 0;
    this.phase = 'wait';
  }
  // Returns a finished binding, or null while still listening.
  update(pad, dt) {
    if (this.what !== 'steer') {
      for (let i = 0; i < pad.buttons.length; i++) {
        const b = pad.buttons[i];
        if (this.what === 'button') {
          if (b.pressed && !this.btn[i]) return i;
          this.btn[i] = b.pressed;
        } else if (pad.mapping === 'standard' && b.value > 0.6) return { kind: 'button', i };
      }
      if (this.what === 'button') return null;
    }
    const ax = pad.axes;
    for (let i = 0; i < ax.length; i++) {
      if (this.base[i] === undefined) this.base[i] = this.prev[i] = ax[i]; // plugged in just now
      // The browser says exactly 0 until a device sends its first report. That
      // first jump is not the player moving anything, so take it as the new rest.
      if (this.base[i] === 0 && this.prev[i] === 0 && Math.abs(ax[i]) > 0.9) {
        this.base[i] = ax[i];
        this.prev[i] = ax[i];
      }
    }
    let result = null;
    if (this.phase === 'wait') {
      let best = this.what === 'steer' ? 0.1 : 0.3, at = -1; // a quarter turn is only 0.125 on a wheel that turns 1440 degrees; stiff brakes may use only part of their range
      for (let i = 0; i < ax.length; i++) {
        if (i === this.ignore || Math.abs(ax[i]) > 1.01) continue; // an idle D-pad reports values outside -1..1
        const d = Math.abs(ax[i] - this.base[i]);
        if (d > best) { best = d; at = i; }
      }
      if (at >= 0) {
        if (this.what === 'steer') {
          // The prompt asks for a turn to the left, so moving up means inverted.
          result = { kind: 'axis', i: at, center: clamp(this.base[at], -0.9, 0.9), invert: ax[at] > this.base[at] };
        } else {
          this.cand = at; this.full = ax[at]; this.phase = 'release';
        }
      }
    } else {
      const v = ax[this.cand], b0 = this.base[this.cand];
      if (Math.abs(v - b0) > Math.abs(this.full - b0)) this.full = v;
      this.stable = Math.abs(v - this.prev[this.cand]) < 0.01 ? this.stable + dt : 0;
      if (this.stable > 0.25 && Math.abs(v - b0) < 0.25 * Math.abs(this.full - b0)) {
        result = { kind: 'axis', i: this.cand, rest: v, full: this.full };
      }
    }
    this.prev = [...ax];
    return result;
  }
}

export class Input {
  constructor() {
    this.settings = { deviceId: null, profiles: {}, gearbox: 'auto', citySteer: 'light', cams: {}, aids: true, volume: 0.6, units: 'kmh', ffb: { on: false, strength: 0.3, flip: false, spring: false } };
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) || '{}');
      for (const k in this.settings) if (k !== 'deviceId' && k in saved && (saved[k] === null || typeof saved[k] !== typeof this.settings[k])) delete saved[k];
      Object.assign(this.settings, saved, { ffb: { ...this.settings.ffb, ...saved.ffb } });
    } catch { /* damaged or blocked storage: keep defaults */ }
    this.keys = new Set();
    this.pressed = new Set();      // actions that went down since the last poll
    this.held = {};
    this.kbSteer = 0; this.kbThrottle = 0; this.kbBrake = 0;
    this.pad = null;
    this.lost = false;
    this.gone = 0; this.drops = []; this.dropped = false; // seconds without the wheel, times it dropped out, and whether that happened just now
    this.guard = true; this.g = {}; this.jumps = { throttle: 0, brake: 0, clutch: 0 }; // filter for impossible pedal jumps
    this.spare = false; this.clutchFree = false; // the clutch pedal standing in for a stuck throttle
    this.usedWheel = false;
    this.seen = [];
    this.state = { steer: 0, throttle: 0, brake: 0, clutch: 0, handbrake: 0, hGear: 0, wheelDeg: 0, keyboard: true, kbBrake: false };
    const KEYMAP = { KeyE: 'shiftUp', KeyQ: 'shiftDown', KeyC: 'camera', KeyV: 'cameraBack', KeyT: 'reset', Backspace: 'reset', Escape: 'pause', KeyP: 'pause', KeyR: 'restart', KeyM: 'mute', KeyZ: 'indLeft', KeyX: 'indRight', KeyH: 'hazard', KeyN: 'repeat', KeyB: 'cruise', Equal: 'volUp', NumpadAdd: 'volUp', Minus: 'volDown', NumpadSubtract: 'volDown', KeyL: 'lights', KeyK: 'wipers', Space: 'handbrake' };
    const DRIVE = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT)$/.test(e.target.tagName)) return;
      if (this.capture && (DRIVE.includes(e.code) || e.code === 'Backspace')) e.preventDefault();
      this.keys.add(e.code);
      if (!e.repeat && KEYMAP[e.code]) this.pressed.add(KEYMAP[e.code]);
      if (!e.repeat && /^Digit[1-8]$/.test(e.code)) this.pressed.add('cam' + e.code[5]);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  save() { try { localStorage.setItem(STORE, JSON.stringify(this.settings)); } catch { /* private mode */ } }

  pads() {
    if (!navigator.getGamepads) return [];
    try { return [...navigator.getGamepads()].filter((p) => p && p.connected); } catch { this.blocked = true; return []; } // a site that shows the game in a frame can forbid it
  }

  get profile() {
    if (!this.pad) return null;
    let saved = this.settings.profiles[this.pad.id];
    if (saved && this.checked !== saved) { saved = this.checked = this.settings.profiles[this.pad.id] = repair(saved, this.pad); }
    if (!saved) {
      const twin = isG29(this.pad.id) && Object.keys(this.settings.profiles).find(isG29); // same wheel under another name: keep the player's setup
      return (this.settings.profiles[this.pad.id] = twin ? structuredClone(this.settings.profiles[twin]) : defaultProfile(this.pad));
    }
    // one check per profile object is enough: everything after this point is written by the game itself
    if (!('indLeft' in saved.buttons)) { // saved before indicators existed
      const d = defaultProfile(this.pad).buttons;
      for (const n of ['indLeft', 'indRight', 'lookLeft', 'lookRight']) saved.buttons[n] = d[n] ?? null;
    }
    if (!('lights' in saved.buttons)) { // saved before headlights existed: take their button only if it is free
      const d = defaultProfile(this.pad).buttons, used = Object.values(saved.buttons);
      for (const n of ['lights', 'wipers']) saved.buttons[n] = d[n] != null && !used.includes(d[n]) ? d[n] : null;
    }
    if (!('repeat' in saved.buttons)) { // likewise for repeat and volume
      const d = defaultProfile(this.pad).buttons, used = Object.values(saved.buttons);
      for (const n of ['repeat', 'volUp', 'volDown']) saved.buttons[n] = d[n] != null && !used.includes(d[n]) ? d[n] : null;
    }
    if (!('cruise' in saved.buttons)) { // likewise; on the G29 the wipers are on the D-pad as well, so Share is free for it
      const b = saved.buttons, g29 = isG29(this.pad.id); if (g29 && b.wipers === 8) b.wipers = null; b.cruise = g29 && !Object.values(b).includes(8) ? 8 : null;
    }
    return saved;
  }
  get ready() { const a = this.profile?.axes; return !!(a?.steer && a.throttle && a.brake) && !this.missing; }

  cityLock(speed, range) { const [a, b] = CITY[this.settings.citySteer] || CITY.light; const w = a + (b - a) * clamp((speed - 4) / 15, 0, 1); return Math.min(range, w) * clamp((speed / 19) ** 2.2, 1, 3.4); } // the faster, the less a turn of the wheel does: at 120 km/h a real car needs about 5 degrees to change lane gently

  chooseDevice(id) { this.settings.deviceId = id; this.pad = null; this.lost = false; this.usedWheel = this.whole = false; this.stick = 0; this.held = {}; /* the press that chose it does nothing else */ this.missing = null; this.slots = null; this.hat = false; this.seen = []; this.g = {}; this.spare = this.badGas = false; this.save(); }

  // The wheel plus every other device, as if they were one controller.
  join(pad, pads) {
    if (this.slotsFor !== pad.id || !this.slots) { const e = this.settings.profiles[pad.id]?.extra; this.slots = Array.isArray(e) ? [...e] : []; this.slotsFor = pad.id; }
    const more = pads.filter((p, i) => p !== pad && p.id !== pad.id && !isPs4(p.id) && pads.findIndex((q) => q.id === p.id) === i);
    for (const p of more) if (!this.slots.includes(p.id)) { const free = this.slots.findIndex((x) => typeof x !== 'string'); if (free < 0) this.slots.push(p.id); else this.slots[free] = p.id; }
    const b = this.settings.profiles[pad.id]?.axes, need = [b?.steer, b?.throttle, b?.brake, this.settings.gearbox === 'h' && b?.clutch].filter((x) => x && x.i >= SLOT).map((x) => this.slots[Math.floor(x.i / SLOT) - 1]);
    const gone = need.find((id) => !more.some((p) => p.id === id)); this.missing = need.length && gone !== undefined ? shortId(gone) : null;
    if (!more.length) { this.seen.length = Math.min(this.seen.length, SLOT); return pad; }
    const axes = [...pad.axes], buttons = [...pad.buttons];
    this.slots.forEach((id, k) => {
      const p = more.find((x) => x.id === id), at = (k + 1) * SLOT;
      if (!p) { for (let i = at; i < at + SLOT; i++) if (this.seen[i]) this.seen[i] = false; return; }
      while (axes.length < at) axes.push(0); while (buttons.length < at) buttons.push(OFF);
      axes.push(...p.axes.slice(0, SLOT)); buttons.push(...p.buttons);
    });
    return { id: pad.id, index: pad.index, mapping: pad.mapping, connected: true, axes, buttons, slots: this.slots };
  }
  // In the menus, pressing a button on the gamepad or on the wheel makes that the one in use.
  swapDevice(pads) {
    const was = this.others || {}, seen = this.others = {}; if (this.capture || this.noSwap) return;
    for (const p of pads) {
      if (p.id === this.settings.deviceId || isPs4(p.id) || !(isGamepad(p) || looksLikeWheel(p.id))) continue;
      const down = p.buttons.map((b) => b.pressed), old = was[p.id]; seen[p.id] = down;
      if (old && down.some((d, i) => d && old[i] === false) && (!this.pad || isGamepad(this.pad) !== isGamepad(p)) && !(this.settings.profiles[this.settings.deviceId]?.extra || []).includes(p.id)) { this.chooseDevice(p.id); return; }
    }
  }
  rumble(strong, weak, ms) { // only gamepads have this
    if (!isGamepad(this.pad)) return; try { this.pads().find((p) => p.id === this.pad.id)?.vibrationActuator?.playEffect?.('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) })?.catch?.(() => {}); } catch { /* not on this one */ }
  }
  // Remember which device a control was assigned on.
  keep(i) { if (i < SLOT) return; const k = Math.floor(i / SLOT) - 1, e = this.profile.extra ??= []; while (e.length <= k) e.push(null); e[k] = this.slots[k]; }

  findPad() {
    const pads = this.pads(); this.swapDevice(pads); const want = this.settings.deviceId;
    let pad = want && (pads.find((p) => p.id === want) || pads.find((p) => sameWheel(p.id, want)));
    this.ps4 = !pad && pads.some((p) => isPs4(p.id));
    // Never jump to another controller because the one in use dropped out.
    if (!pad && !this.lost && !this.pad) { const ok = pads.filter((p) => !isPs4(p.id)); pad = ok.find((p) => looksLikeWheel(p.id)) || ok.find((p) => p.mapping === 'standard') || ok.find((p) => !PART.test(p.id)) || ok[0]; }
    if (pad) {
      if (!this.pad) { this.hat = false; this.seen = []; this.g = {}; if (this.lost) this.gasFree = this.clutchFree = false; }
      if (this.settings.deviceId !== pad.id) { this.settings.deviceId = pad.id; this.save(); }
      this.lost = false;
    } else if (this.pad) this.lost = true;
    const short = this.missing; if (pad) pad = this.join(pad, pads); else this.missing = null;
    if (pad && !pad.axes.every(Number.isFinite)) pad = { id: pad.id, index: pad.index, mapping: pad.mapping, connected: true, axes: pad.axes.map((v, i) => (Number.isFinite(v) ? v : this.good?.[i] ?? 0)), buttons: pad.buttons, slots: pad.slots }; // a glitched reading: keep the last good one
    if (pad) this.good = [...pad.axes]; this.pad = pad || null;
    if (this.ready) this.whole = true; if (short && !this.missing && pad) { this.g = {}; this.gasFree = this.clutchFree = false; }
  }

  axis(i) {
    const v = this.pad.axes[i] ?? 0;
    if (v !== 0) this.seen[i] = true;
    return v;
  }

  pedal(name) {
    const p = this.profile, b = p.axes[name];
    if (!b) return 0;
    if (b.kind === 'button') return this.pad.buttons[b.i]?.value ?? 0;
    const v = this.axis(b.i);
    // No report yet: 0 would read as a half-pressed pedal. Combined axes really do rest at 0.
    if (!this.seen[b.i] && Math.abs(b.rest) > 0.5) return 0;
    return pedalValue(b, v, p.tuning.pedalDz);
  }

  // A foot cannot move a pedal from one end to the other within a single frame, but a loose plug or a
  // worn sensor can. Wait a moment before believing such a jump.
  steady(name, v, dt) {
    const b = this.profile.axes[name];
    if (!this.guard || !b || b.kind === 'button' || !this.seen[b.i]) { delete this.g[name]; return v; }
    const g = this.g[name] ??= { v, t: 0 };
    if (dt < 0.03 && Math.abs(v - g.v) > 0.7 && g.t < 0.1) { if (!g.t) this.jumps[name]++; g.t += dt; return g.v; }
    // Jumped to full and stayed there: stuck again, if this pedal is known to misbehave. Otherwise it may be a quick foot and a slow frame.
    if (g.t >= 0.1 && name === 'throttle' && v > 0.95 && (this.badGas || this.jumps.throttle > 3)) this.gasFree = false;
    g.t = 0; g.v = v; return v;
  }

  poll(dt, speed = 0) {
    this.findPad();
    const s = this.state, k = this.keys, was = this.gone;
    const off = this.lost || this.missing && this.whole; // the wheel, or pedals on their own plug
    this.gone = off ? this.gone + dt : 0;
    this.dropped = was <= GRACE && this.gone > GRACE;
    if (this.dropped) this.drops.push(new Date());
    s.gap = !!off && this.gone <= GRACE && this.usedWheel; // a hiccup: hold the wheel and brake where they were, throttle off
    let ws = s.gap ? this.lastSteer : 0, wt = 0, wb = s.gap ? this.lastBrake : 0, wc = 0, hand = 0;
    if (!s.gap) s.hGear = 0;
    const now = {}, gp = isGamepad(this.pad), v2 = speed * speed + 1;
    // A stick or a key goes from side to side at once, so at speed full lock means about what the tyres can use.
    const lim = clamp(30 / v2 + 0.012, 0, 1);
    if (this.pad) {
      const p = this.profile;
      if (p.axes.steer) {
        const n = steerNorm(p.axes.steer, this.axis(p.axes.steer.i));
        s.wheelDeg = n * p.tuning.range / 2;
        if (gp) { const to = steerCurve(n, p.tuning) * lim; this.stick = (this.stick || 0) + (to - (this.stick || 0)) * Math.min(1, dt * 9); ws = Math.abs(this.stick) < 0.0005 ? 0 : this.stick; if (this.capture) s.wheelDeg = ws * 200; }
        else ws = steerCurve(n, { ...p.tuning, lock: this.cityLock(speed, p.tuning.range) });
      }
      wt = this.steady('throttle', this.pedal('throttle'), dt); wc = this.steady('clutch', this.pedal('clutch'), dt);
      wb = Math.min(1, this.steady('brake', this.pedal('brake'), dt) / p.tuning.brakeFull);
      if (!s.gap) { this.lastSteer = ws; this.lastBrake = wb; } else { wb = this.lastBrake; wt = 0; if (p.axes.steer?.i >= SLOT) ws = this.lastSteer; }
      for (const [name] of BUTTONS) now[name] = !!this.pad.buttons[p.buttons[name]]?.pressed;
      // The D-pad moves through menus. On most wheels it is axis 9: -1 is up, then clockwise in steps of 2/7. Let go, it reads outside -1..1.
      if (Math.abs(this.pad.axes[9]) > 1.01 && this.pad.mapping !== 'standard') this.hat = true;
      const hat = isG29(this.pad.id) || this.hat ? this.pad.axes[9] : null, b = this.pad.mapping === 'standard' ? this.pad.buttons : null;
      [['navUp', -1, 12], ['navRight', -3 / 7, 15], ['navDown', 1 / 7, 13], ['navLeft', 5 / 7, 14]].forEach(([n, v, i]) => { now[n] = b ? !!b[i]?.pressed : hat != null && Math.abs(hat - v) < 0.06; });
      // While driving, the D-pad is under the left thumb: look left and right, headlights, wipers. On a gamepad it is the indicators.
      if (this.capture && hat != null && !b) for (const [to, from] of [['lookLeft', 'navLeft'], ['lookRight', 'navRight'], ['lights', 'navUp'], ['wipers', 'navDown']]) now[to] ||= now[from];
      if (!this.capture) { // menus: the left stick too, and holding a direction repeats it
        const [x = 0, y = 0] = gp ? this.pad.axes : [], far = Math.max(Math.abs(x), Math.abs(y)) > 0.6, flat = Math.abs(x) > Math.abs(y); if (far) now[flat ? (x > 0 ? 'navRight' : 'navLeft') : y > 0 ? 'navDown' : 'navUp'] = true;
        const dir = ['navUp', 'navDown', 'navLeft', 'navRight'].find((d) => now[d]); this.holdT = dir && this.held[dir] ? (this.holdT || 0) + dt : 0; if (this.holdT > 0.45) { this.holdT -= 0.12; this.pressed.add(dir); }
      }
      // The G29's red dial: one short press per click, 21 to the right and 22 to the left, 23 in the centre. A click can bounce into the other direction.
      if (isG29(this.pad.id)) for (const [n, i] of [['dialRight', 21], ['dialLeft', 22], ['dialPress', 23]]) now[n] = !!this.pad.buttons[i]?.pressed && (i === 23 || !Object.values(p.buttons).includes(i));
      if (now.dialRight && now.dialLeft) { now.dialRight = !!this.held.dialRight; now.dialLeft = !!this.held.dialLeft; }
      for (let g = 1; g <= 6; g++) if (now['g' + g]) s.hGear = g;
      if (now.gR) s.hGear = -1;
      hand = now.handbrake ? 1 : 0;
      if (wt > 0.1 || wb > 0.1 || Math.abs(ws) > 0.1) this.usedWheel = true;
    }
    for (const n in now) if (now[n] && this.held[n] === false) this.pressed.add(n);
    this.held = now; // a button already down when the device appears must not fire

    const L = k.has('ArrowLeft') || k.has('KeyA'), R = k.has('ArrowRight') || k.has('KeyD');
    const up = k.has('ArrowUp') || k.has('KeyW'), dn = k.has('ArrowDown') || k.has('KeyS');
    const target = (R - L) * lim;
    const rate = (target === 0 || Math.sign(target) !== Math.sign(this.kbSteer) ? 4.5 : 2.2) * dt * Math.max(0.12, Math.sqrt(lim));
    this.kbSteer += clamp(target - this.kbSteer, -rate, rate); if (!Number.isFinite(this.kbSteer)) this.kbSteer = 0;
    // A key is a pedal pressed gently that goes further down the longer you hold it. With Shift it goes straight to the floor.
    const hard = k.has('ShiftLeft') || k.has('ShiftRight');
    this.kbThrottle += clamp(+up - this.kbThrottle, -6 * dt, (hard ? 5 : this.kbThrottle < 0.4 ? 1.6 : 0.3) * dt);
    this.kbBrake += clamp(+dn - this.kbBrake, -8 * dt, (hard ? 8 : this.kbBrake < 0.3 ? 2.4 : 0.35) * dt);

    // A pedal that reads "pressed" before the drive starts must not launch the car.
    if (wt < 0.15) this.gasFree = true;
    s.gasStuck = !this.gasFree && wt > 0.15;
    this.stuckT = s.gasStuck && wt > 0.95 ? (this.stuckT || 0) + dt : 0; if (this.stuckT > 2) this.badGas = true;
    if (s.gasStuck) wt = 0;
    // An automatic has no use for the clutch pedal, so it can stand in for a throttle that is stuck.
    if (wc < 0.1 && this.pad) this.clutchFree = true;
    const canSpare = this.settings.gearbox === 'auto' && this.pad && this.profile.axes.clutch;
    s.spareNow = !!(canSpare && s.gasStuck && !this.spare && this.clutchFree && wc > 0.15);
    if (s.spareNow) this.spare = true;
    if (this.spare && canSpare) { if (this.clutchFree) wt = Math.max(wt, wc); wc = 0; }

    s.keyboard = L || R || Math.abs(this.kbSteer) > 0.001 || !this.pad && !s.gap;
    s.steer = s.keyboard ? this.kbSteer : ws;
    if (s.keyboard) s.wheelDeg = this.kbSteer * 200;
    s.throttle = Math.max(wt, this.kbThrottle);
    s.brake = Math.max(wb, this.kbBrake);
    s.kbBrake = dn; s.kbThrottle = up;
    s.clutch = wc;
    const rx = gp ? this.pad.axes[2] || 0 : 0; // the right stick
    s.look = (now.lookRight || rx > 0.5 || k.has('KeyG') ? 1 : 0) - (now.lookLeft || rx < -0.5 || k.has('KeyF') ? 1 : 0);
    s.handbrake = Math.max(hand, k.has('Space') ? 1 : 0);
    return s;
  }

  take(name) { return this.pressed.delete(name); }
}
