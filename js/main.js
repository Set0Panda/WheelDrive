import { Input, buttonName, isG29 } from './input.js';
import { Car } from './physics.js';
import { RACERS, SPECS } from './specs.js';
import { Track, LapTimer, fmt } from './track.js';
import { World, CAMS } from './world.js';
import { Sound } from './audio.js';
import { ForceFeedback } from './ffb.js';
import { Setup } from './setup.js';
import { Town } from './town.js';
import { Traffic, NORMAL } from './traffic.js';
import { FreeDrive } from './free.js';
import { TownView } from './townview.js';
import { Exam, FAULTS, verdict } from './exam.js';
import { needs, settle } from './weather.js';
import { speak, hush, hasSpanish } from './voice.js';

const $ = (id) => document.getElementById(id);
const track = new Track(), input = new Input(), car = new Car(track), timer = new LapTimer(track);
const S = input.settings, sound = new Sound(), ffb = new ForceFeedback(input.settings.ffb), setup = new Setup(input, ffb);
S.test = { mode: 'practice', min: '4', en: true, voice: true, hints: true, ...S.test };
const town = new Town(), roads = town.asTrack(), traffic = new Traffic(town), exam = new Exam(town, traffic), free = new FreeDrive(town, traffic, exam);
const HIST = 'wheeldrive.tests.v1';
let game = null, faultT = 0; // game: null, 'lap', 'test' or 'free'
const inTown = () => game === 'test' || game === 'free';
const STEP = 1 / 240;
S.scene = { time: 'day', sky: 'clear', lamps: 'auto', ...S.scene };
let beams = false, wipers = false, scene = settle('day', 'clear'); // headlights, wipers, and the time and weather of this drive
let hold = false, hazard = false, blinkOn = false, hintT = 0; // parking brake latched, hazard lights on, indicator phase
let shown = null, back = 'home', blinkT = 0, grid = 0, wait = 0, lostT = 0, sure = null, awake = null; // grid: seconds until the start lights go out; shown: 0 on the home and car screens, null while a drive is on; the camera there never moves, because that made the player feel sick, where Done returns to, indicator clock; wait: countdown after a pause; lostT: seconds spent off the road; sure: the button waiting for a second press; awake: keeps the screen on
let stuckAt = performance.now(); // since when the throttle has read as fully pressed in the menus
let world, mode = 'boot', acc = 0, msgT = 0, muted = false, wrongT = 0;

try { world = new World($('view'), track); } catch (e) {
  $('boot').hidden = true; $('home').hidden = false; $('homeNote').textContent = 'This browser could not start 3D graphics (WebGL). Turn on hardware acceleration, or try Chrome or Edge.';
  $('bTest').disabled = $('bFree').disabled = $('bLap').disabled = true; throw e;
}

function say(text, secs = 2.5) { $('msg').textContent = text; $('msg').className = /^\d$/.test(text) ? 'count' : ''; msgT = secs; }

const PANELS = ['home', 'garage', 'menu', 'settings', 'setup', 'test', 'ride', 'report'];
function setMode(m) {
  if ((m === 'setup' || m === 'settings') && (mode === 'home' || mode === 'menu')) back = mode;
  mode = m; input.capture = m === 'drive'; input.pressed.clear();
  for (const p of PANELS) $(p).hidden = m !== p;
  unsure(); keepAwake(m === 'drive'); document.body.classList.toggle('driving', m === 'drive');
  for (const e of document.querySelectorAll('.quiet')) e.hidden = S.volume > 0 && !muted;
  $('hud').hidden = m !== 'drive';
  frameView();
  if (m !== 'drive') { ffb.stop(); hush(); }
  if (m === 'setup') setup.open();
  if (m === 'menu') {
    $('bEnd').hidden = game !== 'test'; $('bCars').hidden = game !== 'lap'; $('bDrive').focus({ preventScroll: true });
  }
  if (m === 'home') {
    const h = history(), ok = h.filter((x) => x.pass).length;
    $('hTest').textContent = h.length ? `Passed ${ok} of your last ${h.length} session${h.length === 1 ? '' : 's'}` : 'Town traffic, an examiner and DGT marking';
    $('hLap').textContent = 'Formula car or rally car, against the clock';
    const last = { test: 'bTest', free: 'bFree', lap: 'bLap' }[S.last] || 'bTest'; // the mode you played last is ready to start
    for (const id of ['bTest', 'bFree', 'bLap']) $(id).classList.toggle('primary', id === last);
    $(last).focus({ preventScroll: true });
  }
  if (m === 'setup') $('sDone').focus({ preventScroll: true });
  if (m === 'settings') $('oGear').focus({ preventScroll: true });
  if (m === 'drive') document.activeElement?.blur();
}
// Turning a wheel does not count as activity, so the PC would dim the screen mid-drive.
async function keepAwake(on) {
  try { if (!on) { const a = awake; awake = null; await a?.release(); } else if (!awake) { const a = await navigator.wakeLock?.request('screen'); if (mode === 'drive' && a) { awake = a; a.addEventListener('release', () => { if (awake === a) awake = null; }); } else await a?.release(); } } catch { /* not supported or not allowed here */ }
}
// Buttons that throw away a test in progress ask for a second press.
function unsure() { if (sure) { sure.textContent = sure.dataset.text; sure = null; } }
function confirmed(b, text) {
  if (game !== 'test' || exam.time < 20 || sure === b) { unsure(); return true; }
  unsure(); sure = b; b.dataset.text = b.textContent; b.textContent = text; return false;
}
function frameView() { world.frameForMenu(shown != null || mode === 'menu' || mode === 'settings'); }
// The home screen: the same car, standing in an empty avenue.
function goHome(note = '') {
  game = null; useCar('road'); hold = hazard = false; exam.ind = 0; shown = 0; place('town');
  const e = town.edges.find((q) => q.id === 'A1B1'); putCar(town.point(e, 1, e.len * 0.45, town.laneLat(e, 0))); traffic.count = 0; traffic.reset(car);
  beams = wipers = false; $('homeNote').textContent = note; setMode('home');
}
function useCar(id) { car.spec = SPECS[id]; world.setCar(id === 'road' ? 'school' : id); if (id !== 'road') timer.use(id); }
// Choosing a circuit car: moving to a card shows that car on the grid.
S.racer = RACERS[S.racer] ? S.racer : 'f1';
function preview(id) { S.racer = id; useCar(id); car.track = track; car.reset(track.length - 14); for (const b of $('cars').children) b.classList.toggle('primary', b.dataset.car === id); }
function openGarage() {
  game = null; hold = hazard = false; exam.ind = 0; shown ??= 0; place('circuit');
  $('cars').replaceChildren(...Object.entries(RACERS).map(([id, c]) => {
    const el = (t, x) => { const e = document.createElement(t); if (x) e.textContent = x; return e; }, b = el('button', c.name); b.className = 'big'; b.dataset.car = id;
    timer.use(id); b.append(el('small', timer.best ? `${c.line} Best lap ${fmt(timer.best.time)}.` : c.line));
    for (const k in c.stats) { const r = el('span'), i = el('i'); r.className = 'stat'; i.style.setProperty('--v', `${c.stats[k] * 100}%`); r.append(k, i); b.append(r); }
    b.onpointerenter = () => b.focus({ preventScroll: true }); b.onclick = () => { S.racer = id; input.save(); startLap(); }; return b;
  }));
  preview(S.racer); setMode('garage'); [...$('cars').children].find((b) => b.dataset.car === S.racer).focus({ preventScroll: true });
}
function leave() { if (mode === 'garage') { goHome(); return; } if (mode === 'setup' && setup.job) return; if (mode === 'test' || mode === 'ride' || mode === 'report') { if (shown == null) goHome(); else setMode('home'); } else if (back === 'menu' && game) setMode('menu'); else setMode('home'); }
function resume() {
  sound.start(); showHud(); if (mode === 'menu' && !(game === 'lap' && grid > 0) && car.speed > 2) wait = 3; else wait = 0; // moving: time to get hands and feet back
  if (game === 'free' && traffic.count !== +S.traffic) traffic.setCount(+S.traffic);
  input.gasFree = wait > 0; $('menuNote').textContent = ''; setMode('drive'); }
function pause(note = '') { $('menuNote').textContent = note; setMode('menu'); }
function restart() { if (game === 'test') startTest(); else if (game === 'free') startFree(); else startLap(); }
function place(p) { world.setPlace(p, p === 'town' && !world.town ? new TownView(town, traffic) : undefined, inTown() ? scene : undefined); world.mode = S.cams[p] ?? world.mode; world.snapCamera(); if (world.town) world.town.nearT = 0; }
function setCam(m) { if (m != null) world.mode = m; S.cams[world.place] = world.mode; input.save(); world.snapCamera(); say(CAMS[world.mode], 1.2); }

function showHud() {
  const t = game === 'test';
  document.querySelector('.times').hidden = game !== 'lap'; $('map').hidden = t; $('exam').hidden = $('xHint').hidden = !t; $('xBar').hidden = game === 'lap'; $('xTime').hidden = $('xCount').hidden = !t; $('xLimit').hidden = false; $('xHint').textContent = ''; $('prnd').hidden = !inTown() || S.gearbox !== 'auto'; $('xFault').hidden = true;
}
function startLap() {
  const again = game === 'lap'; S.last = 'lap'; input.save();
  game = 'lap'; shown = null; exam.ind = 0; lostT = 0; useCar(S.racer); grid = again ? 2 : 3.8; input.roadCar = false; car.track = track; place('circuit');
  car.reset(track.length - 14); timer.reset(); world.snapCamera(); acc = 0; showHud(); say(''); resume();
}

// ---- time of day and weather, for the test and free drive
function conditions() { // dark, wet or foggy: automatic lights and wipers start on, otherwise that is up to the driver
  scene = settle(S.scene.time, S.scene.sky); const n = needs(scene), auto = S.scene.lamps === 'auto'; beams = n.lights && auto; wipers = n.wipers && auto; exam.needs = n;
}
const WARN = { rain: 'Wet road: brake earlier and leave a bigger gap.', fog: 'Fog: slow down until you can stop in the distance you can see.' };
function openRide() { lampKeys(); setMode('ride'); $('fGo').focus({ preventScroll: true }); }
function lampKeys() { for (const e of document.querySelectorAll('.lampKeys')) e.textContent = input.pad ? `Headlights: ${button('lights')}. Wipers: ${button('wipers')}.` : 'Headlights: L. Wipers: K.'; }

// ---- the driving test
function putCar(p) { car.track = roads; car.reset(0); Object.assign(car, { x: p.x, z: p.z, psi: p.psi, y: 0, v: 0 }); car.loc = roads.locate(p.x, p.z); hold = true; }
function startTest() {
  S.last = 'test'; input.save(); game = 'test'; conditions(); shown = null; useCar('road'); input.roadCar = true;
  place('town'); traffic.count = NORMAL; // a test always has the same traffic
  resume(); wait = 0; car.track = roads;
  exam.start(car, { exam: S.test.mode === 'exam', minutes: +S.test.min });
  putCar(exam.safe); traffic.reset(car); world.snapCamera(); acc = 0; showHud(); say(exam.exam ? '' : WARN[scene.sky] || '', 5);
}
function startFree() {
  S.last = 'free'; input.save(); game = 'free'; conditions(); shown = null; lostT = 0; useCar('road'); input.roadCar = true; place('town'); traffic.count = +S.traffic;
  free.start(car); putCar(free.safe); traffic.reset(car); world.snapCamera(); acc = 0; showHud(); resume(); say(WARN[scene.sky] || 'Drive wherever you like. The throttle releases the handbrake.', 4);
}
const ICON = { up: 'M27 50V12M14 25 27 11l13 14', left: 'M40 50V24H14M25 12 13 24l12 12', right: 'M14 50V24h26M29 12l12 12-12 12', ring: 'M27 52V41M27 41a14 14 0 1 1 13-9M34 34l7-3 3 8', park: 'M18 50V8h12a11 11 0 0 1 0 23H18' };
exam.onSay = (es, en, icon) => {
  $('xEs').textContent = es; $('xEn').textContent = S.test.en ? en : '';
  $('xIcon').innerHTML = icon ? `<svg viewBox="0 0 54 60"><path d="${ICON[icon]}" fill="none" stroke="#f4c81d" stroke-width="7"/></svg>` : '';
  if (S.test.voice && !muted) speak(es, S.volume);
};
const SEV = { E: 'Eliminatoria', D: 'Deficiente', L: 'Leve' };
exam.onFault = (f) => {
  if (exam.exam) return;
  const b = document.createElement('b'); b.textContent = `${SEV[f.sev]}: ${f.en}`; $('xFault').replaceChildren(b, f.tip); $('xFault').className = f.sev; $('xFault').hidden = false; faultT = 6;
};
exam.onEnd = (why, v) => {
  const test = exam.exam, done = why === 'end' || why === 'fail', el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  $('rTitle').textContent = !done ? 'Session ended early' : v.pass ? 'Apto: you would pass' : 'No apto: you would fail';
  const seen = exam.looks[1] ? ` You used the look buttons before ${exam.looks[0]} of ${exam.looks[1]} manoeuvres; this is a tip, not a fault, because the game cannot see your eyes.` : '';
  $('rSum').textContent = `${v.E} eliminatoria${v.E === 1 ? '' : 's'}, ${v.D} deficiente${v.D === 1 ? '' : 's'}, ${v.L} leve${v.L === 1 ? '' : 's'} in ${clock(exam.time)} and ${(exam.dist / 1000).toFixed(1)} km.${seen}`;
  $('rList').replaceChildren(...(exam.faults.length ? exam.faults.map((f) => { const a = el('article', f.sev), d = el('div'); d.append(el('b', '', f.es), el('p', '', `${f.en}. ${f.tip}`), el('p', '', `DGT criteria ${f.ref}`)); a.append(el('span', 'sev', SEV[f.sev]), d, el('time', '', clock(f.t))); return a; }) : [el('p', '', 'No faults recorded.')]));
  if (done) { const h = history(); h.push({ d: Date.now(), test, min: S.test.min, pass: v.pass, n: [v.E, v.D, v.L], ids: exam.faults.map((f) => f.id) }); try { localStorage.setItem(HIST, JSON.stringify(h.slice(-20))); } catch { /* private mode */ } }
  game = null; setMode('report'); $('rDone').focus();
  if (S.test.voice && !muted && done) speak(v.pass ? 'Enhorabuena, está usted apto.' : 'Lo siento, no apto.', S.volume);
};
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function history() { try { const h = JSON.parse(localStorage.getItem(HIST)); return Array.isArray(h) ? h : []; } catch { return []; } }
function button(k) { return input.pad ? buttonName(input.pad, input.profile.buttons[k]).replace(/^(Right|Left)/, (w) => w.toLowerCase()) : 'not set'; }
const keyNames = () => ({ ...(input.pad ? { lights: button('lights'), wipers: button('wipers'), left: button('indLeft'), right: button('indRight'), hand: button('handbrake'), up: button('shiftUp'), down: button('shiftDown') } : { lights: 'L', wipers: 'K', left: 'Z', right: 'X', hand: 'Space', up: 'E key', down: 'Q key' }), on: { lights: beams, wipers } });
function openTest() {
  lampKeys();
  const auto = S.gearbox === 'auto', p = input.pad && input.profile.buttons, n = button;
  $('tKeys').textContent = (p ? `Indicators: ${n('indLeft')} and ${n('indRight')}. Look left and right: ${n('lookLeft')} and ${n('lookRight')}. Handbrake: ${n('handbrake')}.` : 'Indicators: Z and X. Look left and right: F and G. Handbrake: Space.') + (auto ? ' To reverse, stop and use the left paddle (Q); right paddle (E) for forward.' : ' You have manual gears selected; choose Automatic in Settings if you cannot use them.');
  const h = history(), by = {}; h.forEach((x) => x.ids?.forEach((i) => { by[i] = (by[i] || 0) + 1; }));
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([i, c]) => `${FAULTS[i]?.[2]} (${c})`);
  $('tHist').textContent = h.length ? `Last ${h.length} sessions: ${h.filter((x) => x.pass).length} passed.${top.length ? ` Most common mistakes: ${top.join(', ')}.` : ''}` : '';
  setMode('test'); $('tGo').focus({ preventScroll: true });
}

function freeStep(dt, st) {
  if (input.take('indLeft')) exam.setInd(-1);
  if (input.take('indRight')) exam.setInd(1);
  car.v = car.speed; traffic.update(dt);
  if (free.update(dt, st) === 'ped') say('Careful! Let the pedestrian cross.', 2);
}
function testStep(dt, st) {
  if (input.take('indLeft')) exam.setInd(-1);
  if (input.take('indRight')) exam.setInd(1);
  car.v = car.speed; traffic.update(dt); exam.update(dt, st);
  if (exam.done) return;
  if (exam.crashed) { exam.crashed = false; putCar(exam.safe); if (exam.phase === 'park') exam.phase = 'drive'; exam.edgeKey = null; exam.entry = null; for (const c of traffic.cars) if (Math.hypot(c.x - car.x, c.z - car.z) < 12) traffic.spawn(c); world.snapCamera(); }
}
function limitSign(v) {
  $('xLimit').textContent = v; $('xLimit').className = car.speed * 3.6 > v + 3 ? 'over' : '';
  $('xMph').textContent = S.units === 'mph' && game === 'free' ? `${Math.round(v * 0.62137)} mph` : '';
}
function testHud(dt) {
  $('xTime').textContent = clock(exam.time);
  const v = verdict(exam.faults); $('xCount').textContent = exam.exam ? 'Exam' : `${v.E} E, ${v.D} D, ${v.L} L`;
  $('xLimit').hidden = exam.exam; limitSign(exam.limit);
  if ((hintT -= dt) <= 0) { hintT = 0.25; $('xHint').textContent = exam.exam || !S.test.hints ? '' : exam.coach(keyNames(), car); }
  if (faultT > 0 && (faultT -= dt) <= 0) $('xFault').hidden = true;
}

$('bDrive').onclick = resume;
$('bTest').onclick = openTest;
$('bLap').onclick = $('bCars').onclick = openGarage; $('gBack').onclick = leave;
$('bFree').onclick = openRide; $('fGo').onclick = startFree; $('fBack').onclick = leave;
$('bRestart').onclick = () => { if (confirmed($('bRestart'), 'Lose this test? Press again')) restart(); };
$('bEnd').onclick = () => exam.finish('quit');
$('tGo').onclick = startTest; $('tBack').onclick = $('rDone').onclick = leave; $('rAgain').onclick = openTest;
for (const [id, k] of [['tMode', 'mode'], ['tMin', 'min']]) { $(id).value = S.test[k]; $(id).onchange = (e) => { S.test[k] = e.target.value; input.save(); }; }
for (const [id, k] of [['tEn', 'en'], ['tVoice', 'voice'], ['tHints', 'hints']]) { $(id).checked = S.test[k]; $(id).onchange = (e) => { S.test[k] = e.target.checked; input.save(); if (k === 'voice' && e.target.checked && !hasSpanish()) $('tKeys').textContent = 'No Spanish voice was found on this PC, so instructions will appear as text only.'; }; }
$('bSetup').onclick = $('bSetup2').onclick = () => setMode('setup');
$('bOpts').onclick = $('bOpts2').onclick = () => setMode('settings');
$('sDone').onclick = $('oDone').onclick = leave; $('bHome').onclick = () => { if (confirmed($('bHome'), 'Lose this test? Press again')) goHome(); };
$('bFull').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
S.traffic ??= '15';
for (const [id, k] of [['oSteer', 'citySteer'], ['oTraffic', 'traffic'], ['fTraffic', 'traffic']]) { if (id === 'fTraffic') $(id).innerHTML = $('oTraffic').innerHTML; $(id).value = S[k]; $(id).onchange = (e) => { S[k] = e.target.value; input.save(); $('fTraffic').value = $('oTraffic').value = S.traffic; }; }
const scenes = document.querySelectorAll('[data-scene]'), showScene = () => { for (const e of scenes) e.value = S.scene[e.dataset.scene]; }; showScene(); // the test and free drive share these
for (const e of scenes) e.onchange = () => { S.scene[e.dataset.scene] = e.value; input.save(); showScene(); };
S.gfx ??= 'high'; $('oGfx').value = S.gfx; world.setQuality(S.gfx === 'high'); $('oGfx').onchange = (e) => { S.gfx = e.target.value; world.setQuality(S.gfx === 'high'); input.save(); };
$('oGear').value = S.gearbox; $('oUnits').value = S.units; $('oVol').value = S.volume; $('oAids').checked = S.aids;
$('oGear').onchange = (e) => { S.gearbox = e.target.value; input.save(); };
$('oUnits').onchange = (e) => { S.units = e.target.value; input.save(); };
$('oVol').oninput = (e) => { S.volume = +e.target.value; muted = false; input.save(); };
$('oAids').onchange = (e) => { S.aids = e.target.checked; input.save(); };
document.addEventListener('fullscreenchange', () => { $('bFull').textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen'; });
addEventListener('resize', frameView);
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'drive') pause('Paused while you were away.'); });

// ---- minimap: the outline is drawn once, the car every frame
const map = $('map').getContext('2d'), base = document.createElement('canvas'); base.width = base.height = 360;
const xs = track.p.map((p) => p.x), zs = track.p.map((p) => p.z);
const x0 = Math.min(...xs), z0 = Math.min(...zs), span = Math.max(Math.max(...xs) - x0, Math.max(...zs) - z0), k = 310 / span;
const ox = (360 - (Math.max(...xs) - x0) * k) / 2, oz = (360 - (Math.max(...zs) - z0) * k) / 2;
const mx = (x) => 360 - (ox + (x - x0) * k), mz = (z) => 360 - (oz + (z - z0) * k);
{
  const g = base.getContext('2d'); g.lineJoin = 'round';
  for (const [w, c] of [[15, '#14171acc'], [7, '#f4f2ec']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); track.p.forEach((p) => g.lineTo(mx(p.x), mz(p.z))); g.closePath(); g.stroke(); }
  const a = track.p[0]; g.save(); g.translate(mx(a.x), mz(a.z)); g.rotate(-a.psi); g.fillStyle = '#14171a'; g.fillRect(-11, -2.5, 22, 5); g.restore();
}

function hud(st) {
  const f = Math.min(1, car.rpm / car.spec.redline);
  const mph = S.units === 'mph' && game !== 'test'; // Spanish limits are in km/h, so the test always is
  $('speed').textContent = Math.round(car.speed * (mph ? 2.23694 : 3.6)); $('unit').textContent = mph ? 'mph' : 'km/h';
  const auto = inTown() && S.gearbox === 'auto', sel = hold ? 'P' : car.gear < 0 ? 'R' : 'D';
  $('gear').textContent = auto ? sel : car.gear < 0 ? 'R' : car.gear || 'N';
  if (auto) for (const el of $('prnd').children) el.className = el.textContent === sel ? 'on' : '';
  $('aL').className = (hazard || exam.ind < 0) && blinkOn ? 'on' : ''; $('aR').className = (hazard || exam.ind > 0) && blinkOn ? 'on' : '';
  $('hud').classList.toggle('inside', world.mode === 1 && !(game === 'lap' && S.racer === 'f1')); // the dashboard already shows speed, gear and arrows
  $('rpm').style.transform = `scaleX(${f})`; $('rpm').className = f > 0.92 ? 'hot' : '';
  if (inTown()) $('gmode').textContent = { auto: 'Automatic', paddles: 'Paddles', h: 'H-pattern' }[S.gearbox] + (muted ? ', muted' : '');
  else $('gmode').textContent = { auto: 'Automatic', paddles: 'Paddles', h: 'H-pattern' }[S.gearbox] + (S.aids ? '' : ', aids off') + (muted ? ', muted' : '');
  if (game === 'lap') {
  $('tNow').textContent = timer.running ? fmt(timer.time) : '0:00.000';
  const d = timer.delta; $('tDelta').textContent = d == null ? '' : `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}`; $('tDelta').className = `delta ${d >= 0 ? 'up' : 'dn'}`;
  $('tLap').textContent = timer.lap || '–'; $('tLast').textContent = timer.last ? fmt(timer.last) : '–'; $('tBest').textContent = timer.best ? fmt(timer.best.time) : '–';
  }
  $('iSteer').style.left = `${50 + st.steer * 48}%`;
  for (const [id, v] of [['iThr', st.throttle], ['iBrake', st.brake], ['iClutch', st.clutch]]) $(id).style.transform = `scaleY(${v})`;
  if (game === 'test') return;
  if (game === 'free') { free.drawMap(map); const w = town.where(car.x, car.z, car.psi); if (w.edge) limitSign(town.limitAt(w.edge, w.u)); return; }
  map.clearRect(0, 0, 360, 360); map.drawImage(base, 0, 0);
  map.fillStyle = '#d4541a'; map.strokeStyle = '#fff'; map.lineWidth = 3; map.beginPath(); map.arc(mx(car.x), mz(car.z), 9, 0, 7); map.fill(); map.stroke();
}

function menuDevice() {
  const pad = input.pad; let html, warn = false;
  if (pad && input.ready) html = [isG29(pad.id) ? 'Logitech G29' : pad.id, ' connected. Options pauses and resumes.'];
  else if (pad) { html = ['Your controller', ' needs assigning first: open Wheel setup.']; warn = true; }
  else if (input.lost) { html = ['Wheel disconnected.', ' Plug it back in and it will be picked up again.']; warn = true; }
  else if (input.blocked) { html = ['Steering wheels are blocked here.', ' The site showing this page does not allow them. The keyboard still works.']; warn = true; }
  else html = ['No wheel yet.', ' Press any button on it so the browser can see it, or use the keyboard.'];
  if (pad && input.ready && input.profile.buttons.pause == null) html[1] = ' connected.';
  // A worn or loose pedal can report "fully pressed" with nobody touching it.
  if (!(pad && input.ready && input.pedal('throttle') > 0.95)) stuckAt = performance.now();
  if (performance.now() - stuckAt > 4000) { html = ['Your throttle pedal reads as fully pressed.', ` If your foot is off it, tap it a few times and check its cable.${S.gearbox === 'auto' && input.profile.axes.clutch ? ' Wheel setup can use the clutch pedal instead.' : ''}`]; warn = true; }
  const t = html.join(''), help = pad && input.ready && input.profile.buttons.handbrake != null ? `On the wheel: paddles or D-pad to move, ${button('handbrake')} to select, ${button('reset')} to go back.` : '';
  for (const el of document.querySelectorAll('#home .device, #menu .device')) if (el.textContent !== t) { const b = document.createElement('b'); b.textContent = html[0]; el.replaceChildren(b, html[1]); el.classList.toggle('warn', warn); }
  for (const el of document.querySelectorAll('.padhelp')) if (el.textContent !== help) el.textContent = help;
}

// Menus from the wheel: move, change a setting, select, go back.
function menuPad() {
  const hit = (n) => input.pressed.has(n) && input.held[n], fire = (el) => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }; // held: presses from the keyboard do not count
  const step = (hit('navDown') || hit('shiftUp') ? 1 : 0) - (hit('navUp') || hit('shiftDown') ? 1 : 0), side = (hit('navRight') ? 1 : 0) - (hit('navLeft') ? 1 : 0), ok = hit('handbrake');
  if (hit('reset') && mode !== 'home') { if (mode === 'menu') resume(); else leave(); return; }
  if (!step && !side && !ok) return;
  document.body.classList.add('pad');
  const list = [...$(mode).querySelectorAll('button, select, input, summary')].filter((e) => !e.disabled && e.offsetParent), at = list.indexOf(document.activeElement), el = list[at];
  const value = el?.tagName === 'SELECT' || el?.type === 'range';
  if (step || (side && !value)) { const n = list[at < 0 ? 0 : (at + (step || side) + list.length) % list.length]; n?.focus(); n?.scrollIntoView({ block: 'nearest' }); return; }
  if (!el) return;
  if (el.tagName === 'SELECT') { el.selectedIndex = (el.selectedIndex + (side || 1) + el.options.length) % el.options.length; fire(el); }
  else if (el.type === 'range') { if (side) { if (side > 0) el.stepUp(); else el.stepDown(); fire(el); } } else if (ok) el.click();
}
addEventListener('pointerdown', () => document.body.classList.remove('pad'));

function tick(dt, now) {
  const hadPad = !!input.pad, st = input.poll(dt, car.speed);
  if (hadPad && input.lost && mode === 'drive' && input.usedWheel) pause('Paused because the wheel was unplugged.');
  if (input.take('mute')) muted = !muted;

  if (mode === 'drive') {
    if (input.take('pause')) { input.pressed.clear(); pause(); return st; }
    if (input.take('restart')) { if (game === 'test') { pause('Restart starts the test from the beginning.'); return st; } restart(); }
    if (wait > 0) { // everything holds still until the countdown ends
      wait -= dt; input.pressed.clear(); say(wait > 0 ? String(Math.ceil(wait)) : '', 0.3); hud(st);
      sound.update(car, 0, 0, false); world.update(car, st, 0, view(st)); return st;
    }
    if (input.take('camera')) { world.cycle(1); setCam(); }
    if (input.take('cameraBack')) { world.cycle(-1); setCam(); }
    for (let i = 0; i < 8; i++) if (input.take('cam' + (i + 1))) setCam([1, 2, 4, 0, 3, 5, 6, 7][i]);
    if (input.take('reset')) { // back on the road
      if (game === 'free') { putCar(free.safe); free.last = null; }
      else if (game === 'test') { if (!exam.exam) { putCar(exam.safe); exam.edgeKey = null; exam.entry = null; } }
      else { const run = { ...timer }; car.reset(car.s); Object.assign(timer, run); }
      if (!exam.exam || game !== 'test') { lostT = 0; world.snapCamera(); }
    }
    if (input.take('shiftUp')) car.shift(1, S.gearbox);
    if (input.take('shiftDown')) car.shift(-1, S.gearbox);
    if (input.held.indLeft && input.held.indRight && (input.pressed.has('indLeft') || input.pressed.has('indRight')) || input.pressed.has('hazard')) { // both stalks together, or H
      for (const n of ['indLeft', 'indRight', 'hazard']) input.take(n); { hazard = !hazard; exam.ind = 0; }
    }
    if (input.take('lights') && inTown()) { beams = !beams; say(beams ? 'Headlights on' : 'Headlights off', 1.2); }
    if (input.take('wipers') && inTown()) { wipers = !wipers; say(wipers ? 'Wipers on' : 'Wipers off', 1.2); }
    st.lights = beams; st.wipers = wipers;
    if (inTown()) { // the parking brake stays on when pressed at a standstill, and the throttle releases it
      const hb = input.take('handbrake'); if (hb && car.speed < 1.5) hold = !hold;
      if (hold && st.throttle > 0.1 && !st.gasStuck) hold = false;
      st.handbrake = car.speed < 1.5 ? +hold : st.handbrake;
    } else {
      input.take('handbrake'); hold = false; // on the circuit it only works while held
      if (input.take('indLeft')) exam.setInd(-1); if (input.take('indRight')) exam.setInd(1); exam.cancelInd(st.steer);
    }
    blinkT = hazard || exam.ind ? blinkT + dt : 0; const lit = (hazard || exam.ind !== 0) && blinkT % 0.75 < 0.4; if (lit !== blinkOn) { blinkOn = lit; sound.tick(lit); }
    if (inTown() && st.brake > 0.3 && st.throttle > 0.95) input.gasFree = false; // a pedal stuck wide open: braking wins, and the throttle counts again once it has been released
    const kb = st.kbBrake || st.kbThrottle || !input.pad;
    if (st.gasStuck) say(`The throttle reads as fully pressed. Lift your foot and tap the pedal.${S.gearbox === 'auto' && input.profile?.axes.clutch ? ' Still stuck? In Wheel setup you can use the clutch pedal instead.' : ' Still stuck? Open Wheel setup.'}`, 0.3);
    if (S.gearbox === 'auto') st.clutch = 0; // automatic needs only throttle and brake
    if (S.gearbox === 'h' && !st.hGear && st.throttle > 0.3 && car.speed < 1) say('In neutral. Pick a gear, or choose Automatic in Settings.', 0.5);
    const c = { ...st, keyReverse: kb ? st.kbBrake : undefined, keyForward: st.kbThrottle };
    if (game === 'lap' && grid > 0) { // on the grid: five red lights, then they all go out
      grid -= dt; Object.assign(c, { throttle: 0, brake: 1, keyReverse: undefined }); const n = Math.min(5, grid > 2 ? Math.floor((3.8 - grid) / 0.6) : Math.floor((2 - grid) / 0.3)); [...$('lights').children].forEach((e, i) => { e.className = i < n ? 'on' : ''; });
      if (grid <= 0) say('Go!', 1.5);
    }
    $('lights').hidden = !(game === 'lap' && grid > 0);
    const opt = inTown() ? { ...S, aids: true, power: 0.34, calm: true, wet: scene.sky === 'rain' } : S;
    acc = Math.min(acc + dt, 0.1);
    while (acc >= STEP) {
      acc -= STEP; car.step(STEP, c, opt);
      if (inTown()) continue;
      const ev = timer.update(car.s, STEP);
      if (ev === 'lap') say(`Lap ${fmt(timer.last)}`, 4); else if (ev === 'best') say(`Best lap! ${fmt(timer.last)}`, 5);
    }
    if (game === 'free') freeStep(dt, st);
    if (game === 'test') { testStep(dt, st); if (mode !== 'drive') return st; testHud(dt); }
    const off = game === 'lap' ? car.grass > 0.5 && !(grid > 0) : game === 'free' && !town.isRoad(car.x, car.z);
    lostT = off && car.speed < 4 ? lostT + dt : 0;
    if (lostT > 2) say(`Stuck? Press ${input.pad && input.profile.buttons.reset != null ? button('reset') : 'T'} to get back on the road.`, 0.3);
    wrongT = game === 'lap' && car.wrongWay && car.gear > 0 ? wrongT + dt : 0;
    if (wrongT > 1) say('Wrong way', 0.3);
    if ((msgT -= dt) <= 0) $('msg').textContent = '';
    const buzz = (car.kerb * 0.25 + car.grass * 0.12) * Math.min(1, car.speed / 15) * Math.sin(now * 0.12);
    ffb.update(car.align + buzz, S.ffb, now);
    hud(st);
  } else {
    if (mode === 'setup') setup.update(dt, st); else { menuDevice(); menuPad(); }
    const pick = mode === 'garage' && document.activeElement?.dataset.car; if (pick && pick !== S.racer) preview(pick);
    if (mode !== 'drive' && input.take('pause')) { if (mode === 'menu') resume(); else if (mode !== 'home') leave(); }
    input.pressed.clear();
  }
  sound.rain = inTown() && scene.sky === 'rain';
  sound.update(car, st.throttle, muted ? 0 : S.volume, mode === 'drive');
  world.update(car, st, mode === 'drive' ? dt : 0, view(st));
  return st;
}
function view(st) {
  return { units: game === 'test' ? 'kmh' : S.units, ind: exam.ind || 0, show: shown, blink: blinkOn, waiting: game === 'lap' && grid > 0, hazard, hold, auto: S.gearbox === 'auto', beams, wipers, keySwap: !inTown() && S.gearbox === 'auto' && (st.kbBrake || st.kbThrottle || !input.pad) };
}

let prev = performance.now();
function frame(now) {
  const dt = Math.min(0.1, Math.max(0, (now - prev) / 1000)); prev = now;
  tick(dt, now); world.render();
  requestAnimationFrame(frame);
}
ffb.restore().catch(() => {});
requestAnimationFrame(() => setTimeout(() => { goHome(); tick(0, 0); world.render(); $('boot').hidden = true; prev = performance.now(); requestAnimationFrame(frame); })); // let the title appear before the town is built

// Handy from the console, and used for testing.
window.wheeldrive = { track, car, timer, input, world, ffb, setup, town, traffic, exam, free, startFree, startTest, startLap, tick, get game() { return game; }, get mode() { return mode; } };
