// Weather while paused, repeat, volume buttons, the controls list and lesson ticks.
//   await import('/tools/check-qol.js'); await checkQol()   (on localhost, never on the player's own address)
await import('/tools/check-camera.js');
window.checkQol = async () => {
  const W = wheeldrive, S = W.input.settings, $ = (i) => document.getElementById(i), out = {}, ok = (n, c, x) => { out[n] = c ? 'ok' : `FAILED ${x ?? ''}`; };
  const tap = (n) => sim.press(W.input.profile.buttons[n]);
  const pick = (id, v) => { $(id).value = v; $(id).dispatchEvent(new Event('change')); };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await openPlace('town'); S.scene.lamps = 'auto'; sim.tick(5); tap('pause'); ok('paused', W.mode === 'menu', W.mode);
  const eye = () => [...W.world.camera.position.toArray(), ...W.world.camera.quaternion.toArray(), W.car.x, W.car.z].map((v) => v.toFixed(5)).join(), was = eye();
  for (const [t, k, g] of [['night', 'rain'], ['day', 'snow'], ['dusk', 'fog'], ['day', 'clear']]) { pick('mTime', t); pick('mSky', k); sim.tick(3); ok(`${t} ${k}`, W.world.weather.time === t && W.world.weather.sky === k); if (k === 'snow') ok('snow is slippery', W.traffic.grip < 0.7, W.traffic.grip); }
  ok('view kept still', eye() === was); pick('mTime', 'night'); pick('mSky', 'random'); ok('only the weather is drawn', W.world.weather.time === 'night'); pick('mTime', 'day'); pick('mSky', 'clear');
  { const K = document.querySelector('#menu .keys'), t = K.textContent, b = W.input.profile.buttons, was = b.camera; ok('controls drawn', K.querySelectorAll('svg text').length > 30 && K.querySelectorAll('dd').length >= 6 && /right paddle/.test(t) && /Next camera/.test(t) && !/undefined|null|not set|NaN/.test(K.innerHTML), t);
    const over = [...K.querySelectorAll('svg text')].filter((e) => { const r = e.getBBox(); return r.width && (r.x < -20 || r.x + r.width > 660); }).map((e) => e.textContent); ok('no label off the drawing', !over.length, over);
    b.camera = null; S.gearbox = 'manual'; $('oGear').onchange({ target: { value: 'manual' } }); const m = K.textContent; ok('it follows your own buttons and gears', !/Next camera/.test(m) && /Not used/.test(m) && /Shift up/.test(m), m); b.camera = was; $('oGear').onchange({ target: { value: 'auto' } }); }
  $('bDrive').click(); sim.tick(5); S.volume = 0.5; tap('volUp'); ok('volume up', S.volume === 0.6, S.volume); for (let i = 0; i < 8; i++) tap('volDown'); ok('volume down to off', S.volume === 0, S.volume);
  tap('repeat'); ok('repeat without a destination opens the list', W.mode === 'menu' && document.activeElement.id === 'mDest', W.mode); await wait(700); tap('pause');
  $('bHome').click(); S.test.mode = 'exam'; S.test.checks = 'never'; $('bTest').click(); $('tGo').click(); sim.tick(20); await wait(1600); tap('repeat'); ok('examiner repeats', $('msg').textContent === W.exam.last?.en, $('msg').textContent);
  $('msg').textContent = ''; await wait(1600); sim.press(21); ok('turning the dial repeats', $('msg').textContent === W.exam.last?.en, $('msg').textContent);
  $('msg').textContent = ''; await wait(1600); sim.press(22); ok('either way', $('msg').textContent === W.exam.last?.en); const vis = () => document.activeElement?.id;
  tap('pause'); const a = vis(); sim.press(21); const b = vis(); sim.press(22); ok('the dial moves through menus', a !== b && vis() === a, `${a} ${b} ${vis()}`); sim.press(23); ok('its centre selects', W.mode === 'drive', W.mode);
  tap('pause'); ok('no weather in a test', $('menu').querySelectorAll('.tabs button')[1].hidden && !$('mSky').offsetParent); W.goHome?.(); S.test.mode = 'practice'; return out;
};
// Every menu, both ways round with the dial, with its folding sections closed and open: the selection must never get stuck.
window.checkMenus = async () => {
  const W = wheeldrive, $ = (i) => document.getElementById(i), out = {}, click = (i) => { $(i).click(); sim.tick(2); };
  const pages = (id) => { const t = [...$(id).querySelectorAll('.tabs button')].filter((b) => !b.hidden); return t.length ? t : [null]; };
  const walk = (id, name0) => { for (const tab of pages(id)) { tab?.click(); const name = name0 + (tab ? ` / ${tab.textContent}` : '');
    for (const open of [false, true]) for (const [b, way] of [[21, 'right'], [22, 'left'], [4, 'paddle']]) {
      for (const d of $(id).querySelectorAll('details')) d.open = open; [...$(id).querySelectorAll('button, select, input')].find((e) => e.offsetParent && e.tabIndex >= 0).focus(); sim.tick(2);
      const first = document.activeElement, seen = new Set([first]); let stuck = '', n = 0;
      do { const was = document.activeElement, y = $(id).querySelector('.body')?.scrollTop; sim.press(b); if (document.activeElement === was && $(id).querySelector('.body')?.scrollTop === y) { stuck = was.id || was.textContent; break; } seen.add(document.activeElement); } while (document.activeElement !== first && ++n < 150);
      const folds = [...$(id).querySelectorAll('summary')].filter((e) => e.offsetParent).every((e) => seen.has(e)), inner = !open || [...$(id).querySelectorAll('details input, details select, details button')].every((e) => !e.offsetParent || e.disabled || seen.has(e));
      out[`${name}, sections ${open ? 'open' : 'closed'}, ${way}`] = !stuck && n < 150 && folds && inner ? 'ok' : `FAILED stuck at "${stuck}", ${seen.size} seen, folds ${folds}, inside ${inner}`;
    }
    for (const d of $(id).querySelectorAll('details')) d.open = false;
    const miss = [...$(id).querySelectorAll('button, select, input')].filter((e) => e.offsetParent && !e.disabled && e.tabIndex >= 0); let k = 0; miss[0]?.focus(); do { const i = miss.indexOf(document.activeElement); if (i >= 0) miss.splice(i, 1); sim.press(21); } while (++k < 60); if (miss.length) out[`${name} reaches everything`] = `FAILED ${miss.map((e) => e.id)}`;
  }
    const t = pages(id); if (t.length > 1) { t[0].click(); const at = () => pages(id).findIndex((b) => b.tabIndex === 0); sim.press(6); const a = at(); sim.press(7); const b = at(); sim.press(7); const c = at(); t[0].click(); t[0].focus(); sim.press(23); const d = at(); out[`${name0}: R2 and L2 turn the page, the dial too`] = a === 1 && b === 0 && c === t.length - 1 && d === 1 ? 'ok' : `FAILED ${[a, b, c, d]}`; t[0].click(); } };
  if (W.mode !== 'home') click('bHome'); walk('home', 'home'); click('bOpts'); walk('settings', 'settings');
  click('oDone');
  click('bLearn'); walk('learn', 'tutorial'); click('lBack'); click('bWho'); walk('who', 'drivers'); click('wBack'); click('bLearn'); click('lGo'); walk('brief', 'chapter'); click('cBack'); click('lBack'); click('bLearn'); click('lChecks'); walk('checks', 'vehicle check'); click('kBack'); click('lBack'); click('bTest'); walk('test', 'driving test'); click('tBack'); click('bFree'); walk('ride', 'free drive'); click('fBack');
  await openPlace('town'); sim.press(9); walk('menu', 'pause, free drive'); click('bHome'); click('bTest'); click('tGo'); sim.tick(20); sim.press(9); walk('menu', 'pause, test'); click('bEnd'); if (W.mode === 'report') walk('report', 'report'); out.reported = W.mode === 'report' ? 'ok' : 'FAILED ' + W.mode; return out;
};
// Does everything fit? No choice cut off, nothing wider than its menu, and the main button on screen, at this window size and both text sizes.
window.checkFit = () => {
  const $ = (i) => document.getElementById(i), bad = [], c = document.createElement('canvas').getContext('2d'); if (wheeldrive.mode !== 'home') $('bHome').click();
  for (const text of ['normal', 'large']) { $('oText').value = text; $('oText').dispatchEvent(new Event('change'));
    for (const [id, go] of [['home'], ['test', 'bTest'], ['ride', 'bFree'], ['learn', 'bLearn'], ['who', 'bWho'], ['settings', 'bOpts'], ['setup', 'bSetup'], ['menu']]) {
      const p = $(id); if (go) $(go).click(); else if (id === 'menu') { $('home').hidden = true; p.hidden = false; } sim.tick(3);
      const tabs = [...p.querySelectorAll('.tabs button')]; for (const t of tabs.length ? tabs : [null]) { t?.click(); const tag = `${text} ${id} ${t?.textContent || ''}`;
        for (const e of p.querySelectorAll('select')) if (e.offsetParent) { const st = getComputedStyle(e); c.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; const w = Math.max(...[...e.options].map((o) => c.measureText(o.textContent).width)); if (w > e.clientWidth - 34) bad.push(`${tag}: ${e.id} needs ${Math.round(w)} of ${e.clientWidth - 34}`); }
        for (const e of p.querySelectorAll('.body, .tabs, footer, .guide')) if (e.offsetParent && e.scrollWidth > e.clientWidth + 1) bad.push(`${tag}: ${e.className || e.tagName} too wide by ${e.scrollWidth - e.clientWidth}`);
        for (const e of p.querySelectorAll('footer button, .tabs')) if (e.offsetParent) { const b = e.getBoundingClientRect(); if (b.bottom > innerHeight + 1 || b.right > innerWidth + 1 || b.top < 0) bad.push(`${tag}: ${e.id || 'tabs'} off screen`); }
      }
      if (id === 'menu') { p.hidden = true; $('home').hidden = false; } else if (id !== 'home') $({ test: 'tBack', ride: 'fBack', learn: 'lBack', who: 'wBack', settings: 'oDone', setup: 'sDone' }[id]).click();
    }
  }
  $('oText').value = 'normal'; $('oText').dispatchEvent(new Event('change')); return bad.length ? bad : 'all fits';
};
// The wheel works the whole of Wheel setup: every page, a slider, assigning a button, and cancelling a guide.
window.checkSetupWheel = () => {
  const W = window.wheeldrive, S = W.setup, $ = (i) => document.getElementById(i), out = [], ok = (k, v) => { if (!v) out.push(k); }; sim.rest(); if (W.mode !== 'home') $('bHome').click(); sim.tick(5); $('bSetup').click(); sim.tick(3);
  const tab = () => +$('setup').dataset.tab, press = (b) => sim.press(b), walk = (el, max = 60) => { for (let i = 0; i < max && document.activeElement !== el; i++) press(4); return document.activeElement === el; };
  for (const want of [1, 2, 3, 0]) { press(6); ok(`page ${want}`, tab() === want); }
  for (let t = 0; t < 4; t++) { const seen = new Set(); for (let i = 0; i < 70; i++) { press(21); seen.add(document.activeElement); } const all = [...$('setup').querySelectorAll('button, select, input, summary')].filter((e) => !e.disabled && e.tabIndex >= 0 && e.offsetParent && (e.tagName === 'SUMMARY' || !e.closest('details:not([open])'))); const miss = all.filter((e) => !seen.has(e)); ok(`page ${t} misses ${miss.map((e) => e.id || e.textContent)}`, !miss.length); press(6); }
  press(6); press(6); const b = W.input.profile.buttons, as = S.asBtn.camera; ok('reach Assign', walk(as)); press(0); ok('listening', S.job === 'camera'); sim.tick(60); press(3); sim.tick(5); ok('assigned', S.job === null && b.camera === 3 && tab() === 2 && W.mode === 'setup');
  ok('to the first page', (press(7), press(7), tab() === 0)); ok('reach guide', walk($('gStart'))); press(0); ok('guide started', S.job === 'centre'); press(2); ok('Circle cancels the guide', S.job === null && W.mode === 'setup'); ok('reach pedals', walk($('gCheck'))); press(0); ok('check started', S.job === 'check'); press(2); ok('and the check', S.job === null); press(2); ok('Circle leaves', W.mode === 'home');
  return out.length ? out : 'ok';
};
// The Seat page draws its little picture on the main canvas: the real view must be drawn again in the same frame. await checkSeatFlicker()
window.checkSeatFlicker = async (secs = 6) => { const w = wheeldrive.world, pic = w.seatPicture, ren = w.render; let last = '', pics = 0, stray = 0, frames = 0, on = true; w.seatPicture = function (...a) { pics++; last = 'pic'; return pic.apply(this, a); }; w.render = function (...a) { last = 'view'; return ren.apply(this, a); }; document.getElementById('bOpts').click(); [...document.querySelectorAll('#settings .tabs button')].find((b) => b.textContent === 'Seat').click(); const t0 = performance.now(); while (performance.now() - t0 < secs * 1000) { await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); frames++; if (last === 'pic') stray++; } delete w.seatPicture; delete w.render; return { frames, pics, stray }; };
