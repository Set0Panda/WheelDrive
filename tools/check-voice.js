// What the voices say, and what happens when an internet voice fails.
//   await import('/tools/check-voice.js'); await checkVoice()   (on localhost only)
await import('/tools/check-towns.js');
window.checkVoice = async () => {
  const out = {}, ok = (n, c, x) => { out[n] = c ? 'ok' : `FAILED ${x ?? ''}`; }, V = await import('/js/voice.js'), { STEPS } = await import('/js/basics.js'), { PHRASES } = await import('/js/tutorial.js'), { TIPS } = await import('/js/tips.js');
  const is = (k, a, b) => ok(a, V.spoken(k, a) === b, V.spoken(k, a));
  is('en', 'Keep between 25 and 35 km/h for four seconds.', 'Keep between 25 and 35 kilometres an hour for four seconds.'); is('en', 'Between 15 and 22 mph.', 'Between 15 and 22 miles an hour.'); is('en', 'Look left with D-pad left.', 'Look left with left on the direction pad.');
  is('en', 'Hold the brake, then pull the right paddle for D.', 'Hold the brake, then pull the right paddle for Drive.'); is('en', 'Press L2, then 1 km.', 'Press L 2, then 1 kilometre.'); is('es', 'Siga por la AP-7, salida 1A.', 'Siga por la A P 7, salida 1 A.'); is('es', 'A 30 km/h en 200 m.', 'A 30 kilómetros por hora en 200 metros.');
  const odd = /\/|[△□○✕→]|\bkm\b|\bmph\b|\d m\b|\bSTOP\b|D-pad|\b[LR]\d|,,|\s,|\bundefined\b/, names = { auto: true, foot: 'the brake', gas: 'the throttle', up: 'the right paddle', hand: 'Circle', left: 'the left paddle', right: 'the right paddle', lights: 'D-pad up', hazard: 'both paddles together', lookLeft: 'D-pad left', lookRight: 'D-pad right', reverse: 'hold the left paddle' }, said = [];
  for (const mph of [true, false]) for (const auto of [true, false]) for (const s of STEPS) said.push(['en', `${s.title}. ${s.text({ ...names, mph, auto })}`]); for (const [es, en] of PHRASES) said.push(['es', es], ['en', en]); for (const t of Object.values(TIPS)) said.push(['en', t[0]]);
  for (const id of ['castellon', 'valencia', 'borriana', 'sagunto']) { await openPlace(id); const G = wheeldrive.gps; for (const [k, p] of Object.entries(G.places || {})) { G.go(k, wheeldrive.car); if (G.dest) said.push(['es', `Vamos a ${G.dest.es}.`], ['en', G.going]); } G.go('none'); }
  const bad = said.map(([k, t]) => V.spoken(k, t)).filter((t) => odd.test(t)); ok(`${said.length} phrases read cleanly`, said.length > 100 && !bad.length, bad.slice(0, 6).join(' | '));
  // pretend voices: a natural one that always fails, or never answers, and one on the PC
  const S = speechSynthesis, keep = {}, set = (k, v) => { keep[k] ??= S[k]; Object.defineProperty(S, k, { configurable: true, value: v }); }, U = window.SpeechSynthesisUtterance, log = []; let how = 'fail';
  window.SpeechSynthesisUtterance = function (t) { this.text = t; }; const net = (lang, name) => ({ lang, name, localService: false }), pc = (lang, name) => ({ lang, name, localService: true });
  set('getVoices', () => [pc('es-ES', 'Helena'), pc('en-GB', 'George'), net('es-ES', 'Microsoft Elvira Online (Natural) - Spanish'), net('en-GB', 'Microsoft Sonia Online (Natural) - English')]); set('cancel', () => {}); S.dispatchEvent(new Event('voiceschanged'));
  set('speak', (u) => { log.push(u.voice.name.replace(/Microsoft | Online.*/g, '')); if (!u.voice.localService && how === 'fail') setTimeout(() => u.onerror({ error: 'synthesis-failed' }), 5); if (how === 'fine') setTimeout(() => u.onstart?.(), 5); });
  const run = async (h, ms, which = 'es') => { how = h; log.length = 0; window.dispatchEvent(new Event('online')); V.speak(which, 'Siga recto.', 'Straight on.', 0.5); await new Promise((r) => setTimeout(r, ms)); return log.join(); }; let r;
  r = await run('fine', 60, 'both'); ok('natural voices first', r === 'Elvira,Sonia', r); r = await run('fail', 100); ok('failing twice moves to the PC voice', r === 'Elvira,Elvira,Helena', r); r = await run('silent', 3700); ok('so does no answer', r === 'Elvira,Helena', r);
  V.setVoice({ es: 'Helena' }); r = await run('fine', 60); ok('your choice wins', r === 'Helena', r); V.setVoice({ es: '' }); r = await run('fine', 60); ok('talking while it speaks', V.talking()); V.hush(); ok('and not after', !V.talking()); V.setVoice({ level: 0 }); r = await run('fine', 40); ok('voices at 0 say nothing', r === '', r); V.setVoice({ level: 0.5 });
  for (const k in keep) delete S[k]; window.SpeechSynthesisUtterance = U; S.dispatchEvent(new Event('voiceschanged')); return out;
};
