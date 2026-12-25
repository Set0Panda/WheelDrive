// The real places, in order along the motorway from north to south, and the exits that lead to them.
export const TOWNS = {
  castellon: { name: 'Castellón de la Plana', short: 'Castellón', menu: 'Castellón de la Plana and El Grau, real streets' },
  borriana: { name: 'Borriana', apv: '444', apc: '444' },
  vallduixo: { name: "La Vall d'Uixó", apv: '455', apc: '455' },
  sagunto: { name: 'Sagunto', apv: '302', apc: '1A' },
  pucol: { name: 'Puçol', apv: '1', apc: '2' },
  pobla: { name: 'La Pobla de Farnals', apv: '7', apc: '7' },
  alboraya: { name: 'Alboraia', apv: '14', apc: '15' },
  valencia: { name: 'Valencia', short: 'Valencia' },
};
const ORDER = Object.keys(TOWNS);
export const MOTORWAYS = { apv: 0, apc: 1 }; // towards Valencia, towards Castellón
export const heading = (from, to) => (ORDER.indexOf(to) > ORDER.indexOf(from) ? 'apv' : 'apc');
export const townAt = (way, ref) => (ref && ORDER.find((id) => TOWNS[id][way] === ref)) || null; // the town behind an exit
export const others = (id) => ORDER.filter((o) => o !== id);
export const wayTo = (dest) => (dest?.startsWith('to_') ? dest.slice(3) : null); // satnav destinations in another town are called to_<town>
export const isTrip = (dest) => dest === 'round' || !!wayTo(dest);
// The part of town you are in, for the plate at the top of the screen.
export const district = (id, x) => (id === 'castellon' && x < -3450 ? 'El Grau de Castelló' : null);
export const farEnd = (id) => (id === 'valencia' ? 'castellon' : 'valencia'); // where a round trip turns back
