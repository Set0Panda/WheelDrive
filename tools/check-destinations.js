// js/destinations.js lists where the satnav can go, so the list can be chosen from before a map is loaded.
//   await import('/tools/check-destinations.js'); await checkDestinations()      what differs from the real maps
//   await listDestinations()      the text for the file, after a map has been rebuilt
import { DESTINATIONS } from '../js/destinations.js';
import { City } from '../js/city.js';
import { Motorway } from '../js/motorway.js';
import { TOWNS } from '../js/places.js';
const get = (n) => fetch(`cities/${n}.json`).then((r) => r.json()), short = (l) => Object.fromEntries(Object.entries(l).map(([k, p]) => [k, p[1]]));
export async function real() { const out = {}; for (const id of Object.keys(TOWNS)) out[id] = short(new City(await get(id)).places); const m = new Motorway(await get('motorway')); for (const id of ['apv', 'apc']) { m.face(id); out[id] = short(m.places); } return out; }
window.listDestinations = async () => `// Where the satnav can go in each place. Made by tools/check-destinations.js: run it again after a map is rebuilt.\nimport { tidy } from './places.js';\nconst LIST = {\n${Object.entries(await real()).map(([k, l]) => `  ${k}: ${JSON.stringify(l)},`).join('\n')}\n};\nexport const DESTINATIONS = Object.fromEntries(Object.entries(LIST).map(([id, l]) => [id, Object.fromEntries(Object.entries(l).map(([k, n]) => [k, tidy(n)]).filter(([, n]) => n))]));\n`;
window.checkDestinations = async () => { const r = await real(), out = {}; for (const id in r) out[id] = JSON.stringify(r[id]) === JSON.stringify(DESTINATIONS[id]) ? `ok, ${Object.keys(r[id]).length}` : 'DIFFERENT'; return out; };
