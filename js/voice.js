// The examiner's and the satnav's voice, using the voices built into Windows or the browser. The Spanish text is
// always read by a Spanish voice and the English by an English one, never the other way round.
// Edge also has natural voices, which come over the internet: they are used first, with the built-in ones in reserve.
const synth = window.speechSynthesis, HOME = { es: ['es-ES'], en: ['en-GB', 'en-US'] };
const pick = { es: '', en: '', rate: 1, level: 0.5 }, failed = new Map(); let all = [], turn = 0, timer = 0, since = 0;
export const natural = (v) => /natural/i.test(v.name);
const good = (v) => (natural(v) ? 4 : /google/i.test(v.name) ? 2 : 0), usable = (v) => v.localService || (navigator.onLine !== false && (failed.get(v.name) || 0) < 2);
export const voicesFor = (k) => { const v = all.filter((x) => x.lang.replace('_', '-').startsWith(k)), near = v.filter((x) => HOME[k].includes(x.lang.replace('_', '-'))); return near.length ? near : v; };
export const voiceFor = (k) => {
  const score = (v) => good(v) + (v.lang.replace('_', '-') === HOME[k][0] ? 1 : 0) + (v.name === pick[k] ? 10 : 0), v = voicesFor(k), ready = v.filter(usable);
  return (ready.length ? ready : v).reduce((a, b) => (!a || score(b) > score(a) ? b : a), null);
};
export const setVoice = (o) => Object.assign(pick, o);
export const label = (v) => `${v.name.replace(/^Microsoft /, '').replace(/ Online \(Natural\)/, '').replace(/ - .*/, '')}${natural(v) ? ', natural' : ''}${v.lang.endsWith('US') && !/US/.test(v.name) ? ', American' : ''}`;
export const onVoices = (f) => { f(); synth?.addEventListener?.('voiceschanged', f); };
if (synth) onVoices(() => { all = synth.getVoices() || []; });
window.addEventListener('online', () => failed.clear());
export const hasVoice = (which) => (which === 'both' ? ['es', 'en'] : [which]).every((k) => !k || voiceFor(k));

// What is written on screen is not what a person would say: units, button names, road numbers and symbols in full.
const ROMAN = { II: 'segundo', III: 'tercero', IV: 'cuarto', VI: 'sexto', XII: 'doce', XIII: 'trece', XXIII: 'veintitrés' };
const BOTH = [[/[△□○✕→←↑↓·"“”]/g, ' '], [/\b([A-Z])([A-Z]?)-(\d+)\b/g, (_, a, b, n) => `${a} ${b ? `${b} ` : ''}${n}`], [/\b(\d+)([A-Z])\b/g, '$1 $2'], [/\b([LR])([1-3])\b/g, '$1 $2'], [/\s*[(:;]\s*/g, ', '], [/\)/g, '']];
const EN = [[/\bkm\/h\b/g, 'kilometres an hour'], [/\bmph\b/g, 'miles an hour'], [/(\d) ?km\b/g, '$1 kilometres'], [/(\d) ?m\b/g, '$1 metres'], [/(\d) ?min\b/g, '$1 minutes'], [/\b1 (kilometre|metre|mile|minute)s\b/g, '1 $1'],
  [/\bfor D\b/g, 'for Drive'], [/\bfor R\b/g, 'for Reverse'], [/\bfor P\b/g, 'for Park'], [/\bD-pad (left|right|up|down)\b/g, '$1 on the direction pad'], [/\bD-pad\b/g, 'direction pad'], [/\bSTOP\b/g, 'stop'], [/\bC\/ ?/g, ''], [/\bDra?\. /g, 'Doctor '], [/\s*\/\s*/g, ' or ']];
const ES = [[/\bkm\/h\b/g, 'kilómetros por hora'], [/(\d) ?km\b/g, '$1 kilómetros'], [/(\d) ?m\b/g, '$1 metros'], [/(\d) ?min\b/g, '$1 minutos'], [/\bC\/ ?/g, 'calle '], [/\bAv(?:da)?\. /g, 'avenida '], [/\bDr\. /g, 'doctor '], [/\bDra\. /g, 'doctora '],
  [/\b(XXIII|XIII|XII|VI|IV|III|II)\b/g, (r) => ROMAN[r]], [/\s*\/\s*/g, ' o ']];
export const spoken = (k, text) => [...(k === 'es' ? ES : EN), ...BOTH].reduce((t, [a, b]) => t.replace(a, b), text).replace(/([.,!?])\s*,/g, '$1').replace(/\s+([.,!?])/g, '$1').replace(/\s+/g, ' ').trim();

function say(list, volume) {
  const me = ++turn; since = 0; clearTimeout(timer); synth.cancel();
  list.forEach(([k, text], i) => {
    const v = voiceFor(k), u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = pick.rate; u.volume = Math.min(1, (volume + 0.3) * 2 * pick.level); const over = () => { if (me === turn) since = 0; }; u.onend = u.onerror = over;
    u.onstart = () => { if (me === turn) since = performance.now(); };
    if (!v.localService) { // no answer from the internet: once more, then a voice that is on this PC
      const again = (n) => { if (me !== turn) return; failed.set(v.name, (failed.get(v.name) || 0) + n); say(list.slice(i), volume); };
      u.onerror = (e) => { over(); if (!/cancel|interrupt|not-allowed/.test(e.error)) again(1); }; u.onstart = () => { if (me !== turn) return; clearTimeout(timer); failed.delete(v.name); since = performance.now(); };
      if (!i) timer = setTimeout(() => again(2), 3500);
    }
    synth.speak(u);
  });
}
export function speak(which, es, en, volume = 1) { // which: '' (off), 'es', 'en' or 'both', the Spanish first
  if (!which || volume <= 0 || !pick.level || !synth) return;
  const list = [['es', es], ['en', en]].filter(([k, t]) => t && voiceFor(k) && (which === 'both' || which === k)).map(([k, t]) => [k, spoken(k, t)]);
  if (list.length) say(list, volume); else hush();
}
export const talking = () => since > 0 && performance.now() - since < 15000; // the car goes quieter meanwhile
export const hush = () => { turn++; since = 0; clearTimeout(timer); synth?.cancel(); };
