// ═══════════════════════════════════════════════════════════════════════
// js/omr/revisio.js — Què cal que miri una persona, i com queda cada full.
//
// Lògica sense DOM: la fan servir js/lectura.js i les proves.
//
// Un «full» és el registre d'una pàgina del document:
//   estat       'llegit'     el lector l'ha llegit
//               'blanc'      pàgina sense res: no compta
//               'perdut'     no s'ha pogut llegir; algú ha de dir què se'n fa
//               'manual'     és un full, i les respostes s'entraran a mà
//               'descartat'  no compta
//   nivell, codi, model       el que val ara: el que s'ha llegit o el que s'ha corregit
//   respostes[30], motius[30] 'A'…'E', '_' o '?', i per què cal mirar-les (0 = segura)
//   esborrat    escaneig en blanc i negre pur que ha perdut traços: es compara tot amb el paper
//   vist        'id', 'paper' i els índexs de pregunta que ja ha confirmat una persona
// ═══════════════════════════════════════════════════════════════════════

import { ESBORRAT, LLEU } from '../../comu/omr/motius.js';
import { NIVELLS, Q, nomNivell } from '../prova.js';

/** Bits de «motiu», de més a menys important, amb el text que s'ensenya. */
const MOTIUS = [
  [4, 'Hi ha més d’una resposta marcada.'],
  [2, 'Hi ha una casella anul·lada i cap resposta nova.'],
  [8, 'La marca és molt fluixa.'],
  [32, 'Hi ha una casella que no és clara.'],
  [64, 'Només s’hi veu una ratlla, no una creu.'],
  [16, 'Hi ha tinta en una casella que no compta.'],
  [ESBORRAT, 'L’escaneig és en blanc i negre pur i s’hi han perdut traços: mira el paper.'],
  [1, 'El lector no n’està prou segur.'],
];
/** Els dos motius més importants. Que el lector no n'estigui segur només es diu si no n'hi ha cap altre. */
export const textMotiu = (m) =>
  MOTIUS.filter(([bit]) => ((m & ~LLEU) === 1 ? 1 : m & ~1) & bit)
    .slice(0, 2)
    .map(([, text]) => text)
    .join(' ');

/** Registre nou a partir del que torna Sessio.llegeix(). */
export function creaFull(pag, nom, r) {
  const llegit = r.estat === 'ok';
  const model = llegit && 'AB'.includes(r.model) ? r.model : null; // fins al 2016 n'hi havia quatre
  return {
    pag,
    nom,
    estat: llegit ? 'llegit' : r.estat === 'blanc' ? 'blanc' : 'perdut',
    error: r.err || null, // el fitxer no s'ha pogut obrir
    forma: llegit ? r.forma : null,
    img: null,
    bit1: llegit && r.bit1,
    esborrat: llegit && r.motius.every((m) => m & ESBORRAT),
    noCreus: (llegit && r.noCreus) || 0,
    plenes: (llegit && r.plenes) || 0,
    rodones: (llegit && r.rodones) || 0,
    nivell: llegit ? r.nivell : null,
    codi: llegit ? r.codi : null,
    model,
    dubtes: llegit
      ? { ...r.dubtes, model: r.model && !model ? 'altre model' : r.dubtes.model }
      : {},
    respostes: llegit ? [...r.respostes] : Array(Q).fill(null),
    motius: llegit ? [...r.motius] : Array(Q).fill(0),
    vist: new Set(),
  };
}

export const compta = (f) => f.estat === 'llegit' || f.estat === 'manual';

/** El que s'ha de saber de tot el conjunt per jutjar un full sol: codis repetits, sèries, nivells i llista. */
export function context(fulls, llista = new Map()) {
  const actius = fulls.filter(compta);
  const perNivell = new Map();
  for (const f of actius) {
    if (!f.nivell) continue;
    if (!perNivell.has(f.nivell)) perNivell.set(f.nivell, []);
    perNivell.get(f.nivell).push(f);
  }
  const repetits = new Map(); // 'nivell codi' → fulls
  for (const f of actius) {
    if (!f.nivell || !f.codi) continue;
    const k = `${f.nivell} ${f.codi}`;
    repetits.set(k, [...(repetits.get(k) || []), f]);
  }
  const mida = Math.max(0, ...[...perNivell.values()].map((g) => g.length));
  const solitaris = new Set(
    [...perNivell].filter(([, g]) => g.length <= 2 && mida >= 10).map(([n]) => n),
  );

  // Els codis van seguits a partir del 101. Un o dos que queden lluny de tots els altres fan sospitar.
  const lluny = new Map(); // full → 'del 101 al 128'
  for (const [nivell, g] of perNivell) {
    const c = g.filter((f) => f.codi).sort((a, b) => a.codi - b.codi);
    if (c.length < 8 || inscrits(llista, nivell, perNivell.size)) continue;
    const tall = [c.length - 1, c.length - 2].filter((i) => c[i].codi - c[i - 1].codi > 15).pop();
    const bons = tall ? c.slice(0, tall) : c;
    c.slice(bons.length).forEach((f) => lluny.set(f, `del ${bons[0].codi} al ${bons.at(-1).codi}`));
  }
  return { llista, perNivell, repetits, solitaris, lluny };
}

/** Alumnes de la llista que toquen a un nivell. Una llista sense nivells només serveix si n'hi ha un de sol. */
function inscrits(llista, nivell, quantsNivells) {
  return llista.get(nivell) || (quantsNivells === 1 && llista.size === 1 && llista.get('')) || null;
}
export const nomDe = (ctx, nivell, codi) =>
  inscrits(ctx.llista, nivell, ctx.perNivell.size)?.get(codi) || '';

/** El que diu cangur.js quan no veu clar un camp, dit per a qui revisa. */
const PER_QUE = {
  'en blanc': ' no està marcat.',
  'més d’una marca': ' té més d’una marca.',
  dubtós: ' no es llegeix prou bé.',
  'no trobat': ' s’ha d’escriure: no n’he trobat les caselles.',
  'altre model': ' marcat no és ni l’A ni el B.',
  'full diferent': ' s’ha de confirmar: aquest full té unes caselles que els altres no tenen.',
  'zona moguda': ' s’ha de confirmar: la part de dalt del full ha sortit moguda.',
};

/** Problemes de la identificació d'un full. Els greus no es poden confirmar: s'han d'arreglar. */
export function problemes(f, ctx) {
  const P = [];
  const hi = (camp, text, greu = false) => P.push({ camp, text, greu });
  const confirmat = f.vist.has('id');
  for (const camp of ['nivell', 'codi', 'model']) {
    const d = f.dubtes[camp];
    const text =
      f.estat === 'manual' ? `Falta el ${camp}.` : `El ${camp}${PER_QUE[d] || ' no està marcat.'}`;
    if (f[camp] === null) hi(camp, text, true);
    else if (d && !confirmat) hi(camp, text);
  }
  if (!f.nivell || !f.codi) return P;
  const altres = ctx.repetits.get(`${f.nivell} ${f.codi}`)?.filter((g) => g !== f) || [];
  if (altres.length)
    hi(
      'codi',
      `El codi ${f.codi} de ${nomNivell(f.nivell)} també surt a ${altres.map((g) => g.nom).join(', ')}.`,
      true,
    );
  if (confirmat) return P;
  if (ctx.solitaris.has(f.nivell)) {
    const n = ctx.perNivell.get(f.nivell).length;
    const nom = nomNivell(f.nivell);
    hi('nivell', n === 1 ? `És l’únic full de ${nom}.` : `Només hi ha ${n} fulls de ${nom}.`);
  }
  const L = inscrits(ctx.llista, f.nivell, ctx.perNivell.size);
  if (L && !L.has(f.codi))
    hi('codi', `El codi ${f.codi} no és a la llista de ${nomNivell(f.nivell)}.`);
  else if (ctx.lluny.has(f))
    hi('codi', `El codi ${f.codi} queda lluny dels altres, que van ${ctx.lluny.get(f)}.`);
  return P;
}

const pendent = (f, q) => f.motius[q] !== 0 && !(f.motius[q] & LLEU) && !f.vist.has(q);
const perComparar = (f) => f.esborrat && !f.vist.has('paper');

/** Els dubtes importants, per ordre de pàgina: { f, tipus: 'pagina' | 'id' | 'paper' | 'resposta', q }. */
export function dubtes(fulls, ctx) {
  const D = [];
  for (const f of fulls) {
    if (f.estat === 'perdut') D.push({ f, tipus: 'pagina' });
    if (!compta(f)) continue;
    if (problemes(f, ctx).length) D.push({ f, tipus: 'id' });
    if (perComparar(f)) D.push({ f, tipus: 'paper' });
    else f.motius.forEach((_, q) => pendent(f, q) && D.push({ f, tipus: 'resposta', q }));
  }
  return D;
}

/** Els que només es miren si el professor vol: segurament s'han llegit bé, i si no els mira es donen per bons. */
export function dubtesLleus(fulls) {
  const sensePaper = fulls.filter((f) => compta(f) && !perComparar(f));
  const queden = (f, q) => f.motius[q] & LLEU && !f.vist.has(q);
  return sensePaper.flatMap((f) =>
    f.motius.flatMap((_, q) => (queden(f, q) ? [{ f, tipus: 'resposta', q }] : [])),
  );
}

/** Un resum per nivell, en l'ordre de sempre; els fulls sense nivell, al final. */
export function grups(fulls, ctx) {
  const actius = fulls.filter(compta);
  return [...NIVELLS, null].flatMap((nivell) => {
    const g = actius.filter((f) => f.nivell === nivell);
    if (!g.length) return [];
    const codis = [...new Set(g.map((f) => f.codi).filter(Boolean))].sort();
    const L = inscrits(ctx.llista, nivell, ctx.perNivell.size);
    const serie = codis.filter((c) => !g.some((f) => f.codi === c && ctx.lluny.has(f)));
    const esperats = L ? [...L.keys()].sort() : serieSeguida(serie);
    return {
      nivell,
      fulls: g,
      codis: serie,
      falten: esperats.filter((c) => !codis.includes(c)),
      ambLlista: !!L,
      id: g.filter((f) => problemes(f, ctx).length).length,
      respostes: g.reduce(
        (s, f) => s + (perComparar(f) ? 0 : f.motius.filter((_, q) => pendent(f, q)).length),
        0,
      ),
      esborrats: g.filter(perComparar).length,
    };
  });
}
/** Tots els codis que hi hauria d'haver entre el 101 (o el 201) i el més alt. */
function serieSeguida(codis) {
  const out = [];
  for (const centena of ['1', '2']) {
    const c = codis.filter((x) => x[0] === centena).map(Number);
    if (c.length) for (let k = +centena * 100 + 1; k <= Math.max(...c); k++) out.push(String(k));
  }
  return out;
}

/** Els fulls d'un nivell que ja se sap de qui són, com els vol nouAlumne() de comu/feina.js. Una resposta que es dubta i
    que ningú no ha mirat hi va amb el que se n'ha llegit i el motiu, i a la graella surt marcada. */
export const alumnesDe = (g, ctx) =>
  g.fulls
    .filter((f) => !problemes(f, ctx).length)
    .map((f) => ({
      codi: f.codi,
      nom: nomDe(ctx, f.nivell, f.codi),
      model: f.model,
      respostes: [...f.respostes],
      motius: f.motius.map((m, q) => (pendent(f, q) ? m : 0)),
      full: f.pag,
    }));
