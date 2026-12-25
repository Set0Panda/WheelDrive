// Time of day and weather in the city: sky, light, fog, rain, street lamps,
// headlights and the wet windscreen.
import * as THREE from '../vendor/three.module.js';
import { SNOW, STREET, applySky, environment } from './looks.js';

export const TIMES = { day: 'Day', dusk: 'Sunset', night: 'Night' };
export const SKIES = { clear: 'Clear', cloudy: 'Cloudy', rain: 'Rain', snow: 'Snow', fog: 'Fog' };
export const GRIP = { rain: 0.7, snow: 0.45 }; // how much of the dry grip is left
const pick = (o) => { const k = Object.keys(o); return k[Math.floor(Math.random() * k.length)]; };
export const settle = (time, sky) => ({ time: TIMES[time] ? time : time === 'random' ? pick(TIMES) : 'day', sky: SKIES[sky] ? sky : sky === 'random' ? pick(SKIES) : 'clear' });
// Dipped headlights are compulsory from sunset, and whenever rain, snow or fog cuts visibility.
export const needs = (c) => ({ lights: c.time !== 'day' || ['rain', 'snow', 'fog'].includes(c.sky), wipers: c.sky === 'rain' || c.sky === 'snow' });

const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize(), C = (h) => new THREE.Color(h);
const LIGHT = {
  day: { dir: V(-0.5, 0.66, 0.36), sun: 0xffe9cb, power: 3.9, up: 0xc4dcf5, down: 0x8a8068, fill: 0.55, exposure: 0.92, lamps: 0 },
  dusk: { dir: V(-0.82, 0.2, 0.42), sun: 0xff9550, power: 2.7, up: 0xa9b0dc, down: 0x75655c, fill: 0.5, exposure: 1.02, lamps: 0.55 },
  night: { dir: V(0.45, 0.75, -0.4), sun: 0x9db8ff, power: 0.3, up: 0x4a5a80, down: 0x3a3634, fill: 1.1, exposure: 1.2, lamps: 1 },
};
const AIR = {
  clear: { sun: 1, fill: 1, near: 120, far: 1700, cover: 0, haze: 0, ao: [70, 140], fog: { day: 0xc3cdd6, dusk: 0xc79a86, night: 0x0d1424 } },
  cloudy: { sun: 0.2, fill: 2, near: 90, far: 1100, cover: 1, haze: 0.25, ao: [70, 140], fog: { day: 0xaab3ba, dusk: 0x746c79, night: 0x0c1018 } },
  rain: { sun: 0.08, fill: 1.8, near: 25, far: 380, cover: 1, haze: 0.7, ao: [35, 90], fog: { day: 0x8d979d, dusk: 0x5d5a66, night: 0x0c1016 } },
  snow: { sun: 0.12, fill: 1.9, near: 15, far: 260, cover: 1, haze: 0.85, ao: [25, 70], fog: { day: 0xb9c1c8, dusk: 0x7d7886, night: 0x141922 } },
  fog: { sun: 0.1, fill: 2, near: 3, far: 92, cover: 1, haze: 1, ao: [8, 34], fog: { day: 0xbfc5c8, dusk: 0x8f8588, night: 0x1b1e23 } },
};
const SKY = {
  day: { top: [0.12, 0.27, 0.58], low: [0.66, 0.76, 0.86], rim: [0.92, 0.86, 0.76], lit: [1.25, 1.2, 1.12], shade: [0.62, 0.67, 0.74], glow: [1, 0.82, 0.58], disc: 18, stars: 0 },
  dusk: { top: [0.1, 0.14, 0.34], low: [0.72, 0.46, 0.4], rim: [1.25, 0.62, 0.3], lit: [1.15, 0.62, 0.45], shade: [0.3, 0.27, 0.38], glow: [1.4, 0.6, 0.25], disc: 14, stars: 0.05 },
  night: { top: [0.004, 0.007, 0.02], low: [0.016, 0.022, 0.045], rim: [0.05, 0.04, 0.035], lit: [0.045, 0.05, 0.07], shade: [0.012, 0.014, 0.022], glow: [0.05, 0.06, 0.09], disc: 2.2, stars: 1 },
};
const dot = () => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#fff'); r.addColorStop(0.12, 'rgba(255,255,255,.55)'); r.addColorStop(0.4, 'rgba(255,255,255,.13)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); };
// Glows add light, so in fog they must fade to nothing rather than to the fog's grey.
const fades = (m, keep = 0) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', `#ifdef USE_FOG\n gl_FragColor.rgb *= max(1. - smoothstep(fogNear, fogFar, vFogDepth), ${keep.toFixed(2)} * exp(-vFogDepth * .012));\n#endif`); }; m.customProgramCacheKey = () => `fades${keep}`; return m; };
const LAMP = C(0xffc27a);

export class Weather {
  constructor(world) {
    this.w = world; this.env = {}; this.t = 0; this.wipe = 0; this.wiping = false; this.now = null; this.lamps = 0;
    const tex = this.tex = dot(), S = world.scene;
    // The nearest street lamps really light cars and walls.
    this.points = Array.from({ length: 5 }, () => { const l = new THREE.PointLight(LAMP, 0, 26, 1.5); l.visible = false; S.add(l); return l; });
    const beam = this.beam = new THREE.SpotLight(0xfff2dc, 0, 75, 0.62, 0.75, 1); beam.position.set(0, 1.9, 1.7); beam.target.position.set(0, 0.1, 26); beam.visible = false; world.car.add(beam, beam.target);
    this.rain(S); this.glass(world.cockpit); this.tex = tex;
  }

  // Lamps, pools of light and headlight glows, once the town exists.
  town(view) {
    this.view = view; if (view.wx) { Object.assign(this, view.wx); return; }
    const S = this.townGroup = new THREE.Group(), posts = this.posts = view.posts, M = new THREE.Matrix4(); view.group.add(S); this.view = view;
    const lightUp = (color) => fades(new THREE.MeshBasicMaterial({ map: this.tex, color, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor })); // multiplies what is already there, like light does
    this.pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(19, 19).rotateX(-Math.PI / 2), lightUp(0xffffff), Math.min(posts.length, 260)); const pool = ([x, z, , a], i, o) => o.setMatrixAt(i, M.makeTranslation(x - Math.cos(a) * -1.6, 0.16, z - Math.sin(a) * 1.6));
    if (posts.length <= 260) posts.forEach((p, i) => pool(p, i, this.pools)); else { this.pools.count = 0; this.pools.frustumCulled = false; view.near.push({ P: posts.map((p) => Object.assign([...p], { x: p[0], z: p[1] })), r: 130, list: [[this.pools, pool]] }); } // a big city lights only what is near
    this.beams = new THREE.InstancedMesh(new THREE.PlaneGeometry(5.5, 17).rotateX(-Math.PI / 2).translate(0, 0, 9.5), lightUp(0xffffff), 40); this.beams.frustumCulled = false;
    const halo = (n, size, keep) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const o = new THREE.Points(g, fades(new THREE.PointsMaterial({ map: this.tex, size, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), keep)); o.frustumCulled = false; return o; };
    this.halos = halo(posts.length, 3.4, 0.8); posts.forEach(([x, z], i) => { this.halos.geometry.attributes.position.setXYZ(i, x, 5.45, z); this.halos.geometry.attributes.color.setXYZ(i, 1, 0.72, 0.42); });
    this.carGlow = halo(160, 1.5, 0.8); S.add(this.pools, this.beams, this.halos, this.carGlow); view.wx = { townGroup: S, posts, pools: this.pools, beams: this.beams, halos: this.halos, carGlow: this.carGlow };
  }

  set({ time, sky }) {
    const key = `${time} ${sky}`, W = this.w, T = LIGHT[time], A = AIR[sky], K = SKY[time], dark = needs({ time, sky }).lights; if (this.now === key) return; this.now = key;
    this.time = time; this.sky = sky; this.lamps = Math.max(T.lamps, sky === 'fog' ? 0.35 : 0); this.dark = dark;
    W.sunDir.copy(T.dir); W.sun.color.set(T.sun); W.sun.intensity = T.power * A.sun; W.hemi.color.set(T.up); W.hemi.groundColor.set(T.down); W.hemi.intensity = T.fill * A.fill;
    W.renderer.toneMappingExposure = T.exposure; const f = C(A.fog[time]); W.scene.fog.color.copy(f); W.scene.fog.near = A.near; W.scene.fog.far = A.far; W.post.U.F.value.set(...A.ao);
    const look = { ...K, sun: T.dir, cover: A.cover, haze: A.haze, fog: f }; applySky(W.sky.material, look); W.scene.environment = this.env[key] ??= environment(W.renderer, look);
    for (const l of this.points) l.visible = this.lamps > 0.5; this.beam.visible = dark;
    SNOW.value = sky === 'snow' ? 1 : 0; this.drops.visible = this.splash.visible = sky === 'rain'; this.flakes.visible = sky === 'snow'; this.film.visible = sky === 'rain' || sky === 'snow'; for (const b of this.blades) b.visible = true; this.wipe = 0; this.wiping = false; this.dry = -1e3;
    const lit = time === 'night' ? 0.34 : time === 'dusk' ? 0.62 : 1; for (const m of [this.drops, this.splash, this.film, this.flakes]) m.material.uniforms.lit.value = lit;
    if (this.view) this.dress();
  }

  dress() { // everything in the town that changes with the light and the wet
    const V_ = this.view, m = V_.mats, k = this.lamps, wet = this.sky === 'rain', night = this.time === 'night'; STREET.value = V_.town?.id === 'motorway' ? 0.35 : 1;
    m.asphalt.roughness = wet ? 0.3 : this.sky === 'snow' ? 0.62 : 0.93; m.asphalt.color.setScalar(wet ? 0.55 : 1); m.asphalt.normalScale.setScalar(wet ? 0.22 : 0.7); m.asphalt.envMapIntensity = wet ? 1.15 : 0.7;
    m.paving.roughness = wet ? 0.42 : 0.88; m.paving.color.setScalar(wet ? 0.66 : 1); m.marks.roughness = wet ? 0.3 : 0.75;
    m.flat.emissiveIntensity = this.time === 'day' ? 0 : night ? 0.75 : 0.5; m.shop.emissiveIntensity = night ? 1.15 : this.time === 'dusk' ? 0.9 : 0.55; m.head.emissiveIntensity = k * 3.2;
    for (const s of m.signs) s.emissiveIntensity = night ? 0.07 : 0.18; m.carLamps.forEach((c) => { c.emissiveIntensity = this.dark ? 2.2 : 1; });
    this.pools.visible = this.halos.visible = k > 0; this.pools.material.color.copy(LAMP).multiplyScalar(night ? 3.4 : 0.6 * k); this.halos.material.color.setScalar(this.sky === 'fog' ? 0.9 : 0.6 * k + 0.1); this.halos.material.size = this.sky === 'fog' ? 6 : 3.4;
    this.beams.visible = this.time !== 'day'; this.beams.material.color.setRGB(1, 0.94, 0.82).multiplyScalar(night ? 0.9 : 0.25); this.carGlow.visible = this.dark; this.carGlow.material.color.setScalar(night ? 0.9 : 0.6);
  }

  rain(S) {
    const n = 5200, box = '26., 13., 26.', r = new Float32Array(n * 6), e = new Float32Array(n * 2), g = new THREE.BufferGeometry();
    for (let i = 0; i < n; i++) { const q = [Math.random(), Math.random(), Math.random()]; r.set(q, i * 6); r.set(q, i * 6 + 3); e[i * 2 + 1] = 1; }
    g.setAttribute('position', new THREE.BufferAttribute(r, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1));
    const U = () => ({ t: { value: 0 }, cam: { value: new THREE.Vector3() }, vel: { value: new THREE.Vector3() }, hide: { value: 0 }, lit: { value: 1 } });
    this.drops = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: U(), transparent: true, depthWrite: false,
      vertexShader: `attribute float e; uniform vec3 cam, vel; uniform float t, hide; varying float a;
        void main(){ vec3 b = vec3(${box}), w = vec3(.9, -9.5, .5); vec3 p = mod(position * b + w * t - cam, b) - b * .5 + cam; float d = distance(p, cam);
          a = (1. - e * .8) * smoothstep(13., 5., d) * step(hide, d); p -= (w - vel) * .028 * e; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: 'uniform float lit; varying float a; void main(){ gl_FragColor = vec4(vec3(.78,.84,.9) * lit, a * .42); }' }));
    const s = new THREE.BufferGeometry(), q = new Float32Array(1500 * 3).map(() => Math.random()); s.setAttribute('position', new THREE.BufferAttribute(q, 3));
    this.splash = new THREE.Points(s, new THREE.ShaderMaterial({ uniforms: U(), transparent: true, depthWrite: false,
      vertexShader: `uniform vec3 cam; uniform float t; varying float k; float h(float n){ return fract(sin(n) * 43758.5453); }
        void main(){ float c = t * 2.6 + position.y * 9., n = floor(c); k = fract(c); vec2 b = vec2(34.), r = vec2(h(n + position.x * 91.), h(n * 1.7 + position.z * 57.)); vec2 p = mod(r * b - cam.xz, b) - b * .5 + cam.xz;
          vec4 v = viewMatrix * vec4(p.x, .05, p.y, 1.); gl_PointSize = clamp((14. + 34. * k) / -v.z * 2.6, 1., 26.); gl_Position = projectionMatrix * v; }`,
      fragmentShader: 'uniform float lit; varying float k; void main(){ vec2 q = gl_PointCoord * 2. - 1.; q.y *= 2.6; float d = length(q); if (d > 1.) discard; gl_FragColor = vec4(vec3(.85,.9,.95) * lit, smoothstep(.45, .8, d) * (1. - k) * .45); }' }));
    const fl = new THREE.BufferGeometry(); fl.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9000 * 3).map(() => Math.random()), 3));
    this.flakes = new THREE.Points(fl, new THREE.ShaderMaterial({ uniforms: U(), transparent: true, depthWrite: false,
      vertexShader: `uniform vec3 cam; uniform float t, hide; varying float a;
        void main(){ vec3 b = vec3(${box}), w = vec3(.7, -1.5, .4); vec3 o = position * b + w * t + .35 * vec3(sin(t * 1.3 + position.y * 40.), 0., cos(t * 1.1 + position.x * 40.)); vec3 p = mod(o - cam, b) - b * .5 + cam; float d = distance(p, cam);
          a = smoothstep(13., 6., d) * step(hide, d); vec4 v = viewMatrix * vec4(p, 1.); gl_PointSize = clamp((14. + 16. * fract(position.x * 77.)) / -v.z * 1.6, 1.5, 16.); gl_Position = projectionMatrix * v; }`,
      fragmentShader: 'uniform float lit; varying float a; void main(){ float d = length(gl_PointCoord * 2. - 1.); gl_FragColor = vec4(vec3(.93,.96,1.) * lit, a * .85 * smoothstep(1., .35, d)); }' }));
    for (const o of [this.drops, this.splash, this.flakes]) { o.frustumCulled = false; o.visible = false; S.add(o); }
  }

  // The windscreen as a flat pane: x across, y up the glass, both in metres.
  glass(cockpit) {
    const g = this.pane = new THREE.Group(), y = new THREE.Vector3(0, 0.58, -0.78).normalize(), x = new THREE.Vector3(1, 0, 0), z = x.clone().cross(y);
    g.matrixAutoUpdate = false; g.matrix.makeBasis(x, y, z).setPosition(0, 0.84, 0.86); cockpit.add(g);
    const U = { lit: { value: 1 }, t: { value: 0 }, ph: { value: 0 }, per: { value: 1.25 }, dry: { value: -1e3 }, on: { value: 0 } };
    this.film = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 0.97).translate(0, 0.485, 0), new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float lit, t, ph, per, dry, on; varying vec2 p;
        vec3 h3(vec3 q){ q = fract(q * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
        float since(vec2 c, float len){ vec2 d = p - c; float r = length(d), a = atan(d.y, -d.x); if (r < .05 || r > len || a < 0. || a > 1.7) return 1e3;
          if (on < .5) return t - dry; float u = acos(1. - 2. * a / 1.7) / 6.2832; return min(min(fract(ph - u), fract(ph - 1. + u)) * per, 1e3); }
        float drops(float size, float s, float wait, float seed, out float shade){ vec2 g = p / size, c = floor(g); float born = floor((t - s) * 4.); vec3 r = h3(vec3(c, seed + mod(born, 37.) * step(s, 60.))); vec2 q = fract(g) - .28 - .44 * r.xy; q.y *= .82; float R = .13 + .16 * r.z, d = length(q) / R; float show = step(r.x * wait, s); shade = clamp(.5 + q.y / R * .8, 0., 1.); return show * smoothstep(1., .72, d); }
        void main(){ if (abs(p.x) > .87 - p.y * .216) discard; float s = min(min(since(vec2(.62, .015), .76), since(vec2(-.03, .015), .7)), 40.), a, b, A = drops(.009, s, 4.5, 1., a), B = drops(.021, s, 26., 7., b);
          float m = max(A * .34, B * .45), sh = B > A ? b : a, film = .16 * smoothstep(.2, 9., s); vec3 c = mix(vec3(.2, .23, .26), vec3(.88, .93, .97), sh) * lit; gl_FragColor = vec4(mix(vec3(.62, .67, .71) * lit, c, step(.02, m)), max(m, film)); }` })); this.film.visible = false; this.film.renderOrder = 5; g.add(this.film);
    const black = new THREE.MeshStandardMaterial({ color: 0x0c0d0e, roughness: 0.5 });
    this.blades = [[0.62, 0.76], [-0.03, 0.7]].map(([px, len]) => { const a = new THREE.Group(); a.position.set(px, 0.015, 0.012); const arm = new THREE.Mesh(new THREE.BoxGeometry(len * 0.62, 0.009, 0.006).translate(-len * 0.31, 0, 0.006), black), blade = new THREE.Mesh(new THREE.BoxGeometry(len - 0.06, 0.007, 0.012).translate(-(len + 0.06) / 2, 0, 0), black); a.add(arm, blade); g.add(a); return a; });
  }

  update(dt, car, on, mode, town) {
    this.t += dt; const rain = this.sky === 'rain' || this.sky === 'snow', cam = this.w.camera.position;
    // Wipers always finish the stroke they are on.
    if (on.wipers && !this.wiping) { this.wiping = true; this.wipe = 0; }
    if (this.wiping) { this.wipe += dt / 1.25; if (this.wipe >= 1) { this.wipe %= 1; if (!on.wipers) { this.wiping = false; this.wipe = 0; this.dry = this.t - 0.6; } } }
    const a = 1.7 * 0.5 * (1 - Math.cos(this.wipe * 2 * Math.PI)); for (const b of this.blades) b.rotation.z = -a;
    if (rain) {
      const f = this.film.material.uniforms; f.t.value = this.t; f.ph.value = this.wipe; f.on.value = +this.wiping; f.dry.value = this.dry;
      for (const o of [this.drops, this.splash, this.flakes]) { const u = o.material.uniforms; u.t.value = this.t % 600; u.cam.value.copy(cam); u.hide.value = mode === 1 ? 2.3 : 0.4; u.vel.value.set(Math.sin(car.psi) * car.vx, 0, Math.cos(car.psi) * car.vx); }
    }
    this.beam.intensity = on.lights && town ? (this.time === 'night' ? 48 : 12) : 0;
    if (!town || !this.view || !this.dark) return;
    if (this.lamps > 0.5) { // hand the real lights to the closest lamps, fading so that nothing pops
      const x = car.x + Math.sin(car.psi) * 14, z = car.z + Math.cos(car.psi) * 14, close = this.posts.filter((p) => Math.abs(p[0] - x) < 60 && Math.abs(p[1] - z) < 60), near = (close.length > this.points.length ? close : this.posts).map((p) => [Math.hypot(p[0] - x, p[1] - z), p]).sort((p, q) => p[0] - q[0]), edge = near[this.points.length]?.[0] ?? 60;
      this.points.forEach((l, i) => { const [d, p] = near[i]; l.position.set(p[0], 5.3, p[1]); l.intensity = 17 * (this.time === 'night' ? 1 : 0.5) * Math.min(1, Math.max(0, (edge - d) / 9)); });
    }
    const cars = this.view.traffic.cars, G = this.carGlow.geometry.attributes, M = new THREE.Matrix4(); let n = 0;
    cars.forEach((c, i) => {
      const s = Math.sin(c.psi), k = Math.cos(c.psi), dx = cam.x - c.x, dz = cam.z - c.z, d = Math.hypot(dx, dz) || 1, front = (dx * s + dz * k) / d; // which end faces us
      this.beams.setMatrixAt(i, M.makeRotationY(c.psi).setPosition(c.x + s * (c.hl ? c.hl : 2), 0.03, c.z + k * (c.hl ? c.hl : 2)));
      for (const x of [0.62, -0.62]) { const e = (front > 0 ? 2.12 : -2.15) * (c.hl || 2.13) / 2.13, q = Math.abs(front) ** 1.5; G.position.setXYZ(n, c.x + k * x + s * e, front > 0 ? 0.68 : 0.82, c.z - s * x + k * e); front > 0 ? G.color.setXYZ(n, q, q * 0.95, q * 0.84) : G.color.setXYZ(n, q * 0.4, q * 0.02, 0); n++; }
    });
    this.beams.count = Math.min(40, cars.length); this.beams.instanceMatrix.needsUpdate = true; this.carGlow.geometry.setDrawRange(0, n); G.position.needsUpdate = G.color.needsUpdate = true;
  }
}
