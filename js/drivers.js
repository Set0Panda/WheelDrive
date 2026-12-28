// Several people on one PC. The driver at the wheel lives in the ordinary save (settings, lessons, results), so the
// rest of the game knows nothing about this; the others wait here, and changing driver swaps the two.
// Whatever belongs to the PC and the wheel is shared. Every other option, new ones included, is the driver's own.
const KEY = 'wheeldrive.drivers.v1', SHARED = ['deviceId', 'profiles', 'ffb', 'gearbox', 'paddles', 'gfx', 'gfxAuto', 'volume', 'own', 'around', 'voices'], HISTORY = ['last', 'spots', 'recent', 'dest', 'tour', 'yard'];
export const MOST = 8;
const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x), copy = (x) => JSON.parse(JSON.stringify(x)), fresh = () => Math.random().toString(36).slice(2, 10);
export const cleanName = (t) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, 20);
export const own = (s) => copy(Object.fromEntries(Object.entries(s).filter(([k]) => !SHARED.includes(k))));
export const shared = (s) => Object.fromEntries(Object.entries(s).filter(([k]) => SHARED.includes(k)));
// Options from somewhere else: only the ones of the right kind.
export const fit = (s, now) => Object.fromEntries(Object.entries(s).filter(([k, v]) => !['__proto__', 'deviceId'].includes(k) && (now[k] == null || (v !== null && typeof v === typeof now[k]))));
export const okLessons = (l) => (obj(l) ? Object.fromEntries(Object.entries(l).filter(([k, n]) => k !== '__proto__' && Number.isFinite(n))) : {});
export const okTests = (t) => (Array.isArray(t) ? t.filter((x) => obj(x) && Number.isFinite(x.d)) : []);
export const addLessons = (a, b) => { const l = { ...a }; for (const [k, n] of Object.entries(b)) l[k] = Math.max(l[k] || 0, n); return l; };
export const addTests = (a, b) => { const seen = new Set(); return [...a, ...b].filter((x) => !seen.has(x.d) && seen.add(x.d)).sort((p, q) => p.d - q.d).slice(-20); };
const tidy = (d) => {
  if (!obj(d) || !Array.isArray(d.list)) return null; const ids = new Set(), list = d.list.filter((p) => obj(p) && typeof p.id === 'string' && p.id && cleanName(p.name) && !ids.has(p.id) && ids.add(p.id)).slice(0, MOST).map((p) => ({ id: p.id, name: cleanName(p.name), s: obj(p.s) ? own(p.s) : {}, l: okLessons(p.l), t: okTests(p.t) }));
  return list.length ? { now: ids.has(d.now) && list.some((p) => p.id === d.now) ? d.now : list[0].id, list } : null;
};
export const readDrivers = tidy;

export class Drivers {
  // live: { get: () => ({ s, l, t }), set: ({ s, l, t }) } reads and replaces the ordinary save.
  constructor(live) { this.live = live; let d = null; try { d = tidy(JSON.parse(localStorage.getItem(KEY))); } catch { /* damaged: start again */ } const id = fresh(); this.d = d || { now: id, list: [{ id, name: 'Driver 1', s: {}, l: {}, t: [] }] }; }
  get me() { return this.d.list.find((p) => p.id === this.d.now); }
  get full() { return this.d.list.length >= MOST; }
  keep() { localStorage.setItem(KEY, JSON.stringify(this.d)); }
  store() { const { s, l, t } = this.live.get(); Object.assign(this.me, { s: own(s), l: copy(l), t: copy(t) }); return this.d; } // the current driver's save, put away with the others
  all() { return copy(this.store()); }
  taken(name, but) { return this.d.list.some((p) => p !== but && p.name.toLowerCase() === name.toLowerCase()); }
  spare() { let n = this.d.list.length; while (this.taken(`Driver ${n}`)) n++; return `Driver ${n}`; }
  rename(name) { name = cleanName(name); if (!name || this.taken(name, this.me)) return false; this.me.name = name; this.keep(); return true; }
  use(id) { const p = this.d.list.find((q) => q.id === id); if (!p) return false; this.store(); this.d.now = id; this.keep(); this.live.set({ s: copy(p.s), l: copy(p.l), t: copy(p.t) }); return true; }
  add(name) { // starts with the options in use now, and no progress
    if (this.full) return false; name = cleanName(name) || this.spare(); if (this.taken(name)) return false; const s = own(this.live.get().s); for (const k of HISTORY) delete s[k];
    const p = { id: fresh(), name, s, l: {}, t: [] }; this.d.list.push(p); return this.use(p.id);
  }
  remove(id) { if (id === this.d.now) return false; this.d.list = this.d.list.filter((p) => p.id !== id); this.keep(); return true; }
  // Drivers from a save file: the same person (or name) is brought together, the others are added.
  merge(d) {
    this.store(); let now = null; const L = this.d.list, came = new Set();
    for (const f of d.list) {
      let p = L.find((q) => q.id === f.id) || L.find((q) => q.name.toLowerCase() === f.name.toLowerCase());
      if (p) Object.assign(p, { name: this.taken(f.name, p) ? p.name : f.name, s: { ...p.s, ...f.s }, l: addLessons(p.l, f.l), t: addTests(p.t, f.t) }); else { p = copy(f); if (this.taken(p.name)) p.name = this.spare(); L.push(p); }
      came.add(p.id); if (f.id === d.now) now = p.id;
    }
    this.d.now = now; this.d.list = L.filter((p) => came.has(p.id) || !/^Driver \d+$/.test(p.name) || p.t.length || Object.keys(p.l).length); // drop an unused "Driver 1"
    if (this.d.list.length > MOST) this.d.list = [...this.d.list.filter((p) => came.has(p.id)), ...this.d.list.filter((p) => !came.has(p.id))].slice(0, MOST);
    this.keep(); const p = this.me; this.live.set({ s: copy(p.s), l: copy(p.l), t: copy(p.t) });
  }
}
