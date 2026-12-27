// The controls as a labelled drawing. Each label is [name of the button, what it does (one or more lines), where it is].
const SOFT = '#aab4ba', KEY = '#59636a', RIM = '#2f373d', MARK = '#f4c81d';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const W = 640, SIDE = 206, ROW = 24;

function column(list, right, top, bottom) { // names and jobs down one side, spread evenly, each with a line to its button
  const tall = (l) => 19 + l[1].length * ROW, free = Math.max(8, (bottom - top - list.reduce((n, l) => n + tall(l), 0)) / Math.max(1, list.length - 1)), x = right ? W - SIDE + 8 : SIDE - 8; let y = top;
  return list.map((l) => {
    const [name, jobs, [px, py]] = l, at = y + 14, line = y + tall(l) / 2; y += tall(l) + free; const ink = jobs[0] === 'Not used' ? SOFT : '#fff';
    return `<g data-b="${l[3]}"><path d="M${right ? x - 6 : x + 6} ${line}L${px} ${py}" stroke="${MARK}" stroke-opacity=".55" stroke-width="1.5" fill="none"/><circle cx="${px}" cy="${py}" r="3.5" fill="${MARK}"/>
<text x="${x}" y="${at}" font-size="16" fill="${SOFT}" text-anchor="${right ? 'start' : 'end'}">${esc(name)}</text>${jobs.map((j, i) => `<text x="${x}" y="${at + 21 + i * ROW}" font-size="20" font-weight="700" fill="${ink}" text-anchor="${right ? 'start' : 'end'}">${esc(j)}</text>`).join('')}</g>`;
  }).join('');
}
const chart = (h, art, left, right, bottom, words) => `<svg viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(words)}" font-family="Bahnschrift, 'DIN Alternate', sans-serif">${art}${column(left, false, 4, bottom)}${column(right, true, 4, bottom)}`;
const say = (...lists) => lists.flat().map(([n, j]) => `${n}: ${j.join(', ')}`).join('. ');
const knob = (x, y, r = 8) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${KEY}"/>`, bar = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${KEY}"/>`;
const cross = (x, y) => bar(x - 5, y - 16, 10, 32) + bar(x - 16, y - 5, 32, 10);

// `job(i)` says what button i does; `pedal(axis)` what a pedal does.
export function wheelChart(job, pedal, extra) {
  const art = `<path d="M252 124 226 88q-14 30-6 66l26 8z" fill="${KEY}"/><path d="M388 124l26-36q14 30 6 66l-26 8z" fill="${KEY}"/><circle cx="320" cy="190" r="92" fill="none" stroke="${RIM}" stroke-width="20"/><path d="M315 89h10v18h-10z" fill="#3f9bff"/>
<path d="M238 166h164v44q-40 8-56 62h-52q-16-54-56-62z" fill="${RIM}"/><circle cx="320" cy="216" r="16" fill="#14171a"/>${cross(268, 184)}${knob(372, 170, 7)}${knob(358, 184, 7)}${knob(386, 184, 7)}${knob(372, 198, 7)}${bar(292, 172, 12, 6)}${bar(336, 172, 12, 6)}${bar(266, 212, 16, 7)}${bar(358, 212, 16, 7)}${bar(276, 226, 14, 7)}${bar(350, 226, 14, 7)}
${knob(304, 248, 5)}${knob(304, 262, 5)}<circle cx="336" cy="254" r="9" fill="#d5382c"/>`;
  const one = (n, i, at) => [n, job(i), at, i];
  const left = [one('Left paddle', 5, [234, 128]), one('Share', 8, [298, 175]), ['D-pad', extra.pad, [268, 184], 'pad'], one('L2', 7, [274, 215]), one('L3', 11, [283, 229]), ['+ and −', extra.volume, [304, 255], '19 20']];
  const right = [one('Right paddle', 4, [406, 128]), one('Options', 9, [342, 175]), one('Triangle', 3, [372, 170]), one('Square', 1, [358, 184]), one('Circle', 2, [386, 184]), one('Cross', 0, [372, 198]), one('R2', 6, [366, 215]), one('R3', 10, [357, 229]), ['Red dial', extra.dial, [336, 254], '21 22 23']];
  const feet = [['Clutch', pedal(1), 212], ['Brake', pedal(5), 328], ['Throttle', pedal(2), 428]];
  return `${chart(536, art, left, right, 416, say(left, right, feet.map(([n, j]) => [n, [j]])))}${feet.map(([n, j, x], k) => `<g data-axis="${[1, 5, 2][k]}"><rect x="${x - 17}" y="440" width="34" height="52" rx="5" fill="${j === n || j === 'Throttle' ? KEY : RIM}"/><text x="${x}" y="514" font-size="17" font-weight="700" fill="${j === 'Not used' ? SOFT : '#fff'}" text-anchor="middle">${esc(j === n ? n : `${n}: ${j.toLowerCase()}`)}</text></g>`).join('')}</svg>`;
}
export function padChart(job, name, extra) {
  const art = `${bar(238, 88, 48, 18)}${bar(354, 88, 48, 18)}${bar(232, 112, 62, 9)}${bar(346, 112, 62, 9)}<path d="M256 128h128q34 0 43 38l14 70q5 34-20 34-16 0-30-22l-16-24H265l-16 24q-14 22-30 22-25 0-20-34l14-70q9-38 43-38z" fill="${RIM}"/>
${knob(262, 166, 18)}${cross(292, 206)}${knob(348, 206, 18)}${knob(380, 150, 9)}${knob(363, 167, 9)}${knob(397, 167, 9)}${knob(380, 184, 9)}${bar(299, 158, 13, 8)}${bar(328, 158, 13, 8)}`;
  const one = (i, at) => [name(i), job(i), at, i];
  const left = [[name(6), ['Brake'], [262, 97], 6], one(4, [262, 116]), one(8, [305, 162]), ['Left stick', ['Steer'], [262, 166], 'ls'], ['D-pad', extra.pad, [292, 206], '12 13 14 15']];
  const right = [[name(7), ['Throttle'], [378, 97], 7], one(5, [378, 116]), one(9, [335, 162]), one(3, [380, 150]), one(2, [363, 167]), one(1, [397, 167]), one(0, [380, 184]), ['Right stick', ['Look around'], [348, 206], 'rs']];
  return `${chart(410, art, left, right, 400, say(left, right))}</svg>`;
}

// Lights up the labels of what is being pressed, for a moment longer than the press, as the dial only gives short clicks.
export function lightUp(svg, pad, dpad, now) {
  const down = (i) => !!pad.buttons[i]?.pressed || (pad.buttons[i]?.value ?? 0) > 0.3, stick = (a) => Math.hypot(pad.axes[a] ?? 0, pad.axes[a + 1] ?? 0) > 0.35;
  for (const g of svg.querySelectorAll('[data-b], [data-axis]')) {
    const b = g.dataset.b, on = b == null ? (pad.axes[g.dataset.axis] ?? 1) < 0.6 && pad.axes[g.dataset.axis] !== 0 : b === 'pad' ? dpad : b === 'ls' ? stick(0) : b === 'rs' ? stick(2) : b.split(' ').some((i) => down(+i));
    if (on) g.lit = now + 450; g.classList.toggle('lit', now < (g.lit || 0));
  }
}
