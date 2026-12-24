// Everything you see: circuit, scenery, car and cameras.
import * as THREE from '../vendor/three.module.js';
import { clamp } from './input.js';
import { lights, makeHatch } from './townview.js';
import { makeF1, makeRally } from './racecars.js';
import { Post, environment, leather as grain, skyMaterial, tree } from './looks.js';
import { Weather } from './weather.js';

const SUN = new THREE.Vector3(-0.5, 0.66, 0.36).normalize();
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function noise(x, z) { // cheap smooth hills
  return Math.sin(x * 0.011 + 1.3) * Math.cos(z * 0.013 - 0.4) + 0.5 * Math.sin(x * 0.027 - z * 0.021) + 0.25 * Math.cos(x * 0.05 + z * 0.043);
}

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

// A strip following the track. rows = [lateral offset, height above road, u].
function ribbon(track, rows, material, { vScale = 8, pick, color } = {}) {
  const pos = [], uv = [], idx = [], col = [], m = rows.length;
  for (let k = 0; k <= track.n; k++) {
    const q = track.p[k % track.n], lx = Math.cos(q.psi), lz = -Math.sin(q.psi);
    for (const [o, h, u] of rows) {
      pos.push(q.x + lx * o, q.y + h, q.z + lz * o); uv.push(u, k * track.ds / vScale);
      if (color) { const c = color(q); col.push(c.r, c.g, c.b); }
    }
    if (k < track.n && (!pick || pick(q))) for (let j = 0; j < m - 1; j++) { const a = k * m + j, b = a + m; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material); mesh.receiveShadow = true;
  return mesh;
}

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
function box(w, h, d, m, x = 0, y = 0, z = 0) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); return b; }

export const CAMS = ['Chase camera', 'Cockpit camera', 'Bonnet camera', 'Far chase camera', 'Bumper camera', 'Top-down camera', 'Side camera', 'Rear camera'];
const CYCLE = [1, 2, 4, 0, 3, 5, 6, 7];
export class World {
  cycle(step) { this.mode = CYCLE[(CYCLE.indexOf(this.mode) + step + 8) % 8]; }

  constructor(canvas, track) {
    this.track = track;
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
    const keep = new Set(this.scene.children);
    this.ground(); this.circuit(); this.scenery();
    this.circuitGroup = new THREE.Group(); for (const o of this.scene.children.filter((x) => !keep.has(x))) this.circuitGroup.add(o);
    this.scene.add(this.circuitGroup);
    this.buildCar(); this.setCar('school'); this.buildMirrors();
    addEventListener('resize', () => this.resize()); this.resize(); this.weather = new Weather(this); this.setPlace('circuit');
  }

  // 'school' in town; 'f1' or 'rally' on the circuit. Built the first time it is needed.
  setCar(id) {
    this.cars[id] ??= id === 'f1' ? makeF1(this.gaugeTex) : id === 'rally' ? makeRally() : makeHatch(0xe9e9e6, true);
    for (const k in this.cars) this.car.remove(this.cars[k]);
    this.hatch = this.cars[id]; this.hatch.userData.glass?.forEach((m, i) => { m.material.map = this.mirrors[i + 1].rt.texture; }); this.car.add(this.hatch); this.paint.color.set(id === 'rally' ? 0xc4161c : 0xe9e9e6);
  }

  // 'circuit' or 'town'
  setPlace(place, town, sky = { time: 'day', sky: 'clear' }) {
    this.place = place; if (town && !this.town) { this.town = town; this.scene.add(town.group); this.weather.town(town); this.weather.now = null; }
    this.weather.set(place === 'town' ? sky : { time: 'day', sky: 'clear' });
    const inTown = place === 'town'; this.circuitGroup.visible = !inTown; if (this.town) this.town.group.visible = inTown;
    this.mode = inTown ? 1 : 0; this.camPsi = null; this.glance = 0;
  }

  buildMirrors() { // real reflections: the scene behind, drawn small and flipped
    const make = (w, h, x, y, z, tw, th, yaw) => {
      const rt = new THREE.WebGLRenderTarget(tw, th, { samples: 4 }); rt.texture.wrapS = THREE.RepeatWrapping; rt.texture.repeat.x = -1; rt.texture.offset.x = 1;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: rt.texture })); m.position.set(x, y, z); m.rotation.set(0, Math.PI + yaw, 0, 'YXZ');
      const back = box(w + 0.03, h + 0.03, 0.03, mat(0x17191b)); back.position.z = -0.018; m.add(back); for (const q of [m, back]) { q.material.transparent = true; q.material.blending = THREE.NoBlending; q.renderOrder = 6; } this.cockpit.add(m); // drawn after the rain on the glass, which is behind them
      return { rt, m, cam: new THREE.PerspectiveCamera(20, w / h, 0.1, 4000) };
    };
    this.mirrors = [
      { ...make(0.27, 0.075, 0.02, 1.33, 0.36, 512, 144, -0.32), fov: 13, yaw: 0, pos: [0, 1.32, -1.2] },
      { ...make(0.2, 0.14, 0.99, 0.985, 0.5, 256, 180, 0.5), fov: 26, yaw: 0.2, pos: [0.98, 1.0, 0.2] },
      { ...make(0.2, 0.14, -0.99, 0.985, 0.5, 256, 180, -0.85), fov: 26, yaw: -0.2, pos: [-0.98, 1.0, 0.2] }];
    this.mirrorTick = 0;
    const rt = new THREE.WebGLRenderTarget(512, 256, { samples: 4 }); rt.texture.wrapS = THREE.RepeatWrapping; rt.texture.repeat.x = -1; rt.texture.offset.x = 1;
    this.backCam = { rt, cam: new THREE.PerspectiveCamera(62, 2, 0.05, 400), pos: [0, 0.98, -2.12], yaw: 0, fov: 62, pitch: -0.42 };
    const lines = canvasTex(512, 256, (g) => { g.lineWidth = 7; g.lineCap = 'round'; for (const [c, y0, y1] of [['#ff4a35', 236, 196], ['#f4c81d', 190, 150], ['#46d67c', 144, 108]]) { const x = (y) => 40 + (236 - y) * 0.72; g.strokeStyle = c; g.beginPath(); g.moveTo(x(y0), y0); g.lineTo(x(y1), y1); g.lineTo(x(y1) + 34, y1); g.moveTo(512 - x(y0), y0); g.lineTo(512 - x(y1), y1); g.lineTo(478 - x(y1), y1); g.stroke(); } }, { repeat: false });
    const pic = this.backView = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.125).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: rt.texture })), guide = new THREE.Mesh(pic.geometry, new THREE.MeshBasicMaterial({ map: lines, transparent: true })); guide.position.z = -0.001; pic.position.z = -0.0095; pic.visible = false; pic.add(guide); this.screen.add(pic);
  }

  drawMirrors() {
    const open = this.mode === 1 && !!this.hatch.userData.eye && this.driving; if (!this.cockpit.visible && !open) return;
    const R = this.renderer, t = this.mirrorTick++, list = open ? [this.mirrors[1 + t % 2]] : t % 2 ? [this.mirrors[0]] : [this.mirrors[t % 4 ? 1 : 2]]; if (this.backView.visible) list.push(this.backCam);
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

  height(x, z) {
    // Blend of every nearby bit of track, so hills never cut through the road.
    let sw = 0, sy = 0, near = Infinity;
    const p = this.track.p;
    for (let i = 0; i < p.length; i += 4) {
      const d = (p[i].x - x) ** 2 + (p[i].z - z) ** 2, w = 1 / (d + 9) ** 3;
      sw += w; sy += w * p[i].y; if (d < near) near = d;
    }
    near = Math.sqrt(near);
    const b = clamp((near - 26) / 130, 0, 1), e = b * b * (3 - 2 * b);
    const far = clamp((near - 260) / 600, 0, 1);
    return { y: sy / sw - 1.1 + e * (noise(x, z) * 11 + 4) + far * far * (190 + 120 * noise(x * 0.35, z * 0.35)), near };
  }

  ground() {
    const size = 3400, N = 260, g = new THREE.PlaneGeometry(size, size, N, N);
    g.rotateX(-Math.PI / 2); g.translate(60, 0, 270);
    const p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count * 3), c = new THREE.Color();
    const meadow = new THREE.Color(0x7d9148), dry = new THREE.Color(0xb5a565), rock = new THREE.Color(0x7c8579);
    // Squeeze the grid so the middle, where the circuit is, gets most of the detail.
    for (let i = 0; i < p.count; i++) {
      const f = (v, m) => { const u = (v - m) / (size / 2); return m + (size / 2) * u * (0.36 + 0.64 * u * u); };
      const x = f(p.getX(i), 60), z = f(p.getZ(i), 270), h = this.height(x, z);
      p.setXYZ(i, x, h.y, z); uv.setXY(i, x / 14, z / 14);
      c.copy(meadow).lerp(dry, clamp(0.5 + 0.5 * noise(x * 1.7 + 40, z * 1.7), 0, 1) * 0.75).lerp(rock, clamp((h.y - 60) / 90, 0, 1));
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    this.grassTex = canvasTex(256, 256, (k, w, h) => { k.fillStyle = '#d8d8d0'; k.fillRect(0, 0, w, h); speckle(k, w, h, 9000, 0.22); });
    const m = new THREE.Mesh(g, mat(0xffffff, { vertexColors: true, map: this.grassTex, roughness: 1 }));
    m.receiveShadow = true; this.scene.add(m);
  }

  circuit() {
    const t = this.track, hw = t.halfWidth, S = this.scene;
    const road = canvasTex(512, 1024, (g, w, h) => {
      g.fillStyle = '#4b4c50'; g.fillRect(0, 0, w, h); speckle(g, w, h, 40000, 0.06);
      for (const x of [0.36, 0.62]) { const r = g.createLinearGradient((x - 0.1) * w, 0, (x + 0.1) * w, 0); r.addColorStop(0, 'rgba(15,15,18,0)'); r.addColorStop(0.5, 'rgba(15,15,18,.32)'); r.addColorStop(1, 'rgba(15,15,18,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); }
      g.fillStyle = '#e9e7df'; g.fillRect(w * 0.018, 0, w * 0.016, h); g.fillRect(w * 0.966, 0, w * 0.016, h);
    });
    S.add(ribbon(t, [[hw, 0, 0], [0, 0.04, 0.5], [-hw, 0, 1]], mat(0xffffff, { map: road, roughness: 0.92 }), { vScale: 16 }));
    const verge = mat(0xffffff, { map: this.grassTex, vertexColors: true, roughness: 1 });
    const a = new THREE.Color(0x71894a), b = new THREE.Color(0x7e9650), stripes = (q) => ((q.s / 12 | 0) % 2 ? a : b);
    S.add(ribbon(t, [[24, -2.4, 0], [19, -0.05, 0.4], [hw, -0.03, 1.4]], verge, { vScale: 14, color: stripes }));
    S.add(ribbon(t, [[-hw, -0.03, 0], [-19, -0.05, 1], [-24, -2.4, 1.4]], verge, { vScale: 14, color: stripes }));

    const kerb = canvasTex(8, 64, (g) => { g.fillStyle = '#c8322b'; g.fillRect(0, 0, 8, 32); g.fillStyle = '#efece4'; g.fillRect(0, 32, 8, 32); });
    const km = mat(0xffffff, { map: kerb, roughness: 0.7 });
    S.add(ribbon(t, [[hw + 1.2, 0.0, 0], [hw + 0.9, 0.09, 0.2], [hw - 0.05, 0.02, 1]], km, { vScale: 3, pick: (q) => q.kerb }));
    S.add(ribbon(t, [[-hw + 0.05, 0.02, 0], [-hw - 0.9, 0.09, 0.8], [-hw - 1.2, 0.0, 1]], km, { vScale: 3, pick: (q) => q.kerb }));

    // Steel barrier and its posts.
    const rail = mat(0xc3c8cb, { roughness: 0.42, metalness: 0.55, side: THREE.DoubleSide });
    for (const sd of [1, -1]) {
      const o = sd * (t.barrier + 0.1);
      const r = ribbon(t, [[o, 0.42, 0], [o - sd * 0.07, 0.55, 0.3], [o, 0.68, 0.5], [o - sd * 0.07, 0.8, 0.8], [o, 0.93, 1]], rail);
      r.castShadow = true; S.add(r);
    }
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 1.0, 0.12), mat(0x8a8f91), Math.floor(t.n / 2) * 2);
    const M4 = new THREE.Matrix4();
    let k = 0;
    for (let i = 0; i + 1 < t.n && k < posts.count; i += 2) for (const sd of [1, -1]) {
      const q = t.p[i], o = sd * (t.barrier + 0.22);
      posts.setMatrixAt(k++, M4.makeTranslation(q.x + Math.cos(q.psi) * o, q.y + 0.4, q.z - Math.sin(q.psi) * o));
    }
    posts.count = k; S.add(posts);

    // Start line and gantry.
    const s0 = t.at(0), start = new THREE.Group(); start.position.set(s0.x, s0.y, s0.z); start.rotation.y = s0.psi; S.add(start);
    const chk = canvasTex(256, 32, (g, w, h) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#f2f0ea' : '#17181a'; g.fillRect(x * 16, y * 16, 16, 16); } });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2 - 0.6, 1.4).rotateX(-Math.PI / 2), mat(0xffffff, { map: chk, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    line.position.y = 0.05; line.receiveShadow = true; start.add(line);
    const steel = mat(0x24282c, { roughness: 0.5, metalness: 0.4 });
    for (const x of [-8.6, 8.6]) { const c = box(0.5, 7, 0.5, steel, x, 3.4); c.castShadow = true; start.add(c); }
    const sign = canvasTex(1024, 96, (g, w, h) => {
      g.fillStyle = '#f4c81d'; g.fillRect(0, 0, w, h); g.fillStyle = '#15181b'; g.font = 'bold 72px Bahnschrift, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('WHEELDRIVE', w / 2, h / 2 + 4);
      for (let x = 0; x < 8; x++) for (let y = 0; y < 4; y++) if ((x + y) % 2) { g.fillRect(x * 24, y * 24, 24, 24); g.fillRect(w - (x + 1) * 24, y * 24, 24, 24); }
    }, { repeat: false });
    const bm = new THREE.MeshStandardMaterial({ map: sign, roughness: 0.6 });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(17.7, 1.6, 0.6), [steel, steel, steel, steel, bm, bm]);
    beam.position.y = 6.4; beam.castShadow = true; start.add(beam);
  }

  scenery() {
    const t = this.track, S = this.scene, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), C = new THREE.Vector3(), tint = new THREE.Color();
    const spots = [];
    for (let i = 0; i < 9000 && spots.length < 1500; i++) {
      const x = -620 + rnd() * 1360, z = -330 + rnd() * 1230;
      if (noise(x * 2.3 + 9, z * 2.3) < rnd() * 1.6 - 0.7) continue; // grow in clumps
      const h = this.height(x, z);
      if (h.near > 27 && Math.hypot(x - 45, z + 26) > 62) spots.push([x, h.y, z, 0.75 + rnd() * 0.8]);
    }
    const pine = spots.filter((_, i) => i % 5 < 3), broad = spots.filter((_, i) => i % 5 >= 3);
    const plant = (list, parts) => {
      for (const { g, m, tinted } of parts) {
        const im = new THREE.InstancedMesh(g, m, list.length);
        list.forEach(([x, y, z, s], i) => {
          im.setMatrixAt(i, M4.compose(V.set(x, y - 0.3, z), Q.setFromAxisAngle(UP, (i * 2.4) % 6.28), C.set(s, s * (0.9 + (i % 7) * 0.04), s)));
          if (tinted) im.setColorAt(i, tint.setHSL(tinted[0] + (i % 9) * 0.006, tinted[1], tinted[2] + (i % 5) * 0.018));
        });
        im.castShadow = true; S.add(im);
      }
    };
    const leaf = mat(0xffffff, { roughness: 1, flatShading: true }), bark = mat(0x5b4633, { roughness: 1 });
    const P = tree('pine'), B = tree(); B.crown.scale(1.9, 1.75, 1.9); B.trunk.scale(1.9, 1.75, 1.9);
    plant(pine, [{ g: P.trunk, m: P.bark }, { g: P.crown, m: P.leaf, tinted: [0.27, 0.22, 0.62] }]);
    plant(broad, [{ g: B.trunk, m: B.bark }, { g: B.crown, m: B.leaf, tinted: [0.21, 0.36, 0.64] }]);

    const post = (s, side, o, make) => { const q = t.at(s), g = make(); g.position.set(q.x + Math.cos(q.psi) * o * side, q.y, q.z - Math.sin(q.psi) * o * side); g.rotation.y = q.psi + Math.PI; S.add(g); };
    const board = (w, h, y, tex) => () => {
      const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), [steelM, steelM, steelM, steelM, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }), steelM]);
      b.position.y = y; b.castShadow = true; g.add(b, box(0.1, y, 0.1, steelM, -w * 0.35, y / 2, -0.1), box(0.1, y, 0.1, steelM, w * 0.35, y / 2, -0.1)); return g;
    };
    const steelM = mat(0x3a3f43);
    const text = (txt) => canvasTex(128, 128, (g) => { g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#16181a'; g.font = 'bold 66px Bahnschrift, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 64, 68); }, { repeat: false });
    const chev = (left) => canvasTex(256, 96, (g) => { g.fillStyle = '#16181a'; g.fillRect(0, 0, 256, 96); g.strokeStyle = '#f4c81d'; g.lineWidth = 18; for (let i = 0; i < 4; i++) { const x = 34 + i * 58, d = left ? -1 : 1; g.beginPath(); g.moveTo(x - 14 * d, 14); g.lineTo(x + 14 * d, 48); g.lineTo(x - 14 * d, 82); g.stroke(); } }, { repeat: false });
    const T50 = text('50'), T100 = text('100'), CL = chev(true), CR = chev(false);
    // Corners: where the curve is tight for long enough.
    this.corners = [];
    for (let i = 0, run = null; i < t.n; i++) {
      const q = t.p[i];
      if (Math.abs(q.k) > 1 / 95) { if (!run) run = { from: q.s, k: q.k, apex: q.s }; if (Math.abs(q.k) > Math.abs(run.k)) { run.k = q.k; run.apex = q.s; } }
      else if (run) { this.corners.push(run); run = null; }
    }
    for (const c of this.corners) {
      const outer = c.k > 0 ? -1 : 1;
      post(c.from - 100, outer, t.barrier + 2, board(1.5, 1.5, 2.2, T100));
      post(c.from - 50, outer, t.barrier + 2, board(1.5, 1.5, 2.2, T50));
      for (let s = c.from + 14; s < c.apex + 12; s += 16) post(s, outer, t.barrier + 1.4, board(3.4, 1.3, 1.7, c.k > 0 ? CL : CR));
    }

    // Grandstand by the start line.
    const crowd = canvasTex(512, 64, (g, w, h) => { g.fillStyle = '#39414a'; g.fillRect(0, 0, w, h); const cs = ['#d8c3a5', '#c8322b', '#f4c81d', '#efece4', '#3a6ea5', '#5b8a5a', '#2a2d31']; for (let x = 0; x < w; x += 9) for (let y = 6; y < h; y += 16) if (rnd() < 0.85) { g.fillStyle = cs[rnd() * cs.length | 0]; g.fillRect(x, y + 5, 7, 11); g.fillStyle = '#c99b78'; g.fillRect(x + 1.5, y, 4, 5); } });
    const q = t.at(45), side = -1, g = new THREE.Group();
    const o = 25; g.position.set(q.x + Math.cos(q.psi) * o * -side, q.y - 1, q.z - Math.sin(q.psi) * o * -side); g.rotation.y = q.psi;
    const conc = mat(0x9b9a92), seat = new THREE.MeshStandardMaterial({ map: crowd, roughness: 1 });
    for (let r = 0; r < 6; r++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1 + r * 1.05, 64), [seat, seat, conc, conc, conc, conc]); b.position.set((r * 1.7 + 1) * -side, (1 + r * 1.05) / 2, 0); b.castShadow = true; g.add(b); }
    const roof = box(13, 0.3, 66, mat(0xc8322b), -6 * side, 10.6, 0); roof.rotation.z = 0.08 * side; roof.castShadow = true; g.add(roof);
    for (let z = -30; z <= 30; z += 15) g.add(box(0.3, 10.5, 0.3, steelM, -11.2 * side, 5.2, z));
    S.add(g);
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
    const slat = mat(0x0b0c0d, { roughness: 0.5 }), hoop = mat(0x9da2a6, { roughness: 0.3, metalness: 0.8 }); // air vents and the centre screen
    for (const x of [0.76, 0.05, -0.19, -0.76]) { cp.add(box(0.17, 0.065, 0.02, hoop, x, 0.735, 0.487), box(0.16, 0.055, 0.024, slat, x, 0.735, 0.486)); for (const y of [-0.014, 0.004, 0.022]) cp.add(box(0.15, 0.003, 0.03, trim2, x, 0.735 + y, 0.482)); }
    const nav = canvasTex(512, 256, (g) => { g.fillStyle = '#0d1216'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#17222a'; g.fillRect(16, 60, 300, 180); g.strokeStyle = '#3d5868'; g.lineWidth = 9; for (const y of [104, 164, 216]) { g.beginPath(); g.moveTo(16, y); g.lineTo(316, y - 14); g.stroke(); } for (const x of [76, 158, 246]) { g.beginPath(); g.moveTo(x, 60); g.lineTo(x + 12, 240); g.stroke(); } g.fillStyle = '#4aa3ff'; g.beginPath(); g.arc(164, 158, 11, 0, 7); g.fill(); g.fillStyle = '#e8ecee'; g.font = '30px Bahnschrift, sans-serif'; g.fillText('Villar del Toro', 18, 42); g.fillText('21 °C', 412, 42); g.font = '24px Bahnschrift, sans-serif'; g.fillStyle = '#9fb0ba'; g.fillText('Radio', 344, 100); g.fillStyle = '#e8ecee'; g.fillText('98.4 FM', 344, 134); g.fillStyle = '#2a3a44'; g.fillRect(344, 160, 140, 34); g.fillRect(344, 206, 140, 34); }, { repeat: false });
    const scr = new THREE.Group(); scr.position.set(-0.07, 0.852, 0.47); scr.rotation.x = 0.16; const face = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.125).rotateY(Math.PI), new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.12, emissive: 0xffffff, emissiveMap: nav, emissiveIntensity: 0.6 })); face.position.z = -0.0085; this.screen = scr; scr.add(box(0.27, 0.142, 0.016, slat), face); cp.add(scr);
    cp.add(sweep([[0.42, 0.945], [0.62, 0.95], [0.66, 0.9], [0.6, 0.935], [0.42, 0.935]], 0.34, 0.004, trim).translateX(dx));
    cp.add( box(1.7, 0.04, 2.2, trim, 0, 0.32, -0.3), box(0.26, 0.3, 1.0, trim2, 0, 0.45, 0.05));
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.16, 24, 1, true, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), mat(0x15171a, { side: THREE.DoubleSide })); hood.scale.y = 0.6; hood.position.set(dx, 0.855, 0.5); cp.add(hood);
    for (const s of [1, -1]) cp.add(beam([s * 0.87, 0.84, 0.86], [s * 0.66, 1.42, 0.08], 0.05, trim), box(0.1, 0.5, 2.2, trim2, s * 0.86, 0.62, -0.35));
    cp.add(box(1.4, 0.06, 0.4, trim, 0, 1.45, -0.05));
    this.gauge = document.createElement('canvas'); this.gauge.width = 256; this.gauge.height = 128;
    this.gaugeTex = new THREE.CanvasTexture(this.gauge); this.gaugeTex.colorSpace = THREE.SRGBColorSpace;
    const gp = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.145).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: this.gaugeTex, toneMapped: false })); gp.position.set(dx, 0.862, 0.455); gp.rotation.x = 0.25; cp.add(gp);
    const sw = this.swheel = new THREE.Group(), col = new THREE.Group(); col.position.set(dx, 0.845, 0.3); col.rotation.x = 0.38; col.add(sw); cp.add(col);
    const leather = mat(0x26282a, { roughness: 0.62, normalMap: bump }), spoke = mat(0x5d6164, { roughness: 0.42, metalness: 0.6 });
    sw.add(new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.017, 12, 40), leather));
    const mark = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.0185, 12, 6, 0.22), mat(0xf4c81d)); mark.rotation.z = Math.PI / 2 - 0.11; sw.add(mark);
    const hub = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14).scale(0.066, 0.056, 0.024), leather); sw.add(hub);
    for (const a of [0, Math.PI, -Math.PI / 2]) { const s = box(0.13, 0.026, 0.012, spoke, Math.cos(a) * 0.1, Math.sin(a) * 0.1); s.rotation.z = a; sw.add(s); }
    const lampOf = (x) => { const m = new THREE.MeshBasicMaterial({ color: 0x3be07a, toneMapped: false }), s = new THREE.Shape([[0, 0.016], [-0.018, 0], [0, -0.016]].map((p) => new THREE.Vector2(...p))), o = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateY(x > 0 ? 0 : Math.PI), new THREE.MeshBasicMaterial({ color: 0x3be07a, side: THREE.DoubleSide, toneMapped: false })); o.position.set(dx + x, 0.95, 0.44); cp.add(o); return o; };
    this.arrows = [lampOf(0.055), lampOf(-0.055)];
    cp.visible = false; body.add(cp);
  }

  drawGauge(car, { units, auto, hold, beams }) {
    const g = this.gauge.getContext('2d'), f = clamp(car.rpm / car.spec.redline, 0, 1), sel = hold ? 'P' : car.gear < 0 ? 'R' : 'D';
    g.fillStyle = '#0b0d0f'; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 18; i++) { g.fillStyle = i / 18 < f ? (i > 15 ? '#ff4530' : i > 12 ? '#f4c81d' : '#e9e7df') : '#24292d'; g.fillRect(39 + i * 10, 8, 7, 14); }
    for (const [k, lit] of [[0, this.arrows[0].visible], [1, this.arrows[1].visible]]) { const x = k ? 250 : 6, d = k ? -1 : 1; g.fillStyle = lit ? '#3be07a' : '#1c2422'; g.beginPath(); g.moveTo(x, 15); g.lineTo(x + d * 16, 2); g.lineTo(x + d * 16, 28); g.fill(); }
    g.fillStyle = '#f4f2ec'; g.textBaseline = 'alphabetic'; g.font = 'bold 60px Bahnschrift, sans-serif'; g.textAlign = 'left';
    g.fillText(auto && this.place === 'town' ? sel : car.gear < 0 ? 'R' : car.gear || 'N', 22, 80);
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
    const braking = opt.waiting || (opt.keySwap && car.gear < 0 ? ctl.throttle > 0.03 : ctl.brake > 0.03);

    const inTown = this.place === 'town', mode = opt.show == null ? this.mode : -1, U = this.hatch.userData, chase = mode !== 1 || !!U.eye, blink = opt.blink, ind = opt.ind || 0, hz = opt.hazard;
    this.body.visible = !chase; this.hatch.visible = chase;
    if (U.eye) { U.driver.visible = mode !== 1; U.swheel.rotation.z = ctl.wheelDeg * Math.PI / 180; }
    if (chase) { const u = U; lights(this.hatch, { brake: braking, reverse: car.gear < 0, left: (ind < 0 || hz) && blink, right: (ind > 0 || hz) && blink }); u.shell.rotation.set(car.pitch * 1.8, 0, car.roll * 1.8); u.wheels.forEach((w, i) => { w.rotation.x = car.wheelSpin; if (i < 2) w.rotation.y = car.steer; }); }
    this.arrows[0].visible = (ind < 0 || hz) && blink; this.arrows[1].visible = (ind > 0 || hz) && blink;
    this.backView.visible = car.gear < 0;
    this.glance += ((ctl.look || 0) - this.glance) * Math.min(1, dt * 10);
    if (inTown && this.town) this.town.update(dt);
    this.cockpit.visible = mode === 1 && !U.eye;
    const cam = this.camera, sn = Math.sin(car.psi), cs = Math.cos(car.psi);
    this.shake += ((car.grass * 0.5 + car.kerb * 0.35) * Math.min(1, car.speed / 20) + car.impact * 2 - this.shake) * Math.min(1, dt * 14);
    const jx = Math.sin(this.t * 61) * this.shake * 0.02, jy = Math.sin(this.t * 73 + 1) * this.shake * 0.025;
    cam.up.set(0, 1, 0);
    if (mode < 0) { // home screen: drift slowly along the car, from its nose to its tail
      const a = 0.85, R = 6.4 + (U.far || 0), x = Math.sin(a) * R, z = Math.cos(a) * R;
      cam.position.set(car.x + cs * x + sn * z, car.y + 1.45, car.z - sn * x + cs * z); cam.lookAt(car.x, car.y + 0.78, car.z); this.fov = 44;
    } else if (this.mode === 0 || this.mode === 3) {
      // Look partly where the car is going, so slides read clearly.
      const drift = car.speed > 4 ? clamp(Math.atan2(car.vy, Math.abs(car.vx)), -0.5, 0.5) * 0.6 : 0;
      const want = car.psi + drift;
      if (this.camPsi === null) { this.camPsi = want; this.camY = car.y; }
      this.camPsi += Math.atan2(Math.sin(want - this.camPsi), Math.cos(want - this.camPsi)) * Math.min(1, dt * 6.5);
      this.camY += (car.y - this.camY) * Math.min(1, dt * 10);
      const far = this.mode === 3, d = (far ? 10.5 : 5.6) + (U.far || 0) + Math.min(car.speed, 45) * 0.022 + clamp(car.ax, -14, 12) * 0.05, view = this.camPsi - this.glance * 1.3, a = Math.sin(view), b = Math.cos(view);
      cam.position.set(car.x - a * d + jx, this.camY + (far ? 4.6 : 2.15) + jy, car.z - b * d);
      cam.lookAt(car.x + a * 5, car.y + 0.95 + loc.grade * 5, car.z + b * 5);
      this.fov = 58 + Math.min(car.speed, 70) * 0.24;
    } else if (this.mode === 5) { // straight down, nose up: shows the kerb and the gaps when parking
      cam.position.set(car.x + sn * 1.5, car.y + 17 + car.speed * 0.5, car.z + cs * 1.5); cam.up.set(sn, 0, cs);
      cam.lookAt(car.x + sn * 1.5, car.y, car.z + cs * 1.5); this.fov = 50;
    } else if (this.mode === 6) { // beside the driver's door; looking right swaps sides
      const k = (ctl.look || 0) > 0 ? -1 : 1, l = 4.7 * k; cam.position.set(car.x + cs * l + sn * 0.6, car.y + 1.5, car.z - sn * l + cs * 0.6);
      cam.lookAt(car.x + sn * 0.6, car.y + 0.6, car.z + cs * 0.6); this.fov = 62;
    } else {
      const off = (this.mode === 1 && U.eye) || U.cams?.[this.mode] || { 1: [0.36, 1.14, -0.22], 2: [0, 1.02, 0.75], 4: [0, 0.55, 2.3], 7: [0, 0.95, -2.35] }[this.mode], back = this.mode === 7 ? Math.PI : 0;
      const pos = new THREE.Vector3(off[0] + clamp(car.ay, -16, 16) * 0.0016 + jx * 0.6, off[1] + jy * 0.6, off[2] - clamp(car.ax, -14, 12) * 0.0025);
      c.updateMatrixWorld(true);
      cam.position.copy(this.body.localToWorld(pos));
      const look = clamp(-car.steer * 0.25 + car.r * -0.05, -0.2, 0.2); // glance into the bend
      cam.quaternion.setFromRotationMatrix(c.matrixWorld).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.mode === 1 ? -0.045 : -0.03, Math.PI + back - (back ? 0 : look) - this.glance * 1.15, 0, 'YXZ')));
      this.fov = (this.mode === 1 ? 64 : 66) + car.speed * 0.1;
      if (this.mode === 1) this.drawGauge(car, opt);
    }
    if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov += (this.fov - cam.fov) * Math.min(1, dt * 5); cam.updateProjectionMatrix(); }
    this.sky.position.copy(cam.position);
    this.sun.target.position.set(car.x + sn * 14, car.y, car.z + cs * 14);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 120);
    this.weather.update(dt, car, { lights: opt.beams, wipers: opt.wipers }, mode, inTown); const own = this.hatch.userData.own; if (own) for (const m of own) m.emissiveIntensity = opt.beams ? 2.4 : opt.show != null || this.weather.time === 'day' ? 1 : 0.25;
  }

  render() { this.drawMirrors(); if (this.high) this.post.render(this.scene, this.camera); else this.renderer.render(this.scene, this.camera); }
}
