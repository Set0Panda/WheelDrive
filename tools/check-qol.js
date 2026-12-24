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
  ok('controls listed', $('mKeyList').children.length === 28 && /right paddle/.test($('mKeyList').textContent) && !/undefined|null|not set/.test($('mKeyList').textContent), $('mKeyList').textContent);
  $('bDrive').click(); sim.tick(5); S.volume = 0.5; tap('volUp'); ok('volume up', S.volume === 0.6, S.volume); for (let i = 0; i < 8; i++) tap('volDown'); ok('volume down to off', S.volume === 0, S.volume);
  tap('repeat'); ok('repeat without a destination', /destination/.test($('msg').textContent), $('msg').textContent);
  $('bHome').click(); S.test.mode = 'exam'; $('bTest').click(); $('tGo').click(); sim.tick(20); await wait(1600); tap('repeat'); ok('examiner repeats', $('msg').textContent === W.exam.last?.en, $('msg').textContent);
  $('msg').textContent = ''; await wait(1600); sim.press(21); ok('turning the dial repeats', $('msg').textContent === W.exam.last?.en, $('msg').textContent);
  $('msg').textContent = ''; await wait(1600); sim.press(22); ok('either way', $('msg').textContent === W.exam.last?.en); const vis = () => document.activeElement?.id;
  tap('pause'); const a = vis(); sim.press(21); const b = vis(); sim.press(22); ok('the dial moves through menus', a !== b && vis() === a, `${a} ${b} ${vis()}`); sim.press(23); ok('its centre selects', W.mode === 'drive', W.mode);
  tap('pause'); ok('no weather in a test', $('mSky').closest('label').hidden); W.goHome?.(); S.test.mode = 'practice'; return out;
};
// Every menu, both ways round with the dial, with its folding sections closed and open: the selection must never get stuck.
window.checkMenus = async () => {
  const W = wheeldrive, $ = (i) => document.getElementById(i), out = {}, click = (i) => { $(i).click(); sim.tick(2); };
  const walk = (id, name) => {
    for (const open of [false, true]) for (const [b, way] of [[21, 'right'], [22, 'left'], [4, 'paddle']]) {
      for (const d of $(id).querySelectorAll('details')) d.open = open; $(id).querySelector('button, select, input').focus(); sim.tick(2);
      const first = document.activeElement, seen = new Set([first]); let stuck = '', n = 0;
      do { const was = document.activeElement; sim.press(b); if (document.activeElement === was) { stuck = was.id || was.textContent; break; } seen.add(document.activeElement); } while (document.activeElement !== first && ++n < 150);
      const folds = [...$(id).querySelectorAll('summary')].every((e) => seen.has(e)), inner = !open || [...$(id).querySelectorAll('details input, details select, details button')].every((e) => !e.offsetParent || e.disabled || seen.has(e));
      out[`${name}, sections ${open ? 'open' : 'closed'}, ${way}`] = !stuck && n < 150 && folds && inner ? 'ok' : `FAILED stuck at "${stuck}", ${seen.size} seen, folds ${folds}, inside ${inner}`;
    }
    for (const d of $(id).querySelectorAll('details')) d.open = false;
  };
  if (W.mode !== 'home') click('bHome'); walk('home', 'home'); click('bOpts'); walk('settings', 'settings');
  const f = $('settings').querySelector('summary'); f.focus(); sim.press(23); out['the centre opens a section'] = f.parentElement.open ? 'ok' : 'FAILED'; f.parentElement.open = false; click('oDone');
  click('bTest'); walk('test', 'driving test'); click('tBack'); click('bFree'); walk('ride', 'free drive'); click('fBack');
  await openPlace('town'); sim.press(9); walk('menu', 'pause, free drive'); click('bHome'); click('bTest'); click('tGo'); sim.tick(20); sim.press(9); walk('menu', 'pause, test'); click('bEnd'); if (W.mode === 'report') walk('report', 'report'); out.reported = W.mode === 'report' ? 'ok' : 'FAILED ' + W.mode; return out;
};
