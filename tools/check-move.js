// Copying the settings to another browser: checkMove() copies, spoils everything and pastes it back, which reloads
// the page; then import this again and run movedOk().   (on localhost only: it changes what is saved there)
const $ = (i) => document.getElementById(i), S = wheeldrive.input.settings, L = 'wheeldrive.lessons.v1', T = 'wheeldrive.tests.v1';
const paste = (t) => { $('oPaste').click(); $('oCode').value = t; $('oCode').dispatchEvent(new Event('input')); };
window.checkMove = async () => {
  const out = {}, ok = (n, c, x) => { out[n] = c ? 'ok' : `FAILED ${x ?? ''}`; }; let code = ''; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { code = t; } } });
  S.profiles = { 'Pretend wheel é': { axes: { steer: { i: 0 } }, buttons: {}, tuning: { range: 777 } } }; S.city = 'borriana'; S.units = 'mph'; S.voices.level = 0.8; wheeldrive.input.save(); localStorage.setItem(L, '{"basics":2,"rounds":1}'); localStorage.setItem(T, JSON.stringify([{ d: 1000, n: [0, 0, 1], ids: [] }]));
  $('oCopy').click(); await new Promise((r) => setTimeout(r, 50)); ok('copies one line', /^WD1\.[\w+/=]+$/.test(code), code.slice(0, 40));
  S.profiles = {}; S.city = 'town'; S.units = 'kmh'; S.voices.level = 0.1; wheeldrive.input.save(); localStorage.setItem(L, '{"basics":1,"giveway":3}'); localStorage.setItem(T, JSON.stringify([{ d: 2000, n: [1, 0, 0], ids: [] }]));
  const b64 = (o) => `WD1.${btoa(JSON.stringify(o))}`; for (const [n, t] of [['nonsense', 'hello'], ['half a code', code.slice(0, 200)], ['no settings', b64({ l: {} })], ['a list', b64({ s: [] })]]) { paste(t); ok(`refuses ${n}`, S.city === 'town' && /not a WheelDrive/.test($('oMoved').textContent), $('oMoved').textContent); }
  paste(code); ok('accepts a good one', /Done/.test($('oMoved').textContent), $('oMoved').textContent); return out;
};
window.movedOk = () => {
  const l = JSON.parse(localStorage.getItem(L)), t = JSON.parse(localStorage.getItem(T)), r = { wheel: S.profiles['Pretend wheel é']?.tuning.range === 777, options: S.city === 'borriana' && S.units === 'mph' && S.voices.level === 0.8, lessons: l.basics === 2 && l.rounds === 1 && l.giveway === 3, results: t.map((x) => x.d).join() === '1000,2000' };
  delete S.profiles['Pretend wheel é']; S.city = 'town'; S.units = 'kmh'; S.voices.level = 0.5; wheeldrive.input.save(); localStorage.removeItem(L); localStorage.removeItem(T); return r;
};
