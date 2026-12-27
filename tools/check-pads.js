// An ordinary gamepad and the keyboard: driving, menus, hints, and changing over from the wheel.
// await import('/tools/check-pads.js'); checkPads(); checkKeys()       (on a fresh page each)
await import('/tools/simulate.js');
const W = window.wheeldrive, I = W.input, S = I.settings, f = sim.fake, $ = (i) => document.getElementById(i);
const XB = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', PS = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';
const btns = (n) => Array.from({ length: n }, () => ({ pressed: false, value: 0 })), G29 = f.id;
const home = () => { if (W.mode === 'setup') W.setup.cancel(); for (const b of ['sDone', 'rDone', 'bHome']) if (W.mode !== 'home') $(b)?.click(); if (W.mode !== 'home') $('bHome').click(); };
const base = () => Object.assign(S, { gearbox: 'auto', city: 'town', traffic: '0', creep: false, dest: 'none', units: 'kmh', paddles: 'auto' });
window.checkPads = () => {
  const out = [], note = {}, ok = (n, v, x) => { if (!v) out.push(`${n} ${JSON.stringify(x) ?? ''}`); };
  for (const [id, a, lb, menu] of [[XB, 'A', 'LB', 'Menu'], [PS, 'Cross', 'L1', 'Options']]) {
    home(); base(); Object.assign(f, { id, mapping: 'standard', axes: [0, 0, 0, 0], buttons: btns(17) }); sim.autoP = false; I.chooseDevice(null); sim.tick(40);
    const hold = (i, v) => { f.buttons[i] = { pressed: v > 0.1, value: v }; }, press = (i) => { hold(i, 1); sim.tick(3); hold(i, 0); sim.tick(3); };
    ok('ready at once', I.ready); ok('named', /gamepad/.test(document.querySelector('#home .device').textContent), document.querySelector('#home .device').textContent);
    ok('help names its buttons', document.querySelector('#home .padhelp').textContent.includes(a), document.querySelector('#home .padhelp').textContent); note[a] = document.querySelector('#home .padhelp').textContent;
    // menus
    document.activeElement?.blur?.(); press(13); const one = document.activeElement; press(13); ok('D-pad moves', one !== document.activeElement && document.activeElement.tagName !== 'BODY', document.activeElement.id);
    const x = document.activeElement; f.axes[1] = 1; sim.tick(3); f.axes[1] = 0; sim.tick(3); ok('stick moves', x !== document.activeElement);
    $('bOpts').click(); sim.tick(3); const tab = () => document.querySelector('#settings .tabs .on, #settings .tabs [aria-selected=true]')?.textContent, t0 = tab(); press(5); ok('RB turns the page', tab() !== t0, [t0, tab()]); press(4); ok('LB turns back', tab() === t0, tab()); press(1); ok('B goes back', W.mode === 'home', W.mode);
    // driving
    W.startFree(); sim.tick(10); ok('drive starts', W.mode === 'drive', W.mode); hold(6, 0.7); sim.tick(20); press(5); hold(6, 0); hold(7, 0.6); sim.tick(150); ok('drives', W.car.vx > 2, [W.car.vx, $('msg').textContent]);
    press(4); ok('LB indicates left', W.exam.ind === -1, W.exam.ind); press(5); press(5); ok('RB indicates right or off', W.exam.ind >= 0, W.exam.ind);
    f.axes[2] = 1; let s = sim.tick(3); ok('right stick looks right', s.look === 1, s.look); f.axes[2] = 0;
    f.axes[0] = -0.6; s = sim.tick(3); const early = s.steer; s = sim.tick(40); ok('steers left smoothly', s.steer < -0.02 && early > s.steer, [early, s.steer]); f.axes[0] = 0; s = sim.tick(90); ok('straightens', Math.abs(s.steer) < 0.01, s.steer);
    press(9); ok(`${menu} pauses`, W.mode === 'menu', W.mode); press(1); press(9); sim.tick(5);
    home(); sim.tick(5);
  }
  // full stick at speed must not throw the car about: sideways force stays within what tyres give
  const g = {}; for (const v of [5, 14, 25, 33]) { I.stick = 0; I.capture = true; f.axes[0] = 1; let s; for (let i = 0; i < 90; i++) s = I.poll(1 / 60, v); const lock = s.steer * 30 * Math.PI / 180; g[v] = +(v * v * Math.tan(lock) / 2.6 / 9.81).toFixed(2); } f.axes[0] = 0; I.capture = false; note.sideG = g; ok('calm at speed', g[33] < 1.6 && g[25] < 1.6 && g[14] > 0.4, g);
  // the wheel is plugged in as well: whichever one is pressed in a menu takes over, and never while driving
  home(); Object.assign(f, { id: G29, mapping: '', axes: [0, 1, 1, 0, 0, 1, 0, 0, 0, 3.28], buttons: btns(25) }); const gp = { id: XB, index: 1, mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: btns(17) }; sim.more = [gp]; I.chooseDevice(null); sim.tick(5);
  ok('the wheel comes first', I.pad.id === G29, I.pad.id); gp.buttons[0] = { pressed: true, value: 1 }; sim.tick(2); ok('gamepad takes over', I.pad.id === XB && W.mode === 'home', [I.pad.id, W.mode]); gp.buttons[0] = { pressed: false, value: 0 }; sim.tick(3);
  f.buttons[4] = { pressed: true, value: 1 }; sim.tick(2); ok('wheel takes it back', I.pad.id === G29); f.buttons[4] = { pressed: false, value: 0 }; sim.tick(3);
  sim.autoP = true; W.startFree(); sim.tick(5); gp.buttons[0] = { pressed: true, value: 1 }; sim.tick(3); ok('not while driving', I.pad.id === G29 && W.mode === 'drive'); gp.buttons[0] = { pressed: false, value: 0 }; home(); sim.more = [];
  return { failed: out, note };
};
window.checkKeys = () => {
  const out = [], note = {}, ok = (n, v, x) => { if (!v) out.push(`${n} ${JSON.stringify(x) ?? ''}`); };
  const key = (type, code, k = code, t = document.activeElement || document.body) => t.dispatchEvent(new KeyboardEvent(type, { code, key: k, bubbles: true, cancelable: true })), tap = (c, k) => { key('keydown', c, k); sim.tick(3); key('keyup', c, k); sim.tick(3); };
  home(); base(); sim.plug(false); I.chooseDevice(null); sim.tick(40);
  note.help = document.querySelector('#home .padhelp').textContent; ok('help for keys', /Arrow keys/.test(note.help), note.help);
  document.activeElement?.blur?.(); tap('ArrowDown'); const a = document.activeElement; tap('ArrowDown'); ok('arrows move', a !== document.activeElement && document.activeElement.tagName !== 'BODY', document.activeElement.id);
  $('bOpts').click(); sim.tick(3); const tab = () => document.querySelector('#settings .tabs .on, #settings .tabs [aria-selected=true]')?.textContent, t0 = tab(); tap('PageDown'); ok('page down', tab() !== t0, tab()); tap('PageUp'); ok('page up', tab() === t0, tab()); tap('Backspace'); ok('backspace goes back', W.mode === 'home', W.mode);
  $('bFree').click(); sim.tick(3); $('fDest').focus(); tap('Enter'); ok('Enter opens a long list', $('fDest').options.length < 4 || !!document.querySelector('#pickBody button'), $('fDest').options.length); if (document.querySelector('#pickBody button')) { const h = document.activeElement; tap('ArrowDown'); ok('arrows in the list', h !== document.activeElement); tap('Backspace'); }
  home(); W.startFree(); sim.tick(10); ok('drive starts', W.mode === 'drive', W.mode);
  key('keydown', 'ArrowDown'); sim.tick(20); tap('KeyE'); key('keyup', 'ArrowDown'); key('keydown', 'ArrowUp'); let s = sim.tick(20); note.tap = +s.throttle.toFixed(2); s = sim.tick(130); note.hold = +s.throttle.toFixed(2); ok('drives', W.car.vx > 2, W.car.vx); ok('gentle first, more later', note.tap < 0.6 && note.hold > 0.7, note);
  key('keydown', 'ArrowLeft'); s = sim.tick(30); ok('steers', s.steer < -0.02, s.steer); key('keyup', 'ArrowLeft'); s = sim.tick(60); ok('straightens', Math.abs(s.steer) < 0.01, s.steer); key('keyup', 'ArrowUp');
  const v0 = W.car.vx; key('keydown', 'ShiftLeft', 'Shift'); key('keydown', 'ArrowDown'); s = sim.tick(12); ok('Shift brakes hard', s.brake > 0.95, s.brake); sim.tick(120); ok('stops', W.car.speed < 0.5, [v0, W.car.speed]); key('keyup', 'ArrowDown'); key('keyup', 'ShiftLeft', 'Shift');
  tap('Escape'); ok('Esc pauses', W.mode === 'menu', W.mode); note.rows = document.querySelectorAll('#menu .keys dd').length; home(); sim.plug(true); return { failed: out, note };
};
