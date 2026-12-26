// ═══════════════════════════════════════════════════════════════════════
// js/clau.js — La clau de respostes: entendre-la, comprovar-la i escriure-la.
//
// Una clau és { '3ESO': { A: [30], B: [30] }, … }. Cada resposta és una
// lletra, o null si hi falta. Totes les funcions són pures.
//
// llegeixClau() entén les taules que hi ha als fitxers del Cangur i les que
// s'hi enganxen: una fila per a cada nivell i model, amb el nom a davant
// («Primer ESO model A», «3r ESO B», «1BAT-A»…) i les 30 respostes, o el
// mateix posat en columnes. El que no entén, ho diu.
// ═══════════════════════════════════════════════════════════════════════

import { nivellDe } from './llista.js';
import { MODELS, NIVELLS, OPCIONS, Q, nomNivell } from './prova.js';

export const nomClau = (nivell, model) => `${nomNivell(nivell)} ${model}`;
export const clauBuida = () => Array(Q).fill(null);

/** Els números (des de l'1) de les preguntes sense resposta. */
export const faltenA = (respostes) => respostes.flatMap((v, q) => (v === null ? [q + 1] : []));

/** Tot el que hi ha en una clau: [{ nivell, model, respostes, falten }], en ordre. */
export const parts = (clau) =>
  NIVELLS.flatMap((nivell) =>
    MODELS.flatMap((model) => {
      const respostes = clau?.[nivell]?.[model];
      return respostes ? [{ nivell, model, respostes, falten: faltenA(respostes) }] : [];
    }),
  );

export const esCompleta = (clauNivell) =>
  MODELS.every((m) => clauNivell?.[m] && !faltenA(clauNivell[m]).length);

/** La mateixa clau amb una part canviada, o sense si `respostes` és null. */
export function ambPart(clau, nivell, model, respostes) {
  const { [model]: _, ...altres } = clau?.[nivell] || {};
  const { [nivell]: __, ...nivells } = clau || {};
  const nou = respostes ? { ...altres, [model]: respostes } : altres;
  return Object.keys(nou).length ? { ...nivells, [nivell]: nou } : nivells;
}

/** Una clau amb tot el que porta una altra, que mana on coincideixen. */
export const combina = (clau, nova) =>
  parts(nova).reduce((c, p) => ambPart(c, p.nivell, p.model, p.respostes), clau || {});

/** Les parts que surten a totes dues claus i no diuen el mateix: [{ nivell, model, preguntes: [números] }]. */
export function diferencies(a, b) {
  return parts(a).flatMap(({ nivell, model, respostes }) => {
    const altra = b?.[nivell]?.[model];
    if (!altra) return [];
    const preguntes = respostes.flatMap((v, q) => (v !== altra[q] ? [q + 1] : []));
    return preguntes.length ? [{ nivell, model, preguntes }] : [];
  });
}

// ─── Entendre una taula ──────────────────────────────────────────────

const SEPARADOR = '[\\s.,;·|]*';
const RESPOSTES = new RegExp(`^(.*?)[\\s:]*((?:[A-E?*_]${SEPARADOR}){10,})$`, 'i');

/** Text enganxat → files de caselles. Sense tabuladors, «3r ESO A: EABCE EBEBB…» també val. */
export function filesDeText(text) {
  return text.split(/\r?\n/).flatMap((linia) => {
    if (!linia.trim()) return [];
    if (linia.includes('\t')) return [linia.split('\t').map((c) => c.trim())];
    const m = RESPOSTES.exec(linia.trim());
    if (m) return [[m[1], ...m[2].replace(/[^A-E?*_]/gi, '')]];
    return [linia.split(/[;,]/).map((c) => c.trim())];
  });
}

/** Si una fila és la capçalera (P1, P2… o 1, 2…), a quina columna és cada pregunta. */
function capcalera(fila) {
  const on = new Map();
  fila.forEach((c, col) => {
    const n = Number(/^(?:p|q|preg\w*\.?)?\s*0*(\d{1,2})[.)]?$/i.exec(c)?.[1]);
    if (n >= 1 && n <= Q && !on.has(n)) on.set(n, col);
  });
  return on.size >= Q / 2 ? on : null;
}

const senseCua = (fila) => fila.slice(0, fila.findLastIndex((c) => c !== '') + 1);
const modelDe = (text) =>
  /(?:^|[^a-z])(?:model\W*)?([ab])\W*$/i.exec(text)?.[1].toUpperCase() || null;

/** De quin nivell i model és una fila, i quines caselles són les respostes: { nom, nivell, model, caselles }. */
function parteix(fila, columnes) {
  if (columnes) {
    const nom = fila
      .filter((_, c) => ![...columnes.values()].includes(c))
      .join(' ')
      .trim();
    const caselles = Array.from({ length: Q }, (_, q) => fila[columnes.get(q + 1)] ?? '');
    return { nom, ...identifica(nom), caselles };
  }
  // el nom del nivell pot ocupar més d'una casella: «3r», «ESO», «A»
  let k = 0;
  while (k < 3 && !nivellDe(fila.slice(0, k + 1).join(' '))) k++;
  if (k === 3) k = esResposta(fila[0]) ? -1 : 0;
  const nom = fila
    .slice(0, k + 1)
    .join(' ')
    .trim();
  const caselles = senseCua(fila.slice(k + 1));
  const { nivell, model } = identifica(nom);
  if (!model && caselles.length > Q && modelDe(caselles[0])) {
    return { nom, nivell, model: modelDe(caselles[0]), caselles: caselles.slice(1) };
  }
  return { nom, nivell, model, caselles };
}
function identifica(nom) {
  const nivell = nivellDe(nom);
  // «1ESOB» i «2BAT-A»: el model va enganxat al nivell
  const enganxat = /(?:eso|bat)\W*([ab])\W*$/i.exec(nom)?.[1].toUpperCase();
  return { nivell, model: enganxat || modelDe(nom) };
}
const esResposta = (c) => /^[A-E](?:\W+[A-E])*$/i.test(c ?? '');

const girada = (files) =>
  Array.from({ length: Math.max(0, ...files.map((f) => f.length)) }, (_, c) =>
    files.map((f) => f[c] ?? ''),
  );

/**
 * files: caselles de text. on: { nivell } per a les files que no diuen de quin nivell són.
 * Torna { clau, avisos }: el que s'ha entès i, en frases, el que no o el que convé comprovar.
 */
export function llegeixClau(files, on = {}) {
  const r = entenFiles(files, on);
  if (Object.keys(r.clau).length) return r;
  const g = entenFiles(girada(files), on);
  return Object.keys(g.clau).length ? g : r;
}

function entenFiles(files, on) {
  const avisos = [];
  let clau = {};
  let columnes = null;
  for (const crua of files) {
    const fila = crua.map((c) => String(c ?? '').trim());
    const cap = capcalera(fila);
    if (cap) {
      columnes = cap;
      continue;
    }
    const { nom, nivell: llegit, model: quin, caselles } = parteix(fila, columnes);
    if (caselles.filter(esResposta).length < Q / 3) continue; // un títol o una fila d'una altra cosa
    const nivell = llegit || (!nom && on.nivell);
    if (!nivell) {
      avisos.push(
        `No sé de quin nivell és la fila «${nom || caselles.slice(0, 5).join('')}…». No l’he agafada.`,
      );
      continue;
    }
    const lliure = MODELS.find((m) => !clau[nivell]?.[m]);
    const model = quin || lliure;
    if (!model || clau[nivell]?.[model]) {
      const repetida = model ? nomClau(nivell, model) : nomNivell(nivell);
      avisos.push(`Hi ha més d’una fila de ${repetida}. He agafat la primera.`);
      continue;
    }
    if (!quin)
      avisos.push(
        `La fila «${nom || nomNivell(nivell)}» no diu el model: l’he posada al ${model}.`,
      );
    const { respostes, dubtoses } = entenCaselles(caselles);
    for (const d of dubtoses) avisos.push(`${nomClau(nivell, model)}, pregunta ${d}`);
    clau = ambPart(clau, nivell, model, respostes);
  }
  return { clau, avisos };
}

function entenCaselles(caselles) {
  const dubtoses = [];
  const respostes = Array.from({ length: Q }, (_, q) => {
    const c = (caselles[q] ?? '').toUpperCase();
    if (!c || /^[?*_\-–—.]$/.test(c)) return null;
    if (OPCIONS.includes(c)) return c;
    if (esResposta(c)) {
      dubtoses.push(`${q + 1}: hi diu «${caselles[q]}». He agafat la ${c[0]}.`);
      return c[0];
    }
    dubtoses.push(`${q + 1}: hi diu «${caselles[q]}». L’he deixada buida.`);
    return null;
  });
  return { respostes, dubtoses };
}

// ─── Escriure-la ─────────────────────────────────────────────────────

/** Files per a un full de càlcul, amb la capçalera. llegeixClau() les torna a entendre. */
export const enFiles = (clau) => [
  ['Nivell', 'Model', ...Array.from({ length: Q }, (_, q) => `P${q + 1}`)],
  ...parts(clau).map((p) => [nomNivell(p.nivell), p.model, ...p.respostes.map((v) => v ?? '')]),
];
