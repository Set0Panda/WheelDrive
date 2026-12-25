// The real places, in order along the motorway from north to south, and the exits that lead to them.
export const TOWNS = {
  castellon: { name: 'Castellón de la Plana', short: 'Castellón', menu: 'Castellón de la Plana and El Grau, real streets' },
  borriana: { name: 'Borriana', menu: 'Borriana, its port and beach, real streets', apv: '444', apc: '444' },
  vallduixo: { name: "La Vall d'Uixó", apv: '455', apc: '455' },
  sagunto: { name: 'Sagunto', apv: '302', apc: '1A' },
  pucol: { name: 'Puçol', apv: '1', apc: '2' },
  pobla: { name: 'La Pobla de Farnals', apv: '7', apc: '7' },
  alboraya: { name: 'Alboraia', apv: '14', apc: '15' },
  valencia: { name: 'Valencia', short: 'Valencia' },
};
// The free map calls some offices "town halls" and gives schools their full official names: leave out what is not worth
// driving to, and shorten the rest. Labels read "Kind: name".
const DROP = new Set(['Coordinadora Valenciana de ONGD', 'Oficina del NIF', 'Asisa', 'Iluziona', 'PUERTA ENTRADA', 'Hospital de Día de Salud Mental Cardenal Costa', 'Colegio de Ingenieros de Caminos, Canales y Puertos', 'Academia la Pagoda - FEDELE Valencia']);
const METRO = new Set(['Plaça Espanya', 'Bailén', 'Machado', 'Alboraia Palmaret', 'Massamagrell', 'La Pobla de Farnals']);
export const spelled = (name) => name.replace('Jersulaem', 'Jerusalem');
export function tidy(label) { // null: leave it out
  const i = label.indexOf(': '); if (i < 0) return label; let kind = label.slice(0, i), name = spelled(label.slice(i + 2)); if (DROP.has(name)) return null;
  if (kind === 'Railway station' && METRO.has(name)) kind = 'Metro station';
  name = name.replace(/^Tenencia de Alcaldía Grao.*/, 'El Grau office').replace(/^Ajuntament (de |d')/, '').replace(/^Agència de Lectura Municipal .* - /, '').replace(/^Cuartel de la Guardia Civil.*/, 'Guardia Civil').replace(/^Centrale de /, '').replace(/ - Virgen de los Desamparados$/, '')
    .replace(/^(Col·legi d'Educació Infantil i Primària|Secció d'Educació Secundària de l'Institut d'Educació Secundària|Institut d'Educació Secundària|Centre Públic de Formació de Persones Adultes) (de )?/, '');
  return `${kind}: ${name[0].toUpperCase()}${name.slice(1)}`;
}
// The headings in the satnav's list.
export const SORTS = [['Main places', /^(El Grau|Borriana|Town|Hospital|Railway|Metro|Bus|Market|University)/], ['Everyday places', /^(Petrol|Police|School|Driving|Library)/], ['Sights and culture', /./]];
const ORDER = Object.keys(TOWNS);
export const MOTORWAYS = { apv: 0, apc: 1 }; // towards Valencia, towards Castellón
export const heading = (from, to) => (ORDER.indexOf(to) > ORDER.indexOf(from) ? 'apv' : 'apc');
export const townAt = (way, ref) => (ref && ORDER.find((id) => TOWNS[id][way] === ref)) || null; // the town behind an exit
export const others = (id) => ORDER.filter((o) => o !== id);
export const wayTo = (dest) => (dest?.startsWith('to_') ? dest.slice(3) : null); // satnav destinations in another town are called to_<town>
export const isTrip = (dest) => dest === 'round' || !!wayTo(dest);
// The part of town you are in, for the plate at the top of the screen.
export const district = (id, x, z) => (id === 'castellon' && x < -3450 ? 'El Grau de Castelló' : id !== 'borriana' ? null : x < -1850 && z < -600 ? 'El Grau de Borriana' : z < -1850 ? 'El Port de Borriana' : null);
export const farEnd = (id) => (id === 'valencia' ? 'castellon' : 'valencia'); // where a round trip turns back
