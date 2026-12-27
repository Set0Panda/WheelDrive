// The graphics card being reset, places being forgotten again, and what somebody without a wheel sees.
//   await import('/tools/check-recover.js'); await checkReset('valencia'); await checkForget(); checkNoWheel()      (a fresh page each)
const W = window.wheeldrive, $ = (i) => document.getElementById(i), wait = (ms) => new Promise((r) => setTimeout(r, ms));
window.checkReset = async (id = 'valencia') => {
  await import('/tools/check-camera.js'); W.input.settings.volume = 0; await openPlace(id); W.world.mode = 2; W.world.snapCamera(); sim.tick(30); W.traffic.setCount(0);
  const g = W.world.renderer.getContext(), look = () => { for (let i = 0; i < 4; i++) W.world.render(); const w = 40, px = new Uint8Array(w * w * 4), out = []; for (const x of [0.3, 0.5, 0.7]) for (const y of [0.45, 0.6, 0.85]) { g.readPixels(g.drawingBufferWidth * x | 0, g.drawingBufferHeight * y | 0, w, w, g.RGBA, g.UNSIGNED_BYTE, px); let s = 0; for (let i = 0; i < px.length; i += 4) s += px[i] + px[i + 1] + px[i + 2]; out.push(Math.round(s / (w * w * 3))); } return out; };
  const was = look(), e = g.getExtension('WEBGL_lose_context'), out = { was }; e.loseContext(); await wait(600); out.paused = W.mode === 'menu'; e.restoreContext(); await wait(1500); out.now = look(); out.back = !g.isContextLost();
  out.worst = Math.max(...was.map((v, i) => Math.abs(v - out.now[i]))); out.ok = out.paused && out.back && out.worst < 12; return out;
};
window.checkForget = async (list = ['valencia', 'castellon', 'borriana', 'sagunto', 'valencia', 'town', 'apv', 'castellon']) => {
  await import('/tools/check-camera.js'); W.input.settings.volume = 0; const out = [];
  for (const id of list) { if (W.mode !== 'home') $('bHome').click(); await openPlace(id); sim.tick(60); await wait(250); const i = W.world.renderer.info.memory; out.push([id, W.mode, Object.keys(W.realms).join(' '), i.geometries, i.textures, Math.round(performance.memory?.usedJSHeapSize / 1e6)]); }
  return out;
};
window.checkNoWheel = () => {
  const out = {}, ok = (n, v) => { out[n] = v ? 'ok' : 'FAILED'; }; $('bSetup').click(); W.setup.update(0.1, W.input.read?.(0.1) || {}); ok('setup says what to do', !$('sNone').hidden && $('sBody').hidden && !$('setup').querySelector('.pick').offsetWidth); $('sDone').click();
  $('bLearn').click(); $('lGo').click(); ok('keys are drawn', /Space/.test($('cPic').textContent)); ok('and explained', /up arrow/.test($('cTips').textContent)); $('cGo').click(); ok('and light up', $('xIcon').className === 'wheel' && /#f4c81d/.test($('xIcon').innerHTML)); return out;
};
