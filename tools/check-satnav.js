// The satnav's list, its distances, and skipping the long part of a motorway trip.
//   await import('/tools/check-satnav.js'); await checkSatnav()   (on localhost, never on the player's own address)
await import('/tools/check-towns.js'); await import('/tools/check-destinations.js');
window.checkSatnav = async () => {
  const W = wheeldrive, S = W.input.settings, c = W.car, $ = (i) => document.getElementById(i), out = {}, ok = (n, v, x) => { out[n] = v ? 'ok' : `FAILED ${JSON.stringify(x)}`; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const pick = (id, v) => { $(id).value = v; $(id).dispatchEvent(new Event('change')); }, eye = () => [...W.world.camera.position.toArray(), ...W.world.camera.quaternion.toArray()].map((v) => v.toFixed(5)).join();
  const lists = await checkDestinations(); ok('lists match the maps', Object.values(lists).every((v) => v.startsWith('ok')), lists);
  pick('oUnits', 'kmh'); await openPlace('valencia'); ok('trips end at the town hall', W.town.places[W.town.way.mid][1] === 'Town hall: València', W.town.places[W.town.way.mid]);
  const o = [...$('mDest').querySelectorAll('optgroup')].map((g) => `${g.label} ${g.children.length}`); ok('grouped', o.length === 4 && [...$('mDest').options].length === Object.keys(W.town.places).length + 2, o);
  pick('mDest', W.town.way.mid); sim.tick(20); const km = $('xLeft').textContent; pick('oUnits', 'mph'); W.input.settings.units = 'mph'; sim.press(9); $('bDrive').click(); sim.tick(20); const mi = $('xLeft').textContent;
  ok('time left, km', / (km|m) to go, about \d+ min$/.test(km), km); ok('time left, miles', / (miles|yards) to go, about \d+ min$/.test(mi) && !/ k?m\b/.test($('xEn').textContent), [mi, $('xEn').textContent]);
  ok('list in miles', /miles?\)/.test($('mDest').querySelector('option[value=to_castellon]').textContent) && !/ km\)/.test($('mDest').textContent));
  for (const [way, dest] of [['apv', 'end'], ['apv', 'x5'], ['apc', 'end'], ['apc', 'x16'], ['apv', 'x1']]) {
    await openWay(way); pick('mDest', dest); sim.tick(10); const D = W.gps.dest, before = W.gps.left; sim.press(9); const shown = !$('bSkip').hidden, was = eye();
    if (dest === 'x1') { const e = D.edge; ok('no button when it is close', shown === (before >= 6000) && !W.town.ahead({ edge: e, s: D.s - 4000 }, D), before); $('bDrive').click(); continue; }
    sim.tick(5); ok(`${way} ${dest} still while paused`, shown && eye() === was, shown); $('bSkip').click(); ok(`${way} ${dest} dark at once`, !$('away').hidden && W.mode === 'drive'); sim.tick(240); const w = W.free.w || W.town.where(c.x, c.z, c.psi);
    ok(`${way} ${dest} skipped`, $('away').hidden && W.gps.dest?.id === D.id && (w.slip?.q.kind === 'i' || w.lat > 0 && w.lat > W.town.laneLat(w.edge, 0) + 1.5) && W.gps.left > 1700 && W.gps.left < 4400 && c.speed < 0.1, [before, W.gps.left, w.slip?.q.kind, w.lat, c.speed, W.gps.dest?.id]); out[`${way} ${dest}`] = `${Math.round(before)} m to ${Math.round(W.gps.left)} m, ${$('xLeft').textContent}`;
  }
  pick('oUnits', 'kmh'); return out;
};
