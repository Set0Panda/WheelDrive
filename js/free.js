// Free drive: the town with its traffic, no examiner and no marks.
import { PSI, wrap } from './town.js';
import { TIPS, TownTips } from './tips.js';

export class FreeDrive {
  constructor(town, traffic, exam) { this.town = town; this.traffic = traffic; this.exam = exam; this.watch = new TownTips(town, traffic, exam); } // the exam lends its indicators

  start(car) {
    const T = this.town, g = T.start; this.w = null; this.car = car; this.exam.car = car; this.exam.ind = 0; this.tip = this.again = null; this.trail = []; this.m = 0; this.watch.reset();
    this.safe = T.point(g.edge, g.sense, g.s, T.laneLat(g.edge, 0));
  }

  // Where to start again to repeat what just went wrong: the same road, about 60 metres earlier.
  goBack(name) { const far = this.trail.filter((p) => this.m - p.m > 60), p = far.at(-1) || this.trail[0]; if (p && this.m - p.m > 25) this.again = { p, name, m: this.m }; }

  update(dt, ctl) { // remembers the last good place on the road
    const c = this.car, T = this.town, w = T.where(c.x, c.z, c.psi, this.w?.edge); this.w = w; const k = this.watch.update(dt, c, w); if (k) { [this.tip, this.slip] = TIPS[k]; this.goBack(this.slip); } this.exam.cancelInd(ctl.steer);
    if (w.edge && c.vx > 1 && w.rem > 0 && !this.traffic.hz.block(w, 12, 12) && Math.abs(wrap(c.psi - (w.psi ?? PSI[w.dir]))) < 0.3) {
      this.safe = T.point(w.edge, w.sense, w.s, T.laneLat(w.edge, w.lane));
      if (w.rem > 14 && this.m - (this.trail.at(-1)?.m ?? -99) > 8) { this.trail.push({ ...this.safe, m: this.m }); if (this.trail.length > 30) this.trail.shift(); }
    }
    this.m += c.speed * dt; if (this.again && this.m - this.again.m > 1000) this.again = null; // long gone
  }
}
