// The wheel setup screen: assign by moving, see it live, tune the feel.
import { AXES, BUTTONS, Detector, buttonName, clamp, defaultProfile, isG29, looksLikeWheel, steerNorm, where as onDevice } from './input.js';
const HAT = { lights: 'D-pad up', wipers: 'D-pad down', lookLeft: 'D-pad left', lookRight: 'D-pad right' }; // these work there too, whatever is assigned

const $ = (id) => document.getElementById(id);
const FEEL = [
  ['range', 'Wheel rotation', 180, 1440, 10, (v) => `${v}°`, 'How far your wheel turns from stop to stop. A G29 is 900° unless G HUB limits it; simple wheels often turn 180° or 270°.'],
  ['linearity', 'Softness near centre', 1, 2.5, 0.05, (v) => (v === 1 ? 'off' : v.toFixed(2)), 'Raise it if the car feels twitchy on straights.'],
  ['steerDz', 'Steering dead zone', 0, 0.2, 0.005, (v) => `${(v * 100).toFixed(1)}%`, 'Ignores small movements around the centre.'],
  ['brakeFull', 'Full braking at', 0.4, 1, 0.05, (v) => `${Math.round(v * 100)}%`, 'The G29 brake is very stiff. Lower this if you cannot press it hard enough.'],
  ['pedalDz', 'Pedal dead zone', 0, 0.25, 0.01, (v) => `${Math.round(v * 100)}%`, 'Ignored at both ends of the pedal travel.'],
];
const PROMPT = {
  steer: 'Turn the wheel about a quarter turn to the LEFT.',
  quarter: 'Now turn it exactly a quarter turn to the LEFT, so the top of the wheel points to 9 o’clock. Hold it there and press any button on the wheel.',
  indLeft: 'Press the button you want for the LEFT INDICATOR.',
  indRight: 'Press the button you want for the RIGHT INDICATOR.',
  handbrake: 'Press the button for HANDBRAKE. It also selects things in the menus.',
  reset: 'Press the button for BACK. It also puts you back on the road.',
  pause: 'Press the button for PAUSE.',
  camera: 'Press the button for CHANGE CAMERA.',
  throttle: 'Press the THROTTLE all the way down, then let go.',
  brake: 'Press the BRAKE all the way down, then let go.',
  clutch: 'Press the CLUTCH all the way down, then let go. No clutch? Skip.',
  shiftUp: 'Pull the paddle (or press the button) for SHIFT UP.',
  shiftDown: 'Pull the paddle (or press the button) for SHIFT DOWN.',
};

const HELLO = 'New wheel, or something feels wrong? This takes about a minute.';
const TURNS = [180, 240, 270, 360, 540, 720, 900, 1080, 1440];

export class Setup {
  constructor(input, ffb) {
    this.in = input; this.ffb = ffb; this.job = null; this.queue = []; this.built = null; this.devKey = '';
    $('sDevice').onchange = (e) => { this.cancel(); input.chooseDevice(e.target.value); };
    $('gStart').onclick = () => {
      const b = input.profile.buttons, id = input.pad.id, wheel = !isG29(id) && (input.pad.mapping !== 'standard' || looksLikeWheel(id));
      this.single = false; this.chk = null; this.auto = true;
      this.queue = ['centre', 'steer',  ...(wheel ? ['quarter'] : []), 'throttle', 'brake', ...(input.settings.gearbox === 'auto' ? [] : ['clutch']), 'shiftUp', 'shiftDown', ...['indLeft', 'indRight', 'handbrake', 'reset', 'pause', 'camera'].filter((n) => b[n] == null)]; this.total = this.queue.length; this.page(0); this.next();
    };
    $('gCheck').onclick = () => this.check();
    $('gSkip').onclick = () => {
      if (this.chk) { this.verdict('skipped', true); return; }
      if (this.job === 'quarter') { this.quarter(); return; }
      if (this.job === 'centre') { this.straight = [...this.in.pad.axes]; this.setCentre(); }
      this.next();
    };
    $('gCancel').onclick = () => this.cancel();
    $('sCentre').onclick = () => { this.setCentre(); this.say('Centre saved.'); };
    $('sDefault').onclick = () => { this.cancel(); input.settings.profiles[input.pad.id] = defaultProfile(input.pad); input.save(); this.build(); this.say('Defaults restored.'); };
    $('sSwap').onclick = () => { this.cancel(); input.spare = false; const a = input.profile.axes; [a.throttle, a.clutch] = [a.clutch, a.throttle]; input.save(); this.build(); this.say('Swapped. Press each pedal and check the bars.'); };
    const f = input.settings.ffb;
    $('fOn').checked = f.on; $('fFlip').checked = f.flip; $('fStr').value = f.strength;
    $('fConnect').onclick = () => { f.spring = false; input.save(); ffb.connect(); };
    $('spOff').onclick = async () => { f.spring = false; input.save(); if (ffb.dev) await ffb.spring(false); else await ffb.connect(); };
    $('spOn').onclick = async () => { f.on = $('fOn').checked = false; await ffb.spring(true); input.save(); };
    $('fOn').onchange = (e) => { f.on = e.target.checked; input.save(); };
    $('fFlip').onchange = (e) => { f.flip = e.target.checked; input.save(); };
    $('fStr').oninput = (e) => { f.strength = +e.target.value; input.save(); };
  }

  say(t) { $('gText').textContent = t; }
  page(i) { const b = document.querySelectorAll('#setup .tabs button'); if (b[i].tabIndex !== 0) { const q = this.queue; b[i].click(); this.queue = q; } }
  // While it is asking for something, only that is on the screen, with how far along it is.
  step(at, of) { const on = at > 0; $('setup').classList.toggle('busy', on); $('gStep').hidden = !on; if (on) { $('gStep').firstElementChild.textContent = `Step ${at} of ${of}`; $('gStep').querySelector('b').style.width = `${at / of * 100}%`; } }

  // The wheel also works this page, except while the next button it presses is the answer to a question.
  get free() { const j = this.job; return !j || j === 'check' || j === 'centre' || AXES.some((a) => a[0] === j) && this.in.pad?.mapping !== 'standard'; }

  // Pedal check: press each one and let go, and hear what is wrong with it.
  check() {
    this.cancel(); this.page(0); const a = this.in.profile.axes;
    this.chk = { list: ['throttle', 'brake', 'clutch'].filter((n) => a[n]), at: 0 }; if (!this.chk.list.length) { this.chk = null; this.say('Assign the pedals first.'); return; }
    this.job = 'check'; $('pedRes').replaceChildren(); $('guide').classList.add('on');
    $('gStart').hidden = $('gCheck').hidden = $('sCentre').hidden = $('sDefault').hidden = true; $('gSkip').hidden = $('gCancel').hidden = false; $('gSkip').textContent = 'Skip';
    this.pedalStart();
  }
  pedalStart() {
    const c = this.chk, n = c.list[c.at]; if (!n) { this.chk = null; this.job = null; this.idle('Pedal check finished.'); return; }
    this.step(c.at + 1, c.list.length); Object.assign(c, { n, phase: 'rest', t: 0, calm: 0, max: 0, raw: null, jumps: this.in.jumps[n] }); this.say(`${n[0].toUpperCase() + n.slice(1)}: keep your foot off it.`);
  }
  verdict(text, good = false) {
    const c = this.chk, li = document.createElement('li'), b = document.createElement('b'); b.textContent = `${c.n[0].toUpperCase() + c.n.slice(1)}: `; li.append(b, text); if (!good) li.className = 'bad';
    $('pedRes').append(li); this.in.save(); c.at++; this.pedalStart();
  }
  checkStep(dt) {
    const c = this.chk, b = this.in.profile.axes[c.n], pad = this.in.pad, raw = b.kind === 'button' ? pad.buttons[b.i]?.value ?? 0 : pad.axes[b.i] ?? 0;
    const v = b.kind === 'button' ? raw : !this.in.seen[b.i] && Math.abs(b.rest) > 0.5 ? 0 : (raw - b.rest) / (b.full - b.rest || 1), pc = (x) => `${Math.round(x * 100)}%`;
    c.t += dt;
    if (c.phase === 'rest') {
      c.calm = v < 0.1 ? c.calm + dt : 0;
      if (c.calm > 0.6) { c.phase = 'press'; c.t = 0; this.say(`${PROMPT[c.n].split(',')[0]}, then let go.`); }
      else if (c.t > 3) this.verdict(v > 0.9 ? 'stuck at fully pressed. Tap it a few times and check the pedal cable at the wheel. If that does not help, the sensor in the pedal is probably dirty or worn.' : `reads ${pc(v)} with your foot off it. If nothing is resting on it, run Guided setup again.`);
    } else if (c.phase === 'press') {
      if (v > c.max) { c.max = v; c.raw = raw; }
      if (c.max > 0.3 && v < c.max * 0.6) { c.phase = 'back'; c.t = 0; }
      else if (c.t > 8 && c.max > 0.3) { if (c.t < 8 + dt * 1.5) this.say('Now let go.'); if (c.t > 14) this.verdict(`stayed at ${pc(v)} after 14 seconds. If you let go, it is sticking.`); }
      else if (c.t > 10) this.verdict('no movement seen. Check the pedal cable at the wheel.');
    } else if (c.t > 1) {
      if (v > 0.1) { if (c.t > 3) this.verdict(`sticks at ${pc(v)} after you let go. It may be dirty, or something is holding it down.`); return; }
      if (this.in.jumps[c.n] > c.jumps) this.verdict('works, but the signal jumps. That usually means a loose cable or a dirty sensor.');
      else if (c.max < 0.6) this.verdict(`only reached ${pc(c.max)}. Press Check pedals again and push it all the way down.`);
      else if (c.max < 0.95 && b.kind === 'axis') { b.full = c.raw; this.verdict(`good. It reached ${pc(c.max)}, which now counts as fully pressed.`, true); }
      else this.verdict('good.', true);
    }
  }

  setCentre() {
    const p = this.in.profile, b = p?.axes.steer; if (!b) return;
    b.center = clamp(this.in.pad.axes[b.i] ?? 0, -0.9, 0.9); this.in.save();
  }

  // How far the wheel turns, worked out from a quarter turn.
  quarter() {
    const p = this.in.profile, b = p.axes.steer, n = b ? Math.abs(steerNorm(b, this.in.pad.axes[b.i] ?? 0)) : 0;
    if (n > 0.08) { const t = 180 / n; p.tuning.range = TURNS.reduce((a, x) => (Math.abs(Math.log(x / t)) < Math.abs(Math.log(a / t)) ? x : a)); this.in.save(); this.build(); }
    this.in.pressed.clear(); this.next();
  }

  assign(name) { // a second click on the same row cancels
    if (this.job === name && this.single) { this.cancel(); return; }
    this.straight = null; this.queue = [name]; this.single = true; this.next();
  }
  // The row being assigned shows it, because the instructions can be scrolled out of sight.
  mark() {
    for (const n in this.asBtn || {}) { const b = this.asBtn[n], on = n === this.job; b.textContent = on ? (n in this.btnLive ? 'Press it now' : 'Move it now') : 'Assign'; b.classList.toggle('listening', on); }
  }

  next() {
    this.det = null;
    this.job = this.queue.shift() ?? null; this.mark();
    if (!this.job) { const d = this.done; this.done = null; this.idle(this.single && d ? d :  this.in.ready ? 'All set. Check that the bars follow your wheel and pedals.' : 'Not finished: steering, throttle and brake all need assigning.'); return; }
    $('guide').classList.add('on'); if (!this.single) this.step(this.total - this.queue.length, this.total);
    $('gStart').hidden = $('gCheck').hidden = $('sCentre').hidden = $('sDefault').hidden = true;
    $('gSkip').hidden = $('gCancel').hidden = false;
    $('gSkip').textContent = this.job === 'centre' ? 'It is centred' : this.job === 'quarter' ? 'It is a quarter turn' : 'Skip';
    if (this.job === 'centre') { this.say('Hold the wheel straight, feet off the pedals.'); $('gSkip').focus({ preventScroll: true }); return; }
    if (this.job === 'quarter') { this.say(PROMPT.quarter); this.down = this.in.pad.buttons.map((b) => b.pressed); return; }
    const isBtn = BUTTONS.find((b) => b[0] === this.job);
    this.say(PROMPT[this.job] || `Press the button for “${isBtn[1]}”.`);
    this.wait = 0.35; // let the previous movement settle before listening again
  }

  idle(t) {
    this.step(0); $('guide').classList.remove('on'); $('guide').classList.toggle('told', t !== HELLO);
    $('gStart').hidden = $('gCheck').hidden = $('sCentre').hidden = $('sDefault').hidden = false;
    $('gSkip').hidden = $('gCancel').hidden = true;
    this.say(t);
  }
  cancel() { this.job = this.chk = null; this.single = false; this.done = null; this.mark(); this.straight = null; this.queue = []; this.det = null; this.idle(HELLO); }

  open() { this.auto = false; $('pedRes').replaceChildren(); this.cancel(); this.built = null; this.devKey = ''; }

  finish(result) {
    const p = this.in.profile;
    const label = (n) => [...BUTTONS, ...AXES].find((b) => b[0] === n)[1];
    if (BUTTONS.some((b) => b[0] === this.job)) {
      // One button, one job: whatever had this button gets the old one in exchange.
      const old = p.buttons[this.job] ?? null, other = result === old ? null : BUTTONS.map((b) => b[0]).find((n) => n !== this.job && p.buttons[n] === result);
      if (other) p.buttons[other] = old; p.buttons[this.job] = result; this.in.pressed.clear(); // this press was for assigning, so it must not also leave the screen
      this.done = `${label(this.job)} is now ${buttonName(this.in.pad, result)}.${other ? ` ${label(other)} is now ${buttonName(this.in.pad, old)}.` : ''}`;
    }
    else p.axes[this.job] = this.job === 'steer' && this.straight ? { ...result, center: clamp(this.straight[result.i], -0.9, 0.9) } : result;
    this.in.keep(typeof result === 'number' ? result : result.i);
    this.done ??= `${label(this.job)} is saved.`; this.in.save(); this.build(); this.next();
  }

  build() {
    const p = this.in.profile; this.built = this.in.pad.id;
    const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
    const where = (b) => !b ? 'not set' : b.kind === 'button' ? `button ${b.i % 100}${onDevice(this.in.pad, b.i)}` : `axis ${b.i % 100}${onDevice(this.in.pad, b.i)}`;
    this.live = {}; this.asBtn = {};
    $('axRows').replaceChildren(...AXES.map(([n, label]) => {
      const r = el('div', 'ax'), nm = el('div', 'nm', label), bar = el('div', `bar ${n}`), i = el('i'), num = el('span', 'num', '–');
      bar.append(i);
      const as = this.asBtn[n] = el('button', '', 'Assign'); as.onclick = () => this.assign(n); as.setAttribute('aria-label', `Assign ${label}`);
      const inv = el('button', '', 'Invert'); inv.setAttribute('aria-label', `Invert ${label}`);
      inv.disabled = p.axes[n]?.kind !== 'axis';
      inv.onclick = () => { const b = p.axes[n]; if (n === 'steer') b.invert = !b.invert; else [b.rest, b.full] = [b.full, b.rest]; this.in.save(); };
      nm.append(el('small', '', where(p.axes[n])));
      r.append(nm, bar, num, as, inv); this.live[n] = { i, num }; return r;
    }));
    $('feel').replaceChildren(...FEEL.map(([k, label, min, max, step, show, help]) => {
      const l = el('label', '', label), o = el('output', '', show(p.tuning[k])), s = el('input');
      Object.assign(s, { type: 'range', min, max, step, value: p.tuning[k] });
      s.oninput = () => { p.tuning[k] = +s.value; o.textContent = show(p.tuning[k]); this.in.save(); };
      l.append(o, s, el('small', '', help)); return l;
    }));
    this.btnLive = {};
    const h = this.in.settings.gearbox === 'h'; // the gear stick is only asked about when it is in use
    $('btnRows').replaceChildren(...BUTTONS.filter(([n]) => h || !/^g[1-6R]$/.test(n)).map(([n, label]) => {
      const r = el('div'), nm = el('span', '', label), as = this.asBtn[n] = el('button', '', 'Assign'); as.onclick = () => this.assign(n); as.setAttribute('aria-label', `Assign ${label}`);
      r.append(nm, el('span', 'where', p.buttons[n] == null && isG29(this.in.pad.id) && HAT[n] || buttonName(this.in.pad, p.buttons[n])), as); this.btnLive[n] = nm; return r;
    }));
  }

  update(dt, st) {
    const inp = this.in, pads = inp.pads(), pad = inp.pad;
    const key = pads.map((p) => p.id).join('|') + (pad?.id ?? '');
    if (key !== this.devKey) {
      this.devKey = key;
      $('sDevice').replaceChildren(...pads.map((p) => new Option(isG29(p.id) ? 'Logitech G29' : p.id, p.id, false, p.id === pad?.id)));
      $('sDevice').disabled = !pads.length;
    }
    $('sBody').hidden = $('guide').hidden = !pad; $('setup').querySelector('.tabs').hidden = !pad;
    const nd = inp.drops.length;
    $('sState').textContent = inp.missing ? `${inp.missing} is not connected. Plug it in, or assign its controls again below.` : pad ? nd ? `Connected. It has dropped out ${nd === 1 ? 'once' : `${nd} times`} since you opened the game, last at ${inp.drops[nd - 1].toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Plug it straight into the PC, not a USB hub, and check the power cable.` : 'Connected, with no dropouts since you opened the game.' : pads.length ? 'Your saved wheel is not connected. Plug it in or choose another controller.' : 'No wheel found yet. Plug it in, then press any button on it so the browser can see it.';
    if (!pad) { if (this.job) this.cancel(); return; }
    if (this.built !== pad.id) this.build();

    // A wheel the game does not know yet: start the guided setup straight away.
    if (!this.auto && !this.job && !inp.ready && !inp.missing) { this.auto = true; $('gStart').click(); }
    if (this.job === 'quarter') { const b = pad.buttons.findIndex((x, i) => x.pressed && !this.down[i]); this.down = pad.buttons.map((x) => x.pressed); if (b >= 0) this.quarter(); }
    else if (this.chk) this.checkStep(dt);
    else if (this.job && this.job !== 'centre') {
      if (this.wait > 0) this.wait -= dt;
      else {
        this.det ??= new Detector(pad, this.job === 'steer' ? 'steer' : AXES.some((a) => a[0] === this.job) ? 'pedal' : 'button', this.job === 'steer' ? -1 : this.in.profile.axes.steer?.i);
        const r = this.det.update(pad, dt);
        if (r !== null) this.finish(r);
        else if (this.det?.what === 'button' && (isG29(pad.id) || inp.hat) && Math.abs(pad.axes[9]) < 1.01 && pad.axes[9] !== 0) this.say('The D-pad cannot be assigned. Press one of the other buttons.');
      }
    }

    const p = inp.profile; $('sSwapRow').hidden = inp.settings.gearbox !== 'auto' || !p.axes.throttle || !p.axes.clutch;
    if (this.live) {
      const wheel = p.axes.steer ? clamp(st.wheelDeg / (p.tuning.range / 2), -1, 1) : 0;
      this.live.steer.i.style.left = `${50 + wheel * 48}%`; this.live.steer.num.textContent = p.axes.steer ? `${Math.round(st.wheelDeg)}°` : '–';
      for (const n of ['throttle', 'brake', 'clutch']) { const v = inp.pedal(n); this.live[n].i.style.transform = `scaleX(${v})`; this.live[n].num.textContent = p.axes[n] ? `${Math.round(v * 100)}%` : '–'; }
      for (const n in this.btnLive) this.btnLive[n].classList.toggle('down', !!inp.held[n]);
    }
    $('raw').textContent = '';
    if ($('raw').parentElement.open) {
      const there = (i) => i < 100 ? i < (pads.find((p) => p.id === pad.id)?.axes.length ?? 0) : pads.some((p) => p.id === pad.slots?.[Math.floor(i / 100) - 1] && i % 100 < p.axes.length);
      pad.axes.forEach((v, i) => { if (!there(i)) return; const s = document.createElement('span'); s.textContent = `axis ${i % 100}${onDevice(pad, i)}: ${v.toFixed(3)}`; $('raw').append(s); });
      const s = document.createElement('span'); s.textContent = `buttons down: ${pad.buttons.map((b, i) => (b.pressed ? `${i % 100}${onDevice(pad, i)}` : null)).filter((x) => x !== null).join(', ') || 'none'}`; $('raw').append(s);
    }
    $('fState').textContent = `Wheel motor: ${this.ffb.status}`; $('fStrV').textContent = ` ${Math.round(inp.settings.ffb.strength * 100)}%`;
    $('spOff').disabled = !this.ffb.supported; $('spOn').disabled = !this.ffb.dev; $('spState').textContent = !this.ffb.dev ? this.ffb.status : inp.settings.ffb.spring ? 'Spring: on' : 'Spring: switched off by the game';
    $('fConnect').disabled = !this.ffb.supported || !!this.ffb.dev;
  }
}
