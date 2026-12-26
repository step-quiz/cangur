// ═══════════════════════════════════════════════════════════════════════
// js/fitxer.js — Tota la feina en un sol Excel, i tornar-la a obrir.
//
// Hi ha un full per nivell, amb el codi, el nom, el model i les 30 respostes
// («—» en blanc, «?» no vàlida), i un altre amb la clau. Es poden corregir a
// mà: el que es llegeix en obrir-lo és el que s'hi veu. El full amagat _meta
// guarda la resta (dubtes i número de full de cada alumne), sempre pel codi,
// perquè no es barregi si algú n'ordena les files.
//
// També s'obren els fitxers de la versió anterior (respostes.xlsx), que
// tenien un sol nivell i no sempre deien quin.
// ═══════════════════════════════════════════════════════════════════════

import {
  BLANC,
  NO_VALIDA,
  afegeix,
  ambAlumnes,
  nouAlumne,
  novaFeina,
  obreSeccio,
} from '../comu/feina.js';
import { enFiles, llegeixClau, parts } from './clau.js';
import { nivellDe } from './llista.js';
import { CODI, MODELS, NIVELLS, OPCIONS, Q, nomNivell } from './prova.js';

const FORMAT = 'step-quiz-feina-1';
const PREGUNTES = Array.from({ length: Q }, (_, q) => `P${q + 1}`);

export const perCodi = (a, b) => a.codi - b.codi;

/** El full d'un nivell, per a comu/excel.js. Serveix també per baixar només les respostes. */
export const fullDeRespostes = ({ id, alumnes }) => ({
  nom: nomNivell(id),
  columnes: [
    { titol: 'Codi', ample: 8 },
    { titol: 'Nom', ample: 28 },
    { titol: 'Model', ample: 8 },
    ...PREGUNTES.map((titol) => ({ titol, ample: 5 })),
  ],
  files: alumnes.map((a) => [
    /^\d+$/.test(a.codi) ? +a.codi : a.codi,
    a.nom,
    a.model,
    ...a.respostes.map((v) => (v === null ? '' : v === BLANC ? '—' : v)),
  ]),
  marca: (f, c) => c > 2 && alumnes[f].motius[c - 3] !== 0,
});

export const fullDeClau = (clau) => {
  const [cap, ...files] = enFiles(clau);
  return { nom: 'Clau', columnes: cap.map((titol, c) => ({ titol, ample: c < 2 ? 9 : 5 })), files };
};

/** Tots els fulls del llibre d'una feina. */
export function fullsDeFeina(f) {
  const meta = [
    ['FORMAT', FORMAT],
    ['PROVA', f.prova],
    ['CREADA', new Date(f.creada).toISOString()],
    ...f.documents.map((d) => ['DOCUMENT', d.pagines, ...d.fitxers]),
  ];
  for (const s of f.seccions) {
    for (const a of s.alumnes) {
      const dubtes = a.motius.flatMap((m, q) => (m ? [[q + 1, m]] : []));
      if (a.full) meta.push(['FULL', s.id, a.codi, a.full]);
      if (dubtes.length)
        meta.push(['DUBTES', s.id, a.codi, JSON.stringify(Object.fromEntries(dubtes))]);
    }
  }
  return [
    ...ambAlumnes(f).map(fullDeRespostes),
    ...(parts(f.clau).length ? [fullDeClau(f.clau)] : []),
    { nom: '_meta', columnes: [{}, {}, {}, {}], files: meta, ocult: true },
  ];
}

/**
 * Entén un llibre: { feina, avisos }, { senseNivell: true, posa(nivell) } si és dels antics i no diu quin
 * nivell és, o null si no és cap fitxer de respostes.
 */
export function feinaDeLlibre(fulls) {
  const meta = fulls.find((x) => x.nom === '_meta')?.files || [];
  const dada = (nom) => meta.find((m) => m[0] === nom)?.[1];
  const taules = fulls
    .filter((x) => !x.ocult && x.nom !== 'Clau')
    .flatMap((x) => {
      const T = llegeixTaula(x.files);
      return T ? [{ ...T, nivell: nivellDe(x.nom) }] : [];
    });
  if (!taules.length) return null;

  if (dada('FORMAT') !== FORMAT) return antiga(taules, dada);

  const clau = llegeixClau(fulls.find((x) => x.nom === 'Clau')?.files || []).clau;
  let f = novaFeina('cangur', {
    clau: Object.keys(clau).length ? clau : null,
    documents: meta
      .filter((m) => m[0] === 'DOCUMENT')
      .map(([, n, ...noms]) => ({ pagines: +n, fitxers: noms.filter(Boolean) })),
    creada: Date.parse(dada('CREADA')) || Date.now(),
  });
  const deMeta = (que, nivell) =>
    new Map(meta.filter((m) => m[0] === que && m[1] === nivell).map((m) => [m[2], m[3]]));
  for (const { nivell, alumnes } of taules) {
    if (!nivell) continue;
    const [fullsDe, dubtesDe] = [deMeta('FULL', nivell), deMeta('DUBTES', nivell)];
    for (const a of alumnes) {
      a.full = +fullsDe.get(a.codi) || null;
      for (const [q, m] of Object.entries(dubtes(dubtesDe.get(a.codi)))) a.motius[+q - 1] = m;
    }
    f = posa(f, nivell, alumnes);
  }
  return { feina: comenca(f), avisos: taules.flatMap((t) => t.avisos) };
}

/** Un fitxer de la versió anterior: un sol nivell, i les pàgines per ordre de fila. */
function antiga([taula], dada) {
  const { alumnes, avisos, nivell: delNom } = taula;
  const pagines = (dada('PAGES') || '').split(',').map(Number);
  if (pagines.length === alumnes.length) alumnes.forEach((a, i) => (a.full = pagines[i] || null));
  const munta = (nivell) => ({
    feina: comenca(posa(novaFeina('cangur'), nivell, alumnes)),
    avisos,
  });
  const nivell = NIVELLS.includes(dada('LEVEL')) ? dada('LEVEL') : delNom;
  return nivell ? munta(nivell) : { senseNivell: true, quants: alumnes.length, posa: munta };
}

const posa = (f, nivell, alumnes) =>
  afegeix(obreSeccio(f, nivell, NIVELLS), nivell, alumnes, perCodi);
/** Obre la primera pestanya. */
const comenca = (f) => (f.seccions.length ? { ...f, activa: f.seccions[0].id } : f);

function dubtes(text) {
  try {
    return JSON.parse(text || '{}');
  } catch {
    return {};
  }
}

/** Una taula amb les columnes Codi o Nom i P1…P30: { alumnes, avisos }, o null si no ho és. */
function llegeixTaula(files) {
  const [cap = [], ...dades] = files;
  const on = (nom) => cap.findIndex((c) => c.toLowerCase() === nom);
  const [codi, nom, model] = ['codi', 'nom', 'model'].map(on);
  const preguntes = PREGUNTES.map((p) => on(p.toLowerCase()));
  if ((codi < 0 && nom < 0) || preguntes.filter((c) => c >= 0).length < Q / 2) return null;

  const avisos = [];
  const usats = new Set();
  const alumnes = [];
  for (const fila of dades) {
    const casella = (c) => (c < 0 ? '' : (fila[c] ?? '').trim());
    if (!casella(codi) && !casella(nom)) continue;
    let k = casella(codi);
    if (!CODI.test(k) || usats.has(k)) {
      const nou = proximCodi(usats);
      avisos.push(
        k
          ? `El codi «${k}» ${usats.has(k) ? 'està repetit' : 'no té tres xifres'}: he posat el ${nou}${casella(nom) ? ` a ${casella(nom)}` : ''}.`
          : `${casella(nom)} no tenia codi: li he posat el ${nou}.`,
      );
      k = nou;
    }
    usats.add(k);
    const m = casella(model).toUpperCase();
    alumnes.push(
      nouAlumne(Q, {
        codi: k,
        nom: casella(nom),
        model: MODELS.includes(m) ? m : '',
        respostes: preguntes.map((c) => resposta(casella(c))),
      }),
    );
  }
  return { alumnes, avisos };
}
const resposta = (text) => {
  const v = text.toUpperCase();
  if (OPCIONS.includes(v) || v === NO_VALIDA) return v;
  return /^[—–\-_]$/.test(v) ? BLANC : null;
};
function proximCodi(usats) {
  let n = Math.max(100, ...[...usats].map(Number)) + 1;
  while (usats.has(String(n))) n++;
  return String(n);
}
