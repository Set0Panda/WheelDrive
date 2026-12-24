// The satnav must never lead into a one-way street from the wrong end, wherever the car is pointing.
// await import('/tools/check-city.js'); await import('/tools/check-gps.js'); await openCity('valencia'); checkOneWay()
const W = window.wheeldrive, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
window.checkOneWay = ({ secs = 25 } = {}) => {
  const T = W.town, G = W.gps, real = T.real, o = { mouths: 0, led: 0, held: 0, turnRound: 0, inside: 0, wrongSteps: 0, where: [] }, t0 = performance.now(), ids = Object.keys(G.places), say = G.onSay; G.onSay = () => {};
  const flow = (e, s) => !e.oneway || s === e.oneway, w0 = (e, s, d) => { const p = T.point(e, s, d, 0); return { p, w: T.where(p.x, p.z, p.psi) }; };
  const list = T.edges.filter((e) => e.oneway && e.len > 34 && !e.ring); let k = 0; for (let i = list.length - 1; i > 0; i--) { const j = (i * 7919 + 13) % (i + 1); [list[i], list[j]] = [list[j], list[i]]; }
  for (const e of list) {
    if (performance.now() - t0 > secs * 1000) break; const s = -e.oneway, n = s > 0 ? e.a : e.b, ins = T.edges.filter((q) => q !== e && q.len > 12 && (q.a === n && flow(q, -1) || q.b === n && flow(q, 1))).slice(0, 2);
    for (const q of ins) {
      G.go(ids[k++ % ids.length], null); const a = w0(q, q.b === n ? 1 : -1, q.len - 6 - (real ? 0 : n.S[q.axis])); if (a.w.edge !== q) continue; G.update(0.02, a.p, a.w);
      if (!G.route || G.pause > 0) continue; for (const d of [5, 9]) { const at = (real ? 0 : n.S[e.axis]) + d - (real ? 0 : 4), b = w0(e, s, at); if (b.w.edge !== e || b.w.sense !== s) continue; o.mouths++; G.update(0.02, b.p, b.w); const led = G.planned ? G.planned.edge === e && G.planned.sense === s : real ? G.at?.startsWith(`${e.i},${s},`) : true; if (led) { o.led++; if (o.where.length < 5) o.where.push(`${G.street(q)} > ${G.street(e)}`); } else o.held++; }
      const c = w0(e, s, e.len * 0.6); if (c.w.edge === e && c.w.sense === s) { o.inside++; G.update(0.02, c.p, c.w); if (G.next?.icon === 'back') o.turnRound++; else (o.odd ??= []).push([G.street(e), G.next?.en, G.dest?.id]); }
      for (const r of G.route?.steps || []) if (!real ? !flow(r.edge, r.sense) : r.edge.oneway && r.sense < 0) o.wrongSteps++;
    }
  }
  G.go('none'); G.onSay = say; o.of = list.length; return o;
};
