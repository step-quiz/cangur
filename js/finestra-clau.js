// ═══════════════════════════════════════════════════════════════════════
// js/finestra-clau.js — La clau de respostes: enganxar-la, obrir-la o
// teclejar-la, i veure què hi ha posat.
//
// La clau no porta dades de ningú: el navegador la recorda fins que
// s'esborra, i val per a totes les feines. Cada lletra que es tecleja queda
// posada a l'instant, i per això no hi ha cap botó de desar.
// ═══════════════════════════════════════════════════════════════════════

import { el, enumera, omple, preferencies } from '../comu/base.js';
import { llegeixLlibre } from '../comu/excel.js';
import { triaFitxers } from '../comu/fitxers.js';
import { confirma, obreFinestra, tria } from '../comu/pantalla/dialeg.js';
import { creaCaselles, posaCasella } from '../comu/pantalla/graella.js';
import { icona } from '../comu/pantalla/icones.js';
import { queFa, teclesDe } from '../comu/pantalla/tecles.js';
import {
  ambPart,
  clauBuida,
  combina,
  diferencies,
  faltenA,
  filesDeText,
  llegeixClau,
  nomClau,
  parts,
} from './clau.js';
import { COLUMNES, MODELS, NIVELLS, OPCIONS, Q, nomCurt, nomNivell } from './prova.js';

const RECORDADA = 'cangur-clau';

/** La clau que hi ha posada: la de la feina oberta o, si no n'hi ha cap, la que recorda el navegador. */
export const clauPosada = (app) =>
  app.feina.ara ? app.feina.ara.clau : preferencies.llegeix(RECORDADA);

export function posaClau(app, clau) {
  const nova = parts(clau).length ? clau : null;
  if (!app.feina.ara?.simulada) preferencies.desa(RECORDADA, nova); // la dels fulls inventats no val per a res més
  if (app.feina.ara) app.feina.canvia((f) => ({ ...f, clau: nova }), { desfer: false });
  app.repinta(); // la capçalera de la pantalla d'inici també la diu
}

const frase = (D) =>
  enumera(
    D.map(
      ({ nivell, model, preguntes }) =>
        `${nomClau(nivell, model)} (${preguntes.length > 6 ? `${preguntes.length} preguntes` : `${preguntes.length === 1 ? 'pregunta' : 'preguntes'} ${enumera(preguntes)}`})`,
    ),
    4,
  );

/** La clau que ha de quedar quan se n'obre una altra. Si contradiu la que hi ha posada, es pregunta quina val. */
export async function reconcilia(app, delFitxer) {
  const posada = clauPosada(app);
  if (!parts(delFitxer).length) return posada;
  const D = diferencies(posada, delFitxer);
  if (!D.length) return combina(posada, delFitxer);
  const r = await tria({
    titol: 'Aquest fitxer porta una altra clau',
    text: [
      `No diu el mateix que la que tens posada: ${frase(D)}.`,
      'Si la correcta és la del fitxer, la que tens posada se substituirà.',
    ],
    opcions: [
      { text: 'Quedar-me la que tinc', valor: 'posada' },
      { text: 'Fer servir la del fitxer', valor: 'fitxer', principal: true },
    ],
  });
  return r === 'posada' ? combina(delFitxer, posada) : combina(posada, delFitxer);
}

/** Les claus que hi ha en un llibre: [{ nom, clau, avisos }], una per full que en tingui. */
export const clausDeLlibre = (fulls) =>
  fulls
    .filter((x) => !x.ocult)
    .map((x) => ({ nom: x.nom, ...llegeixClau(x.files) }))
    .filter((x) => parts(x.clau).length);

/** Si hi ha més d'un full amb claus que es contradiuen, es tria quin. Torna { clau, avisos } o null. */
export async function triaFullDeClau(C) {
  if (!C.length) return null;
  const xoquen = C.some((a, i) => C.slice(i + 1).some((b) => diferencies(a.clau, b.clau).length));
  if (!xoquen) {
    return { clau: C.reduce((c, x) => combina(c, x.clau), {}), avisos: C.flatMap((x) => x.avisos) };
  }
  const i = await tria({
    titol: 'Quin full porta la clau?',
    text: 'En aquest Excel n’hi ha més d’una, i no diuen el mateix.',
    opcions: C.map((c, k) => ({ text: c.nom, valor: k, principal: k === 0 })),
  });
  return i === null ? null : C[i];
}

/** «hi falta la 12», «hi falten la 12 i la 27» o, si són moltes, «hi falten 15 respostes». */
function queHiFalta(falten) {
  if (falten.length > 8) return `hi falten ${falten.length} respostes`;
  return `${falten.length === 1 ? 'hi falta' : 'hi falten'} ${enumera(falten.map((q) => `la ${q}`))}`;
}

/** on: { nivell, model } per obrir-la directament teclejant aquella. Torna quan es tanca. */
export function obreClau(app, on = null) {
  let mode = on ? 'tecleja' : 'enganxa';
  let part = on || { nivell: app.feina.ara?.activa || null, model: 'A' };
  let q = 0; //          casella on s'escriu
  let proposta = null; // { clau, avisos } entesa del text o del fitxer, abans de posar-la

  const pestanyes = el('div', { className: 'pestanyes-text', role: 'tablist' });
  const zona = el('div', { className: 'clau-zona' });
  const taula = el('table', { className: 'clau-taula' });
  const falta = el('p', { className: 'clau-falta' });
  const treu = el(
    'button',
    { type: 'button', className: 'boto petit perill', onclick: esborraTota },
    'Esborrar tota la clau',
  );
  const w = obreFinestra({
    titol: 'Clau de respostes',
    mida: 'mitjana',
    classe: 'finestra-clau',
    cos: [
      pestanyes,
      zona,
      el('section', { className: 'clau-posada' }, el('h3', null, 'Què hi ha posat'), taula, falta),
    ],
    peu: [
      treu,
      el(
        'button',
        { type: 'button', className: 'boto principal', onclick: () => w.demanaTancar() },
        'Fet',
      ),
    ],
    potTancar: () => {
      if (!proposta || mode === 'tecleja') return true;
      proposaTancar();
      return false;
    },
  });

  const clau = () => clauPosada(app) || {};
  const deLaPart = () => clau()[part.nivell]?.[part.model] || clauBuida();

  // ─── Les tres maneres d'entrar-la ───
  const MODES = [
    ['enganxa', 'Enganxar'],
    ['fitxer', 'Fitxer'],
    ['tecleja', 'Teclejar'],
  ];
  function canvia(nou) {
    mode = nou;
    proposta = null;
    pinta();
  }

  const text = el('textarea', {
    rows: 5,
    spellcheck: false,
    placeholder: '3r ESO A: EABCE EBEBB AEEDD…\n3r ESO B: CDAEB BACDE EADCB…',
    'aria-label': 'Clau enganxada',
    oninput() {
      const { nivell } = part;
      proposta = this.value.trim() ? llegeixClau(filesDeText(this.value), { nivell }) : null;
      pintaProposta();
    },
  });
  const entesa = el('div', { className: 'clau-entesa', 'aria-live': 'polite' });

  function pintaEnganxa() {
    text.value = '';
    omple(
      zona,
      el(
        'p',
        null,
        'Copia-la de l’Excel o escriu-la: una línia per a cada nivell i model, amb les 30 lletres.',
      ),
      text,
      entesa,
    );
    pintaProposta();
    text.focus();
  }
  function pintaFitxer() {
    const boto = el(
      'button',
      { type: 'button', className: 'boto principal', onclick: obreFitxer },
      'Triar un Excel',
    );
    omple(
      zona,
      el(
        'p',
        null,
        'Una fila per a cada nivell i model: el nom a la primera columna («Primer ESO model A», «3r ESO B»…) i les 30 respostes a les següents.',
      ),
      boto,
      entesa,
    );
    pintaProposta();
    boto.focus();
  }
  async function obreFitxer() {
    const [f] = await triaFitxers({ accepta: '.xlsx,.xls', uns: false });
    if (!f) return;
    omple(entesa, el('p', { className: 'mut' }, 'Llegint…'));
    try {
      const triada = await triaFullDeClau(clausDeLlibre(await llegeixLlibre(f)));
      proposta = triada || { clau: {}, avisos: [`A ${f.name} no hi trobo cap clau.`] };
      pintaProposta();
    } catch (e) {
      omple(entesa, el('p', { className: 'mal' }, e.message));
    }
  }

  /** El que s'ha entès, abans de posar-ho. */
  function pintaProposta() {
    if (!proposta) return omple(entesa);
    const P = parts(proposta.clau);
    const canvien = diferencies(clau(), proposta.clau);
    omple(
      entesa,
      P.length
        ? el(
            'p',
            { className: 'be' },
            icona('fet'),
            ` He entès ${enumera(P.map((p) => nomClau(p.nivell, p.model) + (p.falten.length ? ` (${Q - p.falten.length} de ${Q})` : '')))}.`,
          )
        : !proposta.avisos.length &&
            el(
              'p',
              { className: 'mal' },
              'No hi trobo cap clau. Cada línia ha de dir el nivell i el model, i després les 30 respostes.',
            ),
      proposta.avisos.length > 0 &&
        el('ul', { className: 'compte' }, ...proposta.avisos.map((a) => el('li', null, a))),
      canvien.length > 0 &&
        el(
          'p',
          { className: 'compte' },
          `Substituirà la que hi ha posada, que era diferent: ${frase(canvien)}.`,
        ),
      P.length > 0 &&
        el(
          'button',
          { type: 'button', className: 'boto principal', onclick: posaProposta },
          'Posar aquesta clau',
        ),
    );
  }
  function posaProposta() {
    const [p] = parts(proposta.clau);
    posaClau(app, combina(clau(), proposta.clau));
    proposta = null;
    part = { nivell: p.nivell, model: p.model };
    text.value = '';
    omple(
      entesa,
      el(
        'p',
        { className: 'be' },
        icona('fet'),
        ' Posada. Si hi toques una clau, a sota, la pots repassar.',
      ),
    );
    pintaTaula();
  }
  async function proposaTancar() {
    if (!parts(proposta.clau).length) {
      proposta = null;
      return w.tanca();
    }
    const si = await tria({
      titol: 'Encara no l’has posada',
      text: `He entès ${enumera(parts(proposta.clau).map((p) => nomClau(p.nivell, p.model)))}, però encara no ho has acceptat.`,
      opcions: [
        { text: 'Tancar sense posar-la', valor: false },
        { text: 'Posar-la', valor: true, principal: true },
      ],
    });
    if (si === null) return;
    if (si) posaProposta();
    proposta = null;
    w.tanca();
  }

  // ─── Teclejar-la ───
  let C = null;
  function pintaTecleja() {
    if (!part.nivell) {
      return omple(
        zona,
        el('p', null, 'De quin nivell i model és?'),
        el(
          'div',
          { className: 'tria-nivell' },
          ...NIVELLS.map((n) =>
            el(
              'button',
              { type: 'button', className: 'boto', onclick: () => vesAPart(n, 'A') },
              nomNivell(n),
            ),
          ),
        ),
      );
    }
    C = creaCaselles(app.prova, null, (k) => {
      q = k;
      pintaCaselles();
      C.node.focus();
    });
    C.node.tabIndex = 0;
    C.node.setAttribute('role', 'group');
    C.node.setAttribute('aria-label', `Clau de ${nomClau(part.nivell, part.model)}`);
    C.node.addEventListener('keydown', tecla);
    omple(
      zona,
      el('h3', { className: 'clau-quina' }, nomClau(part.nivell, part.model)),
      el(
        'div',
        { className: 'junts models' },
        ...MODELS.map((m) =>
          el(
            'button',
            {
              type: 'button',
              className: 'boto petit',
              'aria-pressed': String(m === part.model),
              onclick: () => vesAPart(part.nivell, m),
            },
            `Model ${m}`,
          ),
        ),
      ),
      C.node,
      el(
        'div',
        { className: 'clau-lletres' },
        ...OPCIONS.map((v, i) =>
          el(
            'button',
            {
              type: 'button',
              className: 'boto',
              title: `Tecla ${teclesDe(i)}`,
              onclick: () => escriu(v),
            },
            v,
          ),
        ),
        el(
          'button',
          { type: 'button', className: 'boto', title: 'Tecla X', onclick: esborra },
          icona('esborra', 'Esborrar'),
        ),
      ),
      el('p', { className: 'clau-context', 'aria-live': 'polite' }),
    );
    pintaCaselles();
    C.node.focus();
  }
  function vesAPart(nivell, model) {
    part = { nivell, model };
    mode = 'tecleja';
    const [primer] = faltenA(deLaPart());
    q = primer ? primer - 1 : 0;
    pinta();
  }
  function pintaCaselles() {
    const R = deLaPart();
    R.forEach((v, k) =>
      posaCasella(C.caselles[k], {
        text: v ?? '·',
        classes: [k === q && 'ara', !v && 'falta'],
        dita: `Pregunta ${k + 1}: ${v ?? 'per entrar'}`,
      }),
    );
    const falten = faltenA(R);
    const altre = MODELS.find((m) => m !== part.model);
    const context = zona.querySelector('.clau-context');
    if (falten.length) omple(context, `Hi ha ${Q - falten.length} respostes de ${Q}.`);
    else {
      omple(
        context,
        el(
          'span',
          { className: 'be' },
          icona('fet'),
          ` ${nomClau(part.nivell, part.model)}, completa. `,
        ),
        faltenA(clau()[part.nivell]?.[altre] || clauBuida()).length > 0 &&
          el(
            'button',
            {
              type: 'button',
              className: 'boto principal petit',
              onclick: () => vesAPart(part.nivell, altre),
            },
            `Passar al model ${altre}`,
            el('kbd', null, '↵'),
          ),
      );
    }
  }
  const posaLletra = (k, v) => {
    const R = deLaPart().map((x, i) => (i === k ? v : x));
    posaClau(app, ambPart(clau(), part.nivell, part.model, R.some(Boolean) ? R : null));
    pintaTaula();
  };
  function escriu(v) {
    if (q >= Q) return;
    posaLletra(q, v);
    q = Math.min(q + 1, Q);
    pintaCaselles();
    C.node.focus();
  }
  /** Com a la graella: esborra la d'aquí o, si és buida, la d'abans. */
  function esborra() {
    const k = q < Q && deLaPart()[q] ? q : q - 1;
    if (k < 0) return;
    q = k;
    posaLletra(k, null);
    pintaCaselles();
    C.node.focus();
  }
  function tecla(e) {
    const t = queFa(e);
    if (
      !t ||
      ['dubte', 'desa', 'desfes', 'refes', 'ajuda', 'blanc', 'noValida', 'alumne'].includes(t.fa)
    )
      return;
    e.preventDefault();
    if (t.fa === 'opcio') escriu(OPCIONS[t.i]);
    else if (t.fa === 'esborra') esborra();
    else if (t.fa === 'retorn') zona.querySelector('.clau-context button')?.click();
    else {
      const c = Math.floor(Math.min(q, Q - 1) / COLUMNES[0].length);
      const n = COLUMNES[0].length;
      const on = Math.min(q, Q - 1);
      const nou = {
        amunt: on - 1,
        avall: on + 1,
        esquerra: c ? on - n : on,
        dreta: c < 2 ? on + n : on,
      }[t.capA];
      q = Math.min(Q - 1, Math.max(0, nou));
      pintaCaselles();
    }
  }

  // ─── Què hi ha posat ───
  function pintaTaula() {
    const K = clau();
    const casella = (n, m) => {
      const R = K[n]?.[m];
      const fets = R ? Q - faltenA(R).length : 0;
      const ara = mode === 'tecleja' && part.nivell === n && part.model === m;
      const com = !R ? 'cap' : fets === Q ? 'fet' : 'mig';
      const dit = `${nomClau(n, m)}: ${{ cap: 'buida', mig: `${fets} de ${Q}`, fet: 'completa' }[com]}`;
      return el(
        'td',
        null,
        el(
          'button',
          {
            type: 'button',
            className: `${com} ${ara ? 'ara' : ''}`,
            title: `${dit}. Toca-la per escriure-hi.`,
            'aria-label': dit,
            onclick: () => vesAPart(n, m),
          },
          { cap: '—', mig: String(fets), fet: icona('fet') }[com],
        ),
      );
    };
    omple(
      taula,
      el(
        'thead',
        null,
        el(
          'tr',
          null,
          el('td'),
          ...NIVELLS.map((n) => el('th', { scope: 'col', title: nomNivell(n) }, nomCurt(n))),
        ),
      ),
      el(
        'tbody',
        null,
        ...MODELS.map((m) =>
          el('tr', null, el('th', { scope: 'row' }, m), ...NIVELLS.map((n) => casella(n, m))),
        ),
      ),
    );
    const P = parts(K);
    const coixes = P.filter((p) => p.falten.length);
    const soles = P.filter((p) => !K[p.nivell][MODELS.find((m) => m !== p.model)]);
    falta.hidden = !coixes.length && !soles.length;
    omple(
      falta,
      ...coixes.map((p) =>
        el('span', null, `${nomClau(p.nivell, p.model)}: ${queHiFalta(p.falten)}. `),
      ),
      ...soles.map((p) =>
        el('span', null, `De ${nomNivell(p.nivell)} només hi ha el model ${p.model}. `),
      ),
    );
    treu.hidden = !P.length;
  }
  async function esborraTota() {
    const si = await confirma({
      titol: 'Vols esborrar tota la clau?',
      text: `Hi ha ${enumera(parts(clau()).map((p) => nomClau(p.nivell, p.model)))}.`,
      si: 'Esborrar-la',
      no: 'No',
      perill: true,
    });
    if (!si) return;
    posaClau(app, null);
    q = 0;
    pinta();
  }

  function pinta() {
    omple(
      pestanyes,
      ...MODES.map(([id, nom]) =>
        el(
          'button',
          {
            type: 'button',
            role: 'tab',
            'aria-selected': String(id === mode),
            onclick: () => canvia(id),
          },
          nom,
        ),
      ),
    );
    pintaTaula();
    ({ enganxa: pintaEnganxa, fitxer: pintaFitxer, tecleja: pintaTecleja })[mode]();
  }
  pinta();
  // si, amb la finestra oberta, es deixa anar un Excel amb una clau, la taula l'ha d'ensenyar
  const deixaDEscoltar = app.pantalla.escolta(pintaTaula);
  return w.resultat.finally(deixaDEscoltar);
}
