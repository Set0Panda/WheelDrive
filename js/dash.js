// The driver's panel: a speed dial with the limit marked on it, the gears, the warning lamps, the pedals and the wheel.
const $ = (id) => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
const at = (f, r) => { const a = (135 + 270 * f) * Math.PI / 180; return [120 + Math.cos(a) * r, 120 + Math.sin(a) * r]; };
const arc = (r) => { const a = at(0, r), b = at(1, r); return `M${a[0]} ${a[1]}A${r} ${r} 0 1 1 ${b[0]} ${b[1]}`; };
const LAMPS = {
  dBeam: 'M13 5C7 5 5 9 5 12s2 7 8 7c2-4 2-10 0-14ZM16 7l5 2M16 11.5l5 2M16 16l5 2', // dipped headlights
  dHold: 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12ZM4.5 6a10 10 0 0 0 0 12M19.5 6a10 10 0 0 1 0 12M12 8.8v3.6M12 15v.3', // parking brake
};

export class Dash {
  constructor() {
    this.was = {}; this.max = 0;
    $('dArc').innerHTML = `<path class="track" d="${arc(108)}"/><path class="track thin" d="${arc(97)}"/><path id="dSpeed" pathLength="100" d="${arc(108)}"/><path id="dRev" pathLength="100" d="${arc(97)}"/><g id="dTicks"></g><path id="dCap"/>`;
    for (const [id, d] of Object.entries(LAMPS)) $(id).innerHTML = `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;
  }

  /** Changes the page only when the value is new: this runs on every frame. */
  put(key, v, fn) { if (this.was[key] !== v) { this.was[key] = v; fn(v); } }

  scale(max) {
    this.max = max; let h = '';
    for (let v = 0; v <= max; v += 10) { const big = v % (max > 100 ? 40 : 50) === 0, a = at(v / max, 102.5), b = at(v / max, big ? 113.5 : 108), n = at(v / max, 81); h += `<path d="M${a}L${b}"/>`; if (big) h += `<text x="${n[0]}" y="${n[1] + 4.5}">${v}</text>`; }
    $('dTicks').innerHTML = h;
  }

  /** `o`: speed (m/s), mph, cap (limit in km/h, or 0), rev 0..1, hot, regen, auto, gear, note, ind, beams, hold and the controls `st`. */
  update(o) {
    const k = o.mph ? 2.23694 : 3.6, v = Math.round(o.speed * k), max = o.mph ? 100 : 160, cap = o.cap ? Math.round(o.mph ? o.cap / 1.609 : o.cap) : 0;
    this.put('max', max, () => { this.scale(max); $('unit').textContent = o.mph ? 'mph' : 'km/h'; });
    this.put('v', v, () => { $('speed').textContent = v; });
    const line = (id, f) => this.put(id, Math.round(Math.min(1, Math.max(0, f)) * 400) / 4, (n) => { $(id).style.strokeDasharray = `${n} 200`; $(id).style.visibility = n ? '' : 'hidden'; });
    line('dSpeed', o.speed * k / max); line('dRev', o.rev);
    this.put('over', !!o.cap && o.speed * 3.6 > o.cap + 3, (on) => $('dial').classList.toggle('over', on));
    this.put('cap', `${cap}/${max}`, () => { const a = at(Math.min(1, cap / max), 100), b = at(Math.min(1, cap / max), 118); $('dCap').setAttribute('d', cap ? `M${a}L${b}` : ''); });
    this.put('rev', o.hot ? 'hot' : o.regen ? 'regen' : '', (c) => $('dRev').setAttribute('class', c));
    this.put('auto', o.auto, (on) => { $('prnd').hidden = !on; $('gear').hidden = on; $('dash').classList.toggle('manual', !on); });
    this.put('gear', o.gear, (g) => { $('gear').textContent = g; for (const el of $('prnd').children) el.className = el.textContent === g ? 'on' : ''; });
    this.put('note', o.note, (t) => { $('gmode').textContent = t; });
    for (const [id, on] of [['aL', o.left], ['aR', o.right], ['dBeam', o.beams], ['dHold', o.hold]]) this.put(id, !!on, (b) => $(id).classList.toggle('on', b));
    this.put('steer', Math.round(o.st.steer * 135), (a) => { $('iSteer').style.transform = `rotate(${a}deg)`; });
    for (const [id, p] of [['iThr', o.st.throttle], ['iBrake', o.st.brake], ['iClutch', o.st.clutch]]) this.put(id, Math.round(p * 100) / 100, (s) => { $(id).style.transform = `scaleY(${s})`; });
  }
}
