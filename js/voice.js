// The examiner's voice, using the Spanish voice built into Windows or the browser.
let voice = null;
const find = () => { const v = window.speechSynthesis?.getVoices() || []; voice = v.find((x) => x.lang === 'es-ES') || v.find((x) => x.lang.startsWith('es')) || null; };
if (window.speechSynthesis) { find(); speechSynthesis.addEventListener?.('voiceschanged', find); }
export const hasSpanish = () => !!voice;
export function speak(text, volume = 1) {
  if (!voice || volume <= 0) return; // never read Spanish out with an English voice
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.voice = voice; u.lang = voice.lang; u.rate = 0.95; u.volume = Math.min(1, volume + 0.3); speechSynthesis.speak(u);
}
export const hush = () => window.speechSynthesis?.cancel();
