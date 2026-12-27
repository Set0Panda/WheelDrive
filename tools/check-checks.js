// The vehicle check: practising all of them, and the one before an exam.  await import('/tools/check-checks.js'); await checkChecks()
await import('/tools/simulate.js'); const { CHECKS, fits, answers } = await import('/js/checks.js');
window.checkChecks = async () => {
  const W = window.wheeldrive, S = W.input.settings, X = W.exam, $ = (i) => document.getElementById(i), out = {}, ok = (n, v, x = '') => { out[n] = v ? 'ok' : `FAILED ${x}`; };
  const pick = (right) => [...$('kList').children].find((b) => !!b.dataset.right === right).click(), was = { ...S.test }, car = S.car;
  sim.rest(); sim.tick(2); const first = {}; for (let i = 0; i < 300; i++) for (const q of CHECKS) { const l = answers(q); if (l.filter((o) => o.right).length !== 1 || l.length !== 3) ok('one right answer', false, q.id); first[l.findIndex((o) => o.right)] = 1; }
  ok('answers are mixed', Object.keys(first).length === 3); ok('no oil in an electric car', !fits('electric').some((q) => q.id === 'oil') && fits('petrol').length === CHECKS.length);
  ok('texts', new Set(CHECKS.map((q) => q.id)).size === CHECKS.length && CHECKS.every((q) => q.es && q.en && q.why.endsWith('.') && !q.no.includes(q.a)));
  $('bLearn').click(); $('lChecks').click(); ok('opens', W.mode === 'checks'); const n = fits(S.car).length; let cut = 0, asked = 0;
  while (W.mode === 'checks' && asked < 60 && $('kList').children.length) {
    for (const b of $('kList').children) if (b.scrollWidth > b.clientWidth + 1) cut++; const wrong = asked < 2; pick(!wrong); asked++;
    if (asked === 1) { ok('wrong is explained', /Not quite/.test($('kWhy').textContent) && $('kList').querySelector('.ok') && $('kList').querySelector('.no')); ok('Next has the focus', document.activeElement === $('kGo')); } $('kGo').click();
  }
  ok('wrong ones come back', asked === n + 2, `${asked} of ${n}`); ok('score', $('kEs').textContent === `${n - 2} of ${n} right first time`, $('kEs').textContent); ok('nothing cut off', !cut); $('kGo').click(); ok('back to its page', W.mode === 'learn'); $('lBack').click();
  // before an exam
  Object.assign(S.test, { mode: 'exam', checks: 'exam', min: '4' }); $('bTest').click(); $('tGo').click(); ok('exam asks first', W.mode === 'checks' && /one check/.test($('kNo').textContent)); $('kBack').click(); ok('and can be left', W.mode === 'test');
  $('tGo').click(); pick(false); ok('wrong: one leve, then drive', W.mode === 'drive' && X.exam && X.faults.length === 1 && X.faults[0].sev === 'L' && X.faults[0].id === 'checks'); sim.tick(30); X.finish('quit');
  ok('the report explains it', /Vehicle check/.test($('rList').textContent) && !/undefined|\?\.|\.\./.test($('rList').textContent), $('rList').textContent); [...$('rList').querySelectorAll('button')].find((b) => /vehicle checks/.test(b.textContent))?.click(); ok('and offers practice', W.mode === 'checks'); $('kBack').click(); ok('back to the report', W.mode === 'report' && $('rList').children.length === 1); $('rDone').click();
  $('bTest').click(); $('tGo').click(); pick(true); ok('right: no mistake', W.mode === 'drive' && !X.faults.length); X.finish('quit'); $('rDone').click();
  S.test.mode = 'practice'; $('bTest').click(); $('tGo').click(); ok('practice starts at once', W.mode === 'drive'); X.finish('quit'); $('rDone').click();
  S.test.checks = 'always'; $('bTest').click(); $('tGo').click(); ok('unless asked for', W.mode === 'checks'); pick(true); ok('practice explains', /Right/.test($('kWhy').textContent) && $('kGo').textContent === 'Drive'); $('kGo').click(); ok('then drives', W.mode === 'drive'); X.finish('quit'); $('rDone').click();
  // with the wheel only
  sim.rest(); sim.tick(5); S.test.checks = 'exam'; S.test.mode = 'exam'; $('bTest').click(); $('tGo').click(); sim.press(4); sim.press(0); sim.tick(2); ok('works from the wheel', W.mode === 'drive', W.mode); X.finish('quit'); $('rDone').click(); if (W.mode === 'test') $('tBack').click();
  S.test = was; S.car = car; W.input.save(); return out;
};
