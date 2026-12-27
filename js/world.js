// The scene, the car seen from inside and out, and the cameras.
import * as THREE from '../vendor/three.module.js';
import { clamp } from './input.js';
import { SPECS } from './specs.js';
import { lights, makeHatch } from './townview.js';
import { Post, environment, leather as grain, skyMaterial } from './looks.js';
import { Weather } from './weather.js';
import { Debris, dent, repair } from './damage.js';

const SUN = new THREE.Vector3(-0.5, 0.66, 0.36).normalize();
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function canvasTex(w, h, draw, { repeat = true, color = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function speckle(g, w, h, n, a, dark = '0,0,0', light = '255,255,255') {
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? dark : light},${rnd() * a})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
}

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
function box(w, h, d, m, x = 0, y = 0, z = 0) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); return b; }

// Three views for driving, and one from above that is only offered while parking or crawling.
export const CAMS = { 1: 'Cockpit camera', 2: 'Bonnet camera', 0: 'Chase camera', 3: 'Far chase camera', 5: 'Parking camera' }, VIEWS = [1, 2, 0, 3], PARKING = 5;
export class World {
  cycle(step, slow) { const l = slow ? [...VIEWS, PARKING] : VIEWS, i = l.indexOf(this.mode); this.mode = l[i < 0 ? 0 : (i + step + l.length) % l.length]; }

  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = true;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xc3cdd6, 120, 1700);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 4000);
    this.mode = 0; this.high = true;
    this.camPsi = null; this.shake = 0; this.t = 0;
    this.light();
    this.buildCar(); this.setCar(); this.buildMirrors();
    addEventListener('resize', () => this.resize()); this.resize(); this.weather = new Weather(this); this.debris = new Debris(this.scene); this.mode = 1; this.glance = 0;
  }

  // The driving school car from outside.
  setCar(id = 'petrol') {
    const S = SPECS[id]; if (this.hatch) { repair(this.hatch.userData.shell); this.car.remove(this.hatch); }
    this.hatch = this.cars[id] ??= makeHatch(S.color, true, S.body); this.car.add(this.hatch); this.paint.color.set(S.color); this.charge ??= 0.82; const [tint, rough, metal] = { petrol: [0x8c9094, 0.35, 0.6], diesel: [0x6b3f24, 0.3, 0.05], hybrid: [0x15171a, 0.08, 0.1], electric: [0xcfe0e2, 0.45, 0.05] }[id] || [0x8c9094, 0.35, 0.6]; this.strip.color.set(tint); this.strip.roughness = rough; this.strip.metalness = metal;
  }

  // A blow from js/crash.js: dents, bits on the road, and sound left to the caller.
  crash(car, e) {
    const n = e.v > 2.2 && !e.soft ? Math.min(26, Math.round(e.v * 2.6)) : 0; if (n) this.debris.burst(e.x, e.z, e.nx, e.nz, e.v, n);
    for (const [who, k] of [[e.a, 1], [e.b, -1]]) {
      if (!who) continue; const nx = -e.nx * k, nz = -e.nz * k; if (who !== car) { this.town.damage(who, e, nx, nz); continue; }
      const dx = e.x - car.x, dz = e.z - car.z, s = Math.sin(car.psi), c = Math.cos(car.psi); dent(this.hatch.userData.shell, dx * c - dz * s, dx * s + dz * c, -(nx * c - nz * s), -(nx * s + nz * c), Math.min(0.26, (e.v - 1.2) * 0.03));
    }
  }
  scrape(car, o) { // sparks where the side meets the barrier, and paint and metal worn away bit by bit
    const s = Math.sin(car.psi), c = Math.cos(car.psi), dx = o.x - car.x, dz = o.z - car.z, v = car.speed; (this.sparks ??= new Debris(this.scene, true)).burst(o.x, o.z, o.nx, o.nz, Math.min(8, v * 0.4), Math.min(6, 2 + (v / 7 | 0)), [(s * car.vx) * 0.8, (c * car.vx) * 0.8]);
    if (v > 6) dent(this.hatch.userData.shell, dx * c - dz * s, dx * s + dz * c + (Math.random() - 0.5) * 1.6, o.nx * c - o.nz * s, o.nx * s + o.nz * c, 0.018);
  }
  mend() { this.sparks?.clear(); if (this.hatch) repair(this.hatch.userData.shell); this.town?.settle(); this.debris.clear(); }

  // Forget a place that is not needed any more: everything on the graphics card that no other place uses.
  drop(view, others) {
    const all = (v, out = new Set()) => { v.group.traverse((o) => { if (o.isInstancedMesh) out.add(o); if (o.geometry) out.add(o.geometry); for (const m of [o.material, o.customDepthMaterial].flat()) if (m) { out.add(m); for (const k in m) if (m[k]?.isTexture) out.add(m[k]); } }); if (v.mask) out.add(v.mask); if (v.curb) out.add(v.curb); if (v.wildMap) out.add(v.wildMap); return out; };
    const keep = new Set(others.flatMap((v) => [...all(v)])); this.scene.remove(view.group); for (const o of all(view)) if (!keep.has(o)) o.dispose();
  }

  // Draws a place once, very small and unseen, so that nothing has to be prepared when the car drives into it.
  warm(view) {
    const now = this.town, G = view.group; if (!now || now === view) return; if (!G.parent) this.scene.add(G); const cut = []; G.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; cut.push(o); } });
    now.group.visible = false; G.visible = true; const rt = this.warmRT ??= new THREE.WebGLRenderTarget(8, 8), r = this.renderer, was = r.getRenderTarget(); r.setRenderTarget(rt); r.render(this.scene, this.camera); if (!this.high) { r.setRenderTarget(null); r.compile(this.scene, this.camera); } r.setRenderTarget(was);
    for (const o of cut) o.frustumCulled = true; G.visible = false; now.group.visible = true;
  }
  // Hands the materials of a place to the graphics card, which compiles them side by side while the next map is built.
  prepare(view) {
    const now = this.town, G = view.group, r = this.renderer; if (!now || now === view) return null; if (!G.parent) this.scene.add(G);
    const was = r.getRenderTarget(); now.group.visible = false; G.visible = true; r.setRenderTarget(this.warmRT ??= new THREE.WebGLRenderTarget(8, 8)); const done = r.compileAsync(this.scene, this.camera); r.setRenderTarget(was); G.visible = false; now.group.visible = true;
    return Promise.race([done, new Promise((q) => setTimeout(q, 8000))]);
  }
  // The picture as it is now, kept on top and faded out, to soften the change from one map to the next.
  melt() {
    const v = this.renderer.domElement, c = this.ghost ??= Object.assign(document.createElement('canvas'), { className: 'ghost' }); if (!c.parentNode) { c.setAttribute('aria-hidden', 'true'); v.after(c); }
    this.render(); c.width = v.width; c.height = v.height; c.getContext('2d').drawImage(v, 0, 0); c.getAnimations().forEach((a) => a.cancel()); c.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => { c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' }).onfinish = () => { c.hidden = true; c.width = c.height = 1; }; }));
  }

  setPlace(town, sky = { time: 'day', sky: 'clear' }) { // which town or city to show
    if (town && this.town !== town) { if (this.town) this.town.group.visible = false; this.town = town; if (!town.group.parent) this.scene.add(town.group); this.weather.town(town); this.weather.now = null; }
    this.weather.set(sky);
    this.town.group.visible = true; this.mode = 1; this.camPsi = null; this.glance = 0;
  }

  buildMirrors() { // real reflections: the scene behind, drawn small and flipped
    const make = (w, h, x, y, z, tw, th, yaw) => {
      const rt = new THREE.WebGLRenderTarget(tw, th, { samples: 4 }); rt.texture.wrapS = THREE.RepeatWrapping; rt.texture.repeat.x = -1; rt.texture.offset.x = 1;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: rt.texture })); m.position.set(x, y, z); m.rotation.set(0, Math.PI + yaw, 0, 'YXZ');
      const back = box(w + 0.03, h + 0.03, 0.03, mat(0x17191b)); back.position.z = -0.018; m.add(back); for (const q of [m, back]) { q.material.transparent = true; q.material.blending = THREE.NoBlending; q.renderOrder = 6; } this.cockpit.add(m); // drawn after the rain on the glass, which is behind them
      return { rt, m, cam: new THREE.PerspectiveCamera(20, w / h, 0.1, 4000) };
    };
    this.mirrors = [
      { ...make(0.27, 0.075, 0.02, 1.33, 0.36, 896, 248, -0.32), fov: 13, yaw: 0, pos: [0, 1.32, -1.2] },
      { ...make(0.2, 0.14, 0.99, 0.985, 0.5, 256, 180, 0.5), fov: 26, yaw: 0.2, pos: [0.98, 1.0, 0.2] },
      { ...make(0.2, 0.14, -0.99, 0.985, 0.5, 256, 180, -0.85), fov: 26, yaw: -0.2, pos: [-0.98, 1.0, 0.2] }];
    this.mirrorTick = 0;
    const rt = new THREE.WebGLRenderTarget(512, 256, { samples: 4 }); rt.texture.wrapS = THREE.RepeatWrapping; rt.texture.repeat.x = -1; rt.texture.offset.x = 1;
    this.backCam = { rt, cam: new THREE.PerspectiveCamera(62, 2, 0.05, 400), pos: [0, 0.98, -2.12], yaw: 0, fov: 62, pitch: -0.42 };
    const lines = canvasTex(512, 256, (g) => { g.lineWidth = 7; g.lineCap = 'round'; for (const [c, y0, y1] of [['#ff4a35', 236, 196], ['#f4c81d', 190, 150], ['#46d67c', 144, 108]]) { const x = (y) => 40 + (236 - y) * 0.72; g.strokeStyle = c; g.beginPath(); g.moveTo(x(y0), y0); g.lineTo(x(y1), y1); g.lineTo(x(y1) + 34, y1); g.moveTo(512 - x(y0), y0); g.lineTo(512 - x(y1), y1); g.lineTo(478 - x(y1), y1); g.stroke(); } }, { repeat: false });
    const pic = this.backView = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.125).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: rt.texture })), guide = new THREE.Mesh(pic.geometry, new THREE.MeshBasicMaterial({ map: lines, transparent: true })); guide.position.z = -0.001; pic.position.z = -0.0095; pic.visible = false; pic.add(guide); this.screen.add(pic);
  }

  // The same mirror at the top right of the screen: always in the outside views, and in the cockpit when the window is too narrow to show the real one.
  wantInset(opt) {
    const s = opt.mirror || 'auto'; if (opt.show != null || s === 'off' || this.mode === 5) return false; if (s === 'on' || this.mode !== 1) return true;
    const seat = opt.seat || { d: 0, view: 64 }; return 0.47 / (0.62 - seat.d) / (Math.tan(seat.view * Math.PI / 360) * this.camera.aspect) > 0.98;
  }
  drawInset() {
    if (!this.inset) return; const R = this.renderer, w = innerWidth, h = innerHeight, I = this.insetScene ??= (() => { const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1), rim = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x0b0d0e, depthTest: false })), pic = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.mirrors[0].rt.texture, depthTest: false })); pic.renderOrder = 1; s.add(rim, pic); return { s, cam, rim, pic }; })();
    const W = Math.min(w * 0.29, 520), H = W * 0.075 / 0.27, x = this.insetMid ? w / 2 : w - 16 - W / 2, y = h - 16 - H / 2; Object.assign(I.cam, { right: w, top: h }); I.cam.updateProjectionMatrix(); I.rim.position.set(x, y, 0); I.rim.scale.set(W + 10, H + 10, 1); I.pic.position.set(x, y, 0); I.pic.scale.set(W, H, 1);
    const auto = R.autoClear, sh = R.shadowMap.autoUpdate; R.autoClear = R.shadowMap.autoUpdate = false; R.render(I.s, I.cam); R.autoClear = auto; R.shadowMap.autoUpdate = sh;
  }

  drawMirrors() {
    if (!this.cockpit.visible && !this.inset) return;
    const R = this.renderer, t = this.mirrorTick++; if (!this.cockpit.visible && t % 2) return; const list = t % 2 || !this.cockpit.visible ? [this.mirrors[0]] : [this.mirrors[t % 4 ? 1 : 2]]; if (this.backView.visible) list.push(this.backCam);
    R.shadowMap.autoUpdate = false; this.car.visible = false;
    for (const k of list) {
      k.cam.fov = k.fov; k.cam.updateProjectionMatrix(); k.cam.position.copy(this.car.localToWorld(new THREE.Vector3(...k.pos)));
      k.cam.rotation.set(k.pitch || 0, this.car.rotation.y + k.yaw, 0, 'YXZ'); // cameras look along -z, which is straight back
      R.setRenderTarget(k.rt); R.render(this.scene, k.cam);
    }
    R.setRenderTarget(null); this.car.visible = true; R.shadowMap.autoUpdate = true;
  }

  setQuality(high) { this.high = high; const n = high ? 4096 : 2048, sh = this.sun.shadow; if (sh.mapSize.x !== n) { sh.mapSize.set(n, n); sh.map?.dispose(); sh.map = null; } this.renderer.setPixelRatio(high ? Math.min(devicePixelRatio, 1.5) : 1); this.resize(); }

  resize() { const w = innerWidth || 1, h = innerHeight || 1; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.post ??= new Post(this.renderer); this.post.size(Math.round(w * this.renderer.getPixelRatio()), Math.round(h * this.renderer.getPixelRatio())); }

  light() {
    this.sunDir = SUN.clone(); this.hemi = new THREE.HemisphereLight(0xc4dcf5, 0x8a8068, 0.55); this.scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xffe9cb, 3.9);
    sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
    Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 260 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
    this.scene.add(sun, sun.target);
    const sky = this.sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), skyMaterial({ sun: SUN }));
    this.scene.environment = environment(this.renderer, { sun: SUN }); this.scene.environmentIntensity = 0.75;
    sky.frustumCulled = false; this.scene.add(sky);
  }

  buildCar() {
    const car = this.car = new THREE.Group(), body = this.body = new THREE.Group();
    car.rotation.order = 'YXZ'; car.add(body); this.scene.add(car);
    const paint = this.paint = new THREE.MeshPhysicalMaterial({ color: 0xe9e9e6, roughness: 0.32, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.12 });
        // Side view in metres: x is forwards, y is up; swept across the car's width.
    const sweep = (pts, width, bevel, m) => {
      const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]);
      for (const p of pts.slice(1)) p.length === 4 ? s.quadraticCurveTo(...p) : s.lineTo(...p);
      s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: width - 2 * bevel, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 12 });
      g.translate(0, 0, -(width / 2 - bevel)); g.rotateY(-Math.PI / 2);
      const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; return mesh;
    };
    const nose = [[-2.08, 0.2], [2.0, 0.2], [2.16, 0.24, 2.17, 0.44], [2.1, 0.62, 1.75, 0.68], [0.95, 0.82]], rear = [[-1.35, 0.9], [-2.0, 0.92, -2.1, 0.86], [-2.18, 0.6]];
    // From inside: the bonnet and sides, with the cabin hollowed out.
    this.shellOpen = sweep([...nose, [0.93, 0.3], [-1.3, 0.3], ...rear], 1.84, 0.07, paint); body.add(this.shellOpen);
    this.cars = {};

    // Cockpit (left-hand drive)
    const cp = this.cockpit = new THREE.Group(), dx = 0.36, bump = grain(), trim = mat(0x2b2e31, { roughness: 0.78, normalMap: bump, envMapIntensity: 0.7 }), trim2 = mat(0x3a3d40, { roughness: 0.72, normalMap: bump, envMapIntensity: 0.7 });
    const beam = (p, q, t, m) => { // a straight bar between two points
      const P = new THREE.Vector3(...p), D = new THREE.Vector3(...q).sub(P), b = box(t, t * 1.4, D.length(), m);
      b.position.copy(P).addScaledVector(D, 0.5); b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), D.normalize()); return b;
    };
    cp.add(sweep([[1.02, 0.6], [1.02, 0.84], [0.85, 0.895, 0.7, 0.9], [0.56, 0.905, 0.5, 0.875], [0.475, 0.85, 0.49, 0.8], [0.53, 0.77]], 1.72, 0.01, trim), sweep([[0.56, 0.3], [0.58, 0.78], [0.5, 0.775], [0.475, 0.7, 0.5, 0.6], [0.53, 0.42, 0.56, 0.3]], 1.7, 0.01, trim2), box(1.6, 0.007, 0.012, mat(0xc4c8cb, { roughness: 0.25, metalness: 0.9 }), 0, 0.784, 0.5));
    const strip = this.strip = mat(0x8c9094, { roughness: 0.35, metalness: 0.6 }); for (const [x, w] of [[0.455, 0.4], [-0.475, 0.36]]) cp.add(box(w, 0.05, 0.012, strip, x, 0.735, 0.484)); // the finish across the dashboard, different in each car
    const slat = mat(0x0b0c0d, { roughness: 0.5 }), hoop = mat(0x9da2a6, { roughness: 0.3, metalness: 0.8 }); // air vents and the centre screen
    for (const x of [0.76, 0.05, -0.19, -0.76]) { cp.add(box(0.17, 0.065, 0.02, hoop, x, 0.735, 0.487), box(0.16, 0.055, 0.024, slat, x, 0.735, 0.486)); for (const y of [-0.014, 0.004, 0.022]) cp.add(box(0.15, 0.003, 0.03, trim2, x, 0.735 + y, 0.482)); }
    const nav = canvasTex(512, 256, (g) => { g.fillStyle = '#0d1216'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#17222a'; g.fillRect(16, 60, 300, 180); g.strokeStyle = '#3d5868'; g.lineWidth = 9; for (const y of [104, 164, 216]) { g.beginPath(); g.moveTo(16, y); g.lineTo(316, y - 14); g.stroke(); } for (const x of [76, 158, 246]) { g.beginPath(); g.moveTo(x, 60); g.lineTo(x + 12, 240); g.stroke(); } g.fillStyle = '#4aa3ff'; g.beginPath(); g.arc(164, 158, 11, 0, 7); g.fill(); g.fillStyle = '#e8ecee'; g.font = '30px Bahnschrift, sans-serif'; g.fillText('Villar del Toro', 18, 42); g.fillText('21 °C', 412, 42); g.font = '24px Bahnschrift, sans-serif'; g.fillStyle = '#9fb0ba'; g.fillText('Radio', 344, 100); g.fillStyle = '#e8ecee'; g.fillText('98.4 FM', 344, 134); g.fillStyle = '#2a3a44'; g.fillRect(344, 160, 140, 34); g.fillRect(344, 206, 140, 34); }, { repeat: false });
    const scr = new THREE.Group(); scr.position.set(-0.07, 0.852, 0.47); scr.rotation.x = 0.16; const face = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.125).rotateY(Math.PI), new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.12, emissive: 0xffffff, emissiveMap: nav, emissiveIntensity: 0.6 })); this.nav = nav; // the satnav draws on this
    face.position.z = -0.0085; this.screen = scr; scr.add(box(0.27, 0.142, 0.016, slat), face); cp.add(scr);
    cp.add(sweep([[0.42, 0.945], [0.62, 0.95], [0.66, 0.9], [0.6, 0.935], [0.42, 0.935]], 0.34, 0.004, trim).translateX(dx));
    cp.add( box(1.7, 0.04, 2.2, trim, 0, 0.32, -0.3), box(0.26, 0.3, 1.0, trim2, 0, 0.45, 0.05));
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.16, 24, 1, true, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), mat(0x15171a, { side: THREE.DoubleSide })); hood.scale.y = 0.6; hood.position.set(dx, 0.855, 0.5); cp.add(hood);
    const pale = mat(0x8d8c87, { roughness: 0.95, normalMap: bump, envMapIntensity: 0.5 }), chrome = mat(0xc4c8cb, { roughness: 0.22, metalness: 0.9 }), dark = mat(0x101113, { roughness: 0.9 });
    for (const s of [1, -1]) { // pillars, and doors with an armrest, a handle, window switches and a speaker
      cp.add(beam([s * 0.87, 0.84, 0.86], [s * 0.66, 1.42, 0.08], 0.05, pale), box(0.1, 0.5, 2.2, trim2, s * 0.86, 0.62, -0.35));
      cp.add(box(0.03, 0.05, 1.5, trim, s * 0.812, 0.852, -0.3), box(0.07, 0.045, 0.62, trim, s * 0.79, 0.68, -0.12), box(0.02, 0.022, 0.13, chrome, s * 0.8, 0.775, 0.2), box(0.005, 0.03, 0.9, strip, s * 0.808, 0.8, -0.25));
      for (const z of [0.06, 0.12]) cp.add(box(0.026, 0.012, 0.036, dark, s * 0.785, 0.707, z)); const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.008, 24).rotateZ(Math.PI / 2), dark); sp.position.set(s * 0.808, 0.5, 0.25); cp.add(sp);
    }
    cp.add(box(1.4, 0.06, 0.4, pale, 0, 1.45, -0.05)); for (const s of [1, -1]) cp.add(box(0.4, 0.014, 0.13, pale, s * 0.36, 1.405, 0.09)); // headlining and sun visors
    // centre console: heater dials, buttons and the gear selector
    cp.add(box(0.25, 0.075, 0.02, dark, -0.07, 0.635, 0.468)); for (const x of [0.02, -0.07, -0.16]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.026, 24).rotateX(Math.PI / 2), hoop); d.position.set(x, 0.635, 0.452); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.004, 24).rotateX(Math.PI / 2), dark); c.position.set(x, 0.635, 0.438); cp.add(d, c, box(0.003, 0.014, 0.004, mat(0xf2f2ee), x, 0.642, 0.435)); }
    for (let i = 0; i < 6; i++) cp.add(box(0.03, 0.013, 0.012, i === 2 ? mat(0xb3231c, { roughness: 0.5 }) : trim, 0.018 - i * 0.035, 0.688, 0.462));
    cp.add(box(0.12, 0.012, 0.2, dark, -0.02, 0.606, 0.22)); const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.1, 12), chrome); lever.position.set(-0.02, 0.655, 0.22); lever.rotation.x = -0.15; const knob = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14).scale(0.026, 0.036, 0.03), dark); knob.position.set(-0.02, 0.715, 0.211); cp.add(lever, knob);
    this.gauge = document.createElement('canvas'); this.gauge.width = 256; this.gauge.height = 128;
    this.gaugeTex = new THREE.CanvasTexture(this.gauge); this.gaugeTex.colorSpace = THREE.SRGBColorSpace;
    const gp = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.145).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: this.gaugeTex, toneMapped: false })); gp.position.set(dx, 0.862, 0.455); gp.rotation.x = 0.25; cp.add(gp);
    const sw = this.swheel = new THREE.Group(), col = new THREE.Group(); col.position.set(dx, 0.845, 0.3); col.rotation.x = 0.38; col.add(sw); cp.add(col);
    const leather = mat(0x26282a, { roughness: 0.62, normalMap: bump }), spoke = mat(0x5d6164, { roughness: 0.42, metalness: 0.6 });
    // Steering wheel: grips at ten to two, a padded centre with the badge, buttons on the spokes, a mark for straight ahead.
    sw.add(new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.0155, 14, 56), leather)); for (const t of [0.38, Math.PI - 0.98]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.0185, 14, 14, 0.6), leather); h.rotation.z = t; sw.add(h); }
    const mark = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.0163, 14, 6, 0.1), mat(0xf4c81d)); mark.rotation.z = Math.PI / 2 - 0.05; sw.add(mark);
    const plateOf = (pts, d, bev, m, z) => { const sh = new THREE.Shape(); pts.forEach(([x, y], i) => { const p = pts[(i + pts.length - 1) % pts.length], n = pts[(i + 1) % pts.length], k = 0.3, A = [x + (p[0] - x) * k, y + (p[1] - y) * k], C = [x + (n[0] - x) * k, y + (n[1] - y) * k]; i ? sh.lineTo(...A) : sh.moveTo(...A); sh.quadraticCurveTo(x, y, ...C); }); const o = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 4, curveSegments: 6 }), m); o.position.z = z; sw.add(o); return o; };
    const pod = mat(0x141517, { roughness: 0.4 }), arm = (k) => [[k * 0.045, 0.026], [k * 0.155, 0.018], [k * 0.155, -0.022], [k * 0.045, -0.034]], fix = (l) => (l[0][0] < 0 ? l.reverse() : l);
    for (const k of [1, -1]) plateOf(fix(arm(k)), 0.006, 0.003, spoke, -0.004); plateOf([[-0.022, -0.03], [0.022, -0.03], [0.013, -0.152], [-0.013, -0.152]].reverse(), 0.006, 0.003, spoke, -0.004);
    plateOf([[-0.066, 0.036], [0.066, 0.036], [0.05, -0.05], [-0.05, -0.05]].reverse(), 0.02, 0.01, mat(0x222426, { roughness: 0.68 }), -0.034); // the airbag cover, towards the driver
    const badge = new THREE.Mesh(new THREE.CircleGeometry(0.0165, 32).rotateY(Math.PI), new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.6, map: canvasTex(128, 128, (g) => { for (const [q, c] of [[64, '#d9dde0'], [54, '#20242a'], [46, '#c9cdd1'], [40, '#20242a']]) { g.fillStyle = c; g.beginPath(); g.arc(64, 64, q, 0, 7); g.fill(); } g.strokeStyle = '#eef0f1'; g.lineWidth = 8; g.lineJoin = 'round'; g.beginPath(); [[40, 80], [54, 46], [66, 70], [76, 54], [88, 80]].forEach((q) => g.lineTo(...q)); g.stroke(); }, { repeat: false }) })); badge.position.set(0, -0.002, -0.0455); sw.add(badge);
    for (const k of [1, -1]) { plateOf(fix([[k * 0.078, 0.02], [k * 0.128, 0.017], [k * 0.128, -0.018], [k * 0.078, -0.024]]), 0.004, 0.002, pod, -0.013); for (const [x, y] of [[0.09, 0.008], [0.116, 0.008], [0.09, -0.012], [0.116, -0.01]]) sw.add(box(0.014, 0.008, 0.004, hoop, k * x, y, -0.016)); }
    for (const k of [1, -1]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.15, 12).rotateZ(Math.PI / 2 - k * 0.12), dark), tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.03, 12).rotateZ(Math.PI / 2 - k * 0.12), trim2); st.position.set(k * 0.125, 0.03, 0.05); tip.position.set(k * 0.2, 0.039, 0.05); col.add(st, tip); } const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.12, 20).rotateX(Math.PI / 2), dark); boss.position.set(0, -0.035, 0.07); col.add(boss); // indicator and wiper stalks
    const lampOf = (x) => { const m = new THREE.MeshBasicMaterial({ color: 0x3be07a, toneMapped: false }), s = new THREE.Shape([[0, 0.016], [-0.018, 0], [0, -0.016]].map((p) => new THREE.Vector2(...p))), o = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateY(x > 0 ? 0 : Math.PI), new THREE.MeshBasicMaterial({ color: 0x3be07a, side: THREE.DoubleSide, toneMapped: false })); o.position.set(dx + x, 0.95, 0.44); cp.add(o); return o; };
    this.arrows = [lampOf(0.055), lampOf(-0.055)];
    cp.visible = false; body.add(cp);
  }

  drawGauge(car, { units, auto, hold, beams }) {
    const g = this.gauge.getContext('2d'), f = clamp(car.rpm / car.spec.redline, 0, 1), sel = hold ? 'P' : car.gear < 0 ? 'R' : 'D';
    g.fillStyle = '#0b0d0f'; g.fillRect(0, 0, 256, 128);
    const M = car.spec.motor; if (M) { // power to the right of the mark, energy going back into the battery to the left
      const k = car.load || 0; g.fillStyle = '#24292d'; g.fillRect(39, 8, 178, 14); g.fillStyle = k < 0 ? '#3be07a' : '#8fc7ff'; if (k < 0) g.fillRect(84 + 45 * Math.max(-1, k * 2), 8, -45 * Math.max(-1, k * 2), 14); else g.fillRect(84, 8, 133 * Math.min(1, k), 14); g.fillStyle = '#f4f2ec'; g.fillRect(83, 5, 2, 20);
      g.font = '17px Bahnschrift, sans-serif'; g.textAlign = 'right'; g.fillStyle = car.spec.sound && !car.running || !car.spec.sound ? '#3be07a' : '#9aa3a8'; g.fillText(car.spec.sound ? (car.running ? 'petrol' : 'EV') : `${Math.round(this.charge * 100)} %`, 246, 112);
    } else for (let i = 0; i < 18; i++) { g.fillStyle = i / 18 < f ? (i > 15 ? '#ff4530' : i > 12 ? '#f4c81d' : '#e9e7df') : '#24292d'; g.fillRect(39 + i * 10, 8, 7, 14); }
    for (const [k, lit] of [[0, this.arrows[0].visible], [1, this.arrows[1].visible]]) { const x = k ? 250 : 6, d = k ? -1 : 1; g.fillStyle = lit ? '#3be07a' : '#1c2422'; g.beginPath(); g.moveTo(x, 15); g.lineTo(x + d * 16, 2); g.lineTo(x + d * 16, 28); g.fill(); }
    g.fillStyle = '#f4f2ec'; g.textBaseline = 'alphabetic'; g.font = 'bold 60px Bahnschrift, sans-serif'; g.textAlign = 'left';
    g.fillText(auto ? sel : car.gear < 0 ? 'R' : car.gear || 'N', 22, 80);
    g.textAlign = 'right'; g.fillText(Math.round(car.speed * (units === 'mph' ? 2.23694 : 3.6)), 200, 80);
    g.font = '18px Bahnschrift, sans-serif'; g.fillStyle = '#9aa3a8'; g.fillText(units === 'mph' ? 'mph' : 'km/h', 246, 80);
    if (beams) { g.strokeStyle = g.fillStyle = '#3be07a'; g.lineWidth = 3; g.beginPath(); g.arc(122, 106, 9, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill(); for (const y of [99, 106, 113]) { g.beginPath(); g.moveTo(116, y); g.lineTo(102, y + 4); g.stroke(); } }
    this.gaugeTex.needsUpdate = true;
  }

  // In menus, slide the picture right so the panel does not cover the car.
  frameForMenu(on) {
    const w = innerWidth, h = innerHeight, side = on && w > 900;
    if (side) this.camera.setViewOffset(w, h, -w * 0.2, 0, w, h); else this.camera.clearViewOffset();
  }

  snapCamera() { this.camPsi = null; }

  update(car, ctl, dt, opt) {
    this.t += dt; this.driving = opt.show == null;
    const c = this.car, loc = car.loc, rel = car.psi - loc.psi;
    c.position.set(car.x, car.y + (car.kerb ? 0.04 + 0.015 * Math.sin(car.s * 5) : 0) + (car.grass ? Math.sin(this.t * 47) * 0.012 * car.grass * Math.min(1, car.speed / 10) : 0), car.z);
    c.rotation.set(-Math.atan(loc.grade * Math.cos(rel)), car.psi, Math.atan(loc.grade * Math.sin(rel)));
    this.body.rotation.set(car.pitch, 0, car.roll);
    this.swheel.rotation.z = ctl.wheelDeg * Math.PI / 180;
    const braking = ctl.brake > 0.03; if (car.spec.motor && !car.spec.sound) this.charge = Math.max(0.05, this.charge - (car.load || 0) * car.spec.power * dt / 1.8e8); // a 50 kWh battery

    const mode = opt.show == null ? this.mode : -1, U = this.hatch.userData, chase = mode !== 1, blink = opt.blink, ind = opt.ind || 0, hz = opt.hazard;
    this.body.visible = !chase; this.hatch.visible = chase;
    if (chase) { const u = U; lights(this.hatch, { brake: braking, reverse: car.gear < 0, left: (ind < 0 || hz) && blink, right: (ind > 0 || hz) && blink }); u.shell.rotation.set(car.pitch * 1.8, 0, car.roll * 1.8); u.wheels.forEach((w, i) => { w.rotation.x = car.wheelSpin; if (i < 2) w.rotation.y = car.steer; }); }
    this.arrows[0].visible = (ind < 0 || hz) && blink; this.arrows[1].visible = (ind > 0 || hz) && blink;
    this.backView.visible = car.gear < 0; this.inset = this.wantInset(opt); this.insetMid = opt.mirrorAt !== 'right'; this.insetH = Math.min(innerWidth * 0.29, 520) * 0.075 / 0.27 + 28;
    this.glance += ((ctl.look || 0) - this.glance) * Math.min(1, dt * 10);
    if (this.town) this.town.update(dt);
    this.cockpit.visible = mode === 1;
    const cam = this.camera, sn = Math.sin(car.psi), cs = Math.cos(car.psi);
    this.shake += ((car.grass * 0.5 + car.kerb * 0.35) * Math.min(1, car.speed / 20) + car.impact * 2 - this.shake) * Math.min(1, dt * 14);
    const jx = Math.sin(this.t * 61) * this.shake * 0.02, jy = Math.sin(this.t * 73 + 1) * this.shake * 0.025;
    cam.up.set(0, 1, 0);
    // Cameras outside the car stay out of buildings: closer at once when there is a wall, back out gently.
    const reach = (dx, dz, want, pad) => { const r = opt.crash ? Math.max(0.3, opt.crash.sight(car.x, car.z, dx, dz, want, pad)) : want; return (this.arm = Math.min(r, this.arm == null ? r : this.arm + Math.max(0, r - this.arm) * Math.min(1, dt * 2.5))); };
    if (mode < 0) { // home screen: drift slowly along the car, from its nose to its tail
      const a = 0.85, R = 6.4, x = Math.sin(a) * R, z = Math.cos(a) * R;
      cam.position.set(car.x + cs * x + sn * z, car.y + 1.45, car.z - sn * x + cs * z); cam.lookAt(car.x, car.y + 0.78, car.z); this.fov = 44;
    } else if (this.mode === 0 || this.mode === 3) {
      // Look partly where the car is going, so slides read clearly.
      const drift = car.speed > 4 ? clamp(Math.atan2(car.vy, Math.abs(car.vx)), -0.5, 0.5) * 0.6 : 0;
      const want = car.psi + drift;
      if (this.camPsi === null) { this.camPsi = want; this.camY = car.y; }
      this.camPsi += Math.atan2(Math.sin(want - this.camPsi), Math.cos(want - this.camPsi)) * Math.min(1, dt * 6.5);
      this.camY += (car.y - this.camY) * Math.min(1, dt * 10);
      const far = this.mode === 3, d = (far ? 10.5 : 5.6) + Math.min(car.speed, 45) * 0.022 + clamp(car.ax, -14, 12) * 0.05, view = this.camPsi - this.glance * 1.3, a = Math.sin(view), b = Math.cos(view);
      const D = reach(-a, -b, d, 1.75), up = Math.max(0, 1 - D / Math.min(d, 4.6)) * 2.2; // no room behind: look down from higher up instead of from inside the car
      const X = car.x - a * D, Z = car.z - b * D; cam.position.set(X + jx, this.camY + Math.min((far ? 4.6 : 2.15) + up, opt.crash ? opt.crash.lid(X, Z) : 99) + jy, Z);
      cam.lookAt(car.x + a * 5, car.y + 0.95 + loc.grade * 5, car.z + b * 5);
      this.fov = 58 + Math.min(car.speed, 70) * 0.24;
    } else if (this.mode === 5) { // straight down, nose up: shows the kerb and the gaps when parking
      cam.position.set(car.x + sn * 1.5, car.y + 17 + car.speed * 0.5, car.z + cs * 1.5); cam.up.set(sn, 0, cs);
      cam.lookAt(car.x + sn * 1.5, car.y, car.z + cs * 1.5); this.fov = 50;
    } else {
      const seat = opt.seat || { h: 0, d: 0, view: 64 }, off = { 1: [0.36, 1.14 + seat.h, -0.22 + seat.d], 2: [0, U.hood[0] + 0.13, U.hood[1] - 0.02] }[this.mode];
      const pos = new THREE.Vector3(off[0] + clamp(car.ay, -16, 16) * 0.0016 + jx * 0.6, off[1] + jy * 0.6, off[2] - clamp(car.ax, -14, 12) * 0.0025);
      c.updateMatrixWorld(true);
      cam.position.copy(this.body.localToWorld(pos));
      const look = clamp(-car.steer * 0.25 + car.r * -0.05, -0.2, 0.2) * clamp((car.speed - 0.3) / 3, 0, 1); // glance into the bend, but never while standing
      cam.quaternion.setFromRotationMatrix(c.matrixWorld).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.mode === 1 ? -0.045 : -0.03, Math.PI - look - this.glance * 1.15, 0, 'YXZ')));
      this.fov = (this.mode === 1 ? seat.view : 66) + car.speed * 0.1; if (this.seatMoved) { this.seatMoved = false; cam.fov = this.fov; cam.updateProjectionMatrix(); } // seen at once while paused
      if (this.mode === 1) this.drawGauge(car, opt);
    }
    if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov += (this.fov - cam.fov) * Math.min(1, dt * 5); cam.updateProjectionMatrix(); }
    this.sky.position.copy(cam.position);
    this.sun.target.position.set(car.x + sn * 14, car.y, car.z + cs * 14);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 120);
    this.debris.update(dt); this.sparks?.update(dt); this.weather.update(dt, car, { lights: opt.beams, wipers: opt.wipers }, mode, true); const own = this.hatch.userData.own; if (own) for (const m of own) m.emissiveIntensity = opt.beams ? 2.4 : opt.show != null || this.weather.time === 'day' ? 1 : 0.25;
  }

  // The cockpit view as a small picture for the Seat page, whatever camera is in use.
  seatPicture(canvas, car, opt) {
    const R = this.renderer, seat = opt.seat, el = R.domElement, k = R.getPixelRatio(), w = Math.min(el.width, 1280), h = Math.round(w * el.height / el.width), was = [this.body.visible, this.hatch.visible, this.cockpit.visible, this.backView.visible], sky = this.sky.position.clone(), auto = R.shadowMap.autoUpdate;
    const cam = this.seatCam ??= new THREE.PerspectiveCamera(64, 1, 0.05, this.camera.far); cam.near = this.camera.near; cam.aspect = w / h; cam.fov = seat.view; cam.updateProjectionMatrix();
    this.body.visible = this.cockpit.visible = true; this.hatch.visible = false; this.car.updateMatrixWorld(true); this.drawGauge(car, opt); for (let i = 0; i < (this.seatSeen ? 1 : 4); i++) this.drawMirrors(); this.seatSeen = true;
    cam.position.copy(this.body.localToWorld(new THREE.Vector3(0.36, 1.14 + seat.h, -0.22 + seat.d))); cam.quaternion.setFromRotationMatrix(this.car.matrixWorld).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.045, Math.PI, 0, 'YXZ'))); this.sky.position.copy(cam.position);
    R.shadowMap.autoUpdate = false; R.setRenderTarget(null); R.setViewport(0, 0, w / k, h / k); R.setScissor(0, 0, w / k, h / k); R.setScissorTest(true); R.render(this.scene, cam);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } canvas.getContext('2d').drawImage(el, 0, el.height - h, w, h, 0, 0, w, h);
    R.setScissorTest(false); R.setViewport(0, 0, el.width / k, el.height / k); R.shadowMap.autoUpdate = auto; this.sky.position.copy(sky); [this.body.visible, this.hatch.visible, this.cockpit.visible, this.backView.visible] = was;
  }

  render() { this.drawMirrors(); if (this.high) this.post.render(this.scene, this.camera); else this.renderer.render(this.scene, this.camera); this.drawInset(); }
}
