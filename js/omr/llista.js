// ═══════════════════════════════════════════════════════════════════════
// js/omr/llista.js — Llista d'alumnes enganxada des d'un full de càlcul.
//
// Una línia per alumne, amb el codi de tres xifres i el nom. S'admet la
// llista que es fa servir per inscriure el centre (codi, nom, cognom 1,
// cognom 2 i tres columnes més, que no es miren). Si hi ha més d'un nivell,
// cada llista porta el nivell a sobre («2n ESO») o en una columna.
// ═══════════════════════════════════════════════════════════════════════

const NUM = { primer: 1, segon: 2, tercer: 3, quart: 4 };
const NIVELL =
  /(?:^|[^a-z0-9])(?:([1-4])\s*(?:r|er|n|on|t|rt)?|(primer|segon|tercer|quart))\W*(?:de\s+|d\W\s*)?(eso|bat)/;

/** «1r d'ESO», «Segon ESO B», «2n BATX», «CFGM» → '1ESO'… '2BAT', o null. */
export function nivellDe(text) {
  const s = String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (/^\W*cfgm\b/.test(s)) return '1BAT'; // els cicles fan la mateixa prova que el batxillerat
  if (/^\W*cfgs\b/.test(s)) return '2BAT';
  const m = NIVELL.exec(s);
  if (!m) return null;
  const n = m[1] ? +m[1] : NUM[m[2]];
  return m[3] === 'eso' ? `${n}ESO` : n <= 2 ? `${n}BAT` : null;
}

/** Text enganxat → Map(nivell, o '' si no se sap → Map(codi → nom)). */
export function llegeixLlista(text) {
  const llista = new Map();
  let titol = '';
  for (const linia of text.split(/\r?\n/)) {
    if (!linia.trim()) continue;
    const sep = ['\t', ';', ','].find((s) => linia.includes(s));
    const camps = linia.split(sep || /\s+/).map((c) => c.trim().replace(/^"(.*)"$/, '$1'));
    const nivell = camps.map(nivellDe).find(Boolean) || (sep ? null : nivellDe(linia));
    const k = camps.findIndex((c) => /^\d{3}$/.test(c));
    if (k < 0) {
      if (nivell) titol = nivell; // un títol; les capçaleres de columna no diuen res
      continue;
    }
    const esNom = (c) => (/\p{L}{2}/u.test(c) || c === 'i') && !nivellDe(c); // les columnes S/N i H/D només tenen una lletra
    const darrere = camps.slice(k + 1).filter(esNom);
    const noms = darrere.length ? darrere : camps.slice(0, k).filter(esNom);
    const clau = nivell || titol;
    if (!llista.has(clau)) llista.set(clau, new Map());
    llista.get(clau).set(camps[k], (sep ? noms.slice(0, 3) : noms).join(' '));
  }
  return llista;
}
