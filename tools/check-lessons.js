// The robot takes each short lesson.  await import('/tools/check-lessons.js'); checkLesson('rounds')   ('giveway', 'lights', 'park')
await import('/tools/check-test.js');
window.checkLesson = (id, secs = 840) => {
  const W = window.wheeldrive, X = W.exam, S = W.input.settings, $ = (i) => document.getElementById(i), out = { id };
  localStorage.removeItem('wheeldrive.lessons.v1');
  let r = testBot(1, { mode: id }), t = 0; out.goal = X.lesson?.goal; out.shown = $('xCount').textContent; const parks = [];
  while (W.mode === 'drive' && t < secs) {
    r = testBot(secs - t, { keep: true }); t = X.time;
    if (r.parkReady && W.mode === 'drive') { const p = parkBot(); parks.push([p.kerbGap, p.angleDeg, X.gap.edge.id, X.gap.s | 0]); sim.rest(); sim.tick(240); window.bot.key = null; }
    else break;
  }
  return { ...out, time: Math.round(X.time), km: r.km, ok: X.lesson.ok, tries: X.lesson.tries, rels: X.lesson.rels, parks, mode: W.mode, title: $('rTitle').textContent, sum: $('rSum').textContent, next: $('rLesson').hidden ? '' : $('rLesson').textContent, faults: X.faults.map((f) => f.id), log: r.faults, stuck: r.stuck, stuckAt: r.stuckAt };
};
// Which lesson is suggested for which mistakes, and what the screens show.
window.checkLessonMenus = () => {
  const W = window.wheeldrive, S = W.input.settings, $ = (i) => document.getElementById(i), out = {}, ok = (n, v) => { out[n] = v ? 'ok' : 'FAILED'; };
  const hist = JSON.stringify([{ d: 1, test: true, pass: false, n: [1, 0, 1], ids: ['ringSignal', 'stop'] }]), get = Storage.prototype.getItem;
  Storage.prototype.getItem = function (k) { return k === 'wheeldrive.tests.v1' ? hist : get.call(this, k); };
  S.test.mode = 'practice'; $('bTest').click();
  ok('weak spot is the most serious one', /STOP/.test($('tWeak').textContent) && !$('tWeak').hidden); ok('practice shows a length', !$('tMinRow').hidden && $('tNote').hidden);
  sim.rest(); sim.tick(2); $('tMode').value = 'rounds'; $('tMode').dispatchEvent(new Event('change')); ok('a lesson hides the length', $('tMinRow').hidden && /4 without/.test($('tNote').textContent));
  $('tWeak').click(); ok('weak spot starts that lesson', W.mode === 'drive' && W.exam.lesson?.id === 'giveway');
  W.exam.fault('parkFar'); W.exam.finish('quit'); ok('report suggests the next lesson', /Parallel/.test($('rLesson').textContent) && /stopped/.test($('rTitle').textContent)); $('rLesson').click(); ok('and starts it', W.exam.lesson?.id === 'park');
  W.exam.finish('quit'); $('rDone').click(); S.test.mode = 'exam'; S.test.checks = 'never'; $('bTest').click(); $('tGo').click(); ok('an exam has no lesson', !W.exam.lesson && W.exam.exam); W.exam.finish('quit'); $('rDone').click();
  Storage.prototype.getItem = get; S.test.mode = 'practice'; return out;
};

// The lesson on speed counts whole streets, and the labels on the drawing light up.
window.checkSpeedLesson = () => {
  const W = window.wheeldrive, X = W.exam, S = W.input.settings, $ = (i) => document.getElementById(i), out = {}, ok = (n, v, x = '') => { out[n] = v ? 'ok' : `FAILED ${x}`; }, was = S.test.mode; sim.rest(); sim.tick(2);
  S.test.mode = 'speed'; W.startTest(); ok('starts', X.lesson?.id === 'speed' && X.lesson.goal === 6); const c = W.car, T = W.town, on = (e, s, k) => { const q = T.point(e, k, s, T.laneLat(e, 0)); Object.assign(c, { x: q.x, z: q.z, psi: q.psi, vx: 7.5, vy: 0, r: 0 }); W.traffic.cars.length = 0; };
  X.phase = 'drive'; const long = T.edges.filter((e) => e.len > 90 && !e.rural && !e.oneway), short = T.edges.find((e) => e.len <= 80 && !e.oneway), ride = (e) => { X.entry = null; on(e, e.len * 0.4, 1); X.update(1 / 60, { steer: 0, lights: 1, wipers: 1 }); };
  ride(long[0]); ok('nothing yet', X.lesson.tries === 0); ride(long[1]); ok('a clean street counts', X.lesson.ok === 1, X.lesson.ok); X.cool = {}; X.fault('speedL'); ride(long[2]); ok('one with a mistake does not', X.lesson.ok === 1 && X.lesson.tries === 2, [X.lesson.ok, X.lesson.tries]);
  if (short) { ride(short); const n = X.lesson.tries; ride(long[3]); ok('a short one is left out', X.lesson.tries === n); }
  for (let i = 0; i < 12 && !X.lesson.end; i++) ride(long[i % 2]); ok('six finish it', !!X.lesson.end && X.lesson.ok === 6, X.lesson.ok); X.finish('lesson'); ok('report', /complete/.test($('rTitle').textContent), $('rTitle').textContent); $('rDone').click(); S.test.mode = was; if (W.mode === 'test') $('tBack').click();
  $('bOpts').click(); document.querySelectorAll('#settings [role=tab]')[4].click(); sim.tick(2); const K = document.querySelector('#settings .keys svg'), lit = () => [...K.querySelectorAll('.lit')].map((g) => g.textContent.replace(/\s*\n\s*/g, "")).join('|'); ok('nothing lit at rest', !lit(), lit()); const f = sim.fake;
  f.buttons[3] = { pressed: true, value: 1 }; sim.tick(2); ok('Triangle lights up', /^TriangleNext camera$/.test(lit()), lit()); f.buttons[3] = { pressed: false, value: 0 }; f.axes[5] = -1; sim.tick(2); ok('the brake too', /Brake/.test(lit()) && !/Throttle/.test(lit()), lit()); f.axes[5] = 1; sim.tick(2); $('bBack')?.click(); return out;
};
