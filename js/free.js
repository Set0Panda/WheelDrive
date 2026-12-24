// Free drive: the town with its traffic, no examiner and no marks. Bumping into
// things stops the car instead of ending anything.
import { PSI, wrap } from './town.js';

export class FreeDrive {
  constructor(town, traffic, exam) { this.town = town; this.traffic = traffic; this.exam = exam; } // the exam lends its indicators and collision shapes

  start(car) {
    const T = this.town, g = T.start; this.car = car; this.exam.car = car; this.exam.ind = 0; this.stuck = 0;
    this.safe = T.point(g.edge, g.sense, g.s, T.laneLat(g.edge, 0)); this.last = null;
  }

  // Returns what was hit on this step, if anything: 'ped', 'crash' or null.
  update(dt, ctl) {
    const c = this.car, T = this.town, v = c.speed, hit = this.exam.touching(v);
    this.exam.cancelInd(ctl.steer);
    if (!hit) {
      this.last = { x: c.x, z: c.z, psi: c.psi }; this.stuck = Math.max(0, this.stuck - dt * 0.5);
      const w = T.where(c.x, c.z, c.psi);
      if (w.edge && c.vx > 1 && w.rem > 0 && Math.abs(wrap(c.psi - PSI[w.dir])) < 0.3) this.safe = T.point(w.edge, w.sense, w.s, T.laneLat(w.edge, w.lane));
      return null;
    }
    if (this.last) Object.assign(c, this.last);
    c.vx *= -0.2; c.vy = 0; c.r = 0; c.impact = Math.max(c.impact, Math.min(1, v / 14));
    this.stuck += dt;
    if (this.stuck > 1) { this.stuck = 0; for (const o of this.traffic.cars) if (Math.hypot(o.x - c.x, o.z - c.z) < 7) this.traffic.spawn(o); } // someone is boxing us in
    return hit;
  }

  // Heading-up street map around the car.
  drawMap(g, mx = 180, my = 215, k = 1.15) {
    const c = this.car, sn = Math.sin(c.psi), cs = Math.cos(c.psi), at = (x, z) => { const dx = x - c.x, dz = z - c.z; return [mx + (dz * sn - dx * cs) * k, my - (dx * sn + dz * cs) * k]; };
    g.clearRect(0, 0, 360, 360); g.save(); g.beginPath(); g.arc(180, 180, 176, 0, 7); g.fillStyle = '#14171acc'; g.fill(); g.clip();
    g.lineCap = 'round'; g.strokeStyle = '#f4f2ec';
    for (const e of this.town.edges) { g.lineWidth = e.lanes === 2 ? 15 : e.oneway ? 7 : 10; g.beginPath(); g.moveTo(...at(e.a.x, e.a.z)); g.lineTo(...at(e.b.x, e.b.z)); g.stroke(); }
    for (const id in this.town.nodes) { const n = this.town.nodes[id]; if (n.type !== 'round') continue; const p = at(n.x, n.z); g.beginPath(); g.arc(...p, 19, 0, 7); g.fillStyle = '#f4f2ec'; g.fill(); g.beginPath(); g.arc(...p, 8, 0, 7); g.fillStyle = '#5c8a4a'; g.fill(); }
    g.fillStyle = '#2f6fb0'; for (const o of this.traffic.cars) { g.beginPath(); g.arc(...at(o.x, o.z), 6, 0, 7); g.fill(); }
    g.restore(); g.fillStyle = '#d4541a'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(mx, my - 15); g.lineTo(mx + 11, my + 11); g.lineTo(mx, my + 5); g.lineTo(mx - 11, my + 11); g.closePath(); g.fill(); g.stroke();
  }
}
