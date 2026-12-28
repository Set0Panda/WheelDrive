// The tutorial: chapters to take in order, each explained with a picture before you drive it, the examiner's
// phrases to listen to, and a drawing of the G29 that shows which button the first chapter means.

// ---- pictures: streets seen from above, traffic on the right
const RD = '#3b444b', LN = '#e9ecee', ME = '#f4c81d', HIM = '#8fa3b1';
const box = (body) => `<svg viewBox="0 0 480 230" aria-hidden="true"><rect width="480" height="230" fill="#20272c"/>${body}</svg>`;
const auto = (x, y, turn, fill = HIM) => `<g transform="translate(${x} ${y}) rotate(${turn})"><rect x="-11" y="-21" width="22" height="42" rx="6" fill="${fill}"/><rect x="-8" y="-10" width="16" height="8" rx="2" fill="#1c2329"/><rect x="-8" y="10" width="16" height="5" rx="2" fill="#1c2329"/></g>`; // turn 0 faces up
const way = (d, c = ME) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="5" stroke-dasharray="11 8" stroke-linecap="round" marker-end="url(#tip${c === ME ? 'Y' : 'B'})"/>`;
const TIPS = [['Y', ME], ['B', HIM]].map(([k, c]) => `<marker id="tip${k}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.4" markerHeight="3.4" orient="auto"><path d="M0 0 10 5 0 10z" fill="${c}"/></marker>`).join('');
const text = (x, y, t, fill = '#fff', size = 17) => `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" font-weight="700" text-anchor="middle" font-family="Bahnschrift, sans-serif">${t}</text>`;
const line = (x1, y1, x2, y2, w = 3, dash = '') => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${LN}" stroke-width="${w}" ${dash && `stroke-dasharray="${dash}"`}/>`;
const road = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${RD}"/>`;
const defs = `<defs>${TIPS}</defs>`;
const PICS = {
  lights: box(`${defs}${road(0, 75, 480, 80)}${road(200, 0, 80, 230)}${line(0, 115, 196, 115, 3, '14 10')}${line(284, 115, 480, 115, 3, '14 10')}${line(240, 0, 240, 72, 3, '14 10')}${line(240, 160, 240, 230)}${line(241, 158, 280, 158, 6)}${way('M260 178V130Q258 98 222 96H120')}${way('M220 48V205', HIM)}${auto(260, 200, 0, ME)}${auto(220, 26, 180)}<rect x="296" y="164" width="20" height="50" rx="5" fill="#111"/><circle cx="306" cy="174" r="6" fill="#4a1512"/><circle cx="306" cy="189" r="6" fill="#4a3a10"/><circle cx="306" cy="204" r="6" fill="#4be389"/>${text(82, 52, 'Turning left:')}${text(82, 70, 'let them go first', '#b4bbbf', 15)}`),
  giveway: box(`${defs}${road(0, 45, 480, 80)}${road(200, 125, 80, 105)}${line(0, 85, 480, 85, 3, '14 10')}${line(240, 140, 240, 230)}${line(241, 134, 280, 134, 8)}${way('M130 105H185', HIM)}${way('M350 65H295', HIM)}${auto(95, 105, 90)}${auto(385, 65, -90)}${auto(260, 164, 0, ME)}<path d="M308 152h20l14 14v20l-14 14h-20l-14-14v-20z" fill="#c1121f" stroke="#fff" stroke-width="3"/>${text(318, 181, 'STOP', '#fff', 14)}${text(96, 180, 'Stop at the line,')}${text(96, 200, 'look left, right, left', '#b4bbbf', 15)}`),
  rounds: box(`${defs}${road(200, 0, 80, 230)}${road(0, 75, 480, 80)}<circle cx="240" cy="115" r="88" fill="${RD}"/><circle cx="240" cy="115" r="36" fill="#3f6b45" stroke="${LN}" stroke-width="3"/>${way('M262 200Q292 176 301 134Q304 84 262 58V22')}${way('M178 104Q176 146 204 168', HIM)}${auto(183, 84, 196)}${auto(260, 212, 0, ME)}${text(382, 48, 'Indicate right')}${text(382, 66, 'to leave', '#b4bbbf', 15)}${text(88, 190, 'Cars already on it')}${text(88, 208, 'go first', '#b4bbbf', 15)}`),
  speed: box(`${defs}${road(0, 40, 480, 130)}<rect y="170" width="480" height="60" fill="#59636a"/><rect width="480" height="40" fill="#59636a"/>${line(0, 105, 480, 105, 3, '14 10')}${auto(96, 138, 90, ME)}${auto(352, 138, 90)}${auto(410, 72, -90)}<path d="M126 138H322" stroke="${ME}" stroke-width="3" stroke-dasharray="5 6"/><path d="M126 129v18M322 129v18" stroke="${ME}" stroke-width="3"/>${text(224, 126, '2 seconds', '#fff', 17)}<circle cx="60" cy="72" r="22" fill="#fff" stroke="#c1121f" stroke-width="7"/>${text(60, 79, '30', '#14171a', 20)}${text(240, 206, 'One lane each way in town: 30. Two lanes: 50.')}`),
  hazards: box(`${defs}${road(0, 40, 480, 130)}<rect y="170" width="480" height="60" fill="#59636a"/><rect width="480" height="40" fill="#59636a"/>${line(0, 105, 480, 105, 3, '14 10')}${way('M100 136C150 136 165 78 230 78S330 130 392 134')}${auto(68, 137, 90, ME)}<path d="M212 150h30M218 145v10M238 145v10" stroke="#7fc45a" stroke-width="6" stroke-linecap="round"/><path d="M227 97v42" stroke="#fff" stroke-width="3"/>${text(262, 126, '1.5 m', '#fff', 16)}<circle cx="424" cy="150" r="7" fill="#ff5a42"/><circle cx="424" cy="190" r="8" fill="#f4f2ec"/>${text(310, 206, 'Ball: a child may follow', '#fff', 15)}`),
  park: box(`${defs}${road(0, 40, 480, 130)}<rect y="170" width="480" height="60" fill="#59636a"/><rect width="480" height="40" fill="#59636a"/>${line(0, 82, 480, 82, 3, '14 10')}${auto(64, 153, 90)}${auto(120, 153, 90)}${auto(294, 153, 90)}${auto(350, 153, 90)}${auto(300, 118, 90, ME)}${way('M274 118C245 118 232 153 200 153')}${text(300, 74, '1. Stop beside this car')}${text(196, 200, '2. Reverse into the space')}`),
  practice: box(`${defs}${road(0, 90, 480, 80)}${line(0, 130, 480, 130, 3, '14 10')}${way('M118 150H330')}${auto(86, 150, 90, ME)}<path d="M150 20h250a10 10 0 0 1 10 10v30a10 10 0 0 1-10 10H182l-22 14 4-14h-14a10 10 0 0 1-10-10V30a10 10 0 0 1 10-10z" fill="#14171a"/>${text(275, 51, 'Gire a la derecha, por favor.', '#fff', 17)}`),
};

export const CHAPTERS = [
  { id: 'basics', name: "The car's controls", mins: 5, goal: 'Ten small steps in an empty town. The game shows you each button and notices when you have used it.',
    tips: ['Your right foot does both pedals: throttle or brake, never both.', 'Look well ahead, not at the bonnet. The car goes where you look.', 'If a step does not notice what you did, pause and choose Skip this step.'],
    other: { keys: 'The longer you hold the up arrow, the harder the car pulls. Short taps keep it gentle.', pad: 'The triggers are the pedals, so squeeze them gently. Throttle or brake, never both.' } },
  { id: 'lights', name: 'Traffic lights and turns', mins: 5, goal: 'Turn at the lights until you have done it five times without a mistake.',
    tips: ['Indicate well before the junction, then slow down.', 'Red: stop before the line. Amber: stop too, unless braking would be dangerous.', 'Turning right, use the right lane. Turning left, use the left lane if there are two.', 'Turning left on green, let oncoming cars go first.', 'People may be crossing the street you turn into. They go first.'] },
  { id: 'speed', name: 'Speed, distance and lane', mins: 5, goal: 'Drive along six streets without a mistake.',
    tips: ['In town the limit is 30 with one lane each way, and 50 with two. Check it after every turn.', 'When the road is clear, drive close to the limit. Much slower without a reason is a mistake too.', 'Watch the car in front pass a post or a tree, then count two seconds. If you get there sooner, drop back.', 'Stay in the middle of your lane, to the right of the centre line.'] },
  { id: 'giveway', name: 'STOP and giving way', mins: 5, goal: 'Cross and join other streets until five are clean.',
    tips: ['STOP: stop completely at the line, even when nobody is there.', 'Triangle (Ceda el paso): slow down, and stop only if somebody is coming.', 'No sign at all: whoever comes from your right goes first.', 'Go when they would not have to slow down for you.'] },
  { id: 'rounds', name: 'Roundabouts', mins: 5, goal: 'Go round until four are clean.',
    tips: ['Slow down and give way: cars already on the roundabout go first. They come from your left.', 'Go round with the island on your left.', 'Count the exits. Indicate right just after you pass the one before yours.', 'Missed your exit? Go round again. That is not a mistake.'] },
  { id: 'hazards', name: 'Children, cyclists and vans', mins: 6, goal: 'Deal with five surprises without a mistake.',
    tips: ['Leave at least 1.5 metres when you pass a cyclist or an e-scooter. No room? Stay behind.', 'A ball or a dog in the road means a child may follow. Brake.', 'A van or a bus blocks your lane: indicate left and go round when nobody is coming.', 'Pass parked cars slowly. A door can open, or one can pull out.'] },
  { id: 'park', name: 'Parallel parking', mins: 5, goal: 'Park twice without a mistake.',
    tips: ['Drive slowly past the free space and stop beside the car in front of it.', 'Choose R, look behind you, and reverse with the wheel turned towards the kerb.', 'When the front of your car is past the one beside you, turn the wheel the other way.', 'Finish straight, about 30 cm from the kerb, and press the handbrake.'] },
  { id: 'practice', name: 'A drive with the examiner', mins: 6, goal: 'Everything together: a short practice test. Mistakes are explained as they happen.',
    tips: ['The examiner speaks Spanish. The English is underneath.', 'A wrong turn is not a mistake. Breaking a rule is.', 'You fail with one eliminatoria (a dangerous mistake), or with several smaller ones.', 'At the end you see where each mistake was, and can try it again.'] },
];
export const chapter = (id) => CHAPTERS.find((c) => c.id === id);
export const nextChapter = (done, after = null) => { const i = CHAPTERS.findIndex((c) => c.id === after) + 1, l = [...CHAPTERS.slice(i), ...CHAPTERS.slice(0, i)]; return l.find((c) => !done[c.id]) || null; };

// What the examiner says, word for word as in the game.
export const PHRASES = [
  ['Cuando pueda, incorpórese a la circulación.', 'When it is safe, pull out and drive on.'],
  ['Siga recto.', 'Straight on.'],
  ['En la próxima intersección, gire a la derecha.', 'At the next junction, turn right.'],
  ['En la próxima intersección, gire a la izquierda.', 'At the next junction, turn left.'],
  ['En la glorieta, tome la primera salida.', 'At the roundabout, take the first exit.'],
  ['En la glorieta, tome la segunda salida.', 'At the roundabout, take the second exit.'],
  ['En la glorieta, tome la tercera salida.', 'At the roundabout, take the third exit.'],
  ['Estacione en el próximo hueco libre a la derecha.', 'Park in the next free space on the right.'],
  ['No pasa nada, continúe.', 'No problem, carry on.'],
  ['Muy bien. Hemos terminado.', 'Thank you, we have finished.'],
];

// ---- the G29, drawn simply: only the parts the first chapter needs. `hot` lists the ones to light up.
export const PART = { 0: 'cross', 1: 'square', 2: 'circle', 3: 'triangle', 4: 'padR', 5: 'padL' };
export function wheelPic(hot = []) {
  const on = (k) => (hot.includes(k) ? ME : '#59636a'), ink = (k) => (hot.includes(k) ? '#14171a' : '#c9d0d4');
  const key = (k, x, y, s) => `<circle cx="${x}" cy="${y}" r="9" fill="${on(k)}"/><text x="${x}" y="${y + 4.5}" font-size="13" text-anchor="middle" fill="${ink(k)}">${s}</text>`;
  const pedal = (k, x, s) => `<rect x="${x}" y="70" width="24" height="62" rx="4" fill="${on(k)}"/><text x="${x + 12}" y="150" font-size="12" text-anchor="middle" fill="#c9d0d4">${s}</text>`;
  return `<svg viewBox="0 0 330 160" aria-hidden="true"><path d="M36 62 14 34q-9 22-2 46l24 8z" fill="${on('padL')}"/><path d="M164 62l22-28q9 22 2 46l-24 8z" fill="${on('padR')}"/>
<circle cx="100" cy="78" r="66" fill="none" stroke="#2f373d" stroke-width="15"/><path d="M96 7h8v15h-8z" fill="#3f9bff"/><path d="M38 66h124v26q-30 6-44 44H82Q68 98 38 92z" fill="#2f373d"/><circle cx="100" cy="92" r="13" fill="#14171a"/>
<path d="M60 58h8v8h-8z" fill="#59636a"/><path d="M60 47h8v11h-8z" fill="${on('dUp')}"/><path d="M60 66h8v11h-8z" fill="${on('dDown')}"/><path d="M49 58h11v8H49z" fill="${on('dLeft')}"/><path d="M68 58h11v8H68z" fill="${on('dRight')}"/>
${key('triangle', 136, 47, '△')}${key('square', 121, 62, '□')}${key('circle', 151, 62, '○')}${key('cross', 136, 77, '✕')}
${pedal('clutch', 206, 'Clutch')}${pedal('brake', 250, 'Brake')}${pedal('throttle', 294, 'Gas')}</svg>`;
}
// An ordinary gamepad, the same way. The parts go by button number, 'b4', and 'rs' is the right stick.
export function padPic(hot = []) {
  const on = (k) => (hot.includes(k) ? ME : '#59636a'), dot = (k, x, y) => `<circle cx="${x}" cy="${y}" r="9" fill="${on(k)}"/>`, bar = (k, x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${on(k)}"/>`;
  return `<svg viewBox="0 0 330 160" aria-hidden="true">${bar('b6', 82, 4, 40, 16)}${bar('b7', 208, 4, 40, 16)}${bar('b4', 74, 24, 56, 9)}${bar('b5', 200, 24, 56, 9)}
<path d="M92 38h146q30 0 38 34l12 58q4 26-18 26-14 0-26-18l-14-20H100l-14 20q-12 18-26 18-22 0-18-26l12-58q8-34 38-34z" fill="#2f373d"/>
<circle cx="98" cy="70" r="16" fill="${on('ls')}"/>${dot('b3', 236, 54)}${dot('b0', 236, 88)}${dot('b2', 219, 71)}${dot('b1', 253, 71)}<circle cx="198" cy="104" r="16" fill="${on('rs')}"/>
${bar('b12', 128, 86, 10, 14)}${bar('b13', 128, 110, 10, 14)}${bar('b14', 114, 100, 14, 10)}${bar('b15', 138, 100, 14, 10)}${bar('b8', 142, 64, 12, 7)}${bar('b9', 176, 64, 12, 7)}</svg>`;
}
// The keyboard, for whoever has neither. The parts go by what they do.
export function keyPic(hot = []) {
  const key = (k, x, y, s, w = 30) => { const on = hot.includes(k); return `<rect x="${x}" y="${y}" width="${w}" height="30" rx="4" fill="${on ? ME : '#59636a'}"/><text x="${x + w / 2}" y="${y + 20.5}" font-size="14" font-weight="700" text-anchor="middle" fill="${on ? '#14171a' : '#c9d0d4'}">${s}</text>`; };
  return `<svg viewBox="0 0 330 160" aria-hidden="true">${key('shiftDown', 6, 12, 'Q')}${key('shiftUp', 74, 12, 'E')}${key('lookLeft', 116, 46, 'F')}${key('lookRight', 150, 46, 'G')}${key('hazard', 184, 46, 'H')}${key('lights', 218, 46, 'L')}
${key('left', 26, 80, 'Z')}${key('right', 60, 80, 'X')}${key('handbrake', 74, 116, 'Space', 116)}${key('throttle', 260, 82, '↑')}${key('steer', 226, 116, '←')}${key('brake', 260, 116, '↓')}${key('steer', 294, 116, '→')}</svg>`;
}
export const picture = (id, by) => (id === 'basics' ? box(`<g transform="translate(66 30)">${(by === 'keys' ? keyPic(['shiftUp', 'brake', 'throttle', 'steer']) : by === 'pad' ? padPic(['ls', 'b4', 'b5', 'b6', 'b7']) : wheelPic(['padL', 'padR', 'brake', 'throttle'])).replace('<svg viewBox="0 0 330 160"', '<svg width="348" height="169" viewBox="0 0 330 160"')}</g>`) : PICS[id]);
