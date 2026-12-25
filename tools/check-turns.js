// Do other vehicles turn like real ones? await import('/tools/check-turns.js'); await turnTour('valencia', 25)
await import('/tools/check-camera.js'); const W = window.wheeldrive, c = W.car;
window.turnTour = async (id, secs = 25) => {
  await window.openPlace(id); const TR = W.traffic, T = W.town; TR.risk = 1; TR.count = 15; TR.reset(c); const o = { frames: 0, turns: 0, slip: 0, jump: 0, off: 0, offWorst: 0, spin: 0 }, was = new Map(), t0 = performance.now(), dt = 1 / 60, by = {}, bad = [];
  while (performance.now() - t0 < secs * 1000) {
    TR.update(dt); o.frames++; if (o.frames % 3600 === 0) { const q = T.edges[Math.floor(Math.random() * T.edges.length)], p = T.point(q, 1, q.len / 2, 0); Object.assign(c, { x: p.x, z: p.z, psi: p.psi }); TR.reset(c); was.clear(); }
    for (const q of [...TR.cars, ...TR.hz.riders]) {
      const w = was.get(q), k = q.bus ? 'bus' : q.rider ? q.kind : 'car'; if (w) {
        const d = Math.hypot(q.x - w.x, q.z - w.z), a = Math.atan2(Math.sin(q.psi - w.psi), Math.cos(q.psi - w.psi)); if (d > 1) { was.delete(q); continue; }
        const S = by[k] ??= { rate: 0, bend: 0, side: 0 }; if (d > 0.02) { const r = Math.abs(a) / dt, dirn = Math.abs(Math.atan2(Math.sin(Math.atan2(q.x - w.x, q.z - w.z) - q.psi), Math.cos(Math.atan2(q.x - w.x, q.z - w.z) - q.psi))); S.n = (S.n || 0) + 1; if (r > 1.6) S.fast = (S.fast || 0) + 1; if (dirn > 0.35 && q.v > 1) S.slide = (S.slide || 0) + 1; if ((r > 1.6 || dirn > 0.35 && q.v > 1) && bad.length < 40 && !bad.some((b) => b[5] === q.id && o.frames - b[6] < 60)) bad.push([k, +r.toFixed(1), +dirn.toFixed(2), +q.v.toFixed(1), `${Math.round(q.x)},${Math.round(q.z)} ${q.path.turn ? 'turn' : 'street'} s${q.s.toFixed(1)} back${(q.back || []).length} swing${(q.swing || 0).toFixed?.(2)} pass${q.pass ? 1 : 0}`, q.id, o.frames]); S.rate = Math.max(S.rate, r); S.bend = Math.max(S.bend, Math.abs(a) / d); S.side = Math.max(S.side, dirn);  }
        else if (Math.abs(a) > 0.03) o.spin++; if (d > Math.max(0.1, q.v * dt * 2.2)) o.jump++;
      }
      if (!q.rider && !T.isRoad(q.x, q.z)) { o.off++; } was.set(q, { x: q.x, z: q.z, psi: q.psi });
    }
  }
  for (const k in by) for (const j in by[k]) by[k][j] = +by[k][j].toFixed(2); return JSON.stringify({ minutes: +(o.frames / 3600).toFixed(1), ...o, by, bad });
};
