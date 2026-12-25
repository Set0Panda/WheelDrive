// Do other vehicles drive through each other, or through parked cars?  await import('/tools/check-clipping.js'); await clipping('valencia', 20)
import { overlap } from '../js/crash.js';
await import('/tools/check-camera.js'); const W = window.wheeldrive, c = W.car;
const kind = (b) => (b.bus ? 'bus' : b.rider ? b.kind : b.src ? 'out' : b.lorry ? 'lorry' : b.path ? 'car' : b.van ? 'van' : 'parked'), box = (b) => ({ x: b.x, z: b.z, psi: b.psi, hl: b.rider ? 0.75 : (b.hl || 2.13) - 0.06, hw: b.rider ? 0.22 : (b.hw || 0.9) - 0.05 });
const state = (b) => (!b.path ? '' : `${b.path.turn ? 'turn' : 'street'}${b.pass ? ' passing' : ''}${b.stuck > 12 ? ' stuck' : ''}${b.v < 0.3 ? ' still' : ''}`);
window.clipping = async (id, secs = 20, n = 15) => {
  await window.openPlace(id); const TR = W.traffic, T = W.town; TR.risk = 1; TR.count = n; TR.reset(c); const pairs = new Map(), by = {}, list = [], t0 = performance.now(), dt = 1 / 60; let f = 0, sec = 0, stuck = 0, spawned = 0, v = 0, m = 0;
  while (performance.now() - t0 < secs * 1000) {
    TR.update(dt); f++; if (f % 5400 === 0 && T.edges.length > 20) { const e = T.edges[Math.floor(Math.random() * T.edges.length)], p = T.point(e, 1, e.len / 2, 0); Object.assign(c, { x: p.x, z: p.z, psi: p.psi }); TR.reset(c); pairs.clear(); }
    if (f % 6) continue; const mv = TR.movers, all = [...mv, ...TR.hz.vans, ...T.parked.filter((q) => !q.out)], now = new Set(); for (const q of mv) { if (q.stuck > 12) stuck += 0.1; v += q.v; m++; }
    mv.forEach((a, i) => { for (let j = i + 1; j < all.length; j++) { const b = all[j]; if (Math.abs(a.x - b.x) > 11 || Math.abs(a.z - b.z) > 11) continue; const o = overlap(box(a), box(b)); if (!o) continue; const ka = `${a.id}|${b.id ?? `${b.x},${b.z}`}`; now.add(ka); sec += 0.1; const was = pairs.get(ka); if (was) { was.worst = Math.max(was.worst, o.depth); was.t += 0.1; continue; }
      const k = [kind(a), kind(b)].sort().join('+') + (a.path?.turn || b.path?.turn ? ' at a junction' : ''); by[k] = (by[k] || 0) + 1; const e = { k, a: state(a), b: state(b), at: [Math.round(a.x), Math.round(a.z)], angle: +Math.abs(Math.atan2(Math.sin(a.psi - b.psi), Math.cos(a.psi - b.psi))).toFixed(1), near: Math.round(Math.hypot(a.x - c.x, a.z - c.z)), worst: o.depth, t: 0 }; pairs.set(ka, e); list.push(e); } });
    for (const k of pairs.keys()) if (!now.has(k)) pairs.delete(k);
  }
  list.sort((a, b) => b.worst - a.worst); const min = f / 3600; return { id, minutes: +min.toFixed(1), clips: list.length, perMinute: +(list.length / min).toFixed(2), deep: list.filter((e) => e.worst > 0.25).length, seconds: +sec.toFixed(1), stuckSeconds: Math.round(stuck), speed: +(v / m).toFixed(2), by, list: list.slice(0, 14).map((e) => `${e.k}: ${e.a} / ${e.b}, ${e.angle} rad, ${e.worst.toFixed(2)} m, ${e.t.toFixed(1)} s @${e.at}`) };
};
