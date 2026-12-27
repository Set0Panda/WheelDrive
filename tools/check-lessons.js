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
