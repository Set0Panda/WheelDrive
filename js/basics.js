// The first lesson: the car's own controls, one at a time, in the practice town with no traffic and no marks.
// Each step says what to do and sees for itself when you have done it. `k` names the player's own buttons.
const kmh = (n) => n / 3.6;

export const STEPS = [
  { title: 'Get ready to drive', use: (k) => (k.auto ? ['brake', 'shiftUp'] : ['clutch', 'handbrake']), text: (k) => (k.auto ? `Hold ${k.foot}, then ${/paddle/.test(k.up) ? 'pull' : 'press'} ${k.up} for D.` : `Release the handbrake with ${k.hand} and choose first gear.`), done: (s) => !s.hold && s.gear > 0 },
  { title: 'Move off', use: () => ['left', 'throttle'], text: (k) => `Check your mirrors, indicate left with ${k.left}, then press ${k.gas} gently.`,
    done: (s, m, b) => { if (s.speed < 2 && s.ind < 0) m.told = true; if (s.speed < 3.5) return false; if (!m.told) b.note = 'Next time, indicate before you pull away.'; return true; } },
  { title: 'Hold a steady speed', use: () => ['throttle'], text: (k) => `Keep between ${k.mph ? '15 and 22 mph' : '25 and 35 km/h'} for four seconds.`, done: (s, m) => { m.t = s.speed > kmh(24) && s.speed < kmh(36) ? (m.t || 0) + s.dt : 0; return m.t > 4; } },
  { title: 'Stop smoothly', use: () => ['brake'], text: () => 'Get moving, then brake gently to a complete stop. Ease off the pedal just before you stop.',
    done: (s, m, b) => {
      if (s.speed > 5) m.moved = true; if (!m.moved) return false; m.hard = Math.max(m.hard || 0, s.slowing); if (s.speed > 0.15) return false;
      if (m.hard < 5.5) return true; m.moved = false; m.hard = 0; b.note = 'That was a sharp stop. Try once more, pressing earlier and more gently.'; return false;
    } },
  { title: 'Look around', use: () => ['lookLeft', 'lookRight'], text: (k) => `Look left with ${k.lookLeft}, then right with ${k.lookRight}. Do this at every junction.`, done: (s, m) => { if (s.look < 0) m.l = true; if (s.look > 0) m.r = true; return m.l && m.r; } },
  { title: 'Headlights', use: () => ['lights', 'dUp'], text: (k) => `Switch them on and off again with ${k.lights}.`, done: (s, m) => { m.was ??= s.beams; if (s.beams !== m.was) { m.n = (m.n || 0) + 1; m.was = s.beams; } return m.n >= 2; } },
  { title: 'Hazard lights', use: (k) => (k.hazard === 'H' ? ['hazard'] : ['left', 'right']), text: (k) => `Switch them on and off again with ${k.hazard}. They warn others when you have to stop.`, done: (s, m) => { if (s.hazard) m.on = true; return m.on && !s.hazard; } },
  { title: 'Turn at a junction', use: () => ['left', 'right'], text: (k) => `Drive on. Before a junction, indicate with ${k.left} or ${k.right}, slow down, and turn that way.`,
    done: (s, m, b) => { // straight on is the reference; what counts is the indicator that was on when the turn began
      if (Math.abs(s.r) < 0.03 || m.psi == null) { m.psi = s.psi; m.way = 0; m.sig = s.ind; return false; }
      if (s.ind) m.sig = s.ind; m.way += s.steer * s.dt; const d = Math.abs(Math.atan2(Math.sin(s.psi - m.psi), Math.cos(s.psi - m.psi))); if (d < 1.2) return false;
      if (m.sig && Math.sign(m.way) === m.sig) return true; b.note = m.sig ? 'You indicated the other way. Try again at the next junction.' : 'You turned without indicating. Try again at the next junction.'; m.psi = null; return false;
    } },
  { title: 'Reverse', use: (k) => (k.auto ? ['brake', 'shiftDown'] : ['clutch', 'brake']), text: (k) => (k.auto ? `Stop, keep the brake on and ${k.reverse} for R. Look behind you and roll back slowly for a few metres, then stop.` : 'Stop and choose reverse. Look behind you and roll back slowly for a few metres, then stop.'),
    done: (s, m) => { if (s.gear < 0) m.d = (m.d || 0) + s.speed * s.dt; return m.d > 3 && s.speed < 0.3; } },
  { title: 'Park', use: () => ['brake', 'handbrake'], text: (k) => `Stop, then press ${k.hand} for ${k.auto ? 'P' : 'the handbrake'}.`, done: (s) => s.hold && s.speed < 0.3 },
];

export class Basics {
  constructor() { this.i = 0; this.m = {}; this.note = ''; this.noteT = 0; this.v = 0; this.slowing = 0; }
  get step() { return STEPS[this.i]; }
  get over() { return this.i >= STEPS.length; }
  skip() { if (!this.over) { this.i++; this.m = {}; this.note = ''; this.noteT = 0; } }
  // s: what the car and its switches are doing. Returns true at the moment a step is completed.
  update(dt, s) {
    if (this.over || dt <= 0) return false; const a = (this.v - s.speed) / dt; this.v = s.speed; this.slowing += (a - this.slowing) * Math.min(1, dt * 6);
    if (this.noteT > 0 && (this.noteT -= dt) <= 0) this.note = ''; const was = this.note;
    const ok = this.step.done({ ...s, dt, slowing: this.slowing }, this.m, this); if (this.note && this.note !== was) this.noteT = 6;
    if (ok) { this.i++; this.m = {}; } return !!ok;
  }
}
