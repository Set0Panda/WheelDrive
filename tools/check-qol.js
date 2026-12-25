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
  ok('controls listed', document.querySelector('#menu .keyList').children.length === 28 && /right paddle/.test(document.querySelector('#menu .keyList').textContent) && !/undefined|null|not set/.test(document.querySelector('#menu .keyList').textContent), document.querySelector('#menu .keyList').textContent);
  $('bDrive').click(); sim.tick(5); S.volume = 0.5; tap('volUp'); ok('volume up', S.volume === 0.6, S.volume); for (let i = 0; i < 8; i++) tap('volDown'); ok('volume down to off', S.volume === 0, S.volume);
  tap('repeat'); ok('repeat without a destination', /destination/.test($('msg').textContent), $('msg').textContent);
  $('bHome').click(); S.test.mode = 'exam'; $('bTest').click(); $('tGo').click(); sim.tick(20); await wait(1600); tap('repeat'); ok('examiner repeats', $('msg').textContent === W.exam.last?.en, $('msg').textContent);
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
  click('bTest'); walk('test', 'driving test'); click('tBack'); click('bFree'); walk('ride', 'free drive'); click('fBack');
  await openPlace('town'); sim.press(9); walk('menu', 'pause, free drive'); click('bHome'); click('bTest'); click('tGo'); sim.tick(20); sim.press(9); walk('menu', 'pause, test'); click('bEnd'); if (W.mode === 'report') walk('report', 'report'); out.reported = W.mode === 'report' ? 'ok' : 'FAILED ' + W.mode; return out;
};
// Does everything fit? No choice cut off, nothing wider than its menu, and the main button on screen, at this window size and both text sizes.
window.checkFit = () => {
  const $ = (i) => document.getElementById(i), bad = [], c = document.createElement('canvas').getContext('2d'); if (wheeldrive.mode !== 'home') $('bHome').click();
  for (const text of ['normal', 'large']) { $('oText').value = text; $('oText').dispatchEvent(new Event('change'));
    for (const [id, go] of [['home'], ['test', 'bTest'], ['ride', 'bFree'], ['settings', 'bOpts'], ['setup', 'bSetup'], ['menu']]) {
      const p = $(id); if (go) $(go).click(); else if (id === 'menu') { $('home').hidden = true; p.hidden = false; } sim.tick(3);
      const tabs = [...p.querySelectorAll('.tabs button')]; for (const t of tabs.length ? tabs : [null]) { t?.click(); const tag = `${text} ${id} ${t?.textContent || ''}`;
        for (const e of p.querySelectorAll('select')) if (e.offsetParent) { const st = getComputedStyle(e); c.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; const w = Math.max(...[...e.options].map((o) => c.measureText(o.textContent).width)); if (w > e.clientWidth - 34) bad.push(`${tag}: ${e.id} needs ${Math.round(w)} of ${e.clientWidth - 34}`); }
        for (const e of p.querySelectorAll('.body, .tabs, footer, .guide')) if (e.offsetParent && e.scrollWidth > e.clientWidth + 1) bad.push(`${tag}: ${e.className || e.tagName} too wide by ${e.scrollWidth - e.clientWidth}`);
        for (const e of p.querySelectorAll('footer button, .tabs')) if (e.offsetParent) { const b = e.getBoundingClientRect(); if (b.bottom > innerHeight + 1 || b.right > innerWidth + 1 || b.top < 0) bad.push(`${tag}: ${e.id || 'tabs'} off screen`); }
      }
      if (id === 'menu') { p.hidden = true; $('home').hidden = false; } else if (id !== 'home') $({ test: 'tBack', ride: 'fBack', settings: 'oDone', setup: 'sDone' }[id]).click();
    }
  }
  $('oText').value = 'normal'; $('oText').dispatchEvent(new Event('change')); return bad.length ? bad : 'all fits';
};
