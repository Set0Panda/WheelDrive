// Driver profiles.   await import('/tools/check-drivers.js'); checkDrivers()   (on localhost only; leaves the save alone)
// Then the real page, which reloads: addOne(), and after the reload import this again and run backAgain().
const { Drivers, own, readDrivers } = await import('/js/drivers.js'), K = 'wheeldrive.drivers.v1', $ = (i) => document.getElementById(i);
window.checkDrivers = () => {
  const keep = localStorage.getItem(K), out = {}, ok = (n, c, x) => { out[n] = c ? 'ok' : `FAILED ${x ?? ''}`; }; localStorage.removeItem(K);
  const pc = (o = {}) => { const v = { s: { profiles: { G29: 1 }, volume: 0.3, car: 'diesel', seat: { up: 2 }, spots: { town: 1 }, last: 'free', ...o }, l: {}, t: [] }; return { v, live: { get: () => v, set: (n) => { for (const k in own(v.s)) delete v.s[k]; Object.assign(v.s, n.s); v.l = n.l; v.t = n.t; } } }; };
  const A = pc(), D = new Drivers(A.live), v = A.v, first = D.d.now; v.l = { basics: 2 }; v.t = [{ d: 1 }]; D.rename('  Ana   B ');
  ok('names are tidied', D.me.name === 'Ana B', D.me.name); ok('no two the same', !D.add('ana b') && D.d.list.length === 1); ok('a new driver', D.add('') && D.me.name === 'Driver 1', D.me.name); // the name is free now
  ok('starts with no progress', !Object.keys(v.l).length && !v.t.length && !v.s.spots && !v.s.last); ok('but the same options', v.s.car === 'diesel' && v.s.seat.up === 2);
  v.s.car = 'electric'; v.s.look = { paint: 'red' }; v.s.volume = 0.9; v.s.profiles.G29 = 5; v.l = { rounds: 1 }; const second = D.d.now; D.use(first);
  ok('the first is as before', v.s.car === 'diesel' && v.l.basics === 2 && v.t.length === 1 && !v.l.rounds && v.s.spots?.town === 1); ok('a future car look is personal', !v.s.look); ok('wheel and sound are shared', v.s.volume === 0.9 && v.s.profiles.G29 === 5);
  const again = new Drivers(A.live); ok('kept for next time', again.me.name === 'Ana B' && again.d.list.length === 2); again.use(second); ok('and so is the second', v.s.car === 'electric' && v.s.look.paint === 'red' && v.l.rounds === 1); ok('cannot remove yourself', !again.remove(second)); 
  const file = readDrivers(JSON.parse(JSON.stringify(again.all()))); localStorage.removeItem(K);
  const B = pc({ car: 'petrol' }), E = new Drivers(B.live); E.merge(file); ok('a new PC gets both, and no spare', E.d.list.length === 2 && E.me.name === 'Driver 1' && B.v.s.car === 'electric', E.d.list.map((p) => p.name).join());
  localStorage.removeItem(K); const C = pc({ car: 'petrol' }), F = new Drivers(C.live); F.rename('Ben'); C.v.l = { park: 1 }; F.merge(file); const ben = F.d.list.find((p) => p.name === 'Ben'); ok('somebody else stays as they were', F.d.list.length === 3 && ben.s.car === 'petrol' && ben.l.park === 1);
  localStorage.removeItem(K); const G = pc(), H = new Drivers(G.live); H.rename('ANA B'); G.v.l = { basics: 1, giveway: 3 }; H.merge(file); const ana = H.d.list.find((p) => /ana b/i.test(p.name)); ok('the same name is brought together', H.d.list.length === 2 && ana.l.basics === 2 && ana.l.giveway === 3);
  while (H.add('')); ok('eight at most', H.d.list.length === 8, H.d.list.length); ok('all with their own name', new Set(H.d.list.map((p) => p.name)).size === 8);
  ok('damaged data is refused', !readDrivers(null) && !readDrivers({ list: [] }) && !readDrivers({ list: [{ id: 3 }] }) && !readDrivers('x')); localStorage.setItem(K, '{{'); ok('and starts again', new Drivers(pc().live).d.list.length === 1);
  if (keep) localStorage.setItem(K, keep); else localStorage.removeItem(K); return out;
};
window.addOne = () => { const S = wheeldrive.input.settings; S.car = 'electric'; wheeldrive.input.save(); localStorage.setItem('wheeldrive.lessons.v1', '{"basics":1}'); $('bWho').click(); $('wName').value = 'Ana'; $('wName').onchange(); $('wNew').value = 'Ben'; $('wAdd').click(); return $('wNote').textContent; };
window.backAgain = () => { const was = [$('bWho').textContent, localStorage.getItem('wheeldrive.lessons.v1')]; wheeldrive.input.settings.car = 'hybrid'; wheeldrive.input.save(); $('bWho').click(); const rows = $('wList').textContent; $('wList').querySelector('button').click(); return [...was, rows]; };
