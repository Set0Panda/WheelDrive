// The examiner's and the satnav's voice, using the voices built into Windows or the browser. The Spanish text is
// always read by a Spanish voice and the English by an English one, never the other way round.
const voices = { es: null, en: null };
const find = () => { const v = window.speechSynthesis?.getVoices() || []; for (const [k, best] of [['es', 'es-ES'], ['en', 'en-GB']]) voices[k] = v.find((x) => x.lang === best) || v.find((x) => x.lang.startsWith(k)) || null; };
if (window.speechSynthesis) { find(); speechSynthesis.addEventListener?.('voiceschanged', find); }
export const hasVoice = (which) => (which === 'both' ? ['es', 'en'] : [which]).every((k) => !k || voices[k]);
const plain = (t) => t.replace(/(\d) m\b/g, '$1 metres').replace(/(\d) km\b/g, '$1 kilometres').replace(/\bC\/ /g, '');
export function speak(which, es, en, volume = 1) { // which: '' (off), 'es', 'en' or 'both', the Spanish first
  if (!which || volume <= 0 || !window.speechSynthesis) return; speechSynthesis.cancel();
  for (const [k, text] of [['es', es], ['en', en && plain(en)]]) {
    if (!text || !voices[k] || (which !== 'both' && which !== k)) continue;
    const u = new SpeechSynthesisUtterance(text); u.voice = voices[k]; u.lang = voices[k].lang; u.rate = 0.95; u.volume = Math.min(1, volume + 0.3); speechSynthesis.speak(u);
  }
}
export const hush = () => window.speechSynthesis?.cancel();
