// ═══════════════════════════════════════════════════════════════════════
// js/documents.js — Els documents del Cangur que es poden baixar.
// ═══════════════════════════════════════════════════════════════════════

import { decimal, enumera, plural } from '../comu/base.js';
import { fesLlibre } from '../comu/excel.js';
import { ambAlumnes, situacio } from '../comu/feina.js';
import { nomFitxer } from '../comu/fitxers.js';
import { pdfDeTaules } from '../comu/pdf.js';
import { parts } from './clau.js';
import { fullDeClau, fullDeRespostes, fullsDeFeina } from './fitxer.js';
import { MAXIM, Q, nomNivell } from './prova.js';
import { resultats } from './puntuacio.js';

/** «3ESO» si només hi ha un nivell; si no, res. */
const nivellDelNom = (S) => (S.length === 1 ? S[0].id : '');

export const nomDeLaFeina = (f) => nomFitxer(['feina-cangur', nivellDelNom(ambAlumnes(f))], 'xlsx');
export const llibreDeLaFeina = (f) => fesLlibre(fullsDeFeina(f));

// ─── La taula de resultats ───────────────────────────────────────────

const punts = (i) => (r) => r.punts?.parts[i];
/** Amb dos decimals sempre: en una columna, les comes queden alineades. */
const num = (v) => (v === undefined || v === null ? '' : v.toFixed(2).replace('.', ','));
const quants = (que) => (r) => r.punts?.[que];
const pct = (r) => r.punts && (100 * r.punts.encerts) / Q;

/** Les columnes de la finestra i dels documents. ambNivell: quan n'hi ha més d'un a la mateixa taula. */
export function columnes(ambNivell) {
  const numero = (id, titol, valor, titolLlarg, text = (r) => num(valor(r)), format = '0.00') => ({
    id,
    titol,
    titolLlarg,
    valor,
    text,
    format,
    dreta: true,
  });
  const recompte = (id, titol, que, titolLlarg) =>
    numero(id, titol, quants(que), titolLlarg, (r) => String(r.punts?.[que] ?? ''), '0');
  return [
    {
      id: 'codi',
      titol: 'Codi',
      valor: (r) => +r.alumne.codi,
      text: (r) => r.alumne.codi,
      dreta: false,
    },
    ...(ambNivell
      ? [
          {
            id: 'nivell',
            titol: 'Nivell',
            valor: (r) => r.nivell,
            text: (r) => nomNivell(r.nivell),
          },
        ]
      : []),
    {
      id: 'nom',
      titol: 'Nom',
      valor: (r) => r.alumne.nom,
      text: (r) => r.alumne.nom,
      classe: 'nom',
    },
    {
      id: 'model',
      titol: 'Model',
      valor: (r) => r.alumne.model,
      text: (r) => r.alumne.model || '—',
    },
    numero('p3', '3 punts', punts(0), 'les preguntes de 3 punts'),
    numero('p4', '4 punts', punts(1), 'les preguntes de 4 punts'),
    numero('p5', '5 punts', punts(2), 'les preguntes de 5 punts'),
    { ...numero('total', 'Total', (r) => r.punts?.total, 'el total'), classe: 'total' },
    recompte('encerts', 'Encerts', 'encerts'),
    numero(
      'pct',
      '%',
      pct,
      'el percentatge d’encerts',
      (r) => (r.punts ? `${Math.round(pct(r))} %` : ''),
      '0 "%"',
    ),
    recompte('errors', 'Errors', 'errors'),
    recompte('blancs', 'Blanc', 'blancs', 'les respostes en blanc'),
    recompte('noValides', 'No vàl.', 'noValides', 'les respostes no vàlides'),
  ];
}

/** El que convé saber abans de fer servir les notes d'un nivell. */
export function avisosDe(R, nivell) {
  const qui = (r) => (r.alumne.nom ? `${r.alumne.codi} ${r.alumne.nom}` : r.alumne.codi);
  const diu = (text) =>
    nivell ? `${nomNivell(nivell)}: ${text[0].toLowerCase()}${text.slice(1)}` : text;
  const A = [];
  const perMotiu = new Map();
  for (const r of R)
    if (r.perQueNo) perMotiu.set(r.perQueNo, [...(perMotiu.get(r.perQueNo) || []), qui(r)]);
  for (const [motiu, noms] of perMotiu)
    A.push(diu(`${motiu}, i no puc puntuar ${enumera(noms, 6)}.`));
  const falten = R.filter((r) => r.falten && !r.perQueNo);
  if (falten.length)
    A.push(
      diu(
        `Hi ha respostes per entrar, i compten com si fossin en blanc: ${enumera(
          falten.map((r) => `${qui(r)} (${r.falten})`),
          6,
        )}.`,
      ),
    );
  const mirar = R.filter((r) => situacio(r.alumne).mirar);
  if (mirar.length) A.push(diu(`Queden dubtes per mirar: ${enumera(mirar.map(qui), 6)}.`));
  return A;
}

/** Mitjana, màxim i mínim, en una frase. */
export function resumDe(R) {
  const T = R.flatMap((r) => (r.punts ? [r.punts.total] : []));
  if (!T.length) return '';
  const mitjana = T.reduce((a, b) => a + b, 0) / T.length;
  return `${plural(T.length, 'alumne', 'alumnes')} · mitjana ${decimal(mitjana)} · màxim ${decimal(Math.max(...T))} · mínim ${decimal(Math.min(...T))} (de ${MAXIM})`;
}

const taulesDe = (f, S) =>
  S.map((s) => ({ s, R: resultats(s, f.clau?.[s.id]) })).filter(({ R }) => R.length);

const excelDeResultats = (f, S) =>
  fesLlibre(
    taulesDe(f, S).map(({ s, R }) => {
      const C = columnes(false);
      return {
        nom: nomNivell(s.id),
        columnes: C.map((c) => ({
          titol: c.titol,
          ample: c.id === 'nom' ? 28 : 10,
          dreta: c.dreta,
          format: c.format,
        })),
        files: R.map((r) => C.map((c) => c.valor(r) ?? (c.id === 'total' ? r.perQueNo : ''))),
      };
    }),
  );
const pdfDeResultats = (f, S) =>
  pdfDeTaules(
    'Resultats del Cangur',
    taulesDe(f, S).map(({ s, R }) => {
      const C = columnes(false);
      return {
        titol: `Cangur · ${nomNivell(s.id)}`,
        subtitol: resumDe(R),
        columnes: C.map((c) => ({ titol: c.titol, dreta: c.dreta })),
        files: R.map((r) => C.map((c) => c.text(r))),
        peu: avisosDe(R).join(' '),
      };
    }),
  );

// ─── La finestra «Baixar» ────────────────────────────────────────────

/** Documents per a obreBaixar(). haBaixat(): la feina ja és en un fitxer. */
export function documents(f, { haBaixat }) {
  const S = ambAlumnes(f);
  const deTots = S.length > 1;
  const nivells = deTots ? `Un full per nivell: ${enumera(S.map((s) => nomNivell(s.id)))}.` : '';
  const ambNota = taulesDe(f, S).some(({ R }) => R.some((r) => r.punts));
  const excel = (nom, fulls) => ({
    nom: 'Excel',
    fitxer: nomFitxer([nom, nivellDelNom(S)], 'xlsx'),
    fes: fulls,
  });
  return [
    {
      nom: 'Resultats',
      detall: `Els punts de cada alumne. ${nivells}`,
      principal: true,
      perQueNo: !S.length
        ? 'Encara no hi ha cap alumne.'
        : !ambNota && 'Encara no hi ha cap nota: mira la clau.',
      formats: [
        excel('cangur', () => excelDeResultats(f, S)),
        {
          nom: 'PDF',
          fitxer: nomFitxer(['cangur', nivellDelNom(S)], 'pdf'),
          fes: () => pdfDeResultats(f, S),
        },
      ],
    },
    {
      nom: 'Respostes',
      detall: 'El que ha contestat cada alumne.',
      perQueNo: !S.length && 'Encara no hi ha cap alumne.',
      formats: [excel('respostes', () => fesLlibre(S.map(fullDeRespostes)))],
    },
    {
      nom: 'Clau',
      detall: 'Per passar-la a un altre ordinador o a un altre professor.',
      perQueNo: !parts(f.clau).length && 'Encara no hi ha cap clau.',
      formats: [
        {
          nom: 'Excel',
          fitxer: nomFitxer(['clau-cangur'], 'xlsx'),
          fes: () => fesLlibre([fullDeClau(f.clau)]),
        },
      ],
    },
    {
      nom: 'Tota la feina',
      detall:
        'Alumnes, respostes, dubtes i clau, per continuar un altre dia o en un altre ordinador.',
      perQueNo: !S.length && 'Encara no hi ha cap alumne.',
      formats: [
        {
          nom: 'Excel',
          fitxer: nomDeLaFeina(f),
          async fes() {
            const blob = await llibreDeLaFeina(f);
            haBaixat();
            return blob;
          },
        },
      ],
    },
  ];
}
