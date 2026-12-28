import { Input, buttonName, defaultProfile, deviceName, isG29, isGamepad } from './input.js';
import { Car } from './physics.js';
import { World, CAMS } from './world.js';
import { Sound, prepare } from './audio.js';
import { ForceFeedback } from './ffb.js';
import { Setup } from './setup.js';
import { Town } from './town.js';
import { Traffic, NORMAL } from './traffic.js';
import { FreeDrive } from './free.js';
import { TownView } from './townview.js';
import { DESTINATIONS } from './destinations.js';
import { refuge } from './refuge.js';
import { SORTS, TOWNS, district, farEnd, heading, isTrip, wayTo } from './places.js';
import { City, CityGps, CityTraffic } from './city.js';
import { CityView } from './cityview.js';
import { Motorway, MotorwayCrash, MotorwayFree, MotorwayGps, MotorwayTraffic, SIDES } from './motorway.js';
import { MotorwayView } from './motorwayview.js';
import { Exam, FAULTS, LESSONS, lessonFor, verdict } from './exam.js';
import { GRIP, needs, settle } from './weather.js';
import { Gps, ICON, PLACES, near as metres, units } from './gps.js';
import { Crash } from './crash.js';
import { SPECS } from './specs.js';
import { Basics, STEPS } from './basics.js';
import { Cruise } from './cruise.js';
import { DRILLS, Drill, drawPlan, plan, stars } from './yard.js';
import { TIPS } from './tips.js';
import { CHAPTERS, PART, PHRASES, chapter, keyPic, nextChapter, picture, padPic, wheelPic } from './tutorial.js';
import { Drivers, MOST, own, shared, fit, okLessons, okTests, addLessons, addTests, readDrivers } from './drivers.js';
import { answers, fits, shuffle } from './checks.js';
import { lightUp, padChart, wheelChart } from './diagram.js';
import { Dash } from './dash.js';
import { speak, hush, hasVoice, setVoice, voicesFor, natural, label as voiceName, onVoices, talking } from './voice.js';

const $ = (id) => document.getElementById(id);
const input = new Input();
const S = input.settings, sound = new Sound(), ffb = new ForceFeedback(input.settings.ffb), setup = new Setup(input, ffb);
S.test = { mode: 'practice', min: '4', en: true, voice: true, hints: true, map: true, checks: 'exam', ...S.test };
S.seat = Object.fromEntries(Object.entries({ h: [0, -0.08, 0.08], d: [0, -0.12, 0.15], view: [64, 50, 85] }).map(([k, [v, a, b]]) => { const x = S.seat?.[k]; return [k, x >= a && x <= b ? x : v]; }));
S.spots = S.spots && typeof S.spots === 'object' ? S.spots : {}; S.startAt ??= 'last'; S.text ??= 'normal'; // where free drive stopped in each place
S.car = SPECS[S.car] && S.car !== 'road' ? S.car : 'petrol'; S.dest ??= 'none'; S.gpsVoice ??= 'es'; if (S.gpsVoice === true) S.gpsVoice = 'es'; else if (!S.gpsVoice) S.gpsVoice = ''; if (S.test?.voice === true) S.test.voice = 'es'; else if (S.test && !S.test.voice) S.test.voice = '';
let town = new Town(), roads = town.asTrack(), traffic = new Traffic(town), gps = new Gps(town), crash = new Crash(town, traffic), here = 'town'; // whichever place is in use
const exam = new Exam(town, traffic), car = new Car(roads); let free = new FreeDrive(town, traffic, exam);
const CITIES = { ...Object.fromEntries(Object.entries(TOWNS).map(([k, t]) => [k, t.name])), apv: 'Dirección Valencia', apc: 'Dirección Castellón' }, WAYS = { apv: 'Motorway: Castellón to Valencia', apc: 'Motorway: Valencia to Castellón' }, realms = { town: { town, roads, traffic, gps, crash, free, view: null } };
S.city = CITIES[S.city] ? S.city : 'town';
const HIST = 'wheeldrive.tests.v1', LESS = 'wheeldrive.lessons.v1';
let game = null, faultT = 0; // game: null, 'test' or 'free'
const gears = () => (car.spec.motor ? 'auto' : S.gearbox); // electric and hybrid cars have no gears to change
const inTown = () => game === 'test' || game === 'free';
const STEP = 1 / 240;
S.scene = { time: 'day', sky: 'clear', lamps: 'auto', ...S.scene };
let beams = false, wipers = false, scene = settle('day', 'clear'); // headlights, wipers, and the time and weather of this drive
let crashT = 0, wrecked = false, navT = 0, jam = 0; // seconds left of a crash in the test, whether anything needs mending, screen refresh clock, seconds spent pushing against something
let street = null, nameT = 0, mapT = 0; // street name on screen, how long a new one has waited, and a switch: the map is drawn every other frame
let hold = false, hazard = false, blinkOn = false, hintT = 0; // parking brake latched, hazard lights on, indicator phase
let shown = null, back = 'home', blinkT = 0, wait = 0, lostT = 0, sure = null, awake = null; // shown: 0 on the home screen, null while a drive is on (its camera never moves: that made the player feel sick); back: where Done returns to wait: countdown after a pause; lostT: seconds spent off the road; sure: the button waiting for a second press; awake: keeps the screen on
const cruise = new Cruise(); let swap = false, picking = null, basics = null, tutor = null, card = null, cardFrom = null, cruiseT = 0, dialT = 0; // basics: the first lesson, while it is on; cruiseT: seconds at motorway speed without cruise control; dialT: until when turning the dial is ignored
let kept = null, spotT = 0, slowT = 0, eased = false; // kept: the report to go back to after another go at one mistake; spotT: clock for saving the place; slowT: seconds of stutter; eased: graphics turned down by themselves
let drop = null, bothT = 0; // waiting for a dropped wheel to come back; seconds with throttle and brake both down
let stuckAt = performance.now(); // since when the throttle has read as fully pressed in the menus
let world, mode = 'boot', acc = 0, msgT = 0, muted = false;

try { world = new World($('view')); } catch (e) {
  $('boot').hidden = true; $('home').hidden = false; $('homeNote').textContent = 'This browser could not start 3D graphics (WebGL). Turn on hardware acceleration, or try Chrome or Edge.';
  $('bTest').disabled = $('bFree').disabled = true; throw e;
}

function say(text, secs = 2.5) { $('msg').textContent = text; $('msg').className = /^\d$/.test(text) ? 'count' : ''; msgT = secs; }

// Pages inside a menu. Only the open page's tab can be focused, so the list of tabs is a single stop on the way round with the wheel.
const tabsOf = (m) => [...$(m).querySelectorAll('.tabs button')].filter((b) => !b.hidden);
function showTab(m, i) {
  const all = [...$(m).querySelectorAll('.tabs button')]; if (!all.length) return; $(m).dataset.tab = i;
  all.forEach((b, k) => { b.setAttribute('aria-selected', k === i); b.tabIndex = k === i ? 0 : -1; }); $(m).querySelectorAll('.pane').forEach((p, k) => { p.hidden = k !== i; }); $(m).querySelector('.body').scrollTop = 0;
}
function turnPage(m, d) { const l = tabsOf(m), all = [...$(m).querySelectorAll('.tabs button')]; if (l.length < 2 || !l[0].offsetParent) return; const b = l[(l.findIndex((x) => x.tabIndex === 0) + d + l.length) % l.length]; b.click(); b.focus(); }
const PANELS = ['home', 'menu', 'settings', 'setup', 'test', 'ride', 'report', 'learn', 'brief', 'who', 'checks', 'yard'];
function setMode(m) {
  if ((m === 'setup' || m === 'settings') && (mode === 'home' || mode === 'menu')) back = mode;
  if (mode && mode !== 'drive' && mode !== m) markSpot(mode);
  mode = m; input.capture = m === 'drive'; input.pressed.clear();
  if (m === 'menu') $('menu').querySelectorAll('.tabs button')[1].hidden = game !== 'free' || !!basics;
  if (m !== 'drive') showTab(m, 0);
  for (const p of PANELS) $(p).hidden = m !== p;
  if (m !== 'menu') drop = null;
  unsure(); keepAwake(m === 'drive'); document.body.classList.toggle('driving', m === 'drive');
  for (const e of document.querySelectorAll('.quiet')) e.hidden = S.volume > 0 && !muted;
  $('hud').hidden = m !== 'drive';
  frameView();
  if (m !== 'drive') { ffb.stop(); hush(); }
  if (m === 'setup') setup.open();
  if (picking) closePick(false);
  if (m === 'menu') {
    $('mCar').value = S.car; $('mCarNote').textContent = SPECS[S.car].note;
    $('bEnd').hidden = game !== 'test'; const ag = game === 'free' && !basics && !trip && free.again; $('bAgain').hidden = !ag; if (ag) $('bAgain').textContent = `Try that again: ${ag.name}`; listKeys(); const on = skipSpot(); $('bSkip').hidden = !on && !basics?.step; if (basics?.drill) { $('bSkip').hidden = false; $('bSkip').textContent = 'Choose another exercise'; } else if (basics) $('bSkip').textContent = 'Skip this step'; else if (on) $('bSkip').textContent = `Skip ahead, close to ${gps.dest.en.replace(/^Exit/, 'exit')}`; $('bDrive').focus({ preventScroll: true });
  }
  if (m === 'home') {
    $('bWho').textContent = `${/^driver/i.test(drivers.me.name) ? '' : 'Driver: '}${drivers.me.name}`;
    const h = history().filter((x) => !x.early), ok = h.filter((x) => x.pass).length;
    $('hTest').textContent = h.length ? `Passed ${ok} of your last ${h.length} session${h.length === 1 ? '' : 's'}` : 'Town traffic, an examiner and DGT marking';
    const did = lessons(), n = nextChapter(did); $('hLearn').textContent = !n ? 'All chapters finished. Go back to any of them' : Object.keys(did).length ? `Next: ${n.name}` : 'New here? Learn to drive step by step';
    const got = DRILLS.reduce((n, d) => n + best(d.id), 0); $('hYard').textContent = got ? `${got} of ${DRILLS.length * 3} stars` : 'Parking and reversing, with no traffic';
    carryOn(); $('bGo').focus({ preventScroll: true });
  }
  if (m === 'setup') $('sDone').focus({ preventScroll: true });
  if (m === 'settings') listKeys();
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
function frameView() { world.frameForMenu(shown != null); } // only the home screen's car makes room for the menu: shifting the view of a paused drive made the player feel sick
// The home screen: the same car, standing in an empty avenue.
function goHome(note = '') {
  if (swap) changeCar();
  trip = null; $('away').hidden = true; cruise.stop();
  if (game === 'test') note ||= keepTest(); keepSpot(); note ||= game === 'free' && !basics ? tallyText('Your last drive:') : '';
  const work = game === 'free' && !basics && tally?.m >= 200 ? Object.entries(tally.slips).sort((a, b) => b[1] - a[1]).map(([k]) => Object.values(TIPS).find((t) => t[1] === k)?.[2]).find(Boolean) : null; practise($('bWork'), work, 'Practise this: ');
  useRealm('town'); game = basics = tutor = null; hold = hazard = false; exam.ind = 0; shown = 0; place(); world.town.yard.show(null); mend(); gps.go('none');
  const e = town.edges.find((q) => q.id === 'A1B1'); putCar(town.point(e, 1, e.len * 0.45, town.laneLat(e, 0))); traffic.count = traffic.risk = 0; traffic.reset(car);
  beams = wipers = false; $('homeNote').textContent = note; setMode('home');
}
// One press starts what you did last, with the same choices.
const picked = (id) => $(id).selectedOptions[0]?.textContent || '';
function carryOn() {
  const D = S.last === 'yard' && (DRILLS.find((d) => d.id === S.yard) || DRILLS[0]); if (D) { $('bGo').hidden = false; $('gName').textContent = 'Carry on in the yard'; $('gWhat').textContent = `${D.name}, ${picked('fCar')}`; return; }
  const t = S.last === 'test', L = LESSONS[S.test.mode]; $('bGo').hidden = false;
  $('gName').textContent = t ? L ? `Lesson: ${L.name}` : S.test.mode === 'exam' ? 'Start another exam' : 'Practise the test again' : S.last ? 'Carry on driving' : 'Start driving';
  $('gWhat').textContent = [t ? '' : S.city === 'town' ? 'Practice town' : WAYS[S.city] || CITIES[S.city], picked('fCar'), S.scene.time === 'random' ? 'any time' : picked('fTime').toLowerCase(), S.scene.sky === 'random' ? 'any weather' : picked('fSky').toLowerCase()].filter(Boolean).join(', ');
}
let accident = null; // someone was knocked down, or a hard crash: the car stops, and you see what happened
const WHO = { child: 'You hit a child.', person: 'You hit a pedestrian.', cyclist: 'You hit a cyclist.', scooter: 'You hit an e-scooter rider.', dog: 'You hit a dog.' };
function startAccident(kind, v, hit) {
  if (accident) return; accident = { kind, hit, t: 0 }; bumped(); const kmh = Math.round(v * 3.6), person = !['dog', 'crash', 'scrape'].includes(kind);
  $('aTitle').textContent = person ? 'ATROPELLO' : 'COLISIÓN'; $('aWhat').textContent = kind === 'crash' ? `You crashed at ${kmh} km/h.` : WHO[kind]; $('aTip').textContent = person ? `You were doing ${kmh} km/h. In the driving test this is an instant fail. In real life: make the area safe, call 112, then help.` : 'Slow down earlier and leave more space.';
  if (kind === 'scrape') { $('aWhat').textContent = `You wrecked the car along the ${town.next ? 'barrier' : 'wall'}.`; $('aTip').textContent = 'Look far ahead, and steer gently back to the middle of your lane as soon as you drift.'; } $('accident').className = ''; $('accident').hidden = false; if (person) sound.crash(Math.min(5, v)); gps.pause = Math.max(gps.pause || 0, 0);
}
function accidentStep(dt) { // returns true while it lasts
  if (!accident) return false; traffic.update(dt); bump(dt); accident.t += dt; if (accident.t > 5.4) $('accident').className = 'dark'; return accident.t < 5.9;
}
function endAccident() { accident = null; $('accident').className = 'clear'; setTimeout(() => { if (!accident) $('accident').hidden = true; }, 500); traffic.hz.tidy(); }
function mend() { if (trip && !trip.moved) { trip = null; $('away').hidden = true; } if (accident) { accident = null; traffic.hz.tidy(); $('accident').hidden = true; } crashT = jam = 0; exam.crashed = false; exam.contact = null; if (wrecked) { wrecked = false; crash.reset(); world.mend(); } }
// Real cities are loaded the first time they are chosen; everything else uses the practice town.
const recent = []; // real towns, the last one used first: each takes about 100 MB, so only two stay loaded
function tidyRealms(id) {
  recent.splice(0, recent.length, id, ...recent.filter((k) => k !== id)); const views = () => [...new Set(Object.values(realms).map((r) => r.view).filter(Boolean))];
  for (const k of recent.slice(2)) if (k !== here && realms[k]) { const v = realms[k].view; delete realms[k]; recent.splice(recent.indexOf(k), 1); world.drop(v, views()); }
}
function useRealm(id) { if (id !== 'town' && !(id in SIDES)) tidyRealms(id); if (here === id) return; mend(); here = id; ({ town, roads, traffic, gps, crash, free } = realms[id]); town.face?.(id); world.sky.renderOrder = town.next ? -50 : 0; } // behind the hills on the horizon
async function loadCity(id, quiet) { // quiet: ahead of time, so the view stays as it is
  const way = id in SIDES, r = await whole(`cities/${way ? 'motorway' : id}.json`); if (!r.ok) throw new Error(`The map did not load (${r.status}).`); const d = await r.json(); if (!quiet || !realms.town.view) place(); await new Promise((q) => setTimeout(q, 0)); if (quiet && busy()) throw new Error('No map is built while the car is moving.');
  if (way) { const t = new Motorway(d), tr = new MotorwayTraffic(t), g = new MotorwayGps(t), c = new MotorwayCrash(t, tr); g.onSay = satnavSays; t.face(id); for (const k in SIDES) realms[k] = { town: t, roads: t.asTrack(), traffic: tr, gps: g, crash: c, free: new MotorwayFree(t, tr, exam), view: realms.apv?.view || new MotorwayView(t, tr, realms.town.view) }; return; }
  const t = new City(d), tr = new CityTraffic(t), g = new CityGps(t), c = new Crash(t, tr); g.onSay = satnavSays; const v = new CityView(t, tr, realms.town.view); c.posts(v.solid.filter(([x, z, r]) => t.clear(x, z, 0.92 + r))); for (const w of v.walls) c.wall(...w); for (const p of t.shore) p.forEach((a, i) => { const b = p[i + 1]; if (!b) return; const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 8); for (let j = 0; j < n; j++) { const f = (j + 0.5) / n; c.wall(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[0] - a[0], b[1] - a[1]), L / n / 2, 0.4); } }); // nobody drives into the sea
  realms[id] = { town: t, roads: t.asTrack(), traffic: tr, gps: g, crash: c, free: new FreeDrive(t, tr, exam), view: v };
}
// The maps a drive will roll into: the motorway next to a town, and the town at the other end. They are built before you
// set off, so that the car never has to stop for them.
function goalTown() { if (!(S.city in SIDES)) return S.dest === 'round' ? farEnd(S.city) : wayTo(S.dest); const T = realms[S.city]?.town, m = /^x(\d+)$/.exec(S.dest); return T && (m ? T.townOf(T.edges[SIDES[S.city]].slips[+m[1]]) : S.dest === 'end' ? (S.city === 'apv' ? 'valencia' : 'castellon') : null); }
const missing = () => (S.city === 'town' ? [] : [S.city, 'apv', goalTown()].filter((k) => k && !realms[k]));
const busy = () => mode === 'drive' && car.speed > 0.5; // building a map takes a second or two: never while the car is moving
let building = null;
function loadAhead(quiet) { return (building = (building || Promise.resolve()).catch(() => {}).then(() => buildAhead(quiet)).finally(() => { building = null; })); }
function loadText(what, n, of) { const b = $('fGo'); if (b.disabled && mode === 'ride') { b.textContent = of > 1 ? `Loading ${what}… ${n} of ${of}` : `Loading ${what}…`; b.style.setProperty('--done', `${Math.round((n - 0.5) / of * 100)}%`); } }
async function buildAhead(quiet) {
  const main = S.city, todo = missing().length, step = async () => { const k = missing()[0], n = todo - missing().length + 1; if (k) loadText(k in SIDES ? 'the motorway' : TOWNS[k]?.name || 'the map', n, todo); await new Promise((q) => setTimeout(q, 30)); }; const views = []; await step(); if (!realms[main]) { await loadCity(main, quiet); views.push([realms[main].view, world.prepare(realms[main].view)]); }
  try { for (const k of missing()) { if (quiet && busy() || S.city !== main) return; await step(); await loadCity(k, true); if (!(k in SIDES)) { tidyRealms(k); tidyRealms(main in SIDES ? recent[1] || k : main); } if (k in SIDES && !(main in SIDES)) { const R = realms[k], goal = goalTown(), T = R.town; T.face(heading(main, goal || farEnd(main))); const p = T.enter(main, goal, realms[main].town.way.edge.c > 5, 0, 0); R.traffic.count = 0; R.traffic.reset({ ...p, v: 0, vx: 0, speed: 0 }); R.view.update(0); } views.push([realms[k].view, world.prepare(realms[k].view)]); }
    for (const [view, ready] of views) { await ready; if (quiet && busy()) return; if (view.group.parent) world.warm(view); } } catch (e) { console.warn(e); } // the trip then waits for its map at the edge of town
}
function leaveNow() { if (mode === 'checks') { quiz.back(); return; } if (mode === 'brief') { hush(); if (cardFrom === 'test') openTest(); else if (cardFrom === 'yard') openYard(); else openLearn(); return; } if (mode === 'learn' || mode === 'who') { setMode('home'); return; } if (mode === 'setup' && setup.job) return; if (mode === 'test' || mode === 'ride' || mode === 'report' || mode === 'yard') { if (shown == null) goHome(); else setMode('home'); } else if (back === 'menu' && game) setMode('menu'); else setMode('home'); }
// Going back puts you on what you had chosen, not at the top again.
const spot = {}, stops = (m) => [...$(m).querySelectorAll('button, select, input, summary')].filter((e) => !e.disabled && e.tabIndex >= 0 && e.offsetParent && (e.tagName === 'SUMMARY' || !e.closest('details:not([open])')));
function markSpot(m) { const el = document.activeElement; if (!$(m)?.contains(el) || $('pick').contains(el)) return; spot[m] = { el, i: stops(m).indexOf(el), tab: +$(m).dataset.tab || 0 }; }
function leave() {
  const from = mode; leaveNow(); if (mode === from || from === 'report' || !PANELS.includes(mode)) return; const s = spot[mode]; if (!s) return;
  if (s.tab && !$(mode).querySelectorAll('.tabs button')[s.tab]?.hidden) showTab(mode, s.tab);
  const el = s.el.isConnected ? s.el : stops(mode)[s.i]; if (el?.offsetParent && !el.disabled) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest' }); }
}
function resume() {
  if (swap) { const p = town.next || wrecked || accident ? free.safe : { x: car.x, z: car.z, psi: car.psi }; mend(); changeCar(); putCar(p); world.snapCamera(); say(`${SPECS[S.car].name}. ${gears() === 'auto' ? leaveP() : ''}`, 5); }
  sound.start(); showHud(); if (mode === 'menu' && car.speed > 2) wait = 3; else wait = 0; // moving: time to get hands and feet back
  if (game === 'free' && !basics && traffic.count !== +S.traffic) traffic.setCount(+S.traffic);
  if (game === 'free' && !basics && traffic.risk !== +S.risk) { traffic.risk = +S.risk; traffic.hz.reset(); }
  input.gasFree = wait > 0 && input.gasFree; $('menuNote').textContent = ''; setMode('drive'); }
// Free drive carries on from the last good place on the road.
function keepSpot() { if (game !== 'free' || basics || !free.safe) return; const { x, z, psi } = free.safe; (S.spots ??= {})[here] = { x, z, psi }; input.save(); }
function savedSpot(id) { const p = S.spots?.[id]; return p && [p.x, p.z, p.psi].every(Number.isFinite) ? p : null; }
function showStart() { $('fStartRow').hidden = !savedSpot(S.city); $('fStart').value = S.startAt; }
addEventListener('pagehide', () => { keepSpot(); if (game === 'test') keepTest(); });
// Free drive: how it went, for the pause menu and the home screen.
let tally = null;
const newTally = () => ({ m: 0, t: 0, over: 0, hits: 0, last: -9, slips: {} });
function bumped() { if (tally && game === 'free') { if (tally.t - tally.last > 2) tally.hits++; tally.last = tally.t; } } // scraping along a wall counts once
function tallyText(start) {
  if (!tally || tally.m < 200) return ''; const mph = S.units === 'mph', far = `${(tally.m / (mph ? 1609.34 : 1000)).toFixed(1)} ${mph ? 'miles' : 'km'}`, min = Math.max(1, Math.round(tally.t / 60)), over = Math.round(tally.over);
  return `${start} ${far} in ${min} ${min === 1 ? 'minute' : 'minutes'}. ${over ? `Over the speed limit for ${over} ${over === 1 ? 'second' : 'seconds'}.` : 'Never over the speed limit.'} ${tally.hits ? `${tally.hits} ${tally.hits === 1 ? 'collision' : 'collisions'}.` : 'No collisions.'}${Object.keys(tally.slips).length ? ` To work on: ${Object.entries(tally.slips).map(([k, n]) => n > 1 ? `${k} (${n} times)` : k).join(', ')}.` : ''}`;
}
// The car's own helpers: parking sensors after choosing R, and a chime over the limit. Neither works in an exam.
let parkT = 0, beepT = 0, overT = 0, chimeT = 0, sensed = null;
function helpers(dt) {
  const quiet = game === 'test' && exam.exam; parkT = hold ? 0 : car.gear < 0 ? 8 : Math.max(0, parkT - dt);
  sensed = null; if (S.sensors && !quiet && parkT > 0 && car.speed < 3 && !accident) { const g = crash.sensors(car, basics?.standing), back = car.gear < 0, d = back ? g.back : g.front; if (d < 1.6) sensed = { back, d }; }
  $('gap').hidden = !sensed; beepT -= dt;
  if (sensed) { const { back, d } = sensed; $('gap').textContent = `${back ? 'Behind' : 'In front'}: ${d < 0.3 ? 'stop' : `${d.toFixed(1)} m`}`; $('gap').className = d < 0.3 ? 'stop' : d < 0.7 ? 'near' : ''; if (beepT <= 0) { beepT = d < 0.3 ? 0.1 : 0.1 + (d - 0.3) * 0.45; sound.beep(back ? 880 : 1175, d < 0.3 ? 0.09 : 0.06); } }
  const w = car.w, limit = game === 'test' ? exam.limit : w?.edge ? town.limitAt(w.edge, w.u, w) : 0, over = limit && car.speed * 3.6 > limit + 3; if (tally && game === 'free') { tally.m += car.speed * dt; tally.t += dt; if (over) tally.over += dt; }
  overT = over ? overT + dt : 0; chimeT -= dt; if (overT > 1.5 && chimeT <= 0 && S.chime && !quiet) { chimeT = 20; sound.chime(); }
}
function pause(note = '') { keepSpot(); $('menuNote').textContent = note || (game === 'free' && !basics ? tallyText('So far:') : ''); setMode('menu'); }
// After a drop the G29 turns itself from side to side to find its centre. Carry on once that is over.
function awaitWheel(dt) {
  const b = input.ready && input.profile.axes.steer;
  if (!b) { drop.away += dt; drop.back = drop.calm = 0; return; }
  if (drop.away > 120) { drop = null; $('menuNote').textContent = `The ${thing()} is back. Resume when you are ready.`; return; }
  const x = input.pad.axes[b.i] ?? 0; drop.back += dt; drop.calm = Math.abs(x - drop.x) > 0.004 ? 0 : drop.calm + dt; drop.x = x;
  $('menuNote').textContent = gamepad() ? 'The gamepad is back. Carrying on.' : 'The wheel is back. Carrying on when it stops turning.';
  if (drop.back > 2.5 && drop.calm > 1.2) { resume(); wait = 3; }
}
function restart() { if (basics?.drill) startDrill(basics.drill.id); else if (basics) startBasics(); else if (game === 'test') startTest(exam.lesson?.spot, tutor); else startFree(true); }
function place() { const R = realms[here]; traffic.grip = GRIP[scene.sky] || 1; if (!R.view) { R.view = new TownView(town, traffic); crash.posts(R.view.solid); } world.setPlace(R.view, inTown() ? scene : undefined); world.mode = [0, 1, 2, 3].includes(S.cams.town) ? S.cams.town : S.cams.town === 4 ? 2 : 1; world.snapCamera(); if (world.town) world.town.nearT = 0; }
function setCam(m) { if (m != null) world.mode = m; if (world.mode !== 5) S.cams.town = world.mode; input.save(); world.snapCamera(); say(CAMS[world.mode], 1.2); }

const KEYS = { shiftUp: 'E', shiftDown: 'Q', handbrake: 'Space', indLeft: 'Z', indRight: 'X', lookLeft: 'F', lookRight: 'G', lights: 'L', wipers: 'K', camera: 'C', reset: 'T', pause: 'Esc', repeat: 'N', cruise: 'B', volUp: '=', volDown: '-' }; // for anything the wheel has no button for
let rumbleT = 0, pull = 0, indWas = 0; // how long the left paddle has been held, and the indicator before that
const gamepad = () => isGamepad(input.pad), thing = () => (gamepad() ? 'gamepad' : 'wheel');
const stalk = () => input.pad && gears() === 'auto' && S.paddles !== 'gears';
const foot = () => (input.pad ? gamepad() ? `the brake (${buttonName(input.pad, 6)})` : 'the brake' : 'the down arrow to brake'), gas = () => (input.pad ? gamepad() ? `the throttle (${buttonName(input.pad, 7)})` : 'the throttle' : 'the up arrow');
const leaveP = () => `You are in P. Hold ${foot()}, then ${/paddle/.test(button('shiftUp')) ? 'pull the' : 'press'} ${button('shiftUp')} for D.`;
function showHud() {
  { const nav = game === 'free' && !basics, x = $('exam'); if (nav !== x.classList.contains('nav')) { x.classList.toggle('nav', nav); if (nav) $('corner').prepend(x); else $('where').after(x); } x.classList.toggle('drill', !!basics?.drill); $('xDist').textContent = ''; shownNav = ''; }
  const t = game === 'test'; units.mph = !t && S.units === 'mph'; $('xLeft').textContent = $('xIcon').className = ''; showStep.now = null;
  $('osm').hidden = here === 'town'; $('mapBox').hidden = t && (exam.exam || !S.test.map); $('where').hidden = $('xBar').hidden = false; street = null; $('hud').classList.toggle('testing', t); $('exam').hidden = !t && !(game === 'free' && gps.next); $('xHint').hidden = !t; $('xTime').hidden = $('xCount').hidden = !t; $('xLimit').hidden = false; $('xHint').textContent = ''; $('prnd').hidden = !inTown() || gears() !== 'auto'; $('xFault').hidden = true;
}
// ---- time of day and weather, for the test and free drive
function conditions() { // dark, wet or foggy: automatic lights and wipers start on, otherwise that is up to the driver
  scene = settle(S.scene.time, S.scene.sky); const n = needs(scene), auto = S.scene.lamps === 'auto'; beams = n.lights && auto; wipers = n.wipers && auto; exam.needs = n;
}
const WARN = { rain: 'Wet road: brake earlier and leave a bigger gap.', snow: 'Snow: be gentle with everything, and brake much earlier.', fog: 'Fog: slow down until you can stop in the distance you can see.' };
function openRide() { lampKeys(); listKeys(); showStart(); setMode('ride'); $('fGo').focus({ preventScroll: true }); }
function lampKeys() { for (const e of document.querySelectorAll('.lampKeys')) e.textContent = input.pad ? `Headlights: ${button('lights')}. Wipers: ${button('wipers')}.` : 'Headlights: L. Wipers: K.'; }

// ---- the driving test
function putCar(p) { cruise.stop(); car.track = roads; car.reset(0); Object.assign(car, { x: p.x, z: p.z, psi: p.psi, y: 0, v: 0 }); traffic.hz.tow(car); car.loc = roads.locate(p.x, p.z); hold = true; }
// After a crash you start again parked at the kerb, and pull out when it is clear. Where there is no space, back in the lane.
function parkUp(from) { mend(); const p = refuge(town, crash, from); putCar(p || from); exam.ind = 0; traffic.hz.clear(); for (const r of traffic.hz.riders) if (Math.hypot(r.x - car.x, r.z - car.z) < 14) traffic.spawn(r); for (const c of traffic.cars) if (Math.hypot(c.x - car.x, c.z - car.z) < 14) traffic.spawn(c); world.snapCamera(); if (p) say(`You are parked at the kerb. Check your mirrors, indicate left and pull out when it is clear.${gears() === 'auto' ? ` ${leaveP()}` : ''}`, 7); return p; }
// The question about the car that comes before a test, or all of them for practice from the tutorial.
let quiz = null;
function beginTest() {
  const kind = S.test.mode; if (kind !== 'exam' && kind !== 'practice' || S.test.checks === 'never' || kind !== 'exam' && S.test.checks !== 'always') { startTest(); return; }
  const home = mode; quiz = { list: shuffle(fits(S.car)).slice(0, 1), i: 0, right: 0, exam: kind === 'exam', back: () => { if (home === 'home') setMode('home'); else openTest(); }, done: (q, ok) => startTest(null, null, ok ? null : q) }; ask();
}
function practiseChecks(back) { const list = shuffle(fits(S.car)); quiz = { list, i: 0, right: 0, all: list.length, back }; ask(); }
function ask() {
  const z = quiz, q = z.list[z.i]; setMode('checks'); $('kEs').lang = 'es'; $('kNo').textContent = !z.all ? 'Before you drive: one check on the car' : z.i < z.all ? `Question ${z.i + 1} of ${z.all}` : `Once more: ${z.list.length - z.i} to go`; $('kEs').textContent = q.es; $('kEn').textContent = q.en; $('kEn').hidden = z.exam && !S.test.en; $('kPic').innerHTML = q.pic || ''; $('kWhy').replaceChildren(); $('kGo').hidden = true; $('checks').querySelector('.body').scrollTop = 0;
  $('kList').replaceChildren(...answers(q).map((o) => { const b = el('button', '', o.text); b.dataset.right = o.right ? 1 : ''; b.onclick = () => answer(q, b); return b; })); $('kList').firstChild.focus({ preventScroll: true });
  if (!muted) speak(z.exam && S.test.voice ? 'es' : S.test.voice, q.es, q.en, S.volume);
}
function answer(q, b) {
  const z = quiz, ok = !!b.dataset.right; hush(); if (z.exam) { z.done(q, ok); return; } // an exam tells you in the report
  for (const o of $('kList').children) { o.disabled = true; if (o.dataset.right) o.className = 'ok'; else if (o === b) o.className = 'no'; }
  if (z.i < (z.all || 1)) z.right += ok ? 1 : 0; if (!ok && z.all) z.list.push(q); // a wrong one comes back at the end
  $('kWhy').replaceChildren(el('b', '', ok ? 'Right.' : z.all ? 'Not quite. This one comes back at the end.' : 'Not quite. That would be a leve.'), q.why);
  const last = z.i === z.list.length - 1; $('kGo').textContent = !z.all ? 'Drive' : last ? 'Finish' : 'Next'; $('kGo').onclick = () => { if (!z.all) z.done(q, ok); else if (last) allAsked(); else { z.i++; ask(); } }; $('kGo').hidden = false; $('kGo').focus({ preventScroll: true }); $('kWhy').scrollIntoView({ block: 'nearest' });
}
function allAsked() { const z = quiz; $('kNo').textContent = 'Vehicle check'; $('kEs').lang = 'en'; $('kEs').textContent = `${z.right} of ${z.all} right first time`; $('kEn').textContent = z.right === z.all ? 'You know them all.' : 'You have now answered every one correctly.'; $('kPic').innerHTML = ''; $('kList').replaceChildren(); $('kWhy').replaceChildren(); $('kGo').textContent = 'Done'; $('kGo').onclick = z.back; $('kGo').focus({ preventScroll: true }); }
function startTest(again = null, lesson = null, missed = null) { // lesson: the tutorial chapter this drive belongs to; missed: the vehicle check answered wrongly
  tutor = lesson;
  if (game === 'test') keepTest(); basics = null; exam.kept = !!again; useRealm('town'); S.last = 'test'; input.save(); game = 'test'; conditions(); shown = null; 
  place(); world.town.yard.show(null); traffic.count = NORMAL; traffic.risk = S.test.mode === 'hazards' && !again ? 2 : 1; // a test always has the same traffic
  resume(); wait = 0; car.track = roads;
  mend(); gps.go('none');
  exam.start(car, { exam: S.test.mode === 'exam' && !again, minutes: tutor === 'practice' ? 4 : +S.test.min, lesson: S.test.mode, again }); if (missed) exam.missed(missed);
  putCar(exam.safe); traffic.reset(car); world.snapCamera(); acc = 0; showHud(); say(exam.exam ? '' : WARN[scene.sky] || '', 5);
}
function startFree(usual = false, at = null, late = false) { // at: where to begin, for a car that arrives from another map
  if (!at && missing().length && (!realms[S.city] || !late)) { // fetch and build it, then come back
    const id = S.city, b = $('fGo'); if (b.disabled) return; b.disabled = true; b.textContent = 'Loading the map…'; $('fNote').textContent = '';
    return new Promise((r) => setTimeout(r, 60)).then(() => loadAhead()).then(() => { b.disabled = false; b.style.removeProperty('--done'); b.textContent = 'Drive'; if (mode === 'ride' && S.city === id) startFree(usual, null, true); }, (e) => { b.disabled = false; b.style.removeProperty('--done'); b.textContent = 'Drive'; $('fNote').textContent = `${e.message} Check your connection and try again, or choose the practice town.`; console.warn(e); });
  }
  if (!at) recall(); basics = tutor = null; useRealm(S.city); fillDest();
  S.last = 'free'; input.save(); game = 'free'; conditions(); shown = null; lostT = 0; place(); traffic.count = +S.traffic; traffic.risk = +S.risk;
  mend(); tally = newTally(); free.start(car); { const p = !usual && S.startAt === 'last' && savedSpot(S.city); if (p && town.where(p.x, p.z, p.psi).edge && town.isRoad(p.x, p.z)) free.safe = { ...p }; if (at) free.safe = at(); } putCar(free.safe); traffic.reset(car); gps.go(S.dest, car); world.snapCamera(); acc = 0; showHud(); resume(); { const hello = WARN[scene.sky] || (town.next ? 'Speed up, indicate left and join when there is a gap.' : 'Drive wherever you like.'); say(gears() === 'auto' ? `${hello} ${leaveP()}` : hello, 6); }
}
// The first lesson: the practice town, empty, on a clear day. js/basics.js holds the steps.
function startBasics() {
  if (game === 'test') keepTest(); useRealm('town'); game = 'free'; basics = new Basics(); tutor = 'basics'; scene = settle('day', 'clear'); beams = wipers = hazard = false; exam.needs = needs(scene); shown = null; lostT = 0; tally = null;
  place(); traffic.count = traffic.risk = 0; mend(); gps.go('none'); free.start(car); putCar(free.safe); traffic.reset(car); world.snapCamera(); acc = 0; showHud(); resume(); showStep();
}
// The practice yard: one short exercise at a time, see js/yard.js. While one is on it takes the place of the first lesson.
const best = (id) => Math.min(3, lessons()[`yard:${id}`] || 0);
function openYard() {
  const next = DRILLS.find((d) => !best(d.id)) || DRILLS.find((d) => best(d.id) < 3) || DRILLS[0];
  $('yList').replaceChildren(...DRILLS.map((d) => { const b = el('button', d === next ? 'next' : ''), n = best(d.id), s = el('small', '', n ? stars(n) : 'Not done yet'); b.innerHTML = plan(d); if (n) { s.className = 'got'; s.setAttribute('aria-label', `${n} of 3 stars`); } b.append(el('span', '', d.name), s); b.onclick = () => openDrill(d); if (d === next) b.id = 'yNext'; return b; }));
  $('yCar').value = S.car; $('yCoach').value = S.coach === false ? '' : '1'; $('yGo').textContent = !DRILLS.some((d) => best(d.id)) ? 'Start' : best(next.id) < 3 ? 'Next exercise' : 'Start again'; $('yGo').onclick = () => openDrill(next); setMode('yard'); $('yGo').focus({ preventScroll: true });
}
function openDrill(d, run = null) { // run: the go that has just finished
  const i = DRILLS.indexOf(d), after = DRILLS[i + 1]; card = d; cardFrom = 'yard'; $('cNo').textContent = `Practice yard, exercise ${i + 1} of ${DRILLS.length}`; $('cTitle').textContent = d.name; $('cPic').innerHTML = plan(d, null, false, run);
  $('cStars').hidden = !run; $('cStars').textContent = run ? stars(run.done) : ''; $('cStars').setAttribute('aria-label', run ? `${run.done} of 3 stars` : '');
  $('cGoal').textContent = run ? `${[...run.score, clock(run.t)].join('. ')}.` : d.goal; $('cTips').replaceChildren(...(run ? run.done > 2 ? ['Clean. To make it harder, use the cockpit view and the mirrors, or choose another car on the list of exercises.', 'On the plan, blue is the way you went.'] : ['Three stars: touch nothing, with at most two extra changes of direction. Take all the time you want.', ...d.tips.slice(0, 1), `On the plan, blue is the way you went.${run.marks.length ? ' A red cross is where you touched something.' : ''}`] : d.tips).map((t) => el('li', '', t)));
  $('cAgain').hidden = !run || !after; $('cGo').textContent = !run ? 'Drive' : after ? 'Next exercise' : 'Try again'; setMode('brief'); $(run && after && run.done < 3 ? 'cAgain' : 'cGo').focus({ preventScroll: true });
  $('cGo').dataset.next = run && after ? after.id : '';
}
function startDrill(id) {
  if (swap) changeCar(); S.last = 'yard'; S.yard = id; input.save();
  if (game === 'test') keepTest(); useRealm('town'); game = 'free'; basics = new Drill(DRILLS.find((d) => d.id === id)); tutor = null; bravo = 0; scene = settle('day', 'clear'); beams = wipers = hazard = false; exam.needs = needs(scene); shown = null; lostT = 0; tally = null;
  place(); traffic.count = traffic.risk = 0; mend(); gps.go('none'); free.start(car); car.w = null; free.safe = basics.from; putCar(free.safe); traffic.reset(car); world.snapCamera(); acc = 0; resume(); wait = 0; world.town.yard.show(basics); coached = ''; drillPanel(); drillSays();
}
function drillSays() {
  const d = basics.drill, k = stepNames(), back = d.steps?.[0][0] < 0; if (!muted) speak(S.test.voice && 'en', '', d.goal, S.volume);
  say(gears() === 'auto' ? !hold ? d.goal : back ? `You are in P. Hold ${k.foot}, then ${/paddle/.test(button('shiftDown')) ? 'pull the' : 'press'} ${button('shiftDown')} for R.` : leaveP() : back ? 'Choose reverse.' : d.goal, 6);
}
// What to do now, step by step. Before setting off it is the aim of the exercise.
function coach() {
  const b = basics, n = b.now, k = stepNames(); if (S.coach === false || hold || !n || b.over) return b.drill.goal;
  if (n.end) return 'Stop in the green box.';
  if (n.gap) return `Go to the ${n.gap} of the next cone.`;
  if (n.off) return `You are off the plan. Carry on, or press ${button('reset')} to start again.`;
  const wide = Math.abs(n.R), turn = n.R ? `${wide < 5.3 ? 'fully' : wide < 5.8 ? 'almost fully' : 'well'} ${n.R > 0 ? 'right' : 'left'}` : 'straight';
  if (n.back !== car.gear < 0) return k.auto ? n.back ? `Stop, then ${k.reverse} for R. Wheel ${turn}.` : `Stop, then ${/paddle/.test(k.up) ? 'pull' : 'press'} ${k.up} for D. Wheel ${turn}.` : `Stop, then choose ${n.back ? 'reverse' : 'first gear'}. Wheel ${turn}.`;
  return `${n.back ? 'Reverse' : 'Go forwards'} slowly to the white dot, wheel ${turn}.`;
}
let coached = '', coachT = 0;
function coachStep(dt) { // the sign follows at once, the voice once the words have settled
  const t = coach(); if (t !== coached) { coached = t; coachT = 0.35; } else if (coachT > 0 && (coachT -= dt) <= 0 && t !== basics.drill.goal && !muted) speak(S.test.voice && 'en', '', t.replace(' to the white dot', ''), S.volume);
}
function drillPanel() {
  const b = basics; $('exam').hidden = false; $('xIcon').className = $('xIcon').innerHTML = $('xLeft').textContent = ''; $('xEs').textContent = b.drill.name; $('xEn').textContent = coached || b.drill.goal; $('xHint').hidden = !b.hint; $('xHint').textContent = b.hint;
  $('xLimit').hidden = true; $('xTime').hidden = $('xCount').hidden = false; $('xTime').textContent = clock(b.t); $('xCount').textContent = [b.cones && `${b.cones} cone${b.cones > 1 ? 's' : ''} down`, b.kerbs && `kerb ${b.kerbs}×`, b.hits && 'car hit', b.extra && `${b.extra} extra`].filter(Boolean).join(', ') || 'Clean';
}
function drillStep(dt, hit) {
  const b = basics, d = b.drill; if (bravo > 0) { drillPanel(); if ((bravo -= dt) > 0) return; if (b.lost) { startDrill(d.id); return; } try { const l = lessons(); l[`yard:${d.id}`] = Math.max(best(d.id), b.done); localStorage.setItem(LESS, JSON.stringify(l)); } catch { /* private mode */ } hold = true; openDrill(d, b); return; }
  const what = b.update(dt, car, hit === 'crash' && crash.shoved.size > 0);
  if (what === 'cone') { sound.crash(1); world.town.yard.show(b); say('You knocked over a cone.', 2); }
  if (what === 'kerb') { sound.crash(1); say('You touched the kerb.', 2); }
  if (what === 'lost') { bravo = 2.2; say('That was the wrong side of the cone. Here you go again.', 2.2); }
  coachStep(dt); if (what === 'done') { bravo = 1.4; sound.beep(1320, 0.08); say(b.done > 2 ? 'Perfect!' : 'Done!', 1.4); }
  drillPanel();
}
const stepNames = () => { const st = stalk(), D = input.pad && (isG29(input.pad.id) || input.hat), G = gamepad(), the = (n) => `${/paddle/.test(button(n)) ? 'the ' : ''}${button(n)}`, two = st ? G ? `${button('shiftDown')} and ${button('shiftUp')} together` : 'both paddles together' : `${button('indLeft')} and ${button('indRight')} together`; return { foot: foot(), gas: gas(), auto: gears() === 'auto', mph: S.units === 'mph', up: `${/paddle/.test(button('shiftUp')) ? 'the ' : ''}${button('shiftUp')}`, hand: button('handbrake'), left: st ? the('shiftDown') : button('indLeft'), right: st ? the('shiftUp') : button('indRight'), lights: button('lights'), hazard: input.pad ? two : 'H', lookLeft: G ? 'the right stick' : D ? 'D-pad left' : button('lookLeft'), lookRight: G ? 'the same stick' : D ? 'D-pad right' : button('lookRight'), reverse: st ? `hold ${the('shiftDown')}` : `press ${button('shiftDown')}` }; };
// Where a control is on the drawing of the wheel; the pedals and the D-pad go by their own names.
function partOf(n) {
  const b = input.profile.buttons, st = stalk(); if (gamepad()) { const i = { brake: 6, throttle: 7, dUp: 12, dDown: 13 }[n] ?? b[n === 'left' ? st ? 'shiftDown' : 'indLeft' : n === 'right' ? st ? 'shiftUp' : 'indRight' : n]; return /^look/.test(n) ? 'rs' : i == null ? '' : `b${i}`; }
  if (n === 'lookLeft') return 'dLeft'; if (n === 'lookRight') return 'dRight';
  if (n === 'left') return PART[b[st ? 'shiftDown' : 'indLeft']]; if (n === 'right') return PART[b[st ? 'shiftUp' : 'indRight']]; return n in b ? PART[b[n]] : n;
}
function showStep() { const s = basics.step; $('exam').hidden = !s; if (!s) return; const k = stepNames(), tip = s.text(k); if (showStep.now === s.title + tip) return; showStep.now = s.title + tip; // the button names change when a wheel is plugged in
  { const pic = isG29(input.pad?.id || '') ? wheelPic : gamepad() ? padPic : input.pad ? null : keyPic; $('xIcon').className = pic ? 'wheel' : ''; $('xIcon').innerHTML = pic ? pic(input.pad ? s.use(k).map(partOf) : s.use(k)) : ''; } $('xEs').textContent = s.title; $('xEn').textContent = tip; if (!muted) speak(S.test.voice && 'en', '', `${s.title}. ${tip}`, S.volume); $('xLeft').textContent = `Step ${basics.i + 1} of ${STEPS.length}`; }
let bravo = 0, noteWas = '';
function basicsStep(dt, st) {
  if (basics.over) { if ((bravo -= dt) <= 0) { finished('basics'); goHome(); openLearn('Well done, you know the controls. Here is your next chapter.'); } return; }
  const ok = basics.update(dt, { hold, gear: car.gear, speed: car.speed, psi: car.psi, r: car.r, ind: exam.ind, steer: st.steer, look: st.look, beams, hazard });
  if (basics.note && basics.note !== noteWas && !muted) speak(S.test.voice && 'en', '', basics.note, S.volume); noteWas = basics.note;
  if (ok) { sound.beep(1320, 0.08); if (basics.over) { bravo = 3; say('That is everything. Well done!', 3); } else say('Good.', 1.2); } showStep(); $('xHint').hidden = !basics.note; $('xHint').textContent = basics.note;
}
exam.onSay = (es, en, icon) => {
  $('xEs').textContent = es; $('xEn').textContent = S.test.en || tutor ? en : ''; $('xIcon').className = '';
  $('xIcon').innerHTML = icon ? `<svg viewBox="0 0 54 60"><path d="${ICON[icon]}" fill="none" stroke="#fff" stroke-width="7"/></svg>` : '';
  if (!muted) speak(examVoice(), es, en, S.volume);
};
const examVoice = () => (S.test.voice && exam.exam ? 'es' : S.test.voice); // the real examiner speaks Spanish
const satnavSays = (es, en) => { if (game === 'free' && !muted) speak(S.gpsVoice, es, en, S.volume); };
gps.onSay = satnavSays;
// You may ask the examiner to repeat, in an exam too; in free drive it is the satnav that does.
function repeat() {
  if (performance.now() < (repeat.quiet || 0)) return; repeat.quiet = performance.now() + 1500; // turning the dial gives several clicks
  if (basics?.drill) { drillSays(); return; } if (basics) { showStep.now = null; showStep(); return; }
  const n = game === 'test' ? exam.last : gps.next;
  if (!n && game === 'free' && car.speed < 0.5 && !accident && !trip) { dialT = performance.now() + 600; pause('Choose where to go next.'); showTab('menu', 1); $('mDest').focus({ preventScroll: true }); return; } // standing still: straight to the list
  if (!n) { say('No destination yet. Stop, then do that again to choose one.', 2.5); return; }
  if (game === 'test' && !exam.again) exam.onSay(n.es, n.en, n.icon); else if (!muted) speak(game === 'test' ? examVoice() : S.gpsVoice, n.es, n.en, S.volume);
  say(game === 'test' && !S.test.en ? n.es : n.en, 3); // always shown as well: the voice may be off or too quiet
}
// The time and weather can change in the middle of a free drive. Only what was changed is drawn again by lot.
function changeSky(k) {
  if (mode !== 'menu' || game !== 'free') return; const was = scene, on = [beams, wipers]; conditions(); scene = { ...was, [k]: scene[k] };
  const n = exam.needs = needs(scene), auto = S.scene.lamps === 'auto'; [beams, wipers] = auto ? [n.lights, n.wipers] : on; traffic.grip = GRIP[scene.sky] || 1; world.weather.set(scene);
}
// Every control as it is set up right now: what it does, on the wheel, on the keyboard.
const plainG29 = { id: 'G29', mapping: '', axes: Array(10).fill(0), buttons: [] };
// The keyboard works the menus like the wheel does: arrows, Enter, Backspace, Page Up and Page Down.
const MENUKEY = { ArrowUp: 'navUp', ArrowDown: 'navDown', ArrowLeft: 'navLeft', ArrowRight: 'navRight', PageUp: 'pageBack', PageDown: 'pageOn', Enter: 'dialPress', Backspace: 'reset' };
addEventListener('keydown', (e) => {
  const n = MENUKEY[e.key], t = e.target, tag = t.tagName, text = tag === 'INPUT' && t.type !== 'range' && t.type !== 'checkbox'; if (!n || mode === 'drive' || !mode || e.ctrlKey || e.altKey || e.metaKey) return;
  if (n === 'dialPress' && (tag !== 'SELECT' || picking) || text && !/^Arrow(Up|Down)$/.test(e.key)) return; // Enter presses a button by itself, and typing is typing
  e.preventDefault(); if (n === 'reset' && e.repeat || mode === 'home' && n === 'reset') return; menuPad((q) => q === n);
});
function listKeys() {
  const pad = input.pad || plainG29, b = (input.pad ? input.profile : defaultProfile(plainG29)).buttons, g29 = isG29(pad.id), gp = isGamepad(pad), auto = gears() === 'auto', st = auto && S.paddles !== 'gears';
  const n = (k) => (b[k] == null ? '' : `{${buttonName(pad, b[k]).replace(/^(Right|Left)/, (w) => w.toLowerCase())}}`), any = (...l) => l.filter(Boolean).join(' or ') || 'not set', two = (x, y) => (/paddle/.test(n(x)) && /paddle/.test(n(y)) ? '{paddles}' : n(x) && n(y) ? `${n(x)} ${n(y)}` : ''), d = (t) => (g29 ? t : '');
  const rows = [ // a title on its own starts a group; {names} are drawn as keys
    ['Driving'],
    ['Steer', gp ? '{left stick}' : 'wheel', '{←} {→} or {A} {D}'], ['Throttle, brake', gp ? `{${buttonName(pad, 7)}} {${buttonName(pad, 6)}}` : 'pedals', '{↑} {↓} or {W} {S}'], ['Press a pedal all the way', gp ? 'pull further' : 'press further', '{Shift} with it'],
    ['Gears'],
    ...(auto ? [['Park to Drive', `brake + ${n('shiftUp')}`, '{E}'], ['Park to Reverse', `brake + ${n('shiftDown')}`, '{Q}'], ['Drive to Reverse', st ? `stop, hold ${n('shiftDown')}` : `stop, ${n('shiftDown')}`, '{Q}'], ['Reverse to Drive', `stop, ${n('shiftUp')}`, '{E}']] : [['Shift down, up', any(two('shiftDown', 'shiftUp')), '{Q} {E}']]),
    [auto ? 'Park' : 'Handbrake', any(n('handbrake')), '{Space}'],
    ['Signals and lights'],
    ['Indicators', any(st && two('shiftDown', 'shiftUp'), two('indLeft', 'indRight')), '{Z} {X}'], ['Hazard lights', st ? gp ? `${n('shiftDown')} + ${n('shiftUp')}` : '{both paddles}' : 'both indicators', '{H}'], ['Headlights', any(d('{D-pad up}'), n('lights')), '{L}'], ['Wipers', any(d('{D-pad down}'), n('wipers')), '{K}'], ['Cruise control, free drive', any(n('cruise')), '{B}'],
    ['View'],
    ['Look left, right', any(d('{D-pad}'), gp && '{right stick}', two('lookLeft', 'lookRight')), '{F} {G}'], ['Change camera', any(n('camera')), '{C} or {1} to {5}'],
    ['Everything else'],
    ['Repeat the instruction', any(g29 && b.repeat === 23 ? '{red dial}' : n('repeat')), '{N}'], ['Volume, or cruise speed', gp && !two('volDown', 'volUp') ? 'speed: {D-pad down} {D-pad up}' : any(two('volDown', 'volUp')), '{-} {=}'], ['Back to the road', any(n('reset')), '{T}'], ['Pause', any(n('pause')), '{Esc}']];
  const el = (t, x, c) => { const e = document.createElement(t); if (c) e.className = c; e.append(...x.split(/(\{[^}]+\})/).filter(Boolean).map((q) => { if (q[0] !== '{') return q; const k = document.createElement('kbd'); k.textContent = q.slice(1, -1); return k; })); return e; };
  const list = (rs, col) => { const l = document.createElement('dl'); l.className = 'keyList'; l.append(...rs.flatMap((r) => (r.length === 1 ? [el('dt', r[0], 'group')] : [el('dt', r[0]), el('dd', r[col])]))); return l; }, head = (t) => el('h2', t);
  const keyboard = () => list([...rows, ['Restart', '', '{R}'], ['Sound off or on', '', '{M}']], 2);
  // What each button does, for the drawing. The paddles are the indicators or the gears.
  const JOB = { shiftUp: st ? 'Right indicator' : auto ? 'Drive (D)' : 'Shift up', shiftDown: st ? 'Left indicator' : auto ? 'Reverse (R)' : 'Shift down', handbrake: auto ? 'Park (P)' : 'Handbrake', camera: 'Next camera', reset: 'Back to the road', pause: 'Pause', indLeft: 'Left indicator', indRight: 'Right indicator', lookLeft: 'Look left', lookRight: 'Look right', lights: 'Headlights', wipers: 'Wipers', cruise: 'Cruise control', repeat: 'Repeat instruction', volUp: 'Volume up', volDown: 'Volume down', restart: 'Restart', mute: 'Sound off or on', g1: 'Gear 1' };
  const job = (i) => { const l = Object.keys(JOB).filter((k) => b[k] === i).map((k) => JOB[k]); return l.length ? l : ['Not used']; }, axes = (input.pad ? input.profile : defaultProfile(plainG29)).axes, pedal = (i) => { const k = ['throttle', 'brake', 'clutch'].find((a) => axes[a]?.kind === 'axis' && axes[a].i === i); return k === 'throttle' ? 'Throttle' : k === 'brake' ? 'Brake' : k && !auto ? 'Clutch' : 'Not used'; };
  const draw = () => {
    if (g29) return wheelChart(job, pedal, { pad: ['Up: headlights', 'Down: wipers', 'Sides: look'], volume: b.volUp === 19 && b.volDown === 20 ? ['Volume'] : [...new Set([...job(19), ...job(20)])], dial: b.repeat === 23 ? ['Repeat instruction'] : job(23) });
    const short = { 12: 'Up', 13: 'Down', 14: 'Left', 15: 'Right' }, side = [12, 13, 14, 15].map((i) => [short[i], job(i)[0]]).filter(([, j]) => j !== 'Not used').map(([w, j]) => (/indicator/.test(j) ? [w, 'indicate'] : [w, j.toLowerCase()])).map(([w, j]) => `${w}: ${j}`); if (side.at(-2) === 'Left: indicate' && side.at(-1) === 'Right: indicate') side.splice(-2, 2, 'Sides: indicate');
    return padChart(job, (i) => buttonName(pad, i), { pad: side.length ? side : ['Not used'] });
  };
  const steps = [...rows.slice(rows.findIndex((r) => r[0] === 'Gears') + 1, rows.findIndex((r) => r[0] === 'Signals and lights')), rows.find((r) => r[0] === 'Hazard lights'), ...(gp ? [] : [['Cruise speed', two('volUp', 'volDown') || 'not set', '']])];
  for (const box of document.querySelectorAll('.keys')) {
    box.replaceChildren(); if (!input.pad) { box.append(keyboard()); continue; }
    if (g29 || gp) { box.innerHTML = draw(); if (box.closest('#settings')) box.append(el('p', 'Press a button or a pedal and its label lights up.', 'hint')); box.append(head(auto ? 'Changing gear, and more' : 'Gears, and more'), list(steps, 1)); } else box.append(list(rows, 1));
    if (box.closest('#settings')) { const d = document.createElement('details'); d.append(el('summary', 'Keyboard keys'), keyboard()); box.append(d); }
  }
}
const SEV = { E: 'Eliminatoria', D: 'Deficiente', L: 'Leve' };
exam.onFault = (f) => {
  if (exam.exam) return;
  const b = document.createElement('b'); b.textContent = `${SEV[f.sev]}: ${f.en}`; $('xFault').replaceChildren(b, f.tip); $('xFault').className = f.sev; $('xFault').hidden = false; faultT = 6;
};
exam.onDrill = (clean, L) => say(clean ? `Clean ${L.one}: ${L.ok} of ${L.goal}` : `That ${L.one} had a mistake. Try another one.`, 3);
exam.onEnd = (why, v) => {
  const L = exam.lesson, done = why === 'end' || why === 'fail', test = exam.exam, r = { L, v, done, test, faults: exam.faults, looks: exam.looks, time: exam.time, dist: exam.dist, trail: exam.trail, tutor };
  if (L && !L.spot && L.ok >= L.goal) finished(L.id); else if (tutor === 'practice' && done) finished('practice');
  if (done) record(v, false); else keepTest(v);
  if (!L?.spot) kept = r;
  game = null; setMode('report'); showReport(r); $('rDone').focus();
  if (!muted && done) speak(examVoice(), v.pass ? 'Enhorabuena, está usted apto.' : 'Lo siento, no apto.', v.pass ? 'Congratulations, you have passed.' : 'Sorry, you have not passed.', S.volume);
};
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
function showReport(r) {
  const { L, v, done, faults } = r, again = !!L?.spot;
  const mine = r.tutor, to = !again && mine && (lessons()[mine] ? nextChapter(lessons(), mine) : chapter(mine)); $('rNext').hidden = !to; if (to) { $('rNext').textContent = to.id === mine ? 'Do this chapter again' : `Next chapter: ${to.name}`; $('rNext').onclick = () => { goHome(); openBrief(to.id, 'learn'); }; }
  practise($('rLesson'), again || mine ? null : lessonFor(faults.map((f) => f.id)), 'Practise this next: '); const slip = !again && !mine && faults.some((f) => LESSONS.park.faults.includes(f.id)); $('rYard').hidden = !slip; $('rYard').onclick = () => { goHome(); openDrill(DRILLS.at(-1)); };
  $('rBack').hidden = !again || !kept; $('rAgain').hidden = again || !!mine;
  $('rTitle').textContent = again ? L.ok ? 'Clean this time' : 'Not clean yet' : L ? L.ok >= L.goal ? `Lesson complete: ${L.name}` : `Lesson stopped: ${L.name}` : !done ? 'Session ended early' : v.pass ? 'Apto: you would pass' : 'No apto: you would fail';
  const seen = r.looks[1] ? ` You used the look buttons before ${r.looks[0]} of ${r.looks[1]} manoeuvres; this is a tip, not a fault, because the game cannot see your eyes.` : '';
  $('rSum').textContent = `${again ? `You tried again: ${L.name}. ` : L ? `${L.ok} clean out of ${L.tries}. ` : ''}${v.E} eliminatoria${v.E === 1 ? '' : 's'}, ${v.D} deficiente${v.D === 1 ? '' : 's'}, ${v.L} leve${v.L === 1 ? '' : 's'} in ${clock(r.time)} and ${(r.dist / 1000).toFixed(1)} km.${seen}`;
  $('rList').replaceChildren(...(faults.length ? faults.map((f, i) => {
    const a = el('article', f.sev), d = el('div'), at = realms.town.town.where(f.x, f.z, 0), road = at.edge || at.node?.arms.find(Boolean); d.append(el('b', '', f.es), el('p', '', `${f.en}. ${f.tip}`), el('p', '', `${road ? `${realms.town.gps.street(road)}. ` : ''}DGT criteria ${f.ref}`));
    if (f.spot) { const b = el('button', '', f.spot.park ? 'Practise parking' : 'Try this again'); b.onclick = () => { if (f.spot.park) { S.test.mode = 'park'; input.save(); startTest(); } else startTest(f.spot); }; d.append(b); }
    if (f.id === 'checks') { const b = el('button', '', 'Practise the vehicle checks'); b.onclick = () => practiseChecks(() => { setMode('report'); $('rDone').focus(); }); d.append(b); }
    a.append(el('span', 'sev', `${i + 1}. ${SEV[f.sev]}`), d, el('time', '', clock(f.t))); return a;
  }) : [el('p', '', 'No faults recorded.')]));
  drawTrail(r); $('report').scrollTop = 0;
}
// The report's map: the route you drove, with each mistake numbered as in the list. North is up.
function drawTrail({ trail, faults }) {
  const c = $('rMap'), g = c.getContext('2d'), all = [...trail, ...faults.map((f) => [f.x, f.z])]; c.hidden = trail.length < 4; if (c.hidden) return;
  const xs = all.map((p) => p[0]), zs = all.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), k = Math.min(1100 / Math.max(60, x1 - x0), 420 / Math.max(60, z1 - z0), 2.4), at = (x, z) => [600 - (x - (x0 + x1) / 2) * k, 260 - (z - (z0 + z1) / 2) * k];
  g.fillStyle = '#14191d'; g.fillRect(0, 0, 1200, 520); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#46535c'; g.lineWidth = Math.max(8, 9 * k);
  for (const e of realms.town.town.edges) { g.beginPath(); g.moveTo(...at(e.a.x, e.a.z)); g.lineTo(...at(e.b.x, e.b.z)); g.stroke(); }
  g.strokeStyle = '#3f9bff'; g.lineWidth = 6; g.beginPath(); trail.forEach((p, i) => { const q = trail[i - 1]; if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) < 25) g.lineTo(...at(...p)); else g.moveTo(...at(...p)); }); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 24px Bahnschrift, sans-serif'; const put = [];
  faults.forEach((f, i) => { let [x, y] = at(f.x, f.z); while (put.some((q) => Math.hypot(q[0] - x, q[1] - y) < 34)) x += 36; put.push([x, y]); g.beginPath(); g.arc(x, y, 18, 0, 7); g.fillStyle = { E: '#ff5a42', D: '#ff9f43', L: '#f4c81d' }[f.sev]; g.fill(); g.lineWidth = 3; g.strokeStyle = '#14171a'; g.stroke(); g.fillStyle = '#14171a'; g.fillText(i + 1, x, y + 1); });
}
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function finished(id) { try { const d = lessons(); d[id] = (d[id] || 0) + 1; localStorage.setItem(LESS, JSON.stringify(d)); } catch { /* private mode */ } }
function lessons() { try { return JSON.parse(localStorage.getItem(LESS)) || {}; } catch { return {}; } }
function practise(b, id, text) { b.hidden = !id; if (!id) return; b.textContent = text + LESSONS[id].name; b.onclick = () => { S.test.mode = id; input.save(); startTest(); }; }
function showMode() { const L = LESSONS[S.test.mode], did = lessons(); for (const o of $('tLessons').children) o.textContent = `${did[o.value] ? '✓ ' : ''}${LESSONS[o.value].name}`; $('tMode').value = S.test.mode; $('tMinRow').hidden = !!L; $('tNote').hidden = $('tHow').hidden = !L; $('tWhat').textContent = L ? 'One skill, again and again' : S.test.mode === 'exam' ? 'No help. It ends as soon as you fail' : 'Tells you each mistake as you go'; if (L) { const n = lessons()[S.test.mode]; $('tNote').textContent = `The examiner keeps bringing you back to the same skill until you have done ${L.goal} without a mistake. Mistakes here do not count towards your test results.${n ? ` You have finished this lesson ${n === 1 ? 'once' : `${n} times`}.` : ''}`; } }
function history() { try { const h = JSON.parse(localStorage.getItem(HIST)); return Array.isArray(h) ? h : []; } catch { return []; } }
function button(k) { return !input.pad ? KEYS[k] : k === 'wipers' && input.profile.buttons[k] == null && isG29(input.pad.id) ? 'D-pad down' : input.profile.buttons[k] == null ? `${KEYS[k]} on the keyboard` : buttonName(input.pad, input.profile.buttons[k]).replace(/^(Right|Left)/, (w) => w.toLowerCase()); }
const keyNames = () => ({ ...(input.pad ? { lights: button('lights'), wipers: button('wipers'), left: stalk() ? button('shiftDown') : button('indLeft'), right: stalk() ? button('shiftUp') : button('indRight'), hold: stalk() && !hold, hand: button('handbrake'), up: button('shiftUp'), down: button('shiftDown') } : { lights: 'L', wipers: 'K', left: 'Z', right: 'X', hand: 'Space', up: 'E key', down: 'Q key' }), on: { lights: beams, wipers } });
// Every session is kept, one that was left early too: its mistakes still say what to practise.
function record(v, early) { const h = history(); h.push({ d: Date.now(), test: exam.exam, min: S.test.min, t: Math.round(exam.time), pass: !early && v.pass, early, n: [v.E, v.D, v.L], ids: exam.faults.map((f) => f.id) }); try { localStorage.setItem(HIST, JSON.stringify(h.slice(-20))); } catch { /* private mode */ } }
function keepTest(v = verdict(exam.faults)) { // left early: returns what to say about it
  if (exam.kept || exam.lesson || exam.time < 60) return ''; exam.kept = true; record(v, true); const n = exam.faults.length, min = Math.max(1, Math.round(exam.time / 60));
  return `Your ${exam.exam ? 'exam' : 'practice'} was saved: ${n ? `${n} ${n === 1 ? 'mistake' : 'mistakes'}` : 'no mistakes'} in ${min} ${min === 1 ? 'minute' : 'minutes'}. See Driving test, Results.`;
}
const NOVOICE = 'Windows has no voice for that language on this PC, so those instructions will appear as text only.';
// ---- the tutorial: a list of chapters, and a page that explains one before you drive it
function openLearn(note = '') {
  const did = lessons(), next = nextChapter(did); $('lNote').textContent = note; $('lMute').hidden = hasVoice('es') && S.volume > 0; $('lMute').textContent = hasVoice('es') ? 'Sound is off. Turn it up in Settings.' : NOVOICE;
  $('lList').replaceChildren(...CHAPTERS.map((c, i) => { const b = el('button', c === next ? 'next' : ''); b.append(el('i', did[c.id] ? 'ok' : '', did[c.id] ? '✓' : String(i + 1)), el('span', '', c.name), el('small', '', did[c.id] ? 'Done' : `About ${c.mins} min`)); b.onclick = () => openBrief(c.id, 'learn'); return b; }));
  $('lGo').textContent = !next ? 'Start again' : did[CHAPTERS[0].id] ? 'Next chapter' : 'Start'; setMode('learn'); $('lGo').focus({ preventScroll: true });
}
function openBrief(id, from) {
  const c = chapter(id), i = CHAPTERS.indexOf(c); card = id; cardFrom = from; $('cTitle').textContent = c.name; $('cNo').textContent = `Chapter ${i + 1} of ${CHAPTERS.length}`; const by = !input.pad ? 'keys' : gamepad() ? 'pad' : ''; $('cPic').innerHTML = picture(id, by); $('cStars').hidden = $('cAgain').hidden = true; $('cGo').textContent = 'Drive'; $('cGoal').textContent = c.goal;
  $('cTips').replaceChildren(...[c.other?.[by] || c.tips[0], ...c.tips.slice(1)].map((t) => el('li', '', t))); setMode('brief'); $('cGo').focus({ preventScroll: true });
}
function openTest() {
  lampKeys(); listKeys(); $('tKeys').hidden = hasVoice(S.test.voice); $('tKeys').textContent = NOVOICE; $('tGears').hidden = gears() === 'auto';
  const h = history(), by = {}; h.forEach((x) => x.ids?.forEach((i) => { by[i] = (by[i] || 0) + 1; }));
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([i, c]) => `${FAULTS[i]?.[2]} (${c})`);
  const full = h.filter((x) => !x.early);
  $('tHist').textContent = h.length ? `${full.length ? `You passed ${full.filter((x) => x.pass).length} of your last ${full.length} complete ${full.length === 1 ? 'session' : 'sessions'}.` : 'No complete session yet.'}${top.length ? ` Most common mistakes: ${top.join(', ')}.` : ''}` : 'No sessions finished yet.';
  $('tRows').replaceChildren(...h.slice(-10).reverse().map((x) => { const li = el('li', x.early ? '' : x.pass ? 'ok' : 'no'), [E, D, L] = x.n || [0, 0, 0], many = (n, w) => (n ? [`${n} ${w}${n === 1 ? '' : 's'}`] : []); li.append(el('b', '', x.early ? 'Left early' : x.pass ? 'Apto' : 'No apto'), el('span', '', new Date(x.d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })), el('span', '', `${x.test ? 'Exam' : 'Practice'}${x.t ? `, ${clock(x.t)}` : ''}`), el('span', '', [...many(E, 'eliminatoria'), ...many(D, 'deficiente'), ...many(L, 'leve')].join(', ') || 'no mistakes')); return li; }));
  practise($('tWeak'), lessonFor(h.slice(-6).flatMap((x) => x.ids || [])), 'Practise my weak spot: '); showMode();
  setMode('test'); $('tGo').focus({ preventScroll: true });
}

function freeStep(dt, st) {
  if (input.take('indLeft')) exam.setInd(-1);
  if (input.take('indRight')) exam.setInd(1);
  car.v = car.speed; if (tripStep(dt)) return;
  if (accident) { if (accidentStep(dt)) return; endAccident(); if (basics?.drill) { startDrill(basics.drill.id); return; } const p = parkUp(free.safe); if (p) free.safe = { x: p.x, z: p.z, psi: p.psi }; return; }
  traffic.update(dt);
  const hit = bump(dt); if (heavy(hit)) return; if (hit === 'ped') say(traffic.hz.busy && traffic.hz.now.kid ? 'Careful! A child ran out.' : 'Careful! Let the pedestrian cross.', 2); if (hit === 'rider') say('Careful! Leave cyclists and e-scooters 1.5 metres.', 2.5);
  for (const q of traffic.hz.log.splice(0)) if (q.gap < 1.45) say(`Too close: ${Math.max(0, q.gap).toFixed(1)} m. Leave at least 1.5 m.`, 3);
  if (basics?.drill) { drillStep(dt, hit); return; }
  const goal = gps.dest; free.update(dt, st); gps.update(dt, car, free.w); if (goal && !gps.dest && !gps.roam) arrived(goal.id); if (basics) { basicsStep(dt, st); return; } banner(gps.next);
  if (free.tip) { if (S.tips) say(free.tip, 4.5); if (free.slip && tally) { tally.slips[free.slip] = (tally.slips[free.slip] || 0) + 1; } free.tip = free.slip = null; }
  const o = town.over?.(free.w); if (o && !rollOn(o)) travel(o);
}
// The long empty middle of a motorway trip can be left out: join again at the last junction before your exit.
function skipSpot() { return game === 'free' && !trip && !accident && town.ahead ? town.ahead(town.where(car.x, car.z, car.psi), gps.dest) : null; }
function skipAhead() {
  const p = skipSpot(); if (!p) return; resume(); wait = 0; trip = { skip: p, t: 0, rolling: gears() === 'auto' && !hold && car.gear > 0 };
  $('awayTitle').textContent = town.street(gps.dest.edge, gps.dest.s); $('awayText').textContent = `Skipping ahead. You join the motorway again, close to ${gps.dest.en.replace(/^Exit/, 'exit')}.`; $('away').hidden = false;
}
// The edge of a map when the next one is not ready yet: a dark screen until it is.
let trip = null;
function tourGoal() { const goal = S.dest === 'round' ? farEnd(here) : wayTo(S.dest), R = S.tour; if (S.dest === 'round') S.tour = { to: goal, home: here, back: true }; else if (!goal) S.tour = null; else if (R?.to !== goal) S.tour = { to: goal }; return goal; }
const wantedTown = () => { const seen = gps.dest; return S.tour?.to || (seen && here in SIDES && (seen.slip ? town.townOf(seen.slip) : town.way === 'apv' ? 'valencia' : 'castellon')); };
const nextDest = (T, way, goal, id, wanted) => (way ? (goal ? T.placeOf(goal) : 'none') : !wanted ? 'none' : wanted === id ? T.way.mid : `to_${wanted}`); // the wrong exit: the satnav leads back to the motorway
// From one map into the next without stopping: the car keeps its speed, gear, lane and lights, and only the road under it changes.
function rollOn(o) {
  const w = o.w, off = w.lat - (w.slip ? w.slip.lat : town.laneLat(w.edge, w.lane)), turn = Math.max(-0.12, Math.min(0.12, Math.atan2(Math.sin(car.psi - w.psi), Math.cos(car.psi - w.psi)))), from = here, seen = gps.dest;
  const to = o.exit ? town.townOf(o.exit) : o.city, goal = o.out ? wayTo(S.dest) || (S.dest === 'round' ? farEnd(here) : null) : null, id = o.out ? heading(here, goal || farEnd(here)) : to || here; if (!realms[id]) return false;
  const slope = w.slip ? Math.atan(60 * w.slip.u / 67600) * (w.slip.q.kind === 'x' ? -1 : 1) : 0, lean = Math.max(-0.12, Math.min(0.12, turn - slope)), wanted = wantedTown(), cam = { mode: world.mode, turn: world.camPsi == null ? null : world.camPsi - car.psi, glance: world.glance }, lit = [beams, wipers], arrow = exam.ind, fixed = cruise.on;
  world.melt(); let p, text;
  if (id === here) { // a service area, or an exit whose town is not in the game: straight back on
    p = town.next(o.exit); if (seen && (seen.slip === o.exit || !seen.edge || seen.s < w.s)) { S.dest = 'none'; fillDest(); gps.go('none'); } text = `${seen?.slip === o.exit ? 'You have arrived. ' : ''}You left ${o.exit.ref ? `at ${o.exit.name}` : 'for the service area'}. Now joining the motorway again.`;
  } else {
    if (o.out) tourGoal(); S.city = id; $('fCity').value = id; delete S.spots?.[here]; const T = realms[id].town; T.face?.(id); S.dest = nextDest(T, o.out, goal, id, wanted);
    p = o.out ? T.enter(from, goal, w.edge.c > 5, w.lane, off) : T.enter(o.city ? w.lane : 0, off); useRealm(id); fillDest(); place(); [beams, wipers] = lit; traffic.count = +S.traffic; traffic.risk = +S.risk; free.start(car);
    text = o.out ? (w.edge.c > 5 ? `You are on the motorway${goal ? ` to ${CITIES[goal]}` : ''}.` : 'Speed up, indicate left and join when there is a gap.') : `Welcome to ${CITIES[id]}.${car.speed * 3.6 > town.limitAt(town.way.into) + 5 ? ` Slow down: the limit is ${units.mph ? `${Math.round(town.limitAt(town.way.into) / 1.609)} mph` : `${town.limitAt(town.way.into)} km/h`}.` : ''}`;
  }
  Object.assign(car, { x: p.x, z: p.z, psi: p.psi + lean, y: 0, track: roads }); car.loc = roads.locate(p.x, p.z); free.w = null; free.safe = p; exam.ind = arrow; traffic.reset(car); if (id !== from) gps.go(S.dest, car);
  world.mode = cam.mode; world.glance = cam.glance; world.camPsi = cam.turn == null ? null : car.psi + cam.turn; if (world.town) world.town.nearT = 0; if (fixed && !o.out) cruise.stop(); showHud(); input.save(); say(text, 5); return true;
}
function travel(o) {
  trip = { ...o, t: 0, rolling: gears() === 'auto' && !hold && car.gear > 0 }; let title, text;
  if (o.out) { // out of a town, onto the motorway: the satnav's choice, or else towards the far end
    const goal = tourGoal();
    trip.way = heading(here, goal || farEnd(here)); trip.from = here; trip.goal = goal; title = ['pucol', 'pobla', 'alboraya', 'valencia'].includes(here) ? 'Autovía V-21' : 'Autopista AP-7'; text = `Leaving ${CITIES[here]}. Next, you join the motorway to ${goal ? CITIES[goal] : trip.way === 'apv' ? 'Valencia' : 'Castellón'}.`;
  } else if (o.exit) {
    const to = town.townOf(o.exit); title = o.exit.ref ? `Salida ${o.exit.ref}` : 'Área de servicio'; if (to) { trip.city = to; trip.exit = null; text = `Leaving the motorway for ${CITIES[to]}.`; } else text = `${gps.dest?.slip === o.exit ? 'You have arrived. ' : ''}You left ${o.exit.ref ? `at ${o.exit.name}` : 'for the service area'}. Now joining the motorway again.`;
  } else { title = CITIES[o.city]; text = `You have reached the end of the motorway. Carrying on in ${CITIES[o.city]}.`; }
  $('awayTitle').textContent = title; $('awayText').textContent = text; $('away').hidden = false;
}
function tripStep(dt) { // returns true while the car is not yours
  if (!trip) return false; trip.t += dt; if (trip.t < 0.7) return true;
  if (!trip.moved) { trip.moved = true; const d = gps.dest;
    if (trip.skip) { mend(); free.safe = trip.skip; free.w = null; putCar(free.safe); exam.ind = 0; traffic.reset(car); world.snapCamera(); if (world.town) world.town.nearT = 0; }
    else if (trip.exit) { mend(); free.safe = town.next(trip.exit); putCar(free.safe); exam.ind = 0; traffic.reset(car); if (d && (d.slip === trip.exit || !d.edge || d.s < traffic.player.w.s)) { S.dest = 'none'; input.save(); fillDest(); gps.go('none'); } world.snapCamera(); if (world.town) world.town.nearT = 0; }
    else { const id = trip.way || trip.city, sum = tally, wanted = wantedTown(); S.city = id; $('fCity').value = id; delete S.spots?.[here];
      (realms[id] ? Promise.resolve() : loadCity(id)).then(() => { if (game !== 'free' || !trip) return; const keep = trip, T = realms[id].town, paused = mode === 'menu'; T.face?.(id);
        S.dest = nextDest(T, trip.way, trip.goal, id, wanted);
        startFree(true, () => (keep.way ? T.entryFrom(keep.from, keep.goal) : T.entry)); tally = sum; trip = keep; trip.ready = true; if (paused) setMode('menu'); }, () => { trip = null; $('away').hidden = true; goHome(`The map of ${id in SIDES ? 'the motorway' : CITIES[id]} did not load. Check your connection and try again.`); }); }
  }
  if (trip.t > 3.4 && (trip.exit || trip.skip || trip.ready)) { const roll = trip.rolling; trip = null; $('away').hidden = true; if (roll) { hold = false; say(town.next ? 'Still in D: speed up, indicate left and join.' : `Welcome to ${CITIES[here]}. You are still in D.`, 4); } else if (gears() === 'auto') say(leaveP(), 5); return false; } return true;
}
// Reached the place the satnav was set to. On a round trip that is where the way back begins.
function arrived(id) {
  const R = S.tour; S.dest = 'none'; if (!R && !town.next) say(`You have arrived. To go somewhere else, stop and ${input.pad && isG29(input.pad.id) ? 'turn the red dial' : `press ${button('repeat')}`}.`, 6);
  if (R && id === town.way?.mid && here === R.to) { if (R.back) { S.tour = { to: R.home, last: true }; S.dest = `to_${R.home}`; gps.go(S.dest, car); say(`Now back to ${CITIES[R.home]}.`, 4); } else { S.tour = null; if (R.last) say(tallyText('Round trip complete:') || 'Round trip complete.', 7); } }
  fillDest(); input.save();
}
let shownNav = '';
function banner(n) { // the satnav's next instruction, in the examiner's place
  $('exam').hidden = !n; const togo = gps.togo(); if ($('xLeft').textContent !== togo) $('xLeft').textContent = togo; if (!n) { shownNav = ''; return; } { const d = n.d > 14 && n.icon !== 'pin' ? metres(n.d) : '', cut = d ? n.en.replace(/^In [^,]+, (.)/, (_, c) => c.toUpperCase()).replace(new RegExp(`(, | for )${d.replace(/\./g, '\\.')}(?=$|,)`), '') : n.en; if ($('xDist').textContent !== d) $('xDist').textContent = d; if ($('xEn').textContent !== cut) $('xEn').textContent = cut; } if (shownNav === n.es) return; shownNav = n.es; $('xEs').textContent = n.es;
  $('xIcon').innerHTML = `<svg viewBox="0 0 54 60"><path d="${ICON[n.icon]}" fill="none" stroke="#fff" stroke-width="7"/></svg>`;
}
function heavy(hit) { // is this one bad enough to stop for?
  const s = crash.struck; if (s && s.kind !== 'door') { startAccident(s.kind, s.v, s.kind === 'dog' ? 'crash' : hit); return true; }
  if (s) say('You took the door off. Leave a metre and a half beside parked cars.', 3.5); const v = Math.max(0, ...crash.events.filter((e) => e.a === car || e.b === car).map((e) => e.v)); if (!s && v > 6.5) { startAccident('crash', v, 'crash'); return true; } if (crash.scraped > 60 && car.speed > 8) { startAccident('scrape', car.speed, 'crash'); return true; } return false;
}
function bump(dt) { // collisions, with their dents and noise
  const hit = crash.step(dt, car); let v = 0; for (const e of crash.events) { wrecked = true; if (e.v > 0.8) world.crash(car, e); v = Math.max(v, e.v); }
  if (v > 0.8 && performance.now() > (bump.quiet || 0)) { if (!accident) bumped(); sound.crash(v); if (S.rumble) input.rumble(v / 8, v / 5, 260); bump.quiet = performance.now() + 120; }
  if (car.scrape && !accident) { bumped(); wrecked = true; if (crash.scraped > 1.5) say(`Scraping the ${town.next ? 'barrier' : 'wall'}! Brake gently and steer away.`, 1.5); }
  if (car.scrape && (scrapeT += dt) > 0.07) { scrapeT = 0; world.scrape(car, crash.rub); }
  return hit;
}
let scrapeT = 0;
function testStep(dt, st) {
  if (input.take('indLeft')) exam.setInd(-1);
  if (input.take('indRight')) exam.setInd(1);
  car.v = car.speed; let hit;
  if (accident) { if (accidentStep(dt)) return; hit = accident.hit; endAccident(); exam.contact = hit; exam.update(dt, st); if (exam.done) return; exam.crashed = true; crashT = 0; }
  else { traffic.update(dt); hit = bump(dt); if (heavy(hit)) return; if (hit === 'crash' && crash.rammed) { hit = null; say('They ran into the back of you. That is not your fault.', 3); } }
  if (crashT > 0) { say('Crash! You will start again parked at the kerb.', 0.3); if ((crashT -= dt) > 0) return; } // let it play out, without marking what happens next
  else if (!exam.crashed) { exam.contact = hit; exam.update(dt, st); if (exam.done) return; if (exam.crashed) { crashT = 2.5; return; } }
  if (exam.crashed && !exam.lesson?.spot) { exam.crashed = exam.moveOn = false; exam.restart(parkUp(exam.safe)); return; }
  if (exam.crashed || exam.moveOn) { exam.crashed = exam.moveOn = false; mend(); putCar(exam.safe); if (exam.phase === 'park') exam.phase = 'drive'; exam.edgeKey = null; exam.entry = null; traffic.hz.clear(); for (const r of traffic.hz.riders) if (Math.hypot(r.x - car.x, r.z - car.z) < 14) traffic.spawn(r); for (const c of traffic.cars) if (Math.hypot(c.x - car.x, c.z - car.z) < 12) traffic.spawn(c); world.snapCamera(); }
}
function limitSign(v) {
  $('xLimit').textContent = v; $('xLimit').className = car.speed * 3.6 > v + 3 ? 'over' : '';
  $('xMph').textContent = S.units === 'mph' && game === 'free' ? `${Math.round(v * 0.62137)} mph` : '';
}
function testHud(dt) {
  $('xTime').textContent = clock(exam.time);
  const v = verdict(exam.faults), n = v.E + v.D + v.L; $('xCount').textContent = exam.exam ? 'Exam' : exam.lesson ? `${exam.lesson.ok} of ${exam.lesson.goal} clean` : `${n ? n === 1 ? '1 mistake' : `${n} mistakes` : 'No mistakes'}${v.pass ? '' : ', failed'}`;
  $('xLimit').hidden = exam.exam; limitSign(exam.limit);
  if ((hintT -= dt) <= 0) { hintT = 0.25; $('xHint').textContent = exam.exam || !(S.test.hints || tutor) ? '' : exam.coach(keyNames(), car); }
  if (faultT > 0 && (faultT -= dt) <= 0) $('xFault').hidden = true;
}

$('bDrive').onclick = resume;
$('bTest').onclick = openTest;
$('bGo').onclick = () => { if (S.last === 'yard') startDrill(DRILLS.some((d) => d.id === S.yard) ? S.yard : DRILLS[0].id); else if (S.last === 'test') beginTest(); else { openRide(); startFree(); } };
for (const m of PANELS) $(m).querySelectorAll('.tabs button').forEach((b, i) => { b.onclick = () => { if (m === 'setup') setup.cancel(); showTab(m, i); }; b.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); turnPage(m, d); } }; });
$('bFree').onclick = openRide; $('fGo').onclick = () => startFree(); $('fBack').onclick = leave;
$('bRestart').onclick = () => { if (confirmed($('bRestart'), 'End this test? Press again')) restart(); };
$('bEnd').onclick = () => exam.finish('quit');
$('bAgain').onclick = () => { const a = free.again; if (!a) return; free.again = null; free.trail = []; free.safe = { x: a.p.x, z: a.p.z, psi: a.p.psi }; mend(); putCar(free.safe); exam.ind = 0; free.w = null; traffic.reset(car); gps.go(S.dest, car); world.snapCamera(); if (world.town) world.town.nearT = 0; resume(); wait = 0; say(`Back a little, so you can try that again. ${gears() === 'auto' ? leaveP() : ''}`, 6); };
$('bSkip').onclick = () => { if (basics?.drill) openYard(); else if (basics) { basics.skip(); resume(); if (basics.over) bravo = 0.5; showStep(); } else skipAhead(); };
$('bLearn').onclick = () => openLearn(); $('lBack').onclick = $('cBack').onclick = leave; $('lGo').onclick = () => openBrief((nextChapter(lessons()) || CHAPTERS[0]).id, 'learn');
$('bYard').onclick = openYard; $('yBack').onclick = leave; $('cAgain').onclick = () => startDrill(card.id);
$('cGo').onclick = () => { if (cardFrom === 'yard') { const n = $('cGo').dataset.next; if (n) openDrill(DRILLS.find((d) => d.id === n)); else startDrill(card.id); return; } if (card === 'basics') { startBasics(); return; } S.test.mode = card; input.save(); startTest(null, cardFrom === 'learn' ? card : null); };
$('lWords').append(...PHRASES.map(([es, en]) => { const b = el('button', '', es); b.lang = 'es'; const s = el('small', '', en); s.lang = 'en'; b.append(s); b.onclick = () => speak('es', es, '', muted ? 0 : S.volume); return b; }));
$('tGo').onclick = beginTest; $('kBack').onclick = leave; $('lChecks').textContent = 'Practise the vehicle checks'; $('lChecks').onclick = () => practiseChecks(() => { openLearn(); showTab('learn', 2); $('lChecks').focus({ preventScroll: true }); }); $('tCheck').value = S.test.checks; $('tCheck').onchange = (e) => { S.test.checks = e.target.value; input.save(); }; $('tHow').onclick = () => openBrief(S.test.mode, 'test'); $('rBack').onclick = () => { showReport(kept); $('rDone').focus(); }; $('tBack').onclick = $('rDone').onclick = leave; $('rAgain').onclick = openTest;
for (const k in LESSONS) $('tLessons').append(new Option(LESSONS[k].name, k));
if (!['practice', 'exam'].includes(S.test.mode) && !LESSONS[S.test.mode]) S.test.mode = 'practice';
for (const [id, k] of [['tMode', 'mode'], ['tMin', 'min']]) { $(id).value = S.test[k]; $(id).onchange = (e) => { S.test[k] = e.target.value; input.save(); showMode(); }; }
for (const [id, k] of [['tEn', 'en'], ['tHints', 'hints'], ['tMap', 'map']]) { $(id).checked = S.test[k]; $(id).onchange = (e) => { S.test[k] = e.target.checked; input.save(); }; }
$('bSetup').onclick = $('bSetup2').onclick = () => setMode('setup');
$('bOpts').onclick = $('bOpts2').onclick = () => setMode('settings');
$('sDone').onclick = $('oDone').onclick = leave; $('bHome').onclick = () => { if (confirmed($('bHome'), 'End this test? Press again')) goHome(); };
$('bFull').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => { $('homeNote').textContent = 'The browser only allows full screen from the mouse or keyboard. Click the button, or press F11.'; });
S.traffic ??= '15'; S.risk ??= '1';
for (const [id, k] of [['oSteer', 'citySteer'], ['oTraffic', 'traffic'], ['fTraffic', 'traffic'], ['oRisk', 'risk'], ['fRisk', 'risk']]) { if (id[0] === 'f') $(id).innerHTML = $('o' + id.slice(1)).innerHTML; $(id).value = S[k]; $(id).onchange = (e) => { S[k] = e.target.value; input.save(); $('fTraffic').value = $('oTraffic').value = S.traffic; $('fRisk').value = $('oRisk').value = S.risk; }; }
const scenes = document.querySelectorAll('[data-scene]'), showScene = () => { for (const e of scenes) e.value = S.scene[e.dataset.scene]; }; showScene(); // the test and free drive share these
function groups(l) { const all = Object.entries(l), box = (label, list) => { const g = document.createElement('optgroup'); g.label = label; g.append(...list.map(([k, p]) => new Option(p[1], k))); return g; }, far = all.filter(([k]) => isTrip(k)), near = all.filter(([k]) => !isTrip(k)); const sort = (p) => SORTS.findIndex(([, r]) => r.test(p[1])), here = SORTS.map(([name], i) => box(name, near.filter(([, p]) => sort(p) === i))).filter((b) => b.children.length); return far.length ? [here[0], box('Other towns, by motorway', far), ...here.slice(1)].filter(Boolean) : near.map(([k, p]) => new Option(p[1], k)); }
function recall() { if (['none', 'random', 'round'].includes(S.dest)) return; const l = ((S.recent ??= {})[S.city] || []).filter((k) => k !== S.dest); S.recent[S.city] = [S.dest, ...l].slice(0, 3); } // the last three places you asked for in each town
function fillDest() { // the places on offer depend on the map; the list is there before the map itself is loaded
  const l = S.city === 'town' ? PLACES : Object.fromEntries(Object.entries(DESTINATIONS[S.city] || {}).map(([k, n]) => [k, [n, S.units === 'mph' ? n.replace(/\((\d+) km\)/, (_, q) => { const m = Math.round(q / 1.609); return `(${m} ${m === 1 ? 'mile' : 'miles'})`; }) : n]])); if (!l[S.dest] && S.dest !== 'random') S.dest = 'none';
  for (const id of ['fDest', 'mDest']) { $(id).replaceChildren(new Option('No destination', 'none'), new Option('Surprise me, one after another', 'random')); const old = Object.keys(l).length > 6 ? (S.recent?.[S.city] || []).filter((k) => l[k]) : []; if (old.length) { const g = document.createElement('optgroup'); g.label = 'Recent'; g.append(...old.map((k) => new Option(l[k][1], k))); $(id).append(g); } $(id).append(...groups(Object.fromEntries(Object.entries(l).filter(([k]) => !old.includes(k))))); $(id).value = S.dest; }
  $('fMapNote').hidden = S.city === 'town'; $('osm').hidden = S.city === 'town';
}
$('fCity').append(new Option('Villar del Toro, the practice town', 'town'), ...Object.entries(CITIES).map(([k, n]) => new Option(WAYS[k] || TOWNS[k].menu || `${n}, real streets`, k))); $('fCity').value = S.city; fillDest();
$('fCity').onchange = (e) => { S.city = e.target.value; S.dest = 'none'; S.tour = null; input.save(); fillDest(); showStart(); };
$('fStart').onchange = (e) => { S.startAt = e.target.value; input.save(); };
for (const id of ['fDest', 'mDest']) {
  $(id).onchange = (e) => { if (S.dest !== e.target.value) S.tour = null; S.dest = $('fDest').value = $('mDest').value = e.target.value; if (game === 'free') recall(); input.save(); if (game === 'free') { gps.go(S.dest, car); if (missing().length) { $('menuNote').textContent = 'Loading the map of where you are going…'; setTimeout(() => loadAhead(true).finally(() => { $('menuNote').textContent = ''; }), 60); } } };
}
// ---- which car; shared by the test and free drive
function setCar(id) { S.car = id; car.spec = SPECS[id]; car.reset(0, true); world.setCar(id); for (const e of ['fCar', 'tCar']) $(e).value = id; for (const e of document.querySelectorAll('.carNote')) e.textContent = SPECS[id].note; }
for (const e of ['fCar', 'tCar']) { $(e).append(...Object.keys(SPECS).filter((k) => k !== 'road').map((k) => new Option(SPECS[k].name, k))); $(e).onchange = (v) => { setCar(v.target.value); input.save(); }; }
setCar(S.car);
$('yCoach').onchange = (e) => { S.coach = !!e.target.value; input.save(); }; $('yCar').innerHTML = $('fCar').innerHTML; $('yCar').onchange = (e) => { if (game) { S.car = e.target.value; swap = car.spec !== SPECS[S.car]; } else setCar(e.target.value); input.save(); };
function changeCar() { swap = false; setCar(S.car); }
$('mCar').innerHTML = $('fCar').innerHTML; $('mCar').onchange = (e) => { S.car = e.target.value; swap = car.spec !== SPECS[S.car]; $('mCarNote').textContent = swap ? 'You change cars when you resume, and start again in P' : SPECS[S.car].note; input.save(); };
for (const id of ['fVoice', 'mVoice']) { $(id).value = S.gpsVoice; $(id).onchange = (e) => { S.gpsVoice = $('fVoice').value = $('mVoice').value = e.target.value; input.save(); speak(S.gpsVoice, 'En cien metros, gire a la derecha.', 'In 100 metres, turn right.', muted ? 0 : S.volume); }; }
$('tVoice').value = S.test.voice; $('tVoice').onchange = (e) => { S.test.voice = e.target.value; input.save(); $('tKeys').hidden = hasVoice(S.test.voice); speak(S.test.voice, 'Gire a la derecha, por favor.', 'Turn right, please.', muted ? 0 : S.volume); };
for (const e of scenes) e.onchange = () => { S.scene[e.dataset.scene] = e.value; input.save(); showScene(); changeSky(e.dataset.scene); };
if (!S.gfxAuto) { S.gfxAuto = true; if (S.gfx !== 'fast') S.gfx = 'auto'; } // "High" used to be the default rather than a choice
S.mirror = ['auto', 'on', 'off'].includes(S.mirror) ? S.mirror : 'auto'; $('oMirror').value = S.mirror; $('oMirror').onchange = (e) => { S.mirror = e.target.value; input.save(); };
S.mirrorAt = S.mirrorAt === 'right' ? 'right' : 'middle'; $('oMirrorAt').value = S.mirrorAt; $('oMirrorAt').onchange = (e) => { S.mirrorAt = e.target.value; input.save(); };
$('oGfx').value = S.gfx; world.setQuality(S.gfx !== 'fast'); $('oGfx').onchange = (e) => { S.gfx = e.target.value; eased = false; slowT = 0; world.setQuality(S.gfx !== 'fast'); input.save(); };
// Automatic graphics: six seconds in a row below about 40 frames a second turns the detail down until the game is opened again.
function pace(secs) {
  if (S.gfx !== 'auto' || eased || mode !== 'drive' || wait > 0 || secs > 0.25) { slowT = 0; return; }
  pace.avg = (pace.avg || 0.016) * 0.95 + secs * 0.05; slowT = pace.avg > 0.025 ? slowT + secs : 0;
  if (slowT > 6) { eased = true; slowT = 0; world.setQuality(false); say('It was stuttering, so the graphics are now set to Fast.', 4); }
}
$('oText').value = S.text; const textSize = () => document.body.classList.toggle('bigtext', S.text === 'large'); textSize(); $('oText').onchange = (e) => { S.text = e.target.value; textSize(); input.save(); };
const SEAT = { oSeatH: 'h', oSeatD: 'd', oView: 'view' }, seats = () => { for (const [id, k] of Object.entries(SEAT)) $(id).value = S.seat[k]; }; seats();
for (const [id, k] of Object.entries(SEAT)) $(id).oninput = (e) => { S.seat[k] = +e.target.value; world.seatMoved = true; input.save(); };
$('oSeat0').onclick = () => { Object.assign(S.seat, { h: 0, d: 0, view: 64 }); seats(); world.seatMoved = true; input.save(); };
S.paddles ??= 'stalks'; $('oPaddles').value = S.paddles; $('oPaddles').onchange = (e) => { S.paddles = e.target.value; input.save(); listKeys(); };
$('oGear').value = S.gearbox; $('oUnits').value = S.units; for (const k of ['own', 'around']) if (!(S[k] >= 0 && S[k] <= 1)) S[k] = 1;
$('oVol').value = S.volume; $('oOwn').value = S.own; $('oAround').value = S.around; $('oAids').checked = S.aids; S.creep ??= true; for (const [id, k] of [['oPark', 'sensors'], ['oChime', 'chime'], ['oTips', 'tips'], ['oRumble', 'rumble']]) { S[k] ??= true; $(id).checked = S[k]; $(id).onchange = (e) => { S[k] = e.target.checked; input.save(); }; } $('oCreep').checked = S.creep; $('oCreep').onchange = (e) => { S.creep = e.target.checked; input.save(); };
$('oGear').onchange = (e) => { S.gearbox = e.target.value; input.save(); listKeys(); };
$('oUnits').onchange = (e) => { S.units = e.target.value; input.save(); fillDest(); };
// Moving a slider plays a moment of what it controls, so the two can be balanced without driving off.
// Everything this browser remembers, as one line of text to paste into another one.
let duck = 1;
const moved = (t) => { $('oMoved').hidden = !t; $('oMoved').textContent = t; };
// The people who play here. Changing driver reloads the page, which then starts with that driver's own save.
const drivers = new Drivers({
  get: () => ({ s: S, l: lessons(), t: history() }),
  set: ({ s, l, t }) => { for (const k in own(S)) delete S[k]; Object.assign(S, s); input.save(); try { localStorage.setItem(LESS, JSON.stringify(l)); localStorage.setItem(HIST, JSON.stringify(t)); } catch { /* private mode */ } },
});
const again = (ms = 500) => setTimeout(() => location.reload(), ms), swapTo = (go) => { try { if (go()) { $('wNote').textContent = 'One moment…'; $('who').inert = true; again(); return true; } } catch { $('wNote').textContent = 'This browser does not let the game save, so there can only be one driver.'; } return false; };
const pack = () => { const { s, ...rest } = { s: { ...S, deviceId: null }, l: lessons(), t: history() }; return `WD1.${btoa(Array.from(new TextEncoder().encode(JSON.stringify({ s, ...rest, d: drivers.all() })), (c) => String.fromCharCode(c)).join(''))}`; };
function unpack(text) { // null when it is not one of ours
  try {
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.trim().replace(/^WD1\./, '')), (c) => c.charCodeAt(0)))), obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
    if (!text.trim().startsWith('WD1.') || !obj(d.s) || !obj(d.s.profiles)) return null; const who = readDrivers(d.d); for (const p of who?.list || []) p.s = fit(p.s, S);
    return { s: fit(d.s, S), l: okLessons(d.l), t: okTests(d.t), who };
  } catch { return null; }
}
const codeRow = (name, value, on) => { $('oCodeRow').hidden = !name; $('oCodeName').textContent = name; $('oCode').value = value; $('oCode').readOnly = !on; $('oCode').oninput = on; if (name) { $('oCode').focus(); $('oCode').select(); } };
$('oCopy').onclick = async () => {
  codeRow('', ''); const code = pack();
  try { await navigator.clipboard.writeText(code); moved('Copied. Open WheelDrive in the other browser, then Settings, Paste settings.'); } catch { codeRow('Copy this with Ctrl+C', code); moved('Then open WheelDrive in the other browser, and choose Settings, Paste settings.'); }
};
$('oPaste').onclick = () => {
  if (game) { moved('Finish your drive first, then paste from the home screen.'); return; }
  moved('This replaces the wheel setup and options in this browser. Drivers, finished lessons and results are added together.');
  codeRow('Press Ctrl+V here', '', () => {
    if (!$('oCode').value.trim()) return; const d = unpack($('oCode').value); if (!d) { moved('That is not a WheelDrive settings code. Copy it again in the other browser.'); return; }
    codeRow('', ''); restore(d); moved('Done. Loading your settings…');
  });
};
function restore(d) { // options are replaced, lessons and results are added together
  if (d.who) { drivers.merge(d.who); Object.assign(S, shared(d.s)); input.save(); } else { Object.assign(S, d.s); drivers.live.set({ s: own(S), l: addLessons(lessons(), d.l), t: addTests(history(), d.t) }); } // files from before there were drivers have one
  again(900);
}
// The page where you choose who is driving.
const progress = (l, t) => { const n = CHAPTERS.filter((c) => l[c.id]).length, h = t.filter((x) => !x.early); return [n ? `${n} of ${CHAPTERS.length} chapters` : '', h.length ? `passed ${h.filter((x) => x.pass).length} of ${h.length} tests` : ''].filter(Boolean).join(', ') || 'Nothing finished yet'; };
function openWho() {
  const me = drivers.me; $('wNote').textContent = ''; $('wName').value = me.name; $('wNow').textContent = progress(lessons(), history()); $('wNew').value = ''; $('wNew').placeholder = drivers.spare(); $('wAddRow').hidden = $('wAdd').hidden = drivers.full; $('wFull').hidden = !drivers.full;
  const rest = drivers.d.list.filter((p) => p !== me); $('wOthers').hidden = !rest.length;
  $('wList').replaceChildren(...rest.map((p) => {
    const row = el('div'), go = el('button', '', p.name), x = el('button', 'quietly', 'Remove'); go.append(el('small', '', progress(p.l, p.t))); go.onclick = () => swapTo(() => drivers.use(p.id)); x.setAttribute('aria-label', `Remove ${p.name}`);
    x.onclick = () => { if (x.textContent === 'Remove') { x.textContent = 'Sure?'; $('wNote').textContent = `Remove ${p.name}? Their lessons, results and options will be lost.`; return; } drivers.remove(p.id); openWho(); $('wNote').textContent = `${p.name} has been removed.`; }; x.onblur = () => { if (x.textContent !== 'Remove') { x.textContent = 'Remove'; $('wNote').textContent = ''; } };
    row.append(go, x); return row;
  }));
  setMode('who'); ($('wList').querySelector('button') || $('wBack')).focus({ preventScroll: true });
}
$('bWho').onclick = openWho; $('wBack').onclick = leave; $('wFull').textContent = `There is room for ${MOST} drivers. Remove one to add another.`;
$('wName').onchange = () => { const ok = drivers.rename($('wName').value); $('wNote').textContent = ok ? 'Name saved.' : 'Choose a name that nobody else has.'; if (!ok) $('wName').value = drivers.me.name; };
$('wAdd').onclick = () => { const name = $('wNew').value; if (!swapTo(() => drivers.add(name)) && !$('wNote').textContent) $('wNote').textContent = 'Choose a name that nobody else has.'; };
$('wNew').onkeydown = (e) => { if (e.key === 'Enter') $('wAdd').click(); };
// The same line of text, kept in a file.
const filed = (t) => { $('oFiled').hidden = !t; $('oFiled').textContent = t; };
$('oSave').onclick = () => {
  const d = new Date(), two = (n) => String(n).padStart(2, '0'), a = el('a'); a.download = `WheelDrive save ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.txt`; a.href = URL.createObjectURL(new Blob([pack()], { type: 'text/plain' })); a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000); filed(`Look for "${a.download}" in your Downloads folder.`);
};
$('oLoad').onclick = () => { if (game) filed('Finish your drive first, then load the file from the home screen.'); else $('oFile').click(); };
$('oFile').onchange = async () => {
  const f = $('oFile').files[0]; $('oFile').value = ''; if (!f) return; const d = f.size < 1e6 ? unpack(await f.text().catch(() => '')) : null; if (!d) { filed(`"${f.name}" is not a WheelDrive save file. Nothing was changed.`); return; }
  const b = $('oLoad'), when = new Date(f.lastModified).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }); filed(`Load the save from ${when}? It replaces the wheel setup and options here. Lessons and results are added together.`);
  b.textContent = 'Yes, load it'; const ask = b.onclick, done = () => { b.textContent = 'Load a file'; b.onclick = ask; b.onblur = null; };
  b.onclick = () => { done(); restore(d); filed('Done. Loading your save…'); }; b.focus(); b.onblur = () => { done(); filed(''); };
};
// Who reads the instructions out. The browser can take a moment to list its voices, so the lists are filled when it does.
S.voices = { es: '', en: '', rate: 1, level: 0.5, ...S.voices }; setVoice(S.voices);
const trial = (k) => speak(k, 'En cien metros, gire a la derecha.', 'In 100 metres, turn right.', muted ? 0 : S.volume);
onVoices(() => {
  for (const [id, k] of [['oVoEs', 'es'], ['oVoEn', 'en']]) { const v = voicesFor(k).sort((a, b) => natural(b) - natural(a)); $(id).replaceChildren(new Option(v.length ? 'Automatic' : 'None on this PC', ''), ...v.map((x) => new Option(voiceName(x), x.name))); $(id).value = v.some((x) => x.name === S.voices[k]) ? S.voices[k] : ''; }
  $('oRobot').hidden = voicesFor('es').some((v) => natural(v) || /google/i.test(v.name));
});
for (const [id, k] of [['oVoEs', 'es'], ['oVoEn', 'en']]) $(id).onchange = (e) => { S.voices[k] = e.target.value; setVoice(S.voices); input.save(); trial(k); };
$('oRate').value = S.voices.rate; $('oRate').onchange = (e) => { S.voices.rate = +e.target.value; setVoice(S.voices); input.save(); trial('es'); };
$('oTalk').value = S.voices.level; $('oTalk').oninput = (e) => { S.voices.level = +e.target.value; setVoice(S.voices); muted = false; input.save(); }; $('oTalk').onchange = () => (S.voices.level ? trial(S.gpsVoice === 'en' ? 'en' : 'es') : hush());
let demo = null; const soundNote = () => { $('oMute').hidden = S.volume > 0; }; soundNote();
for (const [id, k] of [['oVol', 'volume'], ['oOwn', 'own'], ['oAround', 'around']]) $(id).oninput = (e) => { S[k] = +e.target.value; muted = false; soundNote(); input.save(); sound.start(); demo = { k, t: 1.6, at: demo?.at || 0 }; };
function playDemo(dt) {
  if ((demo.t -= dt) <= 0) { demo = null; return false; } demo.at += dt; const s = car.spec, only = demo.k === 'around', v = only ? 0 : 9;
  const me = { spec: only ? SPECS.electric : s, speed: v, vx: v, rpm: s.motor ? 2200 : s.idle * 2.4, running: s.sound && s.motor ? true : undefined, load: only ? 0 : 0.45, skid: 0, grass: 0, kerb: 0, impact: 0, x: 0, z: 0, psi: 0 };
  sound.update(me, S.volume, true, { own: S.own, around: S.around, cars: demo.k === 'own' ? [] : [{ x: 5 * Math.sin(demo.at * 2), z: 3, psi: 1.57, v: 9, a: 0.5, fuel: 0 }] }); return true;
}
$('oAids').onchange = (e) => { S.aids = e.target.checked; input.save(); };
// ---- installing it as an app: its own window and icon, and it works offline
let offer = null; const isApp = matchMedia('(display-mode: standalone)').matches; $('bApp').hidden = isApp;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; });
addEventListener('appinstalled', () => { offer = null; $('bApp').hidden = true; $('homeNote').textContent = 'Installed. You can now open WheelDrive from the Start menu.'; });
$('bApp').onclick = async () => {
  if (offer) { const o = offer; offer = null; await o.prompt().catch(() => {}); return; } // the browser asks before it installs anything
  $('homeNote').textContent = 'To install, open this page in Chrome or Edge and choose Install in the address bar or the browser menu. If it is already installed, open it from the Start menu.';
};
navigator.serviceWorker?.register('sw.js').catch(() => {}); // not allowed everywhere; the game plays fine without it
document.addEventListener('fullscreenchange', () => { $('bFull').textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen'; });
addEventListener('resize', frameView);
// The graphics card can be reset (a driver update, the PC waking up). Wait for it, then draw everything again.
$('view').addEventListener('webglcontextlost', () => { if (mode === 'drive') pause('The graphics card stopped for a moment. The picture should come back by itself.'); });
$('view').addEventListener('webglcontextrestored', () => { for (const r of new Set(Object.values(realms).map((q) => q.view))) r?.remask?.(); world.weather.env = {}; world.weather.now = null; if (world.town) world.weather.set(inTown() ? scene : { time: 'day', sky: 'clear' }); if (mode === 'menu') $('menuNote').textContent = 'The picture is back. Resume when you are ready.'; });
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'drive') pause('Paused while you were away.'); });

const map = $('map').getContext('2d'), dash = new Dash();

function hud(st) {
  const motor = car.spec.motor, auto = inTown() && gears() === 'auto', gone = $('xBar').hidden || $('xLimit').hidden; // an exam does not show the limit
  dash.update({ st, speed: car.speed, auto, beams, hold, mph: S.units === 'mph' && game !== 'test', cap: gone ? 0 : +$('xLimit').textContent || 0, // Spanish limits are in km/h, so the test always is
    rev: motor ? Math.abs(car.load) : car.rpm / car.spec.redline, hot: !motor && car.rpm > car.spec.redline * 0.92, regen: motor && car.load < 0,
    gear: auto ? (hold ? 'P' : car.gear < 0 ? 'R' : 'D') : String(car.gear < 0 ? 'R' : car.gear || 'N'), note: [{ paddles: 'Paddles', h: 'H-pattern' }[gears()], muted && 'Muted'].filter(Boolean).join(', '),
    left: (hazard || exam.ind < 0) && blinkOn, right: (hazard || exam.ind > 0) && blinkOn });
  $('hud').classList.toggle('inside', world.mode === 1); // the cockpit already shows speed, gear and arrows
  if (basics?.drill) {
    if (!$('mapBox').hidden && (mapT ^= 1)) { if (map.canvas.height !== 640) map.canvas.height = 640; drawPlan(map, 640, 640, basics, car, S.coach !== false); } $('wStreet').textContent = 'Practice yard'; $('wTown').textContent = 'Villar del Toro';
    if (world.mode === 1 && (navT -= 1) <= 0) { navT = 8; drawPlan(world.nav.image.getContext('2d'), 512, 256, basics, car); world.nav.needsUpdate = true; }
    return;
  }
  if (inTown()) {
    const w = town.where(car.x, car.z, car.psi, car.w?.edge), lesson = game === 'test', help = lesson && !exam.exam && S.test.map; let next = gps.next, pin = gps.dest;
    if (!lesson && w.edge) limitSign(town.limitAt(w.edge, w.u, w));
    if (lesson) { // in practice the map shows what the examiner asked for; in an exam only the streets
      const p = help && !crashT && exam.plan; pin = help && exam.phase === 'park' ? exam.gap : null; next = null; gps.fixed = null;
      if (pin) { gps.fixed = [[car.x, car.z], [pin.x, pin.z]]; next = { icon: 'park' }; }
      else if (p && exam.phase === 'drive') { const o = p.node.arms[p.outDir], e = town.point(o, p.outDir < 2 ? 1 : -1, Math.min(o.len, 70), 0), before = w.edge && w.dest === p.node; gps.fixed = [[car.x, car.z], ...(before || w.node === p.node ? [[p.node.x, p.node.z]] : []), [e.x, e.z]]; if (p.said) next = { icon: p.node.type === 'round' ? 'ring' : ['up', 'right', 'up', 'left'][p.rel], d: before ? Math.max(0, w.rem) : 0 }; }
    } else gps.fixed = null;
    if (!$('mapBox').hidden && (mapT ^= 1)) { const h = !lesson && !$('exam').hidden && !basics ? 448 : 640; if (map.canvas.height !== h) map.canvas.height = h; map.fillStyle = '#1a2227'; map.fillRect(0, 0, 640, h); gps.draw(map, car, traffic.movers, { mx: 320, h, my: h * 0.64, k: 2.1, pin, names: true }); }
    // The name of the street, once you have been on it for a moment: short links between streets would make it flicker.
    const name = w.edge ? gps.street(w.edge) : ''; if (!name || name === street) nameT = 0; else if (street == null || (nameT += 1) > 25) { street = name; nameT = 0; $('wStreet').textContent = name; $('wTown').textContent = district(here, car.x, car.z) || CITIES[here] || 'Villar del Toro'; }
    if (world.mode === 1 && (navT -= 1) <= 0) { navT = 8; gps.screen(world.nav.image.getContext('2d'), car, traffic.movers, w, { next, pin }); world.nav.needsUpdate = true; }
    return;
  }
}

// What to press, as small keys. It follows the controller in use and what is chosen at the moment.
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const hints = (l) => l.filter(([k]) => k.length && k.every(Boolean)).map(([k, t]) => `<span>${k.map((c) => `<kbd>${esc(c)}</kbd>`).join('')} ${t}</span>`).join(' ');
const known = (n) => (input.profile.buttons[n] != null ? button(n) : ''), picks = () => (input.pad ? known('handbrake') : 'Enter'), backs = () => (input.pad ? known('reset') : 'Backspace');
const moves = () => (!input.pad ? ['Arrow keys'] : gamepad() ? ['Left stick'] : isG29(input.pad.id) ? ['Dial', 'D-pad'] : ['Paddles', 'D-pad']);
const pages = () => (!input.pad ? ['Page Up', 'Page Down'] : gamepad() ? [button('shiftDown'), button('shiftUp')] : [known('indLeft'), known('indRight')]);
function showHints() {
  const on = !input.pad || input.ready && input.profile.buttons.handbrake != null, p = pages(), small = on && !!input.pad && p.every((n) => n && n.length <= 3), el = document.activeElement, here = mode && $(mode);
  if (here) for (const bar of here.querySelectorAll('.tabs')) { // the page buttons stand beside the pages
    if (!bar.querySelector('kbd')) { bar.prepend(document.createElement('kbd')); bar.append(document.createElement('kbd')); }
    const show = small && tabsOf(mode).length > 1; bar.querySelectorAll('kbd').forEach((k, i) => { if (k.hidden !== !show) k.hidden = !show; if (show && k.textContent !== p[i]) k.textContent = p[i]; });
  }
  const long = el?.tagName === 'SELECT' && el.options.length > 3, act = grab ? 'Done' : el?.type === 'range' ? 'Adjust' : long ? 'Open list' : el?.tagName === 'SELECT' ? 'Change' : el?.type === 'checkbox' ? 'On / off' : 'Select';
  const enter = !input.pad && el?.type === 'range' ? [] : grab ? [picks(), backs()] : [picks()], l = !on ? [] : [[moves(), grab ? 'Adjust' : 'Move'], [enter, act]];
  if (on && !input.pad && el?.type === 'range') l.push([['←', '→'], 'Adjust']);
  if (on && mode !== 'home') { if (!grab) l.push([[backs()], mode === 'menu' ? 'Resume' : 'Back']); if (!small && here && tabsOf(mode).length > 1) l.push([p, 'Pages']); }
  const h = hints(l), out = here?.querySelector('.padhelp'); if (out && out.dataset.h !== h) { out.dataset.h = h; out.innerHTML = h; }
}
function menuDevice() {
  const pad = input.pad; let html, warn = false;
  if (pad && input.ready) html = [deviceName(pad), ` connected. ${button('pause')} pauses and resumes.`.replace(/\. b/, '. B')];
  else if (input.missing) { html = [`${input.missing} is not connected.`, ' Plug it in, or assign its controls again in Wheel setup.']; warn = true; }
  else if (pad) { html = ['New wheel or controller found.', ' Open Wheel setup: it shows you what to press, and takes about a minute.']; warn = true; }
  else if (input.ps4) { html = ['Your G29 is in PlayStation 4 mode.', ' Start Logitech G HUB, or set the switch on the wheel to PS3, then plug it in again.']; warn = true; }
  else if (input.lost) { html = ['Your controller is disconnected.', ' Plug it back in and it will be picked up again. A port on the PC itself is more reliable than a USB hub. The keyboard works meanwhile.']; warn = true; }
  else if (input.blocked) { html = ['Steering wheels are blocked here.', ' The site showing this page does not allow them. The keyboard still works.']; warn = true; }
  else if (matchMedia('(hover: none) and (pointer: coarse)').matches) { html = ['This game needs a computer.', ' Open it on a PC or Mac and play with the keyboard, a gamepad or a steering wheel.']; warn = true; }
  else html = ['No wheel or gamepad yet.', ' Press any button on it so the browser can see it, or use the keyboard.'];
  // A worn or loose pedal can report "fully pressed" with nobody touching it.
  if (!(pad && input.ready && input.pedal('throttle') > 0.95)) stuckAt = performance.now();
  if (performance.now() - stuckAt > 4000) { html = ['Your throttle pedal reads as fully pressed.', ` If your foot is off it, tap it a few times and check its cable.${gears() === 'auto' && input.profile.axes.clutch ? ' You can still drive: the clutch pedal works as the throttle.' : ''}`]; warn = true; }
  { const w = gamepad() ? 'Gamepad setup' : 'Wheel setup'; if ($('bSetup').textContent !== w) $('bSetup').textContent = w; }
  const t = html.join('');
  for (const el of document.querySelectorAll('#home .device, #menu .device')) if (el.textContent !== t) { const b = document.createElement('b'); b.textContent = html[0]; el.replaceChildren(b, html[1]); el.classList.toggle('warn', warn); }
  showHints();
}

// Menus from the wheel: move, change a setting, select, go back.
// On the wheel, a long list opens as a page of its own: turn to the one you want and press.
function openPick(sel) {
  picking = sel; const box = el('div', 'pickList'), name = sel.closest('label')?.querySelector('span')?.firstChild?.textContent || 'Choose', add = (o) => { const b = el('button', o.selected ? 'now' : '', o.textContent); b.tabIndex = 0; b.onclick = () => { const change = sel.value !== o.value; sel.value = o.value; closePick(); if (change) { sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })); } }; box.append(b); };
  for (const g of sel.children) if (g.tagName === 'OPTGROUP') { box.append(el('h2', '', g.label)); for (const o of g.children) if (!o.disabled) add(o); } else if (!g.disabled && !g.hidden) add(g);
  $('pickHelp').innerHTML = hints([[moves(), 'Move'], [pages(), 'Jump'], [[picks()], 'Choose'], [[backs()], 'Back']]);
  $('pickName').textContent = name; $('pickBody').replaceChildren(box); $(mode).append($('pick')); $('pick').hidden = false; const now = box.querySelector('.now') || box.querySelector('button'); now?.focus({ preventScroll: true }); now?.scrollIntoView({ block: 'center' });
}
function closePick(focus = true) { const s = picking; picking = null; $('pick').hidden = true; document.body.append($('pick')); if (focus) s?.focus({ preventScroll: true }); }
function pickPad(hit) {
  if (hit('reset')) { closePick(); return; }
  const all = [...$('pickBody').querySelectorAll('button')], at = all.indexOf(document.activeElement), d = (hit('navDown') || hit('shiftUp') || hit('dialRight') ? 1 : 0) - (hit('navUp') || hit('shiftDown') || hit('dialLeft') ? 1 : 0), jump = (hit('indRight') || hit('navRight') ? 6 : 0) - (hit('indLeft') || hit('navLeft') ? 6 : 0);
  if (hit('handbrake') || hit('dialPress')) { all[at]?.click(); return; }
  if (d || jump) { document.body.classList.add('pad'); const n = all[d ? (Math.max(0, at) + d + all.length) % all.length : Math.max(0, Math.min(all.length - 1, at + jump))]; n?.focus({ preventScroll: true }); n?.scrollIntoView({ block: 'nearest' }); }
}
addEventListener('keydown', (e) => { if (picking && e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); closePick(); } }, true);
let grab = null; // the slider that the dial is turning
function letGo() { grab?.classList.remove('grab'); grab = null; }
// The D-pad goes to what is above or below on the screen; the dial and the paddles go through everything in order.
function nearest(list, el, d) {
  const part = (e) => (e.closest('header') ? 0 : e.closest('footer') ? 2 : 1) * 1e5, box = (e) => { const r = e.getBoundingClientRect(), y = part(e); return { e, top: r.top + y, bottom: r.bottom + y, x: r.left + r.width / 2 }; };
  const at = box(el), all = list.filter((e) => e !== el).map(box).filter((b) => (d > 0 ? b.top >= at.bottom - 6 : b.bottom <= at.top + 6)); if (!all.length) return d > 0 ? list[0] : list.at(-1);
  const edge = d > 0 ? Math.min(...all.map((b) => b.top)) : Math.max(...all.map((b) => b.bottom)), row = all.filter((b) => Math.abs((d > 0 ? b.top : b.bottom) - edge) < 14);
  return row.reduce((a, b) => (Math.abs(b.x - at.x) < Math.abs(a.x - at.x) ? b : a)).e;
}
function menuPad(key = null) { // key: a key on the keyboard, asked for by the name of what it does
  if (performance.now() < dialT) { if (input.pressed.has('dialRight') || input.pressed.has('dialLeft')) dialT = performance.now() + 400; for (const n of ['dialRight', 'dialLeft', 'dialPress']) input.take(n); } // the rest of the turn that opened this menu
  const gp = !key && gamepad(), hit = key || ((n) => input.pressed.has(n) && (input.held[n] || gp && /^nav/.test(n)) && !(gp && /^(shift|ind)/.test(n))), page = gp ? (input.pressed.has('shiftUp') && input.held.shiftUp ? 1 : 0) - (input.pressed.has('shiftDown') && input.held.shiftDown ? 1 : 0) : key ? (key('pageOn') ? 1 : 0) - (key('pageBack') ? 1 : 0) : 0, fire = (el) => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }; // held: presses from the keyboard do not count
  const step = (hit('navDown') || hit('shiftUp') || hit('dialRight') ? 1 : 0) - (hit('navUp') || hit('shiftDown') || hit('dialLeft') ? 1 : 0), side = (hit('navRight') ? 1 : 0) - (hit('navLeft') ? 1 : 0), ok = hit('handbrake') || hit('dialPress');
  if (picking) { pickPad((n) => hit(n) || n === 'indRight' && page > 0 || n === 'indLeft' && page < 0); return; }
  if (grab && grab !== document.activeElement) letGo();
  if (hit('reset') && grab) { letGo(); return; }
  if (hit('reset') && mode !== 'home') { if (mode === 'menu') resume(); else if (mode === 'setup' && setup.job) setup.cancel(); else leave(); return; }
  const turn = page || (!step && !side && !ok ? (hit('indRight') ? 1 : 0) - (hit('indLeft') ? 1 : 0) : 0);
  if (!step && !side && !ok && !turn) return;
  document.body.classList.add('pad'); if (turn) { turnPage(mode, turn); return; }
  const list = stops(mode), at = list.indexOf(document.activeElement), el = list[at];
  const value = el?.tagName === 'SELECT' || el?.type === 'range';
  if (grab) { if (ok) letGo(); else { const d = side || (hit('navUp') || hit('navDown') ? -step : step); if (d > 0) grab.stepUp(); else grab.stepDown(); fire(grab); } return; }
  if (el?.type === 'range' && ok) { grab = el; el.classList.add('grab'); return; }
  if (el?.role === 'tab' && (side || ok)) { turnPage(mode, side || 1); return; }
  const body = $(mode).querySelector('.body'); // a page of text has nothing to stop at, so the dial scrolls it first
  if (step && body && !list.some((e) => body.contains(e))) { const was = body.scrollTop; body.scrollTop += step * 140; if (body.scrollTop !== was) return; }
  if (step || (side && !value)) {
    const n = at < 0 ? list[0] : step && (hit('navUp') || hit('navDown')) ? nearest(list, el, step) : list[(at + (step || side) + list.length) % list.length]; if (!n) return;
    if (body?.contains(n)) { // something to read on the way there is scrolled past first
      const b = body.getBoundingClientRect(), r = n.getBoundingClientRect(), far = (step || side) > 0 ? r.bottom - b.bottom : b.top - r.top, was = body.scrollTop;
      if (far > b.height * 0.6) { body.scrollTop += (step || side) * b.height * 0.5; if (body.scrollTop !== was) return; }
    } else if (body && n.closest('header')) body.scrollTop = 0;
    n.focus({ preventScroll: true }); n.scrollIntoView({ block: 'nearest' }); return;
  }
  if (!el) return;
  if (el.tagName === 'SELECT' && ok && el.options.length > 3) openPick(el);
  else if (el.tagName === 'SELECT') { el.selectedIndex = (el.selectedIndex + (side || 1) + el.options.length) % el.options.length; fire(el); }
  else if (el.type === 'range') { if (side) { if (side > 0) el.stepUp(); else el.stepDown(); fire(el); } } else if (ok) el.click();
}
addEventListener('pointerdown', () => document.body.classList.remove('pad'));

function tick(dt, now) {
  if (mode !== 'drive' && mode !== 'home' && input.pad) { const v = $(mode).querySelector('.keys svg'); if (v?.getClientRects().length) lightUp(v, input.pad, ['navUp', 'navDown', 'navLeft', 'navRight'].some((n) => input.held[n]), performance.now()); }
  input.noSwap = mode === 'setup'; const st = input.poll(dt, car.speed);
  if (input.dropped && mode === 'drive' && input.usedWheel) { pause(`The ${thing()} lost its connection. The drive carries on by itself when it is back.`); drop = { away: 0, back: 0, calm: 0, x: 0 }; }
  if (input.take('mute')) muted = !muted;
  if (mode === 'drive' && cruise.on && gamepad() && input.profile.buttons.volUp == null) for (const [n, own, d] of [['navUp', 12, 1], ['navDown', 13, -1]]) if (input.take(n)) { cruise.nudge(d, S.units === 'mph'); for (const a of ['lights', 'wipers']) if (input.profile.buttons[a] === own) input.take(a); } // the D-pad sets the speed meanwhile
  if (mode === 'drive' && cruise.on) for (const [n, d] of [['volUp', 1], ['volDown', -1]]) if (input.take(n)) cruise.nudge(d, S.units === 'mph'); // + and - as in a real car
  if (mode !== 'setup') for (const [n, d] of [['volUp', 0.1], ['volDown', -0.1]]) if (input.take(n)) { S.volume = Math.round(Math.max(0, Math.min(1, S.volume + d)) * 10) / 10; muted = false; $('oVol').value = S.volume; soundNote(); for (const e of document.querySelectorAll('.quiet')) e.hidden = S.volume > 0; input.save(); say(S.volume ? `Volume ${Math.round(S.volume * 100)}%` : 'Sound off', 1.2); }

  if (mode === 'drive') {
    if (input.take('pause')) { input.pressed.clear(); pause(); return st; }
    if (input.take('restart')) { if (game === 'test') { pause('Restart starts the test from the beginning.'); return st; } restart(); }
    if (wait > 0) { // everything holds still until the countdown ends
      wait -= dt; input.pressed.clear(); say(wait > 0 ? String(Math.ceil(wait)) : '', 0.3); hud(st);
      sound.update(car, 0, false); world.update(car, st, 0, view(st)); return st;
    }
    if (input.take('camera')) { world.cycle(1, car.speed < 3); setCam(); }
    if (input.take('cameraBack')) { world.cycle(-1, car.speed < 3); setCam(); }
    for (let i = 0; i < 8; i++) if (input.take('cam' + (i + 1)) && i < 5) { if (i === 4 && car.speed >= 3) say('The parking camera works below 10 km/h.', 2); else setCam([1, 2, 0, 3, 5][i]); }
    if (world.mode === 5 && car.speed > 7) { world.mode = S.cams.town; world.snapCamera(); } // driving off: back to the view you drive with
    if (input.take('reset')) { // back on the road
      if (basics?.drill) startDrill(basics.drill.id); else if (game === 'free') { if (wrecked) { const p = parkUp(free.safe); if (p) free.safe = { x: p.x, z: p.z, psi: p.psi }; } else { mend(); putCar(free.safe); } }
      else if (!exam.exam) { putCar(exam.safe); exam.edgeKey = null; exam.entry = null; }
      if (!exam.exam || game !== 'test') { lostT = 0; world.snapCamera(); }
    }
    // Automatic: as in a real one, P only lets go while the brake is pressed; then the paddles choose D or R.
    // In D the paddles are the indicators, the easiest thing to reach while steering. Holding the left one, stopped with the brake on, gives R.
    const auto = gears() === 'auto', footOn = st.brake > 0.1; let locked = false;
    const stalks = auto && S.paddles !== 'gears', wheelL = input.held.shiftDown, wheelR = input.held.shiftUp;
    if (stalks && !hold && car.gear > 0 && wheelL && !wheelR && footOn && car.speed < 0.3) { const was = pull; pull += dt; if (was < 0.7 && pull >= 0.7) { car.shift(-1, 'auto'); exam.ind = indWas; for (const n of ['shiftDown', 'indLeft']) input.take(n); say('Reverse (R)', 1.5); } } else pull = 0;
    for (const [n, d, to] of [['shiftUp', 1, 'indRight'], ['shiftDown', -1, 'indLeft']]) if (input.held[n] && input.pressed.has(n) && stalks && !hold && (car.gear > 0 || d < 0 || car.speed >= 2)) { input.take(n); indWas = exam.ind; input.pressed.add(to); }
    for (const [n, d] of [['shiftUp', 1], ['shiftDown', -1]]) if (input.take(n)) { if (auto && hold) { if (footOn) { hold = false; car.shift(d, gears()); if (/You are in P/.test($('msg').textContent)) say('', 0); } else locked = true; } else car.shift(d, gears()); }
    if ((input.held.indLeft && input.held.indRight || stalks && !hold && wheelL && wheelR) && (input.pressed.has('indLeft') || input.pressed.has('indRight')) || input.pressed.has('hazard')) { // both stalks together, or H
      for (const n of ['indLeft', 'indRight', 'hazard']) input.take(n); { hazard = !hazard; exam.ind = 0; }
    }
    if (['repeat', 'dialRight', 'dialLeft'].map((n) => input.take(n)).some(Boolean)) { repeat(); if (mode !== 'drive') return st; }
    if (input.take('cruise')) cruiseKey();
    if (input.take('lights') && inTown()) { beams = !beams; say(beams ? 'Headlights on' : 'Headlights off', 1.2); }
    if (input.take('wipers') && inTown()) { wipers = !wipers; say(wipers ? 'Wipers on' : 'Wipers off', 1.2); }
    st.lights = beams; st.wipers = wipers;
    if (inTown()) { // the parking brake (P in an automatic) stays on when pressed at a standstill; with manual gears the throttle releases it
      const hb = input.take('handbrake'); if (hb && car.speed < 1.5) { if (!hold) hold = true; else if (!auto || footOn) { hold = false; if (auto && car.gear < 1) car.shift(1, gears()); } else locked = true; }
      if (hold && st.throttle > 0.1) { if (auto) locked = true; else hold = false; }
      if (locked) say(leaveP(), 2);
      st.handbrake = car.speed < 1.5 ? +hold : st.handbrake;
    }
    blinkT = hazard || exam.ind ? blinkT + dt : 0; const lit = (hazard || exam.ind !== 0) && blinkT % 0.75 < 0.4; if (lit !== blinkOn) { blinkOn = lit; sound.tick(lit); }
    if (inTown() && st.brake > 0.3 && st.throttle > 0.5) { // braking always wins; a throttle that stays wide open meanwhile is stuck, and counts again once released
      bothT = st.throttle > 0.95 ? bothT + dt : 0; if (bothT > 0.5) input.gasFree = false; st.throttle = 0;
    } else bothT = 0;
    const kb = st.kbBrake || st.kbThrottle || !input.pad && !st.gap;
    if (st.spareNow) say('The clutch pedal is your throttle now. The throttle pedal works again too once it comes unstuck.', 4);
    else if (st.gasStuck && !input.spare) say(`Your throttle pedal is stuck. Lift your foot and tap it${gears() === 'auto' && input.profile?.axes.clutch ? ', or press the clutch pedal to use that instead.' : '. Still stuck? Open Wheel setup.'}`, 0.3);
    if (gears() === 'auto') st.clutch = 0; // automatic needs only throttle and brake
    if (gears() === 'h' && !st.hGear && st.throttle > 0.3 && car.speed < 1) say('In neutral. Pick a gear, or choose Automatic in Settings.', 0.5);
    const c = { ...st, keyReverse: kb ? st.kbBrake : undefined, keyForward: st.kbThrottle }; if (accident || trip?.moved) { c.throttle = 0; c.brake = 1; c.steer = 0; } cruiseStep(dt, c, st); if (hold && auto) c.throttle = 0; // in P the engine is not connected to the wheels
    const opt = inTown() ? { ...S, gearbox: gears(), aids: true, calm: true, wet: GRIP[scene.sky] } : S;
    acc = Math.min(acc + dt, 0.1);
    while (acc >= STEP) {
      acc -= STEP; car.step(STEP, c, opt);
    }
    if (game === 'free') { freeStep(dt, st); if (mode !== 'drive') return st; if ((spotT += dt) > 10) { spotT = 0; keepSpot(); } }
    if (game === 'test') { testStep(dt, st); if (mode !== 'drive') return st; testHud(dt); }
    helpers(dt);
    const off = game === 'free' && !town.isRoad(car.x, car.z);
    jam = game === 'free' && wrecked && car.speed < 0.6 && st.throttle > 0.3 ? jam + dt : 0;
    lostT = off && car.speed < 4 || jam > 2 ? lostT + dt : 0;
    if (lostT > 2) say(`Stuck? Press ${input.pad && input.profile.buttons.reset != null ? button('reset') : 'T'} to get back on the road.`, 0.3);
    if ((msgT -= dt) <= 0) $('msg').textContent = '';
    const buzz = (car.kerb * 0.25 + car.grass * 0.12) * Math.min(1, car.speed / 15) * Math.sin(now * 0.12);
    ffb.update(car.align + buzz, S.ffb, now); if (S.rumble && (rumbleT -= dt) <= 0 && car.speed > 1 && car.kerb + car.grass > 0.1) { rumbleT = 0.12; input.rumble(car.kerb * 0.35, 0.15 + car.kerb * 0.3, 140); }
    hud(st);
  } else {
    if (mode === 'setup') { const free = setup.free, job = setup.job; setup.update(dt, st); menuDevice(); if (free && job === setup.job) menuPad(); } else { menuDevice(); if (drop) awaitWheel(dt); if (mode !== 'drive') menuPad(); }
    if (mode !== 'drive' && input.take('pause')) { if (mode === 'menu') resume(); else if (mode !== 'home') leave(); }
    input.pressed.clear();
  }
  sound.rain = inTown() && scene.sky === 'rain';
  if (mode === 'drive') demo = null;
  if (!demo || !playDemo(dt)) { duck += ((talking() ? 0.4 : 1) - duck) * Math.min(1, dt * 8); sound.update(car, muted ? 0 : S.volume, mode === 'drive', { inside: world.mode === 1, cars: traffic.cars, own: S.own * duck, around: S.around * duck }); }
  if (world.town) { const p = world.town.pin; p.visible = game === 'free' && !!gps.dest && !(gps.pause > 0); if (p.visible) p.position.set(gps.dest.x, 0, gps.dest.z); }
  world.update(car, st, mode === 'drive' ? dt : 0, view(st));
  { const y = world.inset && S.mirrorAt === 'middle' ? Math.round(world.insetH / (S.text === 'large' ? 1.25 : 1)) : 0; if (y !== topY) { topY = y; $('top').style.top = y ? `${y}px` : ''; } } // street name and directions under the mirror
  if (mode !== 'settings' || !$('seatPic').offsetParent) seatT = 11; else { if (world.seatMoved || (seatT = (seatT + 1) % 12) === 0) { world.seatMoved = false; world.seatPicture($('seatPic'), car, view(st)); drawnAt = 0; /* it was drawn on the main canvas, so the real view goes back over it before anyone sees */ } } // what the driver would see, without touching the view behind the menu
  return st;
}
// Cruise control: free drive only, as the test wants your own foot. The brake, another gear, or a stop turns it off.
const cruiseSpeed = () => { const mph = S.units === 'mph'; return `${cruise.shown(mph)} ${mph ? 'mph' : 'km/h'}`; };
function cruiseKey() {
  if (cruise.stop()) { say('Cruise control off', 1.5); return; }
  if (game !== 'free' || basics) { say('Cruise control only works in free drive.', 2); return; }
  if (car.gear < 1 || hold || accident || trip) return;
  cruiseT = -1e9; if (cruise.start(car.speed)) say(`Cruise control: ${cruiseSpeed()}. ${gamepad() && input.profile.buttons.volUp == null ? 'D-pad up and down' : input.pad ? `${button('volUp')} and ${button('volDown')}` : '= and -'} change it, the brake turns it off.`, 3.5); else say(`Cruise control works from ${S.units === 'mph' ? '19 mph' : '30 km/h'}.`, 2);
}
function cruiseStep(dt, c, st) {
  if (cruise.on && (st.brake > 0.05 || st.clutch > 0.3 || hold || st.handbrake || car.gear < 1 || car.speed < 6 || accident || trip || crash.events.some((e) => (e.a === car || e.b === car) && e.v > 0.8))) { cruise.stop(); if (!accident && !trip) say('Cruise control off', 1.5); }
  if (cruise.on) c.throttle = Math.max(c.throttle, cruise.pedal(dt, car.speed));
  else if (game === 'free' && town.next && car.speed > 25 && !trip && (cruiseT += dt) > 20) { cruiseT = -1e9; say(`Long road: ${button('cruise')} turns on cruise control.`, 4); }
  const t = cruise.on ? `Cruise ${cruiseSpeed()}` : ''; if ($('xCruise').textContent !== t) $('xCruise').textContent = t;
}
function view(st) {
  return { crash, seat: S.seat, mirror: S.mirror, mirrorAt: S.mirrorAt, units: game === 'test' ? 'kmh' : S.units, ind: exam.ind || 0, show: shown, blink: blinkOn, hazard, hold, auto: gears() === 'auto', beams, wipers };
}

let seatT = 11, topY = 0;
let prev = performance.now(), oops = '';
// Browsers keep sound off until the page is clicked or a key is pressed; a wheel button may not count.
for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { if (sound.ctx?.state === 'suspended') sound.ctx.resume(); });
let drawnAt = 0, drawnIn = ''; // a menu lies over a picture that stands still, so it is drawn 20 times a second and the graphics card can rest
function frame(now) {
  requestAnimationFrame(frame); // first, so that one bad frame can never freeze the game
  const dt = Math.min(0.1, Math.max(0, (now - prev) / 1000)); pace((now - prev) / 1000); prev = now;
  try { tick(dt, now); if (mode === 'drive' || mode !== drawnIn || now - drawnAt > 48) { drawnAt = now; drawnIn = mode; world.render(); } } catch (e) { if (oops !== e.message) { oops = e.message; console.error(e); } }
}
ffb.restore().catch(() => {}); prepare();
setTimeout(() => { goHome(); tick(0, 0); world.render(); $('boot').hidden = true; try { sessionStorage.removeItem('wheeldrive.retry'); } catch { /* storage blocked */ } prev = performance.now(); requestAnimationFrame(frame); }, 60); // let the title appear before the town is built; a timer, because a tab in the background draws no frames

// Handy from the console, and used for testing.
window.wheeldrive = { get hold() { return hold; }, get hazard() { return hazard; }, lamps: () => [beams, wipers], car, input, world, sound, ffb, setup, exam, get town() { return town; }, get traffic() { return traffic; }, get free() { return free; }, get gps() { return gps; }, get crash() { return crash; }, realms, startFree, startTest, startBasics, startDrill, cruise, get basics() { return basics; }, tick, pace, get game() { return game; }, get mode() { return mode; } };
