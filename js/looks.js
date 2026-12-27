// The realistic look, all generated in code: sky, reflections, soft corner
// shading, surface textures, car bodies and trees.
import * as THREE from '../vendor/three.module.js';

let seed = 4242; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const lerp = (a, b, t) => a + (b - a) * t, step = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- sky
const NOISE = `float gh(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(gh(i), gh(i+vec2(1,0)), f.x), mix(gh(i+vec2(0,1)), gh(i+vec2(1,1)), f.x), f.y); }
  float gf(vec2 p){ return gn(p)*.5 + gn(p*2.03+7.1)*.27 + gn(p*4.1+3.7)*.15 + gn(p*8.3+1.9)*.08; }`;
const SKY0 = { top: [0.12, 0.27, 0.58], low: [0.66, 0.76, 0.86], rim: [0.92, 0.86, 0.76], lit: [1.25, 1.2, 1.12], shade: [0.62, 0.67, 0.74], glow: [1, 0.82, 0.58], disc: 18, stars: 0, cover: 0, haze: 0, fog: new THREE.Color(0) };
export function applySky(m, look) { for (const k in look) { const u = m.uniforms[k], v = look[k]; if (Array.isArray(v)) u.value.set(...v); else if (v.isColor) u.value.set(v.r, v.g, v.b); else if (v.isVector3) u.value.copy(v); else u.value = v; } }
export function skyMaterial(look) { // js/weather.js holds the colours for other times and weathers
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: Object.fromEntries(['sun', 'top', 'low', 'rim', 'lit', 'shade', 'glow', 'fog'].map((k) => [k, { value: new THREE.Vector3() }]).concat(['disc', 'stars', 'cover', 'haze'].map((k) => [k, { value: 0 }]))),
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 sun, top, low, rim, lit, shade, glow, fog; uniform float disc, stars, cover, haze; varying vec3 d; ${NOISE}
      void main(){ vec3 n = normalize(d); float h = clamp(n.y, 0., 1.), s = max(dot(n, sun), 0.);
        vec3 c = mix(low, top, pow(h, .5)); c = mix(c, rim, .45 * pow(1. - h, 9.));
        if (stars > 0. && n.y > 0.) { vec3 g = n * 190., f = floor(g), q = fract(g) - .5; float r = fract(sin(dot(f, vec3(12.99, 78.23, 37.72))) * 43758.5); c += stars * step(.9965, r) * smoothstep(.32, .05, length(q)) * smoothstep(.02, .3, n.y) * vec3(.75, .8, 1.); }
        vec2 q = n.xz / (n.y + .16) * 1.5; float k = smoothstep(.47 - cover * .5, .78 - cover * .4, gf(q + gf(q * 1.7) * .5)) * smoothstep(.02, .2, n.y);
        float li = smoothstep(.8, .35, gf(q + sun.xz * .22)) * (1. - cover * .75); c = mix(c, mix(shade, lit, li), k * mix(.8, .96, cover));
        c += glow * (pow(s, 10.) * .16 + pow(s, 220.) * .7 + smoothstep(.9994, .9998, s) * disc) * (1. - cover);
        c = mix(c, fog, haze * mix(1., pow(1. - h, 2.), step(haze, .99) * .75)); if (n.y < 0.) c = mix(c, mix(vec3(.33,.32,.29) * (low.g / .76), fog, haze), min(1., -n.y * 5.));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  applySky(m, { ...SKY0, ...look }); return m;
}
export function environment(renderer, look) { // what shiny things reflect
  const s = new THREE.Scene(), m = skyMaterial(look); m.toneMapped = false; s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), m));
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0.02).texture; g.dispose(); return t;
}
export class Post {
  constructor(renderer) {
    this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) });
    this.ao = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    const vs = 'varying vec2 uv_; void main(){ uv_ = uv; gl_Position = vec4(position.xy, 0., 1.); }', U = { tD: { value: this.rt.depthTexture }, tC: { value: this.rt.texture }, tA: { value: this.ao.texture }, P: { value: new THREE.Matrix4() }, I: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, F: { value: new THREE.Vector2(70, 140) } };
    this.U = U;
    const mk = (fs) => { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: fs, depthTest: false, depthWrite: false }))); return s; };
    this.aoS = mk(`varying vec2 uv_; uniform sampler2D tD; uniform mat4 P, I; uniform vec2 px, F;
      vec3 at(vec2 u){ vec4 c = I * vec4(vec3(u, textureLod(tD, u, 0.).r) * 2. - 1., 1.); return c.xyz / c.w; }
      void main(){ vec3 p = at(uv_); float z = -p.z; if (z > F.y) { gl_FragColor = vec4(1.); return; }
        vec3 l = p - at(uv_ - vec2(px.x, 0.)), r = at(uv_ + vec2(px.x, 0.)) - p, b = p - at(uv_ - vec2(0., px.y)), t = at(uv_ + vec2(0., px.y)) - p;
        vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
        float R = .9, o = 0., a0 = 6.283 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
        for (int i = 0; i < 14; i++) { float f = (float(i) + .5) / 14., a = a0 + float(i) * 2.4; vec2 off = vec2(cos(a) * P[0][0], sin(a) * P[1][1]) * .5 * R * f / z; off = clamp(off, -.12, .12);
          vec3 v = at(uv_ + off) - p; float d2 = dot(v, v); o += max(0., dot(v, n) - .008 - .0015 * z) / (d2 + .03) * smoothstep(R * R * 1.6, 0., d2); }
        gl_FragColor = vec4(mix(clamp(1. - o / 14. * 1.5, .25, 1.), 1., smoothstep(F.x, F.y, z))); }`);
    this.outS = mk(`varying vec2 uv_; uniform sampler2D tC, tA, tD; uniform vec2 px; uniform mat4 I;
      float dz(vec2 u){ vec4 c = I * vec4(0., 0., textureLod(tD, u, 0.).r * 2. - 1., 1.); return -c.z / c.w; }
      void main(){ float z = dz(uv_), s = 0., w = 0.; for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) { vec2 u = uv_ + (vec2(x, y) + .5) * px; float k = 1. / (.02 + abs(dz(u) - z) / z * 20.); s += textureLod(tA, u, 0.).r * k; w += k; }
        vec2 q = uv_ - .5; gl_FragColor = vec4(texture2D(tC, uv_).rgb * (s / w) * (1. - dot(q, q) * .28), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`);
  }
  size(w, h) { this.rt.setSize(w, h); const a = Math.max(1, w >> 1), b = Math.max(1, h >> 1); this.ao.setSize(a, b); this.U.px.value.set(1 / a, 1 / b); }
  render(scene, camera) {
    const R = this.r, auto = R.shadowMap.autoUpdate;
    R.setRenderTarget(this.rt); R.render(scene, camera);
    this.U.P.value.copy(camera.projectionMatrix); this.U.I.value.copy(camera.projectionMatrixInverse); R.shadowMap.autoUpdate = false;
    R.setRenderTarget(this.ao); R.render(this.aoS, this.cam); R.setRenderTarget(null); R.render(this.outS, this.cam); R.shadowMap.autoUpdate = auto;
  }
}

// ---- textures
export function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: true }), w, h); return c; }
export function texture(c, { srgb = true, repeat = true } = {}) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
const kept = new Map(), once = (k, make) => { if (!kept.has(k)) kept.set(k, make()); return kept.get(k); }; // the same picture for every town
export function normalFrom(c, k) { // a grey height picture becomes a bump direction picture
  const w = c.width, h = c.height, s = c.getContext('2d').getImageData(0, 0, w, h).data, H = (x, y) => s[(((y + h) % h) * w + (x + w) % w) * 4] / 255;
  return texture(canvas(w, h, (g) => { const o = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (H(x - 1, y) - H(x + 1, y)) * k, dy = (H(x, y + 1) - H(x, y - 1)) * k, l = 1 / Math.hypot(dx, dy, 1), i = (y * w + x) * 4; o.data[i] = (dx * l * 0.5 + 0.5) * 255; o.data[i + 1] = (dy * l * 0.5 + 0.5) * 255; o.data[i + 2] = (l * 0.5 + 0.5) * 255; o.data[i + 3] = 255; } g.putImageData(o, 0, 0); }), { srgb: false });
}
export function speckle(g, w, h, n, a, max = 2, dark = '0,0,0', light = '255,255,255') { for (let i = 0; i < n; i++) { const s = 0.6 + rnd() * max; g.fillStyle = `rgba(${rnd() < 0.5 ? dark : light},${rnd() * a})`; g.fillRect(rnd() * w, rnd() * h, s, s); } }

// Uneven wear and dirt laid over a repeating texture, so the repeat does not show.
export const SNOW = { value: 0 }; // how much snow lies on the ground, 0 to 1; shared by everything below
export function grime(m, { scale = 0.2, lo = 0.75, hi = 1.1, foot = 0, road = 0 }) {
  m.onBeforeCompile = (s) => {
    s.uniforms.snow = SNOW;
    s.vertexShader = 'varying vec3 vGw;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 gw = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        gw = instanceMatrix * gw;
      #endif
      vGw = (modelMatrix * gw).xyz;`);
    s.fragmentShader = `varying vec3 vGw; uniform float snow; ${NOISE}\n` + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 q = ${foot ? 'vec2(vGw.x + vGw.z, vGw.y * .45)' : 'vGw.xz'} * ${scale.toFixed(3)}; float k = gf(q) * .65 + gf(q * 5.3 + 9.) * .35; diffuseColor.rgb *= mix(${lo.toFixed(2)}, ${hi.toFixed(2)}, smoothstep(.25, .75, k));
      ${foot ? 'diffuseColor.rgb *= mix(.68, 1., smoothstep(0., 1.1, vGw.y + gn(vGw.xz * 3.) * .5));' : `if (snow > 0.) { float w = gf(vGw.xz * .33) * .6 + gf(vGw.xz * 1.7) * .4; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .84, .9), snow * ${road ? '(.2 + .62 * smoothstep(.4, .62, w))' : '(.8 + .16 * smoothstep(.2, .5, w))'}); }`} }`);
  };
  m.customProgramCacheKey = () => `grime${scale}${lo}${hi}${foot}${road}`; return m;
}
export function asphalt() {
  const [map, normalMap] = once('asphalt', () => {
    const h = canvas(512, 512, (g) => { g.fillStyle = '#777'; g.fillRect(0, 0, 512, 512); speckle(g, 512, 512, 42000, 0.6, 2.6); });
    const c = canvas(512, 512, (g) => { g.fillStyle = '#6a6966'; g.fillRect(0, 0, 512, 512); speckle(g, 512, 512, 30000, 0.2, 2.4, '20,20,24', '225,215,200'); });
    return [texture(c), normalFrom(h, 1.6)];
  });
  return grime(new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.93, envMapIntensity: 0.7 }), { scale: 0.16, lo: 0.7, hi: 1.12, road: 1 });
}
// The pavements of a city lie KERB metres higher than the asphalt. Both are flat sheets, so the step between them is worked
// out for each dot: the line of sight comes down from pavement height to the asphalt, and where it meets land there is a kerb.
export const KERB = 0.12;
const STEP = (R, sheet) => `uniform mediump sampler2DArray roadMask, kerbMask; varying vec3 vSheet;
  float roadAt(vec2 p) { return texture(roadMask, vec3(((p - vSheet.xy) * ${R.k.toFixed(4)} + ${R.RIM.toFixed(1)}) / ${R.N.toFixed(1)}, floor(vSheet.z + .5))).r; }
  float kerbAt(vec2 p) { return texture(kerbMask, vec3((p - vSheet.xy) / ${R.S.toFixed(3)}, floor(vSheet.z + .5))).r; }
  vec2 kerbShift(vec2 p, float h) { vec2 o = (cameraPosition.xz - p) * ${KERB} * h / max(cameraPosition.y, .4); return o * min(1., 5. / max(length(o), .001)); }
`;
const onSheet = (s, mask, curb) => { s.uniforms.roadMask = { value: mask }; s.uniforms.kerbMask = { value: curb }; s.vertexShader = 'attribute vec3 sheet; varying vec3 vSheet;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSheet = sheet;'); };
const blend = (m) => Object.assign(m, { blending: THREE.CustomBlending, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlpha }); // still sorted with the solid things, so it stays under the cars
// Paint and covers on the asphalt, hidden where a kerb stands in front of them.
export function painted(m, mask, curb, R) {
  const before = m.onBeforeCompile; m.onBeforeCompile = (s) => { before(s); onSheet(s, mask, curb); s.fragmentShader = STEP(R) + s.fragmentShader.replace('#include <alphatest_fragment>', `
      { vec2 o = kerbShift(vGw.xz, kerbAt(vGw.xz)); if (min(roadAt(vGw.xz + o), min(roadAt(vGw.xz + o * .33), roadAt(vGw.xz + o * .67))) < .5) discard; }
      #include <alphatest_fragment>`); };
  const key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + 'painted' + R.S; return blend(m);
}
// Planting on an island: it keeps `edge` clear of the kerb, and of the crossings.
export function planted(m, mask, curb, R, edge) {
  const before = m.onBeforeCompile; m.onBeforeCompile = (s) => { before(s); onSheet(s, mask, curb); s.fragmentShader = STEP(R) + s.fragmentShader.replace('#include <alphatest_fragment>', `
      { float v = roadAt(vGw.xz) + (gn(vGw.xz * 5.) - .5) * .003, w = clamp(fwidth(v), .003, .2), rim = smoothstep(${(edge * 0.86).toFixed(4)} - w, ${(edge * 0.86).toFixed(4)} + w, v); diffuseColor.a = smoothstep(${edge.toFixed(4)} + w, ${edge.toFixed(4)} - w, v) * smoothstep(.8, .95, kerbAt(vGw.xz)); if (diffuseColor.a < .01) discard;
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.3, .285, .25), vec3(.8, .84, .9), snow * .8), rim); }
      #include <alphatest_fragment>`); };
  const key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + 'planted' + edge + R.S; return blend(m);
}
// The darker, smoother tracks that wheels leave in each lane. uv: across the lane from -1 to 1, and how strong.
export function tracks(mask, curb, R) {
  const m = grime(new THREE.MeshBasicMaterial({ color: 0x0c0c0e }), { scale: 0.5, lo: 1, hi: 1 }); m.defines = { USE_UV: '' }; const before = m.onBeforeCompile; m.onBeforeCompile = (s) => { before(s); s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', `
      { float a = abs(vUv.x), t = exp(-pow((a - .5) / .17, 2.)) + .55 * exp(-pow(a / .2, 2.)); diffuseColor.a = .2 * t * vUv.y * mix(.35, 1.1, gf(vGw.xz * .21)) * (1. - snow * .5); }
      #include <alphatest_fragment>`); }; m.customProgramCacheKey = () => 'tracks'; return painted(m, mask, curb, R);
}
// Empty plots: bare earth with dry grass, where `wild` says so (js/roadshape.js).
export function plot(wild, R) {
  const m = lawn(), before = m.onBeforeCompile; m.onBeforeCompile = (s) => {
    before(s); s.uniforms.wild = { value: wild }; s.vertexShader = 'attribute vec3 sheet; varying vec3 vSheet;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSheet = sheet;');
    s.fragmentShader = 'uniform mediump sampler2DArray wild; varying vec3 vSheet;\n' + s.fragmentShader.replace('#include <alphatest_fragment>', `
      { vec2 P = vGw.xz; float w = texture(wild, vec3((P - vSheet.xy) / ${R.S.toFixed(3)}, floor(vSheet.z + .5))).r + (gf(P * .5) - .5) * .7 * (1. - snow); diffuseColor.a = smoothstep(.4, .56, w); if (diffuseColor.a < .01) discard;
        float l = dot(diffuseColor.rgb, vec3(.4, .5, .1)), grass = smoothstep(.42, .6, gf(P * .09) * .7 + gf(P * .8) * .3); vec3 earth = vec3(.3, .235, .165) * mix(.75, 1.12, gf(P * 1.9)) * mix(.88, 1.06, gf(P * 9.)), dry = vec3(.215, .215, .095) * mix(.6, 1.25, clamp(l * 5., 0., 1.));
        diffuseColor.rgb = mix(mix(earth, dry, grass), diffuseColor.rgb, snow); }
      #include <alphatest_fragment>`);
  };
  const key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + 'plot' + R.S; return blend(m);
}
// Asphalt only where `mask` is more than half white, with a kerb round it `edge` marks the outside of.
export function shaped(m, mask, curb, R, edge) { // mask: a stack of sheets from js/roadshape.js, `sheet` on each corner says where one lies and which it is
  const before = m.onBeforeCompile; m.onBeforeCompile = (s) => {
    before(s); onSheet(s, mask, curb); s.fragmentShader = STEP(R) + s.fragmentShader.replace('#include <alphatest_fragment>', `
      { vec2 P = vGw.xz; float tall = kerbAt(P); vec2 o = kerbShift(P, tall); float v = roadAt(P), top = roadAt(P + o), mid = min(v, min(roadAt(P + o * .25), min(roadAt(P + o * .5), roadAt(P + o * .75))));
      float w = clamp(fwidth(v), .003, .2) * .8, wt = clamp(fwidth(top), .003, .2) * .8, edge = mix(.5, ${edge.toFixed(4)}, smoothstep(.02, .3, tall));
      float land = 1. - smoothstep(.5 - wt, .5 + wt, top), face = 1. - smoothstep(.5 - w, .5 + w, mid), old = mix(.72, 1.05, gf(P * 1.5));
      vec3 white = vec3(.8, .84, .9), stone = mix(vec3(.47, .45, .4) * old, white, snow * .8), side = mix(vec3(.17, .162, .148) * old, white * .7, snow * .5);
      vec3 gutter = vec3(.27, .262, .24) * mix(.75, 1.05, gf(P * 2.3)), tar = diffuseColor.rgb * mix(.74, 1., smoothstep(.62, .74, v)); float steep = length(vec2(roadAt(P + vec2(.7, 0.)), roadAt(P + vec2(0., .7))) - v) / .7, g = smoothstep(.02, .3, tall) * (1. - smoothstep(.578 - w, .578 + w, v)) * smoothstep(.13, .21, steep); // a strip of concrete along the kerb takes the rain water
      tar = mix(tar, mix(gutter * mix(.62, 1., smoothstep(.5, .54, v)), white, snow * .6), g);
      diffuseColor.rgb = mix(mix(tar, side, face), stone, land); diffuseColor.a = mix(1., smoothstep(edge - wt, edge + wt, top), land); if (diffuseColor.a < .01) discard; }
      #include <alphatest_fragment>`);
  };
  const key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + 'shaped' + R.S; return blend(m);
}
export function paving() {
  const lay = (g, tone) => { for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) tone(g, x * 64, y * 64); };
  const [map, normalMap] = once('paving', () => {
    const c = canvas(512, 512, (g) => { g.fillStyle = '#77726a'; g.fillRect(0, 0, 512, 512); lay(g, (k, x, y) => { const v = 168 + rnd() * 26; k.fillStyle = `rgb(${v + 6},${v},${v - 10})`; k.fillRect(x + 1.5, y + 1.5, 61, 61); k.strokeStyle = 'rgba(80,74,66,.28)'; k.lineWidth = 2; for (let i = 1; i < 4; i++) { k.beginPath(); k.moveTo(x + i * 16, y + 3); k.lineTo(x + i * 16, y + 61); k.stroke(); } }); speckle(g, 512, 512, 16000, 0.14); for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(40,36,32,.28)'; g.beginPath(); g.arc(rnd() * 512, rnd() * 512, 1.5 + rnd() * 3, 0, 7); g.fill(); } });
    const h = canvas(512, 512, (g) => { g.fillStyle = '#333'; g.fillRect(0, 0, 512, 512); lay(g, (k, x, y) => { k.fillStyle = '#bbb'; k.fillRect(x + 2, y + 2, 60, 60); k.fillStyle = '#8a8a8a'; for (let i = 1; i < 4; i++) k.fillRect(x + i * 16 - 1, y + 3, 3, 58); }); speckle(g, 512, 512, 9000, 0.2); });
    return [texture(c), normalFrom(h, 1.4)];
  });
  const m = grime(new THREE.MeshStandardMaterial({ color: 0xc6bbad, map, normalMap, roughness: 0.88 }), { scale: 0.35, lo: 0.7, hi: 1.08 }), before = m.onBeforeCompile; // older and newer stretches
  m.onBeforeCompile = (s) => { before(s); s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', 'diffuseColor.rgb *= mix(mix(vec3(.74, .75, .78), vec3(1.05, 1., .94), smoothstep(.36, .62, gf(vGw.xz * .043))), vec3(1.), snow);\n#include <alphatest_fragment>'); }; m.customProgramCacheKey = () => 'paving'; return m;
}
export function setts() { // small dark stones, as laid on the islands
  const row = (g, tone) => { for (let y = 0; y < 16; y++) for (let x = -1; x < 16; x++) tone(g, x * 32 + (y % 2) * 16, y * 32); };
  const [map, normalMap] = once('setts', () => {
    const c = canvas(512, 512, (g) => { g.fillStyle = '#4d4842'; g.fillRect(0, 0, 512, 512); row(g, (k, x, y) => { const v = 104 + rnd() * 34; k.fillStyle = `rgb(${v + 14},${v + 2},${v - 8})`; for (const o of [0, 512]) { k.beginPath(); k.roundRect(x + 2 + o, y + 2, 28, 28, 5); k.fill(); } }); speckle(g, 512, 512, 14000, 0.16); }), h = canvas(512, 512, (g) => { g.fillStyle = '#222'; g.fillRect(0, 0, 512, 512); row(g, (k, x, y) => { k.fillStyle = '#aaa'; for (const o of [0, 512]) { k.beginPath(); k.roundRect(x + 3 + o, y + 3, 26, 26, 7); k.fill(); } }); });
    return [texture(c), normalFrom(h, 1.8)];
  });
  return grime(new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.9 }), { scale: 0.4, lo: 0.72, hi: 1.08 });
}
export function shrub() { // a low round bush, green or in flower
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, n = g.attributes.normal, V = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const k = 1 + 0.3 * (Math.sin(V.x * 7.1 + V.y * 3.3) * Math.sin(V.z * 6.3 - V.y * 5.7)) + 0.09 * Math.sin(V.x * 19 + V.z * 23); p.setXYZ(i, V.x * k * 0.62, Math.max(0, 0.24 + V.y * k * 0.36), V.z * k * 0.62); V.set(V.x, V.y * 0.8 + 0.35, V.z).normalize(); n.setXYZ(i, V.x, V.y, V.z); }
  const leafy = (dots) => grime(new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.5, map: texture(canvas(256, 256, (c) => { c.fillStyle = '#4a6130'; c.fillRect(0, 0, 256, 256); speckle(c, 256, 256, 9000, 0.5, 5, '10,24,8', '126,154,78'); for (const [q, n, r] of dots) for (let i = 0; i < n; i++) { c.fillStyle = q; c.beginPath(); c.arc(rnd() * 256, rnd() * 256, r * (0.6 + rnd() * 0.7), 0, 7); c.fill(); } })) }), { scale: 1.3, lo: 0.75, hi: 1.12 });
  return { g, leaf: leafy([]), bloom: leafy([['#d9618f', 70, 6], ['#f3e6ea', 34, 5]]) };
}
export function lawn() {
  const map = once('lawn', () => {
    const c = canvas(512, 512, (g) => { g.fillStyle = '#75803f'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 26000; i++) { const x = rnd() * 512, y = rnd() * 512, l = 3 + rnd() * 7, t = rnd(); g.strokeStyle = t < 0.4 ? `rgba(50,66,24,${0.25 + rnd() * 0.3})` : t < 0.8 ? `rgba(136,150,72,${0.2 + rnd() * 0.3})` : `rgba(190,176,112,${rnd() * 0.35})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 4, y - l); g.stroke(); } });
    return texture(c);
  });
  return grime(new THREE.MeshStandardMaterial({ map, roughness: 1, envMapIntensity: 0.5 }), { scale: 0.07, lo: 0.66, hi: 1.16 });
}
export function decal(draw, w = 256, h = 256) { return new THREE.MeshStandardMaterial({ map: once(draw, () => texture(canvas(w, h, draw), { repeat: false })), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, roughness: 0.9 }); }
export const crack = (g) => { g.lineCap = 'round'; for (let k = 0; k < 2; k++) { let x = 30 + rnd() * 196, y = 10; g.strokeStyle = 'rgba(30,30,32,.5)'; g.beginPath(); g.moveTo(x, y); while (y < 246) { x += (rnd() - 0.5) * 34; y += 6 + rnd() * 12; g.lineWidth = 1 + rnd() * 1.8; g.lineTo(x, y); if (rnd() < 0.07) { g.lineTo(x + (rnd() - 0.5) * 40, y + 18); g.moveTo(x, y); } } g.stroke(); } };
export const patch = (g) => { g.fillStyle = 'rgba(52,52,54,.5)'; g.fillRect(10, 10, 236, 236); g.strokeStyle = 'rgba(24,24,26,.55)'; g.lineWidth = 4; g.strokeRect(10, 10, 236, 236); g.globalCompositeOperation = 'source-atop'; speckle(g, 256, 256, 9000, 0.16, 1.4); };
export function leather() { const h = canvas(256, 256, (g) => { g.fillStyle = '#888'; g.fillRect(0, 0, 256, 256); speckle(g, 256, 256, 9000, 0.7, 3.4); }), n = normalFrom(h, 1.1); n.repeat.set(5, 5); return n; }
export const manhole = (g) => { g.fillStyle = '#4c4b49'; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill(); g.strokeStyle = '#232324'; g.lineWidth = 7; g.beginPath(); g.arc(128, 128, 106, 0, 7); g.stroke(); g.fillStyle = '#2d2d2e'; for (let x = 40; x < 220; x += 22) for (let y = 40; y < 220; y += 22) if (Math.hypot(x - 122, y - 122) < 90) g.fillRect(x, y, 13, 13); };
export const blob = (g) => { const r = g.createRadialGradient(128, 128, 30, 128, 128, 126); r.addColorStop(0, 'rgba(0,0,0,.8)'); r.addColorStop(0.62, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); };

// ---- trees: a cloud of leafy cards, lit as if it were one round crown
export function tree(kind = 'round') {
  const pine = kind === 'pine', map = texture(canvas(256, 256, (g) => {
    if (pine) { g.lineCap = 'round'; for (let i = 0; i < 900; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 104, x = 128 + r * Math.cos(a), y = 128 + r * Math.sin(a), v = rnd(), b = a + (rnd() - 0.5) * 1.1; g.strokeStyle = `rgb(${70 + v * 62},${98 + v * 64},${62 + v * 40})`; g.lineWidth = 2 + rnd() * 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * 20, y + Math.sin(b) * 20 + 5); g.stroke(); } return; } for (let i = 0; i < 210; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 108, x = 128 + r * Math.cos(a), y = 128 + r * Math.sin(a), v = rnd(); g.save(); g.translate(x, y); g.rotate(rnd() * 6.28); g.fillStyle = `rgb(${120 + v * 70},${140 + v * 70},${78 + v * 46})`; g.beginPath(); g.ellipse(0, 0, 11 + rnd() * 6, 5 + rnd() * 3, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(60,72,36,.5)'; g.beginPath(); g.moveTo(-11, 0); g.lineTo(11, 0); g.stroke(); g.restore(); } }), { repeat: false });
  const p = [], n = [], u = [], c = [], ix = [], V = THREE.Vector3;
  for (let i = 0; i < (pine ? 74 : 58); i++) {
    let dir = new V(rnd() - 0.5, rnd() - 0.42, rnd() - 0.5).normalize(), r = 0.55 + 0.45 * Math.cbrt(rnd()), o = new V(dir.x * 1.4 * r, 3.5 + dir.y * 1.25 * r, dir.z * 1.4 * r), s = 0.5 + rnd() * 0.32;
    if (pine) { const t = Math.pow((i + rnd()) / 74, 1.25), a = i * 2.4, w = (1 - t) * 1.75 + 0.05; dir = new V(Math.cos(a), 0.35, Math.sin(a)).normalize(); r = 0.6 + 0.4 * rnd(); o = new V(Math.cos(a) * w * r, 1.3 + t * 6.2, Math.sin(a) * w * r); s = 0.4 + (1 - t) * 0.6; }
    const f = dir.clone().add(new V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)).normalize(), a = new V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(f).normalize(), b = f.clone().cross(a), sh = 0.45 + 0.55 * r * (0.72 + 0.28 * dir.y), k = p.length / 3;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = o.clone().addScaledVector(a, x * s).addScaledVector(b, y * s), m = q.clone().sub(new V(0, pine ? o.y - 0.6 : 3.1, 0)).normalize(); p.push(q.x, q.y, q.z); n.push(m.x, m.y, m.z); u.push((x + 1) / 2, (y + 1) / 2); c.push(sh, sh, sh); }
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3, k + 2, k + 1, k, k + 3, k + 2, k);
  }
  const g = new THREE.BufferGeometry(); for (const [k, v, z] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2], ['color', c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, z)); g.setIndex(ix);
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, vertexColors: true, roughness: 0.85, envMapIntensity: 0.6 });
  m.onBeforeCompile = (s) => { s.uniforms.snow = SNOW; s.fragmentShader = 'uniform float snow;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82, .86, .92) * (.35 + .65 * vColor.r), snow * .72);').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (length(vViewPosition) < 1.4 + 1.6 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .0058))))) discard;'); }; // leaves right in front of the camera thin out instead of filling the picture
  const bark = grime(new THREE.MeshStandardMaterial({ color: 0x7d6a55, roughness: 1 }), { scale: 6, lo: 0.55, hi: 1.15, foot: 1 });
  return { crown: g, leaf: m, bark, trunk: pine ? new THREE.CylinderGeometry(0.04, 0.17, 6.8, 7).translate(0, 3.4, 0) : merge([new THREE.CylinderGeometry(0.075, 0.14, 2.7, 8).translate(0, 1.35, 0), ...[0, 2.1, 4.2].map((a) => new THREE.CylinderGeometry(0.025, 0.06, 1.3, 5).translate(0, 0.65, 0).rotateZ(0.6).rotateY(a).translate(0, 2.35, 0))]) };
}
export function merge(list) { // plain geometries into one
  const out = new THREE.BufferGeometry(), ix = []; let base = 0; const A = { position: [], normal: [], uv: [] };
  for (const g of list) { for (const k in A) A[k].push(...g.attributes[k].array); const n = g.attributes.position.count; if (g.index) for (const i of g.index.array) ix.push(i + base); else for (let i = 0; i < n; i++) ix.push(i + base); base += n; }
  for (const k in A) out.setAttribute(k, new THREE.Float32BufferAttribute(A[k], k === 'uv' ? 2 : 3)); out.setIndex(ix); return out;
}

// ---- car paint and glass. The sky alone makes a dull reflection, so houses with windows are worked out along both
// sides: they stand still in the street, and slide over the bodywork as the car drives past them.
export const STREET = { value: 1 }; // how high the reflected houses are: 1 in a town, low like trees on the motorway
const MIRROR = `vec3 r = envMapColor.rgb; { vec3 wp = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz, d = normalize(reflectVec); float f = max(length(d.xz), .001), soft = .02 + roughness * .9;
  vec2 a = abs(d.x) > abs(d.z) ? vec2(d.x, d.z) : vec2(d.z, d.x); float side = abs(d.x) > abs(d.z) ? 0. : 57., far = 13. / max(abs(a.x), .05), along = (abs(d.x) > abs(d.z) ? wp.z : wp.x) + a.y * far, y = wp.y + d.y * far;
  float n = floor(along / 9.5) + side + sign(a.x) * 31., h = fract(sin(n * 12.9898) * 43758.5453), top = (6.5 + 7. * h) * street, e = max(.25, soft * 9.), wall = smoothstep(top + e, top - e, y) * smoothstep(-soft, soft, d.y + .02);
  vec2 w = vec2(fract(along / 2.6), fract(y / 3.1)); float win = smoothstep(.22, .22 + e * .4, w.x) * smoothstep(.78, .78 - e * .4, w.x) * smoothstep(.25, .25 + e * .3, w.y) * smoothstep(.8, .8 - e * .3, w.y) * smoothstep(1.6, .3, e) * step(.6, street);
  float lum = dot(r, vec3(.3, .5, .2)); vec3 house = lum * mix(vec3(.62, .57, .5), vec3(.46, .48, .5), step(.5, h)) * (.75 + .5 * fract(h * 7.)) * (1. - .55 * win); if (street < .6) house = lum * vec3(.17, .22, .11);
  r = mix(r, house, wall * .92); r *= mix(1., .5, smoothstep(soft, -soft * 2. - .05, d.y)); } return r * envMapIntensity;`;
export function gloss(m, power = 1.35) {
  m.ior = 1.8; m.envMapIntensity = power; m.onBeforeCompile = (s) => { s.uniforms.street = STREET; s.fragmentShader = s.fragmentShader.replace('#include <envmap_physical_pars_fragment>', 'uniform float street;\n' + THREE.ShaderChunk.envmap_physical_pars_fragment.replace('return envMapColor.rgb * envMapIntensity;', MIRROR)).replace('#include <lights_physical_fragment>', 'diffuseColor.rgb *= mix(.66, 1.05, pow(saturate(dot(normal, normalize(vViewPosition))), .7));\n#include <lights_physical_fragment>'); };
  m.customProgramCacheKey = () => 'gloss'; return m;
}

// ---- cars. A body is a run of cross sections from nose to tail:
// [z, half width, underside, waistline, top, half width of the top]
const BODY = {
  hatch: { st: [[2.07, 0.64, 0.34, 0.45, 0.49, 0.52], [2.045, 0.75, 0.27, 0.52, 0.565, 0.64], [2.0, 0.795, 0.235, 0.6, 0.655, 0.68], [1.945, 0.82, 0.22, 0.69, 0.75, 0.69], [1.85, 0.835, 0.21, 0.755, 0.815, 0.69], [1.68, 0.85, 0.2, 0.79, 0.86, 0.7], [1.0, 0.87, 0.2, 0.87, 0.95, 0.72], [0.9, 0.87, 0.2, 0.89, 0.985, 0.71], [0.12, 0.88, 0.2, 0.92, 1.42, 0.57], [-0.5, 0.88, 0.2, 0.93, 1.475, 0.58], [-1.36, 0.87, 0.2, 0.95, 1.43, 0.56], [-1.5, 0.87, 0.2, 0.955, 1.36, 0.565], [-1.83, 0.855, 0.21, 0.945, 1.01, 0.67], [-1.89, 0.845, 0.22, 0.91, 0.975, 0.68], [-1.925, 0.84, 0.23, 0.73, 0.8, 0.71], [-1.95, 0.835, 0.24, 0.585, 0.635, 0.73], [-2.03, 0.8, 0.27, 0.55, 0.6, 0.69], [-2.065, 0.7, 0.33, 0.47, 0.525, 0.58]], ws: [0.9, 0.12], rw: [-1.44, -1.81], back: [-1.56, -1.36], y: 0 },
  saloon: { st: [[2.09, 0.64, 0.33, 0.44, 0.48, 0.52], [2.065, 0.75, 0.26, 0.51, 0.555, 0.64], [2.02, 0.8, 0.225, 0.59, 0.645, 0.68], [1.965, 0.825, 0.21, 0.68, 0.74, 0.69], [1.86, 0.845, 0.2, 0.745, 0.805, 0.69], [1.68, 0.86, 0.19, 0.78, 0.85, 0.7], [0.92, 0.88, 0.19, 0.85, 0.93, 0.72], [0.8, 0.88, 0.19, 0.86, 0.965, 0.71], [0.0, 0.89, 0.19, 0.89, 1.36, 0.57], [-0.5, 0.89, 0.19, 0.9, 1.4, 0.57], [-0.95, 0.88, 0.19, 0.91, 1.35, 0.55], [-1.5, 0.87, 0.2, 0.93, 1.02, 0.66], [-1.9, 0.86, 0.21, 0.94, 1.005, 0.68], [-1.97, 0.85, 0.22, 0.91, 0.975, 0.68], [-2.0, 0.84, 0.23, 0.73, 0.8, 0.71], [-2.025, 0.835, 0.24, 0.585, 0.635, 0.73], [-2.1, 0.8, 0.27, 0.55, 0.6, 0.69], [-2.135, 0.7, 0.33, 0.47, 0.525, 0.58]], ws: [0.8, 0.0], rw: [-0.98, -1.5], back: [-1.32, -1.0], y: 0 },
  suv: { st: [[2.07, 0.67, 0.4, 0.55, 0.59, 0.55], [2.045, 0.78, 0.32, 0.62, 0.665, 0.67], [2.0, 0.83, 0.28, 0.7, 0.755, 0.71], [1.95, 0.855, 0.265, 0.8, 0.86, 0.72], [1.86, 0.87, 0.255, 0.875, 0.935, 0.72], [1.7, 0.88, 0.25, 0.91, 0.98, 0.73], [1.02, 0.9, 0.25, 0.98, 1.06, 0.75], [0.92, 0.9, 0.25, 0.99, 1.09, 0.74], [0.25, 0.9, 0.25, 1.02, 1.55, 0.6], [-0.5, 0.9, 0.25, 1.03, 1.62, 0.62], [-1.5, 0.89, 0.25, 1.05, 1.58, 0.6], [-1.62, 0.89, 0.25, 1.055, 1.51, 0.605], [-1.88, 0.875, 0.27, 1.05, 1.115, 0.69], [-1.935, 0.865, 0.28, 1.01, 1.075, 0.7], [-1.97, 0.86, 0.29, 0.83, 0.9, 0.73], [-1.995, 0.855, 0.3, 0.685, 0.735, 0.75], [-2.07, 0.82, 0.33, 0.65, 0.7, 0.71], [-2.1, 0.72, 0.4, 0.57, 0.625, 0.6]], ws: [0.92, 0.25], rw: [-1.58, -1.86], back: [-1.72, -1.55], y: 0.1 },
};
BODY.hatch.badge = '1.2 auto'; BODY.suv.badge = '1.6 diésel'; BODY.saloon.badge = '1.8 híbrido';
BODY.ev = { st: [[2.07, 0.66, 0.36, 0.5, 0.54, 0.54], [2.045, 0.77, 0.29, 0.57, 0.615, 0.66], [2.0, 0.82, 0.25, 0.65, 0.705, 0.7], [1.945, 0.845, 0.235, 0.74, 0.8, 0.71], [1.85, 0.86, 0.225, 0.81, 0.87, 0.71], [1.7, 0.875, 0.22, 0.85, 0.92, 0.72], [1.2, 0.89, 0.215, 0.915, 1.005, 0.73], [1.1, 0.89, 0.215, 0.93, 1.035, 0.72], [0.28, 0.895, 0.21, 0.97, 1.49, 0.59], [-0.4, 0.895, 0.21, 0.98, 1.545, 0.6], [-1.3, 0.885, 0.21, 1.0, 1.48, 0.58], [-1.5, 0.885, 0.215, 1.005, 1.39, 0.585], [-1.84, 0.87, 0.225, 0.995, 1.06, 0.68], [-1.9, 0.86, 0.235, 0.96, 1.025, 0.69], [-1.935, 0.855, 0.245, 0.78, 0.85, 0.72], [-1.96, 0.85, 0.255, 0.635, 0.685, 0.74], [-2.04, 0.815, 0.285, 0.6, 0.65, 0.7], [-2.07, 0.71, 0.35, 0.52, 0.575, 0.59]], ws: [1.1, 0.28], rw: [-1.42, -1.82], back: [-1.58, -1.36], y: 0.05, wz: 1.3, badge: 'eléctrico', ev: true };
BODY.estate = { st: [...BODY.saloon.st.slice(0, 10), [-1.1, 0.885, 0.19, 0.91, 1.4, 0.575], [-1.62, 0.875, 0.2, 0.93, 1.35, 0.565], [-1.74, 0.87, 0.2, 0.935, 1.28, 0.57], [-1.96, 0.855, 0.21, 0.93, 0.995, 0.67], [-2.005, 0.85, 0.22, 0.9, 0.965, 0.68], [-2.035, 0.84, 0.23, 0.73, 0.8, 0.71], [-2.06, 0.835, 0.24, 0.585, 0.635, 0.73], [-2.1, 0.8, 0.27, 0.55, 0.6, 0.69], [-2.13, 0.7, 0.33, 0.47, 0.525, 0.58]], ws: [0.8, 0], rw: [-1.68, -1.94], back: [-1.8, -1.62], y: 0, badge: '1.2 auto' };
BODY.city = { st: BODY.hatch.st.map(([z, w, a, b, t, r]) => { const k = Math.min(1, Math.max(0, (t - 0.98) / 0.45)); return [z * 0.86, w * 0.95, a, b, t + 0.045 * k, r * 0.95]; }), ws: [0.774, 0.1], rw: [-1.238, -1.557], back: [-1.342, -1.17], y: 0, wz: 1.1, badge: '1.2 auto' };
BODY.van = { st: [[2.07, 0.67, 0.36, 0.53, 0.57, 0.55], [2.045, 0.78, 0.3, 0.6, 0.645, 0.67], [2.0, 0.83, 0.26, 0.68, 0.735, 0.71], [1.95, 0.855, 0.245, 0.78, 0.84, 0.72], [1.86, 0.87, 0.235, 0.855, 0.915, 0.72], [1.72, 0.88, 0.23, 0.9, 0.97, 0.73], [1.34, 0.9, 0.23, 0.985, 1.07, 0.75], [1.24, 0.9, 0.23, 1.0, 1.1, 0.74], [0.62, 0.91, 0.23, 1.04, 1.7, 0.66], [0.2, 0.915, 0.23, 1.05, 1.81, 0.7], [-1.7, 0.91, 0.23, 1.05, 1.82, 0.73], [-1.98, 0.9, 0.24, 1.05, 1.78, 0.73], [-2.03, 0.895, 0.25, 1.04, 1.68, 0.75], [-2.06, 0.88, 0.27, 1.0, 1.15, 0.77], [-2.075, 0.87, 0.28, 0.83, 0.9, 0.76], [-2.09, 0.855, 0.3, 0.68, 0.735, 0.75], [-2.11, 0.82, 0.33, 0.64, 0.69, 0.71], [-2.13, 0.72, 0.4, 0.56, 0.615, 0.6]], ws: [1.24, 0.6], rw: [-1.99, -2.05], back: [0.02, 0.02], y: 0.08, wz: 1.32, badge: '1.6 diésel', van: true };
const WZ = 1.24; for (const k in BODY) BODY[k].kind = k;
for (const B of new Set(Object.values(BODY))) B.st = B.st.map(([z, w, a, y, t, r]) => [z, w, a, y + 0.045 * step(0.12, 0.4, t - y), t, r]); // a higher waist, so the windows are slimmer
export const wheelBase = (kind) => BODY[kind].wz ?? WZ;
const SIZE = { suv: 0.37, van: 0.345, city: 0.312, ev: 0.352 }; export const wheelSize = (kind) => SIZE[kind] ?? 0.337;
const archOf = (B) => wheelSize(B.kind) + 0.034, CLAD = { suv: 0.15, van: 0.1 }; // the opening round each wheel; bare plastic along the bottom
function pchip(st, k) { // smooth curve through the sections that never overshoots
  const x = st.map((q) => -q[0]), y = st.map((q) => q[k]), n = x.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
  let was, had; const f = (z) => { const v = -z; let i = 0; while (i < n - 2 && v > x[i + 1]) i++; const h = x[i + 1] - x[i], t = Math.max(0, Math.min(1, (v - x[i]) / h)), a = t * t, b = a * t; return (2 * b - 3 * a + 1) * y[i] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * y[i + 1] + (b - a) * h * m[i + 1]; };
  return (z) => (z === was ? had : (was = z, had = f(z))); // often asked for the same place many times in a row
}
function shape(kind) {
  const B = BODY[kind], F = [1, 2, 3, 4, 5].map((k) => pchip(B.st, k)), z0 = B.st[0][0], z1 = B.st.at(-1)[0];
  let Z, P; const at = (z, s) => { // s: 0 at the sill, 0.5 at the waist, 4/6 at the roof edge, 1 on the centre line
    if (z !== Z) { Z = z; const [w, yb, ym, yt, wt] = F.map((f) => f(z)); P = [[w * 0.9, yb], [w * 0.985, yb + 0.1], [w, (yb + ym) / 2 + 0.05], [w * 0.955, ym], [wt, yt - 0.055], [wt * 0.6, yt - 0.008], [0, yt]]; }
    const q = Math.min(5.9999, Math.max(0, s * 6)), i = Math.floor(q), t = q - i, g = (k, j) => (k < 0 ? 2 * P[0][j] - P[1][j] : k > 6 ? (j ? P[5][1] : -P[5][0]) : P[k][j]);
    const cr = (j) => { const a = g(i - 1, j), b = g(i, j), c = g(i + 1, j), d = g(i + 2, j); return i === 3 || i === 2 && t > 0.999 ? lerp(b, c, t) : b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); };
    return [cr(0), cr(1)];
  };
  return { B, at, z0, z1, F };
}
function dress(S) { // colour, shine and lamps, worked out from where each point is on the car
  const W = 1024, H = 640, L = 512, { B, at, z0, z1, F } = S, AR = archOf(B), WY = wheelSize(B.kind), clad = CLAD[B.kind] || 0, out = [0, 1, 2, 3].map(() => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }), G = out.map((c) => c.getContext('2d')), I = G.map((g) => g.createImageData(W, H));
  const put = (i, r, g, b, ro, me, er = 0, eg = 0, eb = 0, al = 255) => { I[0].data.set([r, g, b, al], i); I[1].data.set([ro < 0.33 ? 255 : 0, ro * 255, me * 255, 255], i); I[2].data.set([er, eg, eb, 255], i); };
  const bright = ['saloon', 'ev', 'estate', 'suv'].includes(B.kind); // a bright strip under the windows
  const line = (v, a, w = 0.006) => Math.abs(v - a) < w, black = [16, 17, 19, 0.7, 0], glass = [30, 37, 41, 0.04, 0], inside = [7, 8, 9, 0.04, 0], seat = [12, 13, 14, 0.04, 0];
  const blob = (a, b, ra, rb) => (Math.abs(a) / ra) ** 3 + (Math.abs(b) / rb) ** 3 < 1;
  const pick = (x, y, z, s) => {
    if (s < 0.5 && Math.abs(z) < 1.75) { const d = Math.hypot(Math.abs(z) - (B.wz ?? WZ), y - WY); if (d < AR) return [8, 8, 9, 1, 0, 0, 0, 0, 0]; if (d < AR + (clad ? 0.05 : 0.008)) return black; }
    if (y < F[1](z) + 0.055 + (Math.abs(z) < 1.75 ? clad : clad ? 0.03 : 0)) return black;
    if (s > 0.5 && s < 0.668) { // side windows between the pillars
      const t = (s - 0.5) * 6, f = lerp(B.ws[0] - 0.13, B.ws[1] - 0.05, t), b = lerp(B.back[0], B.back[1], t);
      if (z < f && z > b && t > 0.08 && t < 0.88) { if (!B.van && line(z, -0.42, 0.035)) return black; const h = y - F[2](z); for (const q of B.van ? [-0.02] : [-0.2, -1.02]) if (blob(z - q + h * 0.3, h - 0.26, 0.075, 0.075) || h < 0.2 && Math.abs(z - q - 0.02 + h * 0.3) < 0.1) return seat; return h < 0.05 ? inside : glass; }
      if (bright && t < 0.08 && t > 0.0 && z < f + 0.02 && z > b - 0.02) return [205, 208, 211, 0.16, 0.9]; if (z < f + 0.02 && z > b - 0.02 && t > 0.03 && t < 0.92) return black;
    }
    if (s > 0.69) { if (z < B.ws[0] - 0.01 && z > B.ws[1] + 0.02) { if (s < 0.7 || z > B.ws[0] - 0.05) return black; const t = (B.ws[0] - z) / (B.ws[0] - B.ws[1]), a = Math.abs(x) - 0.35; if (t < 0.2) return inside; return blob(a, t - 0.66, 0.1, 0.11) || t < 0.55 && Math.abs(a) < 0.17 - Math.max(0, t - 0.4) * 0.5 ? seat : t > 0.93 ? inside : glass; } if (!B.van && z < B.rw[0] && z > B.rw[1]) { if (s < 0.7 || z < B.rw[1] + 0.03) return black; const t = (z - B.rw[1]) / (B.rw[0] - B.rw[1]); return blob(Math.abs(x) - 0.36, t - 0.42, 0.1, 0.17) || t < 0.26 ? seat : glass; } }
    if (s < 0.5 && y > 0.32) { if (line(z, B.ws[0] - 0.12) || line(z, -0.42) && !B.van || line(z, B.van ? -0.06 : B.back[0] + 0.28)) return [34, 34, 36, 0.8, 0]; if (B.van && (line(z, -1.05) || z < -0.06 && line(y, 1.0, 0.012))) return [40, 40, 42, 0.8, 0]; if (line(y, F[2](z) - 0.11, 0.013) && (line(z, -0.27, 0.09) || line(z, -1.02, 0.09))) return [150, 150, 152, 0.25, 0.5]; }
    if (z > B.ws[0] + 0.04 && z < 1.78 && line(s, 0.62, 0.006) || s > 0.62 && line(z, 1.84, 0.006)) return [48, 48, 50, 0.8, 0];
    const low = s < 0.5 ? Math.min(1, Math.max(0, (y - 0.2) / 0.36)) : 1, arch = s < 0.5 && Math.abs(z) < 1.75 ? Math.min(1, Math.max(0, (Math.hypot(Math.abs(z) - (B.wz ?? WZ), y - WY) - AR) / 0.09)) : 1, k = (0.74 + 0.26 * low * (2 - low)) * (0.88 + 0.12 * arch); // the ground and the arches keep some light away
    return [255 * k, 253 * k, 249 * k, 0.34 + 0.1 * (1 - low), 0.2];
  };
  // Pressed lines in the metal: a crisp shoulder just under the windows and a scoop low in the doors, as tilts of the surface.
  const press = (y, z) => { const top = F[2](z) - 0.075, e = Math.min(1, Math.max(0, (1.78 - Math.abs(z)) / 0.3)), low = F[1](z) + 0.2 + clad * 0.5 + z * 0.025, a = top - y, b = y - low; return (a > 0 && a < 0.075 ? -0.85 * (1 - a / 0.075) : a <= 0 && a > -0.03 ? 0.16 * (1 + a / 0.03) : 0) * e + (Math.abs(z) < 0.82 ? (b > 0 && b < 0.07 ? 0.5 * (1 - b / 0.07) : b <= 0 && b > -0.05 ? -0.3 * (1 + b / 0.05) : 0) : 0); };
  for (let i = 0; i < W * H * 4; i += 4) I[3].data.set([128, 128, 255, 255], i);
  for (let u = 0; u < W; u++) for (let v = 0; v < L; v++) { const z = lerp(z0, z1, (u + 0.5) / W), s = (v + 0.5) / L, [x, y] = at(z, s); if (s < 0.5) { const n = press(y, z), q = Math.hypot(1, n); I[3].data.set([128, 128 + 127 * n / q, 128 + 127 / q, 255], (v * W + u) * 4); } put((v * W + u) * 4, ...pick(Math.abs(x), y, z, s)); }
  for (let v = L; v < H; v++) for (let u = 0; u < W; u++) { const f = u < W / 2, x = Math.abs(((u % 512) / 512 - 0.5) * 1.8), y = (v - L) / 128 * 1.2; put((v * W + u) * 4, ...pick(x, y, f ? z0 : z1, 0.4)); }
  G.forEach((g, i) => g.putImageData(I[i], 0, 0));
  const T = out.map((c, i) => { const t = texture(c, { srgb: i % 2 === 0, repeat: false }); t.flipY = false; return t; });
  return { map: T[0], roughnessMap: T[1], metalnessMap: T[1], clearcoatMap: T[1], emissiveMap: T[2], normalMap: T[3], clearcoatNormalMap: T[3], alphaTest: 0.5 };
}
export function carBody(kind) {
  const S = shape(kind), { at, z0, z1, B, F } = S, zs = [z0], few = [z0];
  for (let i = 1; i < B.st.length; i++) { const a = B.st[i - 1], b = B.st[i], n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[4] - a[4], b[1] - a[1]) / (Math.abs(b[0]) > 1.55 ? 0.05 : 0.14))); for (let k = 1; k <= n; k++) zs.push(lerp(a[0], b[0], k / n)); const m = Math.ceil(n / 3); for (let k = 1; k <= m; k++) few.push(lerp(a[0], b[0], k / m)); }
  const skin = (zs, NS) => { const p = [], u = [], ix = [], row = NS * 2 + 1, NZ = zs.length - 1;
  for (const z of zs) for (let j = -NS; j <= NS; j++) { const s = 1 - Math.abs(j) / NS, [x, y] = at(z, s); p.push(j < 0 ? x : -x, y, z); u.push((z - z0) / (z1 - z0), s * 0.798); }
  for (let i = 0; i < NZ; i++) for (let j = 0; j < row - 1; j++) { const a = i * row + j, b = a + row; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  for (const [i, z, f] of [[0, z0, 1], [NZ, z1, 0]]) { const k = p.length / 3; for (let j = -NS; j <= NS; j++) { const o = (i * row + j + NS) * 3; p.push(p[o], p[o + 1], z); u.push((p[o] / 1.8 + 0.5) / 2 + (f ? 0 : 0.5), 0.8 + p[o + 1] / 1.2 * 0.2); } const c = p.length / 3; p.push(0, (B.st[f ? 0 : B.st.length - 1][2] + B.st[f ? 0 : B.st.length - 1][3]) / 2, z); u.push(0.25 + (f ? 0 : 0.5), 0.8 + p.at(-2) / 1.2 * 0.2); for (let j = 0; j < row - 1; j++) f ? ix.push(c, k + j, k + j + 1) : ix.push(c, k + j + 1, k + j); f ? ix.push(c, k + row - 1, k) : ix.push(c, k, k + row - 1); }
  return geo(p, u, ix); };
  const geo = (q, uv, id) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id); g.computeVertexNormals(); return g; };
  const across = (z, y) => { let lo = 0, hi = 1; if (y < at(z, 0)[1] || y > at(z, 1)[1]) return -1; for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; if (at(z, m)[1] < y) lo = m; else hi = m; } return at(z, lo)[0]; }; // half width of the car at this height
  // The nose (e = 1) or tail (-1) as a skin seen square on, so lamps and plates can be drawn sharply and still follow the body.
  const paint = facePaint(B.y, B);
  const face = (e, x0 = -0.9, x1 = 0.9, off = 0.006, fine = true, seen = null) => { // `seen` skips the parts with nothing drawn on them
    const NX = Math.round((x1 - x0) * (fine ? 60 : 24)), NY = fine ? 60 : 24, Z = (e > 0 ? zs : [...zs].reverse()).filter((z) => Math.abs(z - (e > 0 ? z0 : z1)) < (e > 0 ? Math.min(0.42, z0 - (B.wz ?? WZ) - archOf(B) - 0.008) : Math.min(0.32, (B.wz ?? WZ) * -1 - archOf(B) - z1 - 0.008))), q = [], uv = [], id = [], ok = [], y1 = 1.14 + B.y;
    const rows = Array.from({ length: NY + 1 }, (_, j) => { const y = y1 - 0.9 * j / NY; return Z.map((z) => across(z, y)); });
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
      const x = lerp(x0, x1, i / NX), y = y1 - 0.9 * j / NY, R = rows[j], a = Math.abs(x); let k = 0; while (k < Z.length && R[k] < a) k++;
      let z = Z[Math.min(k, Z.length - 1)]; if (k > 0 && k < Z.length) { if (R[k - 1] >= 0) z = lerp(Z[k - 1], Z[k], (a - R[k - 1]) / (R[k] - R[k - 1])); else { let lo = Z[k - 1], hi = Z[k]; for (let n = 0; n < 12; n++) { const m = (lo + hi) / 2; if (across(m, y) < a) lo = m; else hi = m; } z = hi; } }
      // Past the end of the wrap: finish on a clean edge there, and draw nothing beyond it.
      const last = R[Z.length - 1], edge = k >= Z.length && last > 0 && a - last < (x1 - x0) / NX; ok.push((k < Z.length || edge) && !(B.van && e < 0 && a > 0.868)); q.push(edge ? Math.sign(x) * last : x, y, z); uv.push(e > 0 ? (x + 0.9) / 1.8 : (0.9 - x) / 1.8, 1 - j / NY);
    }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; if (ok[a] && ok[b] && ok[c] && ok[d] && (!seen || seen(uv[a * 2], uv[d * 2], j / NY, (j + 1) / NY))) e > 0 ? id.push(a, c, b, b, c, d) : id.push(a, b, c, b, d, c); }
    const g = geo(q, uv, id), P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) + N.getX(i) * off, P.getY(i) + N.getY(i) * off, P.getZ(i) + N.getZ(i) * off); return g;
  };
  const flank = (k, za, zb, ya, yb) => { const q = [], uv = [], id = [], N = 14; for (let a = 0; a <= N; a++) for (let b = 0; b <= N; b++) { const z = lerp(za, zb, a / N), y = lerp(ya, yb, b / N); q.push(k * (across(z, y) + 0.004), y, z); uv.push(k > 0 ? 1 - a / N : a / N, b / N); } for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const m = a * (N + 1) + b, c = m + 1, d = m + N + 1; k > 0 ? id.push(m, c, d, c, d + 1, d) : id.push(m, d, c, c, d, d + 1); } return geo(q, uv, id); };
  const soft = (g) => { const P = g.attributes.position, f = (v) => Math.sign(v) * Math.abs(v) ** 0.62; for (let i = 0; i < P.count; i++) P.setXYZ(i, f(P.getX(i)), f(P.getY(i)), f(P.getZ(i))); g.computeVertexNormals(); return g; };
  const mir = [1, -1].flatMap((k) => { const y = F[2](0.6) + 0.07, z = B.ws[0] - 0.3; return [soft(new THREE.SphereGeometry(1, 20, 14)).scale(0.105, 0.07, 0.055).translate(k * 0.98, y, z), new THREE.BoxGeometry(0.12, 0.03, 0.05).translate(k * 0.88, y - 0.05, z)]; }), glassy = [1, -1].map((k) => new THREE.BoxGeometry(0.15, 0.09, 0.01).translate(k * 0.98, F[2](0.6) + 0.07, B.ws[0] - 0.352));
  const mirBox = new THREE.Box3(); for (const g of mir) { g.computeBoundingBox(); mirBox.union(g.boundingBox); }
  // Wheel arches: a lip round the opening that follows the body, and a dark housing behind it.
  const R = wheelSize(kind), AR = archOf(B), lips = [], wells = []; let track = 0;
  for (const k of [1, -1]) for (const f of [1, -1]) {
    const wz = f * (B.wz ?? WZ), pts = []; for (let i = 0; i <= 18; i++) { const a = -0.16 + (Math.PI + 0.32) * i / 18, z = wz + Math.cos(a) * (AR + 0.004), y = Math.max(at(z, 0)[1] + 0.012, R + Math.sin(a) * (AR + 0.004)); pts.push(new THREE.Vector3(k * (across(z, y) - 0.002), y, z)); }
    lips.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, CLAD[kind] ? 0.024 : 0.013, 5)); track = across(wz, R) - 0.113;
    const c = new THREE.CylinderGeometry(AR + 0.012, AR + 0.012, 0.3, 18, 1, true, -0.35, Math.PI + 0.7).rotateZ(Math.PI / 2).rotateX(0); const P = c.attributes.position, N = c.attributes.normal; // turned so the gap is underneath, seen from the inside
    for (let i = 0; i < P.count; i++) { const h = P.getX(i) > 0 ? 1 : 0, a = -0.35 + (Math.PI + 0.7) * (i % 19) / 18, z = wz + Math.cos(a) * (AR + 0.012), y = Math.max(at(z, 0)[1] + 0.012, R + Math.sin(a) * (AR + 0.012)), out = across(z, Math.max(y, at(z, 0)[1] + 0.01)); P.setXYZ(i, k * (h ? Math.max(0.6, out - 0.004) : 0.52), y, z); N.setXYZ(i, 0, -Math.sin(a), -Math.cos(a)); }
    wells.push(c, new THREE.CircleGeometry(AR + 0.02, 18, -0.12, Math.PI + 0.24).rotateY(k * Math.PI / 2).translate(k * 0.52, R, wz));
  }
  const roofZ = B.rw[0] + 0.02, roofY = F[3](roofZ), bar = (w, h, d, x, y, z, rx = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), hatch = kind !== 'saloon' && !B.van;
  const handles = [1, -1].flatMap((k) => [-0.27, -1.02].map((z) => { const y = F[2](z) - 0.11; return bar(0.022, 0.02, 0.17, k * (across(z, y) + 0.012), y, z); }));
  const black = [new THREE.ConeGeometry(0.05, 0.075, 8).scale(0.4, 1, 1.5).translate(0, F[3](-1.1) + 0.03, -1.1)]; // aerial
  black.push(...glassy); if (CLAD[kind]) black.push(...lips); else mir.push(...lips);
  if (kind === 'suv' || kind === 'estate') for (const k of [1, -1]) { const zs = [B.ws[1] - 0.12, B.rw[0] + 0.12], n = 7, pts = Array.from({ length: n + 1 }, (_, i) => { const z = lerp(zs[0], zs[1], i / n); return new THREE.Vector3(k * (F[4](z) - 0.03), F[3](z) - 0.02 + 0.045 * Math.min(1, Math.sin(Math.PI * i / n) * 3), z); }); black.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.012, 5)); } // roof rails
  if (hatch) { const wz = lerp(B.rw[0], B.rw[1], 0.86), wy = F[3](wz); black.push(bar(0.34, 0.012, 0.018, 0.1, wy + 0.014, wz - 0.006, 0.2), new THREE.CylinderGeometry(0.022, 0.022, 0.03, 10).rotateX(-0.9).translate(-0.06, wy + 0.008, wz - 0.008)); }
  // A patch of bonnet or roof seen from above, for stripes and numbers.
  const lid = (za, zb, hw) => { const q = [], uv = [], id = [], N = 16; for (let a = 0; a <= N; a++) for (let b = 0; b <= N; b++) { const z = lerp(za, zb, a / N), x = lerp(-hw, hw, b / N); let lo = 0.6, hi = 1; for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; if (at(z, m)[0] > Math.abs(x)) lo = m; else hi = m; } q.push(x, at(z, lo)[1] + 0.008, z); uv.push(1 - b / N, 1 - a / N); } for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const m = a * (N + 1) + b, d = m + N + 1; id.push(m, m + 1, d, m + 1, d + 1, d); } return geo(q, uv, id); };
  // the two number plates, each with its own picture running from 0 to 1 across it
  const plates = merge([[1, 0.487], [-1, 0.725]].map(([e, y]) => { const lo = 1 - (1.14 - y + 0.056) / 0.9, hi = 1 - (1.14 - y - 0.056) / 0.9, g = face(e, -0.3, 0.3, 0.016, true, (a, b, c, d) => 1 - d < hi && 1 - c > lo), U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, ((U.getX(i) - 0.5) * 1.8 + 0.262) / 0.524, (U.getY(i) - lo) / (hi - lo)); return g; }));
  return { plates, ends: [B.st[0][0], B.st.at(-1)[0]], hood: [B.st.find((q) => q[0] <= B.ws[0] + 0.001)[4] + B.y, B.ws[0]], wz: B.wz ?? WZ, body: skin(zs, 17), far: skin(few, 10).scale(0.985, 1, 0.985), tex: dress(S), lid, dy: B.y, mirrors: merge(mir), mirBox, wells: merge(wells), track,  handles: merge(handles), black: merge(black), spoiler: hatch ? bar(0.84, 0.026, 0.17, 0, roofY + 0.004, roofZ - 0.05, -0.1) : null, stopBar: bar(0.34, 0.013, 0.012, 0, roofY - (hatch ? 0.004 : 0.012), roofZ - (hatch ? 0.136 : 0.03), -0.1),
    tail: face(-1, -0.9, 0.9, 0.012, false, paint.tail.seen), nose: face(1, -0.9, 0.9, 0.012, false, paint.nose.seen), sharp: () => [face(-1, -0.9, 0.9, 0.01, true, paint.tail.seen), face(1, -0.9, 0.9, 0.01, true, paint.nose.seen)], glow: { tail: face(-1, -0.9, 0.9, 0.014, false, (a, b, c, d) => d > 0.14 && c < 0.72), ind: [1, -1].map((k) => [face(-1, k > 0 ? 0.4 : -0.9, k > 0 ? 0.9 : -0.4, 0.014, false, (a, b, c, d) => d > 0.14 && c < 0.76), face(1, k > 0 ? 0.4 : -0.9, k > 0 ? 0.9 : -0.4, 0.014, false, (a, b, c, d) => d > 0.34 && c < 0.84)]) }, flanks: [1, -1].map((k) => flank(k, -0.84, 0.74, 0.44, 0.735)), top: F[3](-0.45), paint };
}

// Lamp shapes, so that every model has a face and a tail of its own. R... are at the back: lens, brake, indicator, reversing,
// tail light tubes; HL the headlamp, FI its indicator, DRL the daytime lights, eyes the projector lenses.
const round = (x, y, r, n = 18) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(i * 2 * Math.PI / n), y + r * Math.sin(i * 2 * Math.PI / n)]), rect = (a, b, c, d) => [[a, c], [a, d], [b, d], [b, c]];
const FACE = {
  hatch: { RL: [[0.5, 0.79], [0.485, 0.925], [0.66, 0.94], [0.9, 0.935], [0.9, 0.735], [0.7, 0.735], [0.6, 0.76]], BR: rect(0.6, 0.795, 0.866, 0.908), RI: [[0.62, 0.815], [0.61, 0.848], [0.795, 0.848], [0.795, 0.8], [0.7, 0.8]], RV: [[0.525, 0.81], [0.52, 0.9], [0.578, 0.902], [0.59, 0.815]], RT: [[[0.507, 0.8], [0.5, 0.92], [0.66, 0.927], [0.812, 0.923], [0.812, 0.776], [0.7, 0.772], [0.615, 0.786]]],
    HL: [[0.45, 0.6], [0.44, 0.665], [0.6, 0.72], [0.9, 0.765], [0.9, 0.63], [0.72, 0.592]], FI: [[0.5, 0.602], [0.72, 0.608], [0.88, 0.648], [0.88, 0.624], [0.72, 0.586], [0.5, 0.586]], DRL: [[[0.462, 0.655], [0.6, 0.703], [0.82, 0.738], [0.82, 0.655]]], eyes: [[0.575, 0.652], [0.695, 0.672]] },
  saloon: { wide: true, grille: 'slim', RL: [[0.3, 0.845], [0.3, 0.915], [0.6, 0.93], [0.9, 0.93], [0.9, 0.785], [0.66, 0.785], [0.56, 0.835]], BR: rect(0.58, 0.8, 0.868, 0.905), RI: rect(0.66, 0.8, 0.808, 0.848), RV: rect(0.44, 0.55, 0.862, 0.895), RT: [[[0, 0.885], [0.42, 0.885]], [[0.425, 0.912], [0.812, 0.92], [0.812, 0.795], [0.665, 0.795], [0.57, 0.848], [0.32, 0.853]]],
    HL: [[0.41, 0.62], [0.4, 0.655], [0.62, 0.7], [0.9, 0.735], [0.9, 0.645], [0.7, 0.612]], FI: [[0.44, 0.624], [0.7, 0.63], [0.88, 0.662], [0.88, 0.642], [0.7, 0.61], [0.44, 0.608]], DRL: [[[0.415, 0.65], [0.62, 0.692], [0.84, 0.72]]], eyes: [[0.6, 0.66, 0.72], [0.69, 0.672, 0.72], [0.775, 0.682, 0.72]] },
  estate: { grille: 'bars', RL: [[0.62, 0.74], [0.6, 0.95], [0.9, 0.95], [0.9, 0.74]], BR: rect(0.64, 0.8, 0.885, 0.93), RI: rect(0.64, 0.8, 0.826, 0.866), RV: rect(0.64, 0.8, 0.768, 0.806), RT: [[[0.625, 0.752], [0.612, 0.94], [0.815, 0.94]], [[0.64, 0.876], [0.8, 0.876]]],
    HL: [[0.46, 0.6], [0.45, 0.68], [0.62, 0.715], [0.9, 0.74], [0.9, 0.625], [0.72, 0.592]], FI: [[0.5, 0.602], [0.72, 0.608], [0.88, 0.642], [0.88, 0.62], [0.72, 0.586], [0.5, 0.586]], DRL: [[[0.47, 0.615], [0.468, 0.67], [0.62, 0.702], [0.83, 0.722]]], eyes: [[0.575, 0.652, 0.95], [0.7, 0.665, 0.95]] },
  suv: { grille: 'tall', RL: [[0.58, 0.72], [0.52, 0.86], [0.5, 0.94], [0.9, 0.945], [0.9, 0.7], [0.66, 0.7]], BR: rect(0.56, 0.8, 0.88, 0.918), RI: rect(0.62, 0.8, 0.79, 0.836), RV: rect(0.66, 0.8, 0.722, 0.756), RT: [[[0.525, 0.928], [0.815, 0.932]], [[0.55, 0.86], [0.815, 0.86], [0.815, 0.77], [0.6, 0.77], [0.55, 0.86]]],
    HL: [[0.47, 0.605], [0.46, 0.745], [0.62, 0.765], [0.9, 0.785], [0.9, 0.64], [0.72, 0.6]], FI: [[0.48, 0.705], [0.48, 0.725], [0.88, 0.752], [0.88, 0.73]], DRL: [[[0.475, 0.745], [0.62, 0.757], [0.85, 0.772]], [[0.48, 0.62], [0.48, 0.69]]], eyes: [[0.575, 0.655, 1.05], [0.705, 0.665, 1.05]] },
  ev: { wide: true, grille: 'bar', RL: [[0, 0.868], [0, 0.915], [0.6, 0.925], [0.9, 0.925], [0.9, 0.81], [0.7, 0.81], [0.6, 0.862]], BR: rect(0.6, 0.8, 0.88, 0.91), RI: rect(0.69, 0.8, 0.825, 0.86), RV: rect(0.46, 0.56, 0.877, 0.905), RT: [[[0, 0.892], [0.44, 0.892]], [[0.58, 0.892], [0.6, 0.918], [0.815, 0.918], [0.815, 0.818], [0.7, 0.818]]],
    HL: [[0.43, 0.64], [0.42, 0.69], [0.62, 0.725], [0.9, 0.755], [0.9, 0.685], [0.7, 0.645]], FI: [[0.46, 0.655], [0.7, 0.662], [0.88, 0.7], [0.88, 0.682], [0.7, 0.64], [0.46, 0.638]], DRL: [[[0.42, 0.682], [0.62, 0.717], [0.84, 0.742]]], eyes: [[0.585, 0.685, 0.6], [0.66, 0.695, 0.6], [0.735, 0.705, 0.6]] },
  city: { grille: 'smile', RL: round(0.69, 0.84, 0.105), BR: round(0.69, 0.84, 0.05), RI: rect(0.645, 0.735, 0.752, 0.782), RV: rect(0.645, 0.735, 0.898, 0.925), RT: [[...round(0.69, 0.84, 0.077, 24), [0.767, 0.84]]],
    HL: round(0.635, 0.665, 0.092), FI: rect(0.5, 0.6, 0.545, 0.57), DRL: [[...round(0.635, 0.665, 0.074, 24), [0.709, 0.665]]], eyes: [[0.635, 0.665, 1.35]] },
  van: { grille: 'bars', RL: rect(0.7, 0.862, 0.6, 0.93), BR: rect(0.725, 0.84, 0.835, 0.915), RI: rect(0.725, 0.84, 0.735, 0.815), RV: rect(0.725, 0.84, 0.665, 0.72), RT: [[[0.712, 0.615], [0.712, 0.918]]],
    HL: [[0.5, 0.59], [0.49, 0.66], [0.62, 0.77], [0.9, 0.82], [0.9, 0.62], [0.72, 0.585]], FI: [[0.62, 0.735], [0.64, 0.757], [0.88, 0.8], [0.88, 0.772]], DRL: [[[0.505, 0.605], [0.505, 0.655], [0.615, 0.745]]], eyes: [[0.61, 0.655, 1.15], [0.735, 0.665, 1.15]] },
};
// Draws the tail and the nose. Units are metres on the car: x outwards from the middle, y up.
const faces = {}; // cars with the same nose and tail share their paint
function facePaint(dy, B) { return faces[B.kind] ??= paintFace(dy, B); }
function paintFace(dy, own) {
  const W = 1536, H = 768, k = W / 1.8, top = 1.14 + dy, PLATE = { hatch: '4827 LKD', suv: '7315 MBR', van: '2068 LTV', saloon: '9046 KZT', ev: '3391 MSW', city: '6152 JFP', estate: '1874 KRN' }[own.kind];
  const layer = (w = W) => { const c = document.createElement('canvas'); c.width = w; c.height = w / 2; const g = c.getContext('2d'); g.scale(w / W, w / W); return [c, g]; };
  const both = (g, fn) => { for (const m of [1, -1]) { g.save(); g.translate(W / 2, (top) * k); g.scale(m * k, -k); fn(g, m); g.restore(); } };
  const poly = (g, raw, r = 0.012) => { const pts = raw.map(([x, y]) => [x === 0 ? -0.06 : x, y]); g.beginPath(); // halves overlap in the middle
    const n = pts.length; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; if (!i) g.moveTo((pts[n - 1][0] + a[0]) / 2, (pts[n - 1][1] + a[1]) / 2); g.arcTo(a[0], a[1], b[0], b[1], r); } g.closePath(); };
  const Y = (pts) => pts.map(([x, y]) => [x, y + dy]);
  const make = (draw) => {
    const [c, g] = layer(), [mc, m] = layer(768), [ec, e] = layer(768); e.fillStyle = '#000'; e.fillRect(0, 0, W, H); m.fillStyle = 'rgb(0,90,0)'; m.fillRect(0, 0, W, H);
    // one shape on all three layers: colour, shine (roughness, metal) and light
    const put = (pts, col, { r = 0.012, ro = 0.35, me = 0, em } = {}) => { both(g, (q) => { poly(q, Y(pts), r); q.fillStyle = typeof col === 'function' ? col(q) : col; q.fill(); }); both(m, (q) => { poly(q, Y(pts), r); q.fillStyle = `rgb(0,${ro * 255 | 0},${me * 255 | 0})`; q.fill(); }); if (em) both(e, (q) => { poly(q, Y(pts), r); q.fillStyle = em; q.fill(); }); };
    const line = (pts, col, w, em, ro = 0.35, me = 0) => { const go = (q, cl) => { q.beginPath(); Y(pts).forEach((a) => q.lineTo(...a)); q.strokeStyle = cl; q.lineWidth = w; q.lineJoin = q.lineCap = 'round'; q.stroke(); }; both(g, (q) => go(q, col)); both(m, (q) => go(q, `rgb(0,${ro * 255 | 0},${me * 255 | 0})`)); if (em) both(e, (q) => go(q, em)); };
    const plate = (y) => { const px = W / 2, py = (top - y - dy) * k; g.fillStyle = '#17181a'; g.fillRect(px - 0.275 * k, py - 0.068 * k, 0.55 * k, 0.136 * k); g.fillStyle = '#f3f3ee'; g.fillRect(px - 0.262 * k, py - 0.056 * k, 0.524 * k, 0.112 * k); g.strokeStyle = '#222'; g.lineWidth = 2; g.strokeRect(px - 0.257 * k, py - 0.051 * k, 0.514 * k, 0.102 * k);
      g.fillStyle = '#1d4fa3'; g.fillRect(px - 0.262 * k, py - 0.056 * k, 0.045 * k, 0.112 * k); g.fillStyle = '#f7d417'; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.beginPath(); g.arc(px - 0.2395 * k + 12 * Math.cos(a), py - 17 + 12 * Math.sin(a), 2, 0, 7); g.fill(); } g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'bold 27px Bahnschrift, sans-serif'; g.fillText('E', px - 0.2395 * k, py + 36); g.fillStyle = '#16171a'; g.font = 'bold 82px Bahnschrift, sans-serif'; g.fillText(PLATE, px + 0.022 * k, py + 29, 0.42 * k); };
    const badge = (y) => { const px = W / 2, py = (top - y - dy) * k; for (const [r, cl] of [[0.043, '#e2e5e7'], [0.036, '#20242a'], [0.03, '#d6dadd'], [0.025, '#20242a']]) { g.fillStyle = cl; g.beginPath(); g.arc(px, py, r * k, 0, 7); g.fill(); } g.strokeStyle = '#eef0f1'; g.lineWidth = 6; g.lineJoin = 'round'; g.beginPath(); g.moveTo(px - 13, py + 9); g.lineTo(px - 5, py - 9); g.lineTo(px + 2, py + 3); g.lineTo(px + 7, py - 4); g.lineTo(px + 14, py + 9); g.stroke(); };
    draw({ g, m, e, put, line, plate, badge }); const t = [c, mc, ec].map((q, i) => { const o = texture(q, { srgb: i !== 1, repeat: false }); o.anisotropy = 16; return o; });
    const D = g.getImageData(0, 0, W, H).data, seen = (u0, u1, v0, v1) => { const a = Math.max(0, Math.min(u0, u1) * W | 0), b = Math.min(W - 1, Math.max(u0, u1) * W | 0), c = v0 * H | 0, d = Math.min(H - 1, v1 * H | 0); for (let y = c; y <= d; y += 2) for (let x = a; x <= b; x += 2) if (D[(y * W + x) * 4 + 3]) return true; return false; };
    const mat = new THREE.MeshPhysicalMaterial({ map: t[0], roughnessMap: t[1], metalnessMap: t[1], emissiveMap: t[2], emissive: 0xffffff, emissiveIntensity: 1, roughness: 1, metalness: 1, clearcoat: 0.6, clearcoatRoughness: 0.08, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); mat.seen = seen; return mat;
  };
  const X = FACE[own.kind], { RL, BR, RI, RV, RT, HL, FI, DRL, eyes } = X, ends = (pts, k) => [Math.min(...pts.map((q) => q[k])), Math.max(...pts.map((q) => q[k]))];
  const tail = make(({ g, put, line, plate, badge }) => {
    line([[0, 0.985], [0.6, 0.98], [0.6, 0.7], [0.56, 0.655], [0, 0.65]], 'rgba(10,10,12,.85)', 0.007, null, 0.9); // tailgate gap
    line([[0.6, 0.655], [0.9, 0.665]], 'rgba(10,10,12,.8)', 0.007, null, 0.9);
    put([[0, 0.24], [0, 0.43], [0.52, 0.43], [0.6, 0.4], [0.9, 0.4], [0.9, 0.24]], '#1b1c1e', { ro: 0.75, r: 0.02 }); line([[0, 0.425], [0.515, 0.425]], '#55585b', 0.004); // lower bumper
    put([[0.6, 0.44], [0.6, 0.475], [0.8, 0.485], [0.8, 0.45]], '#8c1410', { ro: 0.15, em: '#160201' }); // reflectors
    if (!own.ev) put([[0.36, 0.3], [0.36, 0.345], [0.5, 0.345], [0.5, 0.3]], '#aeb2b5', { ro: 0.22, me: 0.9 }); if (!own.ev) put([[0.373, 0.31], [0.373, 0.335], [0.487, 0.335], [0.487, 0.31]], '#060606', { ro: 0.9 }); // exhaust trims
    put(RL.map(([x, y]) => [x + (x > 0 && x < ends(RL, 0)[0] + 0.05 ? -0.007 : 0), y + (y > (ends(RL, 1)[0] + ends(RL, 1)[1]) / 2 ? 0.007 : -0.007)]), '#0b0b0d', { ro: 0.8, r: 0.02 });
    put(RL, (q) => { const f = q.createLinearGradient(0.5, 0, 0.88, 0); f.addColorStop(0, '#35070a'); f.addColorStop(0.5, '#6e0b0c'); f.addColorStop(1, '#8d0f0f'); return f; }, { r: 0.018, ro: 0.08, em: '#150101' });
    const slats = (pts, col) => { const [a, b] = ends(pts, 0), [c, d] = ends(pts, 1); if (b - a > d - c) for (let x = a + 0.012; x < b - 0.004; x += 0.0125) line([[x, c + 0.005], [x, d - 0.007]], col, 0.0025); else for (let y = c + 0.012; y < d - 0.004; y += 0.0125) line([[a + 0.005, y], [b - 0.005, y]], col, 0.0025); };
    put(BR, '#b3140f', { ro: 0.1, r: 0.008, em: '#2a0302' }); slats(BR, 'rgba(60,0,0,.55)');
    put(RI, '#6e3a0e', { ro: 0.1, r: 0.008, em: '#120700' }); slats(RI, 'rgba(90,40,0,.45)');
    put(RV, '#d9dde0', { ro: 0.06, r: 0.008, me: 0.3, em: '#101112' }); slats(RV, 'rgba(90,96,102,.4)');
    for (const q of RT) line(q, '#ff4534', 0.0095, '#ff2a18', 0.1); // tail light tubes, always on
    if (!X.wide) line([[0, 0.805], [0.26, 0.805]], '#c9cdd0', 0.012, null, 0.2, 0.95); plate(0.725); badge(X.wide ? 0.95 : 0.895);
    g.fillStyle = '#878d92'; g.font = 'bold 30px Bahnschrift, sans-serif'; g.textAlign = 'left'; g.fillText('V I L L A R', W / 2 - 0.45 * k, (top - (X.wide ? 0.785 : 0.865) - dy) * k); g.textAlign = 'right'; g.fillText(own.badge, W / 2 + 0.45 * k, (top - (X.wide ? 0.785 : 0.865) - dy) * k);
  });
  const nose = make(({ put, line, plate, badge }) => {
    put([[0, 0.24], [0, 0.415], [0.5, 0.415], [0.56, 0.36], [0.9, 0.33], [0.9, 0.24]], '#141517', { ro: 0.75, r: 0.025 }); for (let y = 0.32; y < 0.4; y += 0.022) line([[0, y], [0.47, y]], '#34373a', 0.005);
    put([[0.6, 0.38], [0.6, 0.47], [0.78, 0.5], [0.8, 0.39]], '#17181a', { ro: 0.7, r: 0.02 }); put([[0.655, 0.405], [0.655, 0.455], [0.725, 0.46], [0.725, 0.405]], '#cfd6db', { r: 0.02, ro: 0.05, me: 0.4 }); // fog lamps
    if (X.grille === 'bar') line([[0, 0.69], [0.42, 0.682]], '#eef4f8', 0.011, '#cfe4ff', 0.1); // an electric car needs no grille, only a light bar
    else if (X.grille === 'tall') { put([[0, 0.55], [0, 0.725], [0.4, 0.72], [0.43, 0.69], [0.36, 0.55]], '#d3d7da', { ro: 0.15, me: 0.95, r: 0.02 }); put([[0, 0.56], [0, 0.715], [0.392, 0.71], [0.418, 0.688], [0.352, 0.56]], '#0e0f11', { ro: 0.5, r: 0.018 }); for (let x = 0.03; x < 0.37; x += 0.036) line([[x * 0.94, 0.566], [x, 0.706]], '#4e5357', 0.0065, null, 0.3, 0.8); }
    else if (X.grille === 'slim') { put([[0, 0.6], [0, 0.65], [0.39, 0.645], [0.36, 0.6]], '#101113', { ro: 0.5, r: 0.012 }); line([[0, 0.625], [0.38, 0.625]], '#c6cace', 0.006, null, 0.15, 0.95); }
    else if (X.grille === 'smile') { put([[0, 0.555], [0, 0.6], [0.3, 0.612], [0.42, 0.66], [0.4, 0.6], [0.3, 0.565]], '#101113', { ro: 0.5, r: 0.014 }); line([[0, 0.605], [0.3, 0.617], [0.42, 0.664]], '#d3d7da', 0.007, null, 0.15, 0.95); }
    else { put([[0, 0.565], [0, 0.66], [0.43, 0.65], [0.44, 0.61], [0.4, 0.565]], '#101113', { ro: 0.5, r: 0.014 }); for (const y of [0.588, 0.61, 0.632]) line([[0, y], [0.41, y]], '#5d6266', 0.005, null, 0.3, 0.8); line([[0, 0.66], [0.435, 0.653], [0.445, 0.612]], '#d3d7da', 0.008, null, 0.15, 0.95); }
    put(HL.map(([x, y]) => [x + (x < 0.5 ? -0.006 : 0), y + (y > (ends(HL, 1)[0] + ends(HL, 1)[1]) / 2 ? 0.007 : -0.007)]), '#0b0c0e', { ro: 0.7, r: 0.018 });
    put(HL, (q) => { const f = q.createLinearGradient(0.45, 0, 0.88, 0); f.addColorStop(0, '#23272b'); f.addColorStop(0.6, '#4b5258'); f.addColorStop(1, '#2b3034'); return f; }, { r: 0.016, ro: 0.05 });
    for (const [x, y, z = 1] of eyes) { const ring = (r, c, em, ro, me) => put(Array.from({ length: 16 }, (_, i) => [x + r * Math.cos(i * Math.PI / 8), y + r * Math.sin(i * Math.PI / 8)]), c, { r: r * 0.2, em, ro, me }); ring(0.036 * z, '#c2c7cb', null, 0.12, 0.9); ring(0.029 * z, '#17191c', null, 0.1, 0); ring(0.021 * z, '#dfe8ee', '#a9b2b8', 0.03, 0.2); }
    for (const q of DRL) line(q, '#f4f8fb', 0.0085, '#eaf2ff', 0.1); // daytime lights
    put(FI, '#5a3712', { r: 0.004, ro: 0.1, em: '#0d0500' });
    plate(0.487); badge(X.grille === 'tall' ? 0.77 : X.grille === 'bar' ? 0.735 : 0.7);
  });
  // What each lamp adds when it is lit: the lens itself and a soft glow round it.
  const glow = (list, power = 2.6) => { const [c, g] = layer(768); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); for (const [pts, core, halo] of list) { both(g, (q) => { q.globalCompositeOperation = 'lighter'; const xs = pts.map((a) => a[0]), ys = pts.map((a) => a[1] + dy), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, R = 0.17, f = q.createRadialGradient(cx, cy, 0, cx, cy, R); f.addColorStop(0, halo); f.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = f; q.fillRect(cx - R, cy - R, 2 * R, 2 * R); }); both(g, (q) => { poly(q, Y(pts), 0.008); q.fillStyle = core; q.fill(); }); }
    const map = texture(c, { srgb: true, repeat: false }); map.anisotropy = 16; return new THREE.MeshBasicMaterial({ map, color: new THREE.Color(power, power, power), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); };
  const mid = (pts) => { const [a, b] = ends(pts, 0), [c, d] = ends(pts, 1); return [Math.min(0.76, (a + b) / 2 + 0.03), (c + d) / 2]; };
  return { tail, nose, mid: [mid(RI), mid(FI)], brake: glow([[BR, '#ff0d05', 'rgba(150,4,2,.55)']]), reverse: glow([[RV, '#ffffff', 'rgba(150,155,165,.5)']]), rearInd: glow([[RI.map(([x, y]) => [x, y + 0.012 * Math.sign(y - (ends(RI, 1)[0] + ends(RI, 1)[1]) / 2)]), '#ff7a08', 'rgba(170,62,2,.7)']], 6), frontInd: glow([[FI, '#ff7a08', 'rgba(170,62,2,.7)']], 6) };
}
// A tyre with a rounded shoulder, an alloy rim with real spokes and a brake disc behind them. Both sides are alike,
// so one wheel fits all four corners.
// Number plates. The car's own skin has one number per model; this lays another over it, one of 32, picked by where a car
// is parked or by the `num` built into a moving car's plate.
export const PLATES = 32, plateOf = (x, z) => (Math.floor(Math.abs(x) * 7) + Math.floor(Math.abs(z) * 13)) % PLATES;
let plateM_; export function plateM() {
  if (plateM_) return plateM_; const CW = 512, CH = 110, abc = 'BCDFGHJKLMNPRSTVWXYZ';
  const map = texture(canvas(CW * 4, CH * 8, (g) => { for (let i = 0; i < PLATES; i++) {
    const x = (i % 4) * CW, y = (i >> 2) * CH, n = (i * 2741 + 1386) % 10000, l = [i * 7 + 8, i * 11 + 3, i * 3 + 5].map((q) => abc[q % 20]).join(''); g.fillStyle = '#f3f3ee'; g.fillRect(x, y, CW, CH); g.strokeStyle = '#222'; g.lineWidth = 3; g.strokeRect(x + 5, y + 5, CW - 10, CH - 10);
    g.fillStyle = '#1b3f94'; g.fillRect(x + 7, y + 7, 46, CH - 14); g.fillStyle = '#f4d23c'; for (let k = 0; k < 12; k++) { g.beginPath(); g.arc(x + 30 + 13 * Math.cos(k * 0.5236), y + 34 + 13 * Math.sin(k * 0.5236), 2.4, 0, 7); g.fill(); } g.fillStyle = '#fff'; g.font = 'bold 32px Bahnschrift, sans-serif'; g.textAlign = 'center'; g.fillText('E', x + 30, y + 92);
    g.fillStyle = '#17181a'; g.font = 'bold 88px Bahnschrift, sans-serif'; g.fillText(`${String(n).padStart(4, '0')} ${l}`, x + 282, y + 87, 432);
  } }), { repeat: false }); map.anisotropy = 16;
  const m = plateM_ = new THREE.MeshStandardMaterial({ map, roughness: 0.35 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute float num; varying float vNum; varying vec2 vPl;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vPl = uv; vNum = num;\n#ifdef USE_INSTANCING\n vNum = mod(floor(abs(instanceMatrix[3].x) * 7.) + floor(abs(instanceMatrix[3].z) * 13.), ${PLATES}.);\n#endif`);
    s.fragmentShader = 'varying float vNum; varying vec2 vPl;\n' + s.fragmentShader.replace('#include <map_fragment>', 'if (vPl.x < 0. || vPl.x > 1. || vPl.y < 0. || vPl.y > 1.) discard; float pn = floor(vNum + .5); vec2 pu = vec2((mod(pn, 4.) + vPl.x) / 4., 1. - (floor(pn / 4.) + 1. - vPl.y) / 8.); diffuseColor *= textureGrad(map, pu, dFdx(vPl) / vec2(4., 8.), dFdy(vPl) / vec2(4., 8.));');
  }; m.customProgramCacheKey = () => 'plate'; return m;
}

let wheelM_; const wheelM = () => { if (wheelM_) return wheelM_; const m = wheelM_ = new THREE.MeshStandardMaterial({ vertexColors: true }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n float shiny = step(.1, vColor.r); metalnessFactor = .78 * shiny; roughnessFactor = mix(.9, .3, shiny);'); }; m.customProgramCacheKey = () => 'wheel'; return m; };
export function wheel(style = 'spokes', R = 0.31) {
  const lathe = (pts, n) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n).rotateZ(Math.PI / 2), mirrorY = (p) => [...p.map(([r, y]) => [r, -y]), ...[...p].reverse()], rim = [], dark = [], big = style === 'steel' ? 0.2 : 0.236;
  const tyre = lathe(mirrorY([[big, 0.088], [big + 0.014, 0.1], [big + 0.05, 0.105], [0.287, 0.099], [0.303, 0.084], [0.31, 0.06]]), 28);
  rim.push(...[1, -1].map((k) => { const g = lathe((k > 0 ? (q) => q : (q) => q.reverse())([[big - 0.022, 0.055 * k], [big - 0.012, 0.092 * k], [big + 0.004, 0.097 * k], [big + 0.004, 0.086 * k]]), 28); return g; }));
  const bar = (pts, x0, x1) => { const sh = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))); return new THREE.ExtrudeGeometry(sh, { depth: x1 - x0 - 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, steps: 1 }).translate(0, 0, x0 + 0.004); };
  const spokes = (n, pts, x0 = 0.06, x1 = 0.088, add = 0) => { for (let i = 0; i < n; i++) rim.push(bar(pts, x0, x1).rotateZ(i * 2 * Math.PI / n + add).rotateY(Math.PI / 2), bar(pts, x0, x1).rotateZ(i * 2 * Math.PI / n + add).rotateY(-Math.PI / 2)); }, e = big - 0.014;
  if (style === 'steel') { rim.push(lathe(mirrorY([[0.001, 0.092], [0.05, 0.09], [0.12, 0.078], [e, 0.085]]).slice(4), 24), lathe(mirrorY([[0.001, 0.092], [0.05, 0.09], [0.12, 0.078], [e, 0.085]]).slice(0, 4), 24)); for (let i = 0; i < 10; i++) for (const k of [1, -1]) dark.push(new THREE.CircleGeometry(0.014, 8).scale(1, 1.6, 1).translate(0, 0.142, 0.0835).rotateZ(i * Math.PI / 5).rotateY(k * Math.PI / 2)); }
  else if (style === 'five') spokes(5, [[-0.03, 0.02], [-0.052, e], [-0.02, e], [0, 0.09], [0.02, e], [0.052, e], [0.03, 0.02]]);
  else if (style === 'aero') spokes(5, [[-0.03, 0.03], [-0.105, e * 0.9], [-0.06, e], [0.03, e], [0.028, 0.03]], 0.07, 0.09);
  else if (style === 'twin') spokes(7, [[-0.02, 0.03], [-0.03, e], [-0.011, e], [-0.002, 0.06], [0.011, e], [0.03, e], [0.02, 0.03]]);
  else spokes(10, [[-0.013, 0.03], [-0.017, e], [0.012, e], [0.011, 0.03]]);
  if (style !== 'steel') { rim.push(new THREE.CylinderGeometry(0.046, 0.05, 0.184, 14).rotateZ(Math.PI / 2)); dark.push(new THREE.CylinderGeometry(0.022, 0.022, 0.19, 10).rotateZ(Math.PI / 2)); }
  dark.push(new THREE.CylinderGeometry(big - 0.004, big - 0.004, 0.07, 20).rotateZ(Math.PI / 2)); const disc = new THREE.CylinderGeometry(0.15, 0.15, 0.086, 20).rotateZ(Math.PI / 2);
  const parts = [tyre, merge(rim), merge(dark), disc], g = merge(parts); let at = 0; parts.forEach((q, i) => { const n = q.index ? q.index.count : q.attributes.position.count; at += n; }); g.scale(1, R / 0.31, R / 0.31);
  // Rubber, metal and shadow are colours on one shape, so a wheel is drawn in one go; the light parts are the metal ones.
  const metal = style === 'five' ? 0x7d8286 : 0xa4a9ad, dye = (g, parts, cols) => { const out = []; parts.forEach((q, i) => { const c = new THREE.Color(cols[i]); for (let n = q.attributes.position.count; n > 0; n--) out.push(c.r, c.g, c.b); }); g.setAttribute('color', new THREE.Float32BufferAttribute(out, 3)); return g; };
  const plate = [1, -1].map((k) => new THREE.CircleGeometry(big, 12).rotateY(k * Math.PI / 2).translate(k * 0.102, 0, 0)), roll = new THREE.CylinderGeometry(0.31, 0.31, 0.2, 14).rotateZ(Math.PI / 2), easy = [roll, ...plate]; // from far away
  return { g: dye(g, parts, [0x1b1b1d, metal, 0x151617, 0x77797c]), far: dye(merge(easy), easy, [0x1b1b1d, 0x6d7073, 0x6d7073]).scale(1, R / 0.31, R / 0.31), m: wheelM() };
}

// ---- house fronts
export function facade() { // four by four window bays; walls stay white so each house can tint them
  const N = 1024, B = 256, col = canvas(N, N, () => {}), hei = canvas(N, N, () => {}), orm = canvas(N, N, () => {}), room = canvas(N, N, () => {}), [c, h, o, w] = [col, hei, orm, room].map((k) => k.getContext('2d'));
  w.fillStyle = '#000'; w.fillRect(0, 0, N, N); c.fillStyle = '#fbfaf6'; c.fillRect(0, 0, N, N); h.fillStyle = '#a0a0a0'; h.fillRect(0, 0, N, N); o.fillStyle = 'rgb(255,235,0)'; o.fillRect(0, 0, N, N); speckle(c, N, N, 30000, 0.055, 3); speckle(h, N, N, 40000, 0.12, 3);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = i * B, y = j * B, sh = rnd(), blind = [0.12, 0.3, 0.55, 1][Math.floor(rnd() * 4)], tint = ['#5b6f5c', '#e6e1d4', '#7b5a41', '#d9d5c8'][Math.floor(rnd() * 4)], R = (k, s, a, b, w, d) => { k.fillStyle = s; k.fillRect(x + a, y + b, w, d); };
    R(c, 'rgba(120,112,98,.2)', 0, 250, 256, 6); R(h, '#c4c4c4', 0, 248, 256, 8); // floor band
    R(c, '#e2ddd0', 62, 26, 132, 222); R(h, '#d8d8d8', 62, 26, 132, 222); R(c, 'rgba(60,54,46,.35)', 62, 26, 132, 3); // stone surround
    R(h, '#101010', 76, 40, 104, 208); R(c, '#3a332b', 76, 40, 104, 208);
    const g = c.createLinearGradient(0, y + 40, 0, y + 246); g.addColorStop(0, '#0f1519'); g.addColorStop(1, sh < 0.25 ? '#5b4a33' : '#2a363c'); R(c, g, 82, 46, 92, 200); R(o, 'rgb(255,22,0)', 82, 46, 92, 200);
    if (sh > 0.35) { R(c, 'rgba(226,220,206,.5)', 82, 46, 24, 200); R(c, 'rgba(226,220,206,.5)', 150, 46, 24, 200); }
    for (const a of [80, 125, 170]) { R(c, '#e9e5da', a, 44, 6, 204); R(h, '#4a4a4a', a, 44, 6, 204); R(o, 'rgb(255,130,0)', a, 44, 6, 204); } R(c, '#e9e5da', 80, 186, 96, 5); R(c, '#e9e5da', 80, 240, 96, 6);
    R(w, '#000', 78, 40, 100, 210); { const q = w.createLinearGradient(0, y + 46, 0, y + 246); q.addColorStop(0, '#ffe2ae'); q.addColorStop(1, '#c98a45'); R(w, q, 86, 46, 84, 196); if (sh > 0.35) { R(w, 'rgba(90,60,30,.45)', 86, 46, 20, 196); R(w, 'rgba(90,60,30,.45)', 150, 46, 20, 196); } for (const a of [125]) R(w, '#1a120a', a, 44, 6, 204); R(w, '#1a120a', 80, 186, 96, 5); R(w, '#1a1208', 82, 44, 92, 200 * blind); } // the room behind, for the evening
    const bh = 200 * blind; R(c, tint, 82, 44, 92, bh); R(o, 'rgb(255,170,0)', 82, 44, 92, bh); R(h, '#505050', 82, 44, 92, bh); for (let q = 0; q < bh; q += 6) { R(c, 'rgba(0,0,0,.3)', 82, 44 + q, 92, 2); R(h, '#2c2c2c', 82, 44 + q, 92, 2); }
    R(c, 'rgba(10,10,14,.42)', 76, 40, 104, 12); R(c, 'rgba(10,10,14,.22)', 76, 52, 104, 8); R(c, 'rgba(10,10,14,.3)', 76, 40, 6, 208); // shade from the reveal
    for (let q = 0; q < 5; q++) R(c, `rgba(96,84,66,${0.03 + rnd() * 0.07})`, 60 + rnd() * 136, 0, 2 + rnd() * 6, 22);
  }
  const m = grime(new THREE.MeshStandardMaterial({ map: texture(col), normalMap: normalFrom(hei, 2.4), roughnessMap: texture(orm, { srgb: false }), emissiveMap: texture(room), emissive: 0xffffff, emissiveIntensity: 0, metalness: 0, roughness: 1 }), { scale: 0.12, lo: 0.8, hi: 1.05, foot: 1 });
  const before = m.onBeforeCompile; m.onBeforeCompile = (s) => { before(s); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { vec2 wc = floor(vEmissiveMapUv * 4.) + floor(vGw.xz / 12.); float r = fract(sin(dot(wc, vec2(12.9898, 78.233))) * 43758.5453); totalEmissiveRadiance *= step(.56, r) * (.35 + r) * mix(vec3(1.), vec3(.8, .95, 1.25), step(.9, r)); }'); }; // some rooms are lit, some are not
  return m;
}
export const SHOPS = [['PANADERÍA', '#7d2a22'], ['FARMACIA', '#1d6242'], ['CAFÉ BAR', '#27405e'], ['FRUTERÍA', '#75561f'], ['LIBRERÍA', '#3c3a4c'], ['PELUQUERÍA', '#7a3d56'], ['FERRETERÍA', '#4b4e50'], ['ÓPTICA', '#1f5c66']];
export function shopfront() {
  const N = 8, W = 4096, H = 512, B = 512, col = canvas(W, H, () => {}), orm = canvas(W, H, () => {}), glow = canvas(W, H, () => {}), hei = canvas(W, H, () => {}), [c, o, e, h] = [col, orm, glow, hei].map((k) => k.getContext('2d'));
  c.fillStyle = '#d8d2c4'; c.fillRect(0, 0, W, H); o.fillStyle = 'rgb(255,225,0)'; o.fillRect(0, 0, W, H); e.fillStyle = '#000'; e.fillRect(0, 0, W, H); h.fillStyle = '#bbb'; h.fillRect(0, 0, W, H); speckle(c, W, H, 40000, 0.1, 3);
  for (let i = 0; i < N; i++) {
    const X = i * B, [name, t] = SHOPS[i], R = (k, s, a, b, w, d) => { k.fillStyle = s; k.fillRect(X + a, b, w, d); };
    R(c, '#aaa395', 0, 440, B, 72); R(c, 'rgba(0,0,0,.25)', 0, 438, B, 3); R(c, '#cfc8b8', 0, 0, B, 26); R(c, 'rgba(0,0,0,.3)', 0, 26, B, 4);
    // house door
    R(h, '#222', 26, 120, 84, 392); R(c, '#4b3626', 26, 120, 84, 392); for (const y of [140, 270, 400]) { R(c, '#5d4431', 38, y, 60, 104); R(c, 'rgba(0,0,0,.35)', 38, y, 60, 4); R(h, '#555', 38, y, 60, 104); } R(c, '#c9a45a', 98, 330, 6, 18);
    // shop window with things in it
    R(h, '#111', 142, 136, 346, 330); R(c, t, 134, 128, 362, 346); const g = c.createLinearGradient(0, 146, 0, 456); g.addColorStop(0, '#191612'); g.addColorStop(1, '#4a3b28'); R(c, g, 150, 146, 330, 312); R(o, 'rgb(255,16,0)', 150, 146, 330, 312); const l = e.createLinearGradient(0, 146, 0, 456); l.addColorStop(0, '#5a4525'); l.addColorStop(1, '#15100a'); R(e, l, 150, 146, 200, 312);
    if ([1, 2, 5, 7].includes(i)) { // a lit room instead of shelves: counter, lamps, a poster
      R(c, '#6b5a45', 150, 392, 200, 66); R(c, 'rgba(255,240,210,.22)', 150, 392, 200, 5); R(c, `hsl(${rnd() * 360},25%,62%)`, 172, 214, 56, 84); R(c, 'rgba(255,255,255,.35)', 180, 224, 40, 26);
      for (const x of [196, 262, 326]) { R(c, '#1b1713', x, 146, 2, 40); c.fillStyle = '#ffe2a8'; c.beginPath(); c.arc(X + x + 1, 192, 8, 0, 7); c.fill(); e.fillStyle = '#ffcf80'; e.beginPath(); e.arc(X + x + 1, 192, 9, 0, 7); e.fill(); }
    } else for (const y of [262, 338, 414]) { R(c, '#7a6040', 150, y, 200, 6); for (let x = 154; x < 338; x += 13 + rnd() * 12) { const z = 16 + rnd() * 40, q = `hsl(${rnd() * 360},${22 + rnd() * 30}%,${30 + rnd() * 34}%)`; R(c, q, x, y - z, 10, z); } }
    R(c, '#25211d', 362, 146, 118, 312); R(c, 'rgba(90,74,50,.5)', 374, 160, 94, 284); R(c, '#c8c8c6', 384, 280, 5, 70); for (const a of [150, 350, 476]) { R(c, t, a, 140, 8, 324); R(o, 'rgb(255,120,0)', a, 140, 8, 324); }
    R(c, 'rgba(220,232,240,.09)', 190, 146, 60, 312); R(c, 'rgba(0,0,0,.45)', 150, 146, 330, 14);
    // sign
    R(c, t, 128, 58, 374, 62); R(h, '#fff', 128, 58, 374, 62); R(c, 'rgba(255,255,255,.14)', 128, 58, 374, 3); R(c, 'rgba(0,0,0,.4)', 128, 118, 374, 6); c.fillStyle = '#f5efe0'; c.font = 'bold 44px Bahnschrift, sans-serif'; c.textAlign = 'center'; c.fillText(name, X + 315, 105);
  }
  const f = (k, s) => texture(k, { srgb: s }), m = grime(new THREE.MeshStandardMaterial({ map: f(col, true), roughnessMap: f(orm, false), normalMap: normalFrom(hei, 1.5), emissiveMap: f(glow, true), emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 1, metalness: 0 }), { scale: 0.3, lo: 0.82, hi: 1.04, foot: 1 }); return m;
}
export const bars = (g) => { g.clearRect(0, 0, 256, 128); g.fillStyle = '#1d1f21'; g.fillRect(0, 2, 256, 8); g.fillRect(0, 112, 256, 7); for (let x = 2; x < 256; x += 14) g.fillRect(x, 4, 4, 112); };

export function flare() { const c = canvas(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#fff'); r.addColorStop(0.18, 'rgba(255,255,255,.5)'); r.addColorStop(0.5, 'rgba(255,255,255,.1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }); return new THREE.CanvasTexture(c); }
