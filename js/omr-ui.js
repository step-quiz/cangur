// ═══════════════════════════════════════════════════════════════════════
// js/omr-ui.js — Lectura òptica dels fulls: la finestra i el procés.
//
// Llegeix el nivell, el codi, el model i les 30 respostes de cada full
// escanejat dins del navegador, sense IA, sense clau i sense enviar res.
//
//   tria     quins fitxers, i la llista d'alumnes si es vol
//   llegint  mira una mostra, en dedueix el full i llegeix totes les pàgines
//   resum    què s'ha llegit, per nivells, i què convé saber
//   revisa   els dubtes, d'un en un, amb el retall i el full sencer
//
// El corrector treballa amb un sol grup: cada nivell s'hi carrega per
// separat, i la lectura es conserva fins que se'n comença una altra.
//
// El motor és a js/omr/ (vegeu js/omr/README.md); què cal revisar i com
// queda cada full, a js/omr/revisio.js. Aquí només hi ha pantalla.
// ═══════════════════════════════════════════════════════════════════════

import { Q, LEVELS } from './config.js';
import {
  getStuOrder,
  setStuMap,
  setStuModels,
  setStuNames,
  setStuOrder,
  setStuPages,
  setDetectedLevel,
  setCurIdx,
  setQIdx,
  markUnsaved,
} from './state.js';
import { render } from './render.js';
import { getKeyCfg, normalizeKey, displayKey } from './keyboard.js';
import { openDocument } from './pdf-viewer.js';
import { closeModal, hideCompletePrompt } from './student-modal.js';
import { showToast } from './ui.js';
import { creaLector } from './omr/client.js';
import { obreFitxers, dibuixa, pixels } from './omr/pagines.js';
import { MOSTRA, miraMostra, mostra } from './omr/sessio.js';
import { compara } from './omr/paper.js';
import { MENES, fesFulls } from './omr/simulador.js';
import { LLEU } from './omr/marques.js';
import { llegeixLlista } from './omr/llista.js';
import {
  compta,
  context,
  creaFull,
  dubtes,
  dubtesLleus,
  grups,
  nomDe,
  perCarregar,
  problemes,
  textMotiu,
} from './omr/revisio.js';

// ─── Estat ───────────────────────────────────────────────────────────
let lector = null; //          el motor (js/omr/client.js)
let doc = null; //             el document obert (js/omr/pagines.js)
let formes = []; //            els fulls que s'han deduït: mides i caselles
let fulls = []; //             un registre per pàgina (js/omr/revisio.js)
let llista = new Map(); //     alumnes enganxats: nivell → codi → nom
let ctx = null; //             el que se sap del conjunt
let carregats = new Set(); //  nivells que ja són al corrector
let marxa = 0; //              número de la lectura en curs: canvia si s'anul·la
let cua = []; //               dubtes que s'estan revisant
let pos = 0;

let simulacio = null; // si els fulls són del simulador, com n'ha anat la comprovació

const $ = (id) => document.getElementById(id);
/** Crea un element: el('button', { className: 'btn', onclick }, 'Text', altreElement) */
function el(nom, props, ...dins) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.includes('-') || k === 'role') e.setAttribute(k, v);
    else e[k] = v;
  }
  e.append(...dins.filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
const plural = (n, un, molts) => `${n.toLocaleString('ca')} ${n === 1 ? un : molts}`;
const nomValor = (v) => (v === '_' ? 'en blanc' : v === '?' ? 'no vàlida' : v);
/** 'pàg. 3, pàg. 4 i pàg. 9', o només les primeres si n'hi ha moltes. */
function enumera(noms, max = 12) {
  const v = noms.length > max ? [...noms.slice(0, max), `${noms.length - max} més`] : noms;
  return v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} i ${v.at(-1)}`;
}

// ─── Obrir, tancar i canviar de pas ──────────────────────────────────
const PASSOS = ['tria', 'simula', 'llegint', 'resum', 'revisa'];
const pasActual = () => PASSOS.find((p) => !$(`omr-${p}`).hidden);
function pas(nom) {
  for (const p of PASSOS) $(`omr-${p}`).hidden = p !== nom;
  $('omr-box').dataset.pas = nom; // l'amplada de la finestra depèn del pas
  $('omr-box').scrollTop = 0;
  $('omr-btn-close').disabled = nom === 'llegint';
  if (nom === 'simula') $('omr-titol').textContent = '🧪 Simulador · fulls inventats';
  if (nom === 'tria') $('omr-titol').textContent = '🔎 Lectura òptica dels fulls';
  // La llista d'alumnes es pot enganxar abans de llegir o després
  $(`omr-${nom}`).querySelector('.omr-lloc-llista')?.append($('omr-llista-bloc'));
}

export function openOmr() {
  $('pdf-prompt-overlay').classList.add('off');
  closeModal();
  $('omr-overlay').classList.remove('off');
  if (pasActual() === 'llegint') return;
  if (fulls.length && !simulacio) return pintaResum();
  pas('tria');
  $('omr-btn-tria').focus();
}

/** Tancar o ESC: de la revisió es torna al resum; mentre llegeix, no fa res. */
export function closeOmr() {
  const p = pasActual();
  if (p === 'llegint') return;
  if (p === 'revisa') pintaResum();
  else $('omr-overlay').classList.add('off');
}

// ─── Lectura ─────────────────────────────────────────────────────────
class Anullada extends Error {}

function progres(text, fet, total) {
  $('omr-estat').textContent = text;
  $('omr-barra').style.width = `${total ? Math.round((100 * fet) / total) : 0}%`;
}

/** Una lectura de debò que no s'ha carregat es perdria; una simulació, tant hi fa. */
const potComencar = () =>
  !!simulacio ||
  !nivellsPerCarregar().length ||
  confirm(
    'Encara hi ha nivells llegits que no has carregat, i es perdran.\n\nVols començar una lectura nova?',
  );

/** veritat: només si els fulls són del simulador, què hi ha a cada un. */
async function llegeix(fitxers, veritat = null) {
  if (!fitxers.length || (!veritat && !potComencar())) return;
  const jo = ++marxa;
  const viu = () => {
    if (jo !== marxa) throw new Anullada();
  };
  $('omr-error').textContent = '';
  progres('Preparant el lector…');
  pas('llegint');
  try {
    lector ??= await creaLector();
    await lector.crida('nova');
    viu();
    const d = await obreFitxers(fitxers);
    viu();
    const r = await llegeixPagines(d, viu);
    doc = d;
    formes = r.formes;
    fulls = r.fulls;
    carregats = new Set();
    ctx = context(fulls, llista);
    simulacio = veritat && comprova(veritat);
    pintaResum();
  } catch (e) {
    if (e instanceof Anullada) return;
    console.error('[OMR]', e);
    $('omr-error').textContent = e.message;
    pas('tria');
  }
}

async function llegeixPagines(d, viu) {
  const n = d.numPages;
  const llegits = [];
  const obre = (i) =>
    d
      .getPage(i + 1)
      .then(pixels)
      .catch((e) => ({ err: e.message }));
  let perQue = '';
  const mirades = new Set(); // pàgines que el lector ja té: no cal tornar-les a obrir
  const mira = async (i) => {
    const p = await obre(i);
    viu(); // abans de tocar el lector: potser ja està amb una altra lectura
    if (p.err) {
      perQue ||= p.err;
      return 0;
    }
    const quadrats = await lector.crida('mira', { i, ...p }, [p.d.buffer]);
    viu();
    mirades.add(i);
    return quadrats;
  };

  // 1 · una mostra de pàgines, per deduir com és el full
  const quantes = Math.min(n, MOSTRA);
  let k = 0;
  await miraMostra(n, (i) => {
    k++;
    progres(`Mirant com és el full: ${k} de ${Math.max(k, quantes)}`, k - 1, 2 * quantes + n);
    return mira(i);
  });
  if (!mirades.size) throw new Error(`No he pogut obrir cap pàgina. ${perQue}`);
  progres('Deduint on són les caselles…', quantes, 2 * quantes + n);
  const apres = await lector.crida('apren');
  viu();
  if (apres.error) throw new Error(apres.error);
  let formes = apres.formes;

  // 2 · totes les pàgines. Mentre el lector en llegeix una, ja s'obre la següent
  const llegeixTotes = async (quines, text) => {
    let seguent = null;
    const inici = performance.now();
    for (const [k, i] of quines.entries()) {
      const queda = k > 4 ? ((performance.now() - inici) / k) * (quines.length - k) : 0;
      const temps = queda > 8e3 ? ` · ${duracio(queda)}` : '';
      const base = quines.length === n ? 2 * quantes : 0;
      progres(`${text} ${k + 1} de ${quines.length}${temps}`, base + k, base + quines.length);
      const p = mirades.has(i) ? {} : await (seguent || obre(i));
      viu();
      const j = quines[k + 1];
      seguent = j === undefined || mirades.has(j) ? null : obre(j);
      const r = p.err
        ? { estat: 'fitxer', err: p.err }
        : await lector.crida('llegeix', { i, ...p }, p.d ? [p.d.buffer] : []);
      viu();
      mirades.delete(i);
      llegits[i] = creaFull(i + 1, d.nomPagina(i + 1), r);
      llegits[i].altra = !!r.altra || r.estat === 'altre';
      if (r.im) llegits[i].img = await aJpeg(r.im);
    }
  };
  await llegeixTotes([...Array(n).keys()], 'Llegint el full');

  // 3 · si ha sortit algun full que no era com els de la mostra, se n'aprèn i es torna a llegir
  const altres = [...llegits.keys()].filter((i) => llegits[i].altra);
  if (altres.some((i) => llegits[i].estat === 'llegit') || altres.length > 2) {
    try {
      for (const k of mostra(altres.length)) {
        progres('Mirant uns fulls que són diferents…', k, altres.length);
        await mira(altres[k]);
      }
      const mes = await lector.crida('mes');
      viu();
      if (mes.nous) {
        formes = mes.formes;
        await llegeixTotes(altres, 'Tornant a llegir els fulls diferents:');
      }
    } catch (e) {
      if (e instanceof Anullada) throw e;
      console.warn('[OMR] La segona ronda ha fallat; valen les lectures de la primera.', e);
    }
  }
  return { formes, fulls: llegits };
}

function duracio(ms) {
  const s = Math.round(ms / 1000);
  return s < 90 ? `queden uns ${Math.ceil(s / 5) * 5} s` : `queden uns ${Math.round(s / 60)} min`;
}

/** Grisos → JPEG. Un centenar de fulls ocupen uns 20 MB. */
function aJpeg({ w, h, d }) {
  const c = el('canvas', { width: w, height: h });
  const x = c.getContext('2d');
  const im = x.createImageData(w, h);
  const p = new Uint32Array(im.data.buffer);
  for (let i = 0; i < p.length; i++) p[i] = 0xff000000 | (d[i] * 0x010101);
  x.putImageData(im, 0, 0);
  return new Promise((ok) =>
    c.toBlob(
      (b) => {
        c.width = 0;
        ok(b);
      },
      'image/jpeg',
      0.75,
    ),
  );
}

// ─── Simulador ───────────────────────────────────────────────────────
/** Fulls inventats (js/omr/simulador.js) que passen pel mateix lector, per veure com es consulten els dubtes. */
export function openSimulador() {
  openOmr();
  const p = pasActual();
  if (p === 'llegint' || (simulacio && p !== 'tria')) return;
  if (simulacio && fulls.length) return pintaResum();
  pasSimula();
}
function pasSimula() {
  $('omr-sim-error').textContent = '';
  pas('simula');
  $('omr-sim-fes').focus();
}

const casellesSim = () => [...$('omr-sim-menes').querySelectorAll('input')];

async function simula() {
  if (!potComencar()) return;
  const jo = ++marxa;
  const n = +$('omr-sim-n').value;
  $('omr-sim-error').textContent = '';
  pas('llegint');
  try {
    const { fitxers, veritat } = await fesFulls({
      n,
      menes: casellesSim()
        .filter((c) => c.checked)
        .map((c) => c.value),
      quants: +$('omr-sim-quants').value,
      correccions: $('omr-sim-correccions').checked,
      progres: async (i) => {
        progres(`Fent el full simulat ${i + 1} de ${n}`, i, n);
        await new Promise((ok) => setTimeout(ok)); // que es pugui pintar la barra i anul·lar
        if (jo !== marxa) throw new Anullada();
      },
    });
    if (jo !== marxa) return;
    await llegeix(fitxers, veritat);
  } catch (e) {
    if (e instanceof Anullada) return;
    console.error('[OMR]', e);
    $('omr-sim-error').textContent = e.message;
    pas('simula');
  }
}

/** Abans que ningú revisi res: què hi havia als fulls i què n'ha demanat el lector. */
function comprova(veritat) {
  const full = (v) => fulls.find((f) => f.nom === v.nom);
  const nivell = (f, q) => (f.motius[q] ? (f.motius[q] & LLEU ? 1 : 2) : 0);
  const demana = (v, d) => {
    const f = full(v);
    if (f.estat === 'perdut') return 2;
    if (d.lloc === 'resposta') return nivell(f, d.q);
    return d.lloc === 'id' && problemes(f, ctx).length ? 2 : 0;
  };
  const llegit = (v, q) => {
    const f = full(v);
    return f.estat === 'llegit' ? { valor: f.respostes[q], dubte: nivell(f, q) } : null;
  };
  return compara(veritat, demana, llegit);
}

/** La llista de comprovació, al resum. */
function pintaSimulacio() {
  const caixa = $('omr-simulacio');
  caixa.hidden = !simulacio;
  $('omr-btn-nova').textContent = simulacio ? 'Fer una altra simulació' : 'Llegir uns altres fulls';
  $('omr-titol').textContent = simulacio
    ? '🧪 Simulador · fulls inventats'
    : '🔎 Lectura òptica dels fulls';
  if (!simulacio) return;
  const { dubtes: D, respostes, errors, demes } = simulacio;
  // De cada lloc dubtós: 3 el consulta sempre, 2 és dels poc importants, 1 l'ha llegit bé tot sol, 0 se li ha escapat
  const com = (d) => (d.vist ? d.vist + 1 : +d.be);
  const [mal, sol, lleus, tots] = [0, 1, 2, 3].map((n) => D.filter((d) => com(d) === n).length);
  const que = ({ mena }) => MENES.find((m) => m.id === mena).exemple;
  const on = (d) => (d.lloc === 'resposta' ? `pregunta ${d.q + 1}: ` : '');
  const COM = [
    ['✗', ' — llegit malament, i no t’avisa', 'mal'],
    ['·', ' — l’ha llegit bé sense preguntar', ''],
    ['◦', ' — poc important, només si el demanes', ''],
    ['✓', '', ''],
  ];
  const fila = (d) => {
    const [signe, cua, className] = COM[com(d)];
    return el('li', { className }, `${signe} ${d.nom} · ${on(d)}${que(d)}${cua}`);
  };
  const llocs = plural(D.length, 'lloc dubtós', 'llocs dubtosos');
  const repartits = enumera(
    [
      tots && `te’n consulta ${tots}`,
      lleus && `en deixa ${lleus} com a poc ${lleus === 1 ? 'important' : 'importants'}`,
      sol && `en llegeix bé ${sol} sense preguntar`,
      mal && `se n’hi escapen ${mal}`,
    ].filter(Boolean),
  );
  const frases = [
    !D.length
      ? 'No hi he posat cap lloc dubtós.'
      : tots === D.length
        ? `Hi he posat ${llocs} i el lector te’ls consulta tots.`
        : `Hi he posat ${llocs}: el lector ${repartits}.`,
    demes &&
      `També dubta de ${plural(demes, 'resposta que era clara', 'respostes que eren clares')}.`,
    errors
      ? `S’ha equivocat sense avisar en ${plural(errors, 'resposta', 'respostes')} de ${respostes.toLocaleString('ca')}.`
      : `De les ${respostes.toLocaleString('ca')} respostes llegides, cap no és equivocada sense avisar-te.`,
  ].filter(Boolean);
  caixa.replaceChildren(
    el('p', null, frases.join(' ')),
    D.length > 0 &&
      el(
        'details',
        null,
        el('summary', null, 'Veure què hi havia a cada full'),
        el('ul', null, ...D.map(fila)),
      ),
  );
}

// ─── Resum ───────────────────────────────────────────────────────────
const nivellsPerCarregar = () =>
  ctx ? grups(fulls, ctx).filter((g) => g.nivell && !carregats.has(g.nivell)) : [];

function pintaResum() {
  ctx = context(fulls, llista);
  const actius = fulls.filter(compta);
  const D = dubtes(fulls, ctx);
  const L = dubtesLleus(fulls);
  const quants = (tipus) => D.filter((d) => d.tipus === tipus).length;
  const [nr, nid, nb, np] = ['resposta', 'id', 'paper', 'pagina'].map(quants);
  const cal = [
    nr && `${plural(nr, 'resposta', 'respostes')} de ${(Q * actius.length).toLocaleString('ca')}`,
    nid && `la identificació de ${plural(nid, 'full', 'fulls')}`,
    nb && plural(nb, 'full mig esborrat', 'fulls mig esborrats'),
    np && plural(np, 'pàgina que no he pogut llegir', 'pàgines que no he pogut llegir'),
  ].filter(Boolean);

  $('omr-resum-titol').textContent = plural(actius.length, 'full llegit', 'fulls llegits');
  $('omr-resum-sub').textContent = cal.length
    ? `Cal que miris ${enumera(cal)}.`
    : `No queda cap dubte${L.length ? ' important' : ''} per revisar.`;
  pintaLleus(L, D.length);
  const b = $('omr-btn-revisa');
  b.hidden = !D.length;
  b.textContent = `Revisar ${plural(D.length, 'dubte', 'dubtes')} →`;

  $('omr-nivells').replaceChildren(...grups(fulls, ctx).map(filaNivell));
  const A = avisos();
  $('omr-avisos').replaceChildren(...A.map((a) => el('li', null, ...a)));
  $('omr-avisos').hidden = !A.length;
  pintaSimulacio();
  pas('resum');
}

/** Els dubtes poc importants no es demanen: s'ofereixen. */
function pintaLleus(L, importants) {
  const n = plural(L.length, 'dubte menys important', 'dubtes menys importants');
  const [crec, boto] =
    L.length === 1
      ? ['l’he llegit bé: si no el mires, val com està', 'Mirar-lo']
      : ['els he llegit bé: si no els mires, valen com estan', 'Mirar-los'];
  $('omr-lleus').hidden = !L.length;
  $('omr-lleus-text').textContent =
    `${importants ? 'A part, hi' : 'Hi'} ha ${n}. Crec que ${crec}.`;
  $('omr-btn-lleus').textContent = `${boto} també →`;
}

function filaNivell(g) {
  const quants = plural(g.fulls.length, 'full', 'fulls');
  if (!g.nivell) {
    const un = g.fulls.length === 1;
    const tria = LEVELS.map((lv) =>
      el('button', { className: 'btn', onclick: () => posaNivell(g.fulls, lv) }, lv),
    );
    return el(
      'div',
      { className: 'omr-nivell' },
      el('b', null, 'Sense nivell'),
      el(
        'span',
        null,
        un
          ? `${g.fulls[0].nom}. Tria'n el nivell:`
          : `${quants}. Si són tots del mateix nivell, tria'l:`,
      ),
      el('div', { className: 'omr-tria-nivell' }, ...tria),
    );
  }
  const codis = g.codis.length ? `codis ${g.codis[0]}–${g.codis.at(-1)}` : '';
  const falten =
    g.falten.length && g.falten.length < Math.max(12, g.fulls.length)
      ? `${g.ambLlista ? 'sense full' : 'hi falten'}: ${enumera(g.falten, 8)}`
      : '';
  const pend = [
    g.respostes && plural(g.respostes, 'resposta dubtosa', 'respostes dubtoses'),
    g.esborrats && plural(g.esborrats, 'full mig esborrat', 'fulls mig esborrats'),
  ].filter(Boolean);
  const fet = carregats.has(g.nivell);
  const boto = g.id // sense saber qui és cada full no es pot carregar el nivell
    ? el(
        'button',
        { className: 'btn', onclick: () => revisa(g.nivell) },
        `Confirmar ${plural(g.id, 'full', 'fulls')} →`,
      )
    : el(
        'button',
        { className: `btn ${fet ? '' : 'pri'}`, onclick: () => carrega(g.nivell) },
        fet ? 'Tornar a carregar' : `Carregar ${g.nivell}`,
      );
  return el(
    'div',
    { className: 'omr-nivell' },
    el('b', null, g.nivell),
    el(
      'span',
      null,
      [quants, codis, falten].filter(Boolean).join(' · '),
      pend.length > 0 && el('em', null, enumera(pend)),
    ),
    fet && el('span', { className: 'omr-fet' }, '✓ carregat'),
    boto,
  );
}

function posaNivell(g, nivell) {
  for (const f of g) {
    f.nivell = nivell;
    f.dubtes.nivell = null;
  }
  pintaResum();
}

/** El que convé saber dels fulls encara que no calgui decidir res. Cada avís és una llista de textos i elements. */
function avisos() {
  const A = [];
  const fort = (t) => el('b', null, t);
  const noms = (F) => enumera(F.map((f) => (f.codi ? `${f.nom} (${f.codi})` : f.nom)));
  const actius = fulls.filter(compta);
  const que = (cond) => actius.filter(cond);

  const perduts = fulls.filter((f) => f.estat === 'perdut');
  if (perduts.length) A.push([fort('No els he pogut llegir: '), `${noms(perduts)}.`]);
  const bits = que((f) => f.bit1);
  if (bits.length) {
    A.push([
      fort('Escanejats en blanc i negre pur: '),
      `${bits.length === actius.length ? 'tots' : noms(bits)}. Així es perden els traços fluixos: on es nota que en falten, et demano que miris el paper. Si pots, torna'ls a escanejar en escala de grisos.`,
    ]);
  }
  const tics = que((f) => f.noCreus);
  if (tics.length) {
    A.push([
      fort('Marquen amb tics o ratlles: '),
      `${noms(tics)}. Els he llegit igualment, però segons les instruccions del Cangur només compten les X.`,
    ]);
  }
  const plenes = que((f) => f.plenes >= 3);
  if (plenes.length) {
    A.push([
      fort('Omplen caselles i no hi fan cap creu nova: '),
      `${noms(plenes)}. Segons les instruccions estan anul·lades: les he deixat en blanc.`,
    ]);
  }
  const rodones = que((f) => f.rodones);
  if (rodones.length) {
    A.push([
      fort('Encerclen caselles plenes: '),
      `${noms(rodones)}. Al Cangur això no recupera la resposta, i no les he comptat.`,
    ]);
  }
  const buits = que((f) => f.respostes.filter((v) => v === '_').length >= 24);
  if (buits.length) A.push([fort('Gairebé tot en blanc: '), `${noms(buits)}.`]);
  for (const camp of new Set(formes.flatMap((f) => f.falta))) {
    A.push([
      fort(`No he trobat les caselles del camp «${camp}» `),
      'en algun dels fulls: l’hauràs d’escriure tu.',
    ]);
  }
  const blancs = fulls.filter((f) => f.estat === 'blanc');
  if (blancs.length)
    A.push([fort('Pàgines sense caselles, que no he comptat: '), `${noms(blancs)}.`]);
  const fora = fulls.filter((f) => f.estat === 'descartat');
  if (fora.length) {
    const recupera = () => {
      for (const f of fora) f.estat = f.forma === null ? 'perdut' : 'llegit';
      pintaResum();
    };
    A.push([
      fort('Descartades per tu: '),
      `${noms(fora)}. `,
      el('button', { className: 'btn', onclick: recupera }, 'Recuperar'),
    ]);
  }
  return A;
}

// ─── Carregar un nivell al corrector ─────────────────────────────────
function carrega(nivell) {
  const g = grups(fulls, ctx).find((x) => x.nivell === nivell);
  const hi = getStuOrder().length;
  if (
    hi &&
    !confirm(
      `Les dades actuals (${plural(hi, 'alumne', 'alumnes')}) seran substituïdes ` +
        `pels fulls de ${nivell} (${plural(g.fulls.length, 'alumne', 'alumnes')}).\n` +
        `Si no les has desat, cancel·la i fes abans «Desar respostes d'alumnes».\n\nContinuar?`,
    )
  )
    return;

  const d = perCarregar(g, ctx);
  if (simulacio) for (const c of d.order) d.names[c] = `Simulat ${c}`;
  setStuMap(d.map);
  setStuModels(d.models);
  setStuNames(d.names);
  setStuOrder(d.order);
  setStuPages(d.pages);
  setDetectedLevel(nivell);
  // Comença pel primer alumne que tingui alguna resposta pendent
  const i = Math.max(
    0,
    d.order.findIndex((c) => d.map[c].includes(null)),
  );
  const q = d.map[d.order[i]].indexOf(null);
  setCurIdx(i);
  setQIdx(q < 0 ? Q : q);
  hideCompletePrompt();
  markUnsaved();
  render();
  carregats.add(nivell);
  $('omr-overlay').classList.add('off');
  openDocument(doc, doc.nom);

  const mes = nivellsPerCarregar().map((x) => x.nivell);
  showToast(
    `✓ ${plural(d.order.length, 'alumne', 'alumnes')} de ${nivell}.` +
      (d.pendents
        ? ` ⚠️ ${plural(d.pendents, 'resposta pendent', 'respostes pendents')} (·).`
        : '') +
      (mes.length ? ` Queden per carregar: ${enumera(mes)}.` : ''),
    d.pendents || mes.length ? 7000 : 4000,
  );
}

// ─── Revisió ─────────────────────────────────────────────────────────
/** Comença a revisar tots els dubtes, o només els que no deixen carregar un nivell. */
function revisa(nivell = null, lleus = false) {
  ctx = context(fulls, llista);
  cua = lleus
    ? dubtesLleus(fulls)
    : dubtes(fulls, ctx).filter((d) => !nivell || (d.tipus === 'id' && d.f.nivell === nivell));
  pos = 0;
  if (!cua.length) return pintaResum();
  pas('revisa');
  pintaDubte();
}

function mou(d) {
  pos = Math.max(0, pos + d);
  ctx = context(fulls, llista);
  // Arreglar un full en pot haver arreglat un altre (un codi repetit): aquell ja no cal ensenyar-lo
  const resolt = (x) => x.tipus === 'id' && !problemes(x.f, ctx).length;
  while (d > 0 && pos < cua.length && resolt(cua[pos])) pos++;
  if (pos < cua.length) return pintaDubte();
  // Al final es torna a mirar, perquè també en pot haver creat un de nou
  const vells = new Set(cua.map((x) => x.f));
  const nous = dubtes(fulls, ctx).filter((x) => x.tipus !== 'resposta' && vells.has(x.f));
  if (nous.length && !cua.repas) {
    cua = Object.assign(nous, { repas: true });
    pos = 0;
    return pintaDubte();
  }
  pintaResum();
}

function pintaDubte() {
  ctx = context(fulls, llista);
  const { f, tipus, q } = cua[pos];
  const quin = [f.nom, f.codi && `codi ${f.codi}`, f.nivell, f.model && `model ${f.model}`];
  $('omr-compta').textContent = `${cua.repas ? 'Repàs · ' : ''}${pos + 1} de ${cua.length}`;
  $('omr-quin').textContent = quin.filter(Boolean).join(' · ');
  $('omr-btn-enrere').disabled = pos === 0;
  const caixa = $('omr-dubte');
  if (tipus === 'resposta') caixa.replaceChildren(...dubteResposta(f, q));
  else if (tipus === 'id') caixa.replaceChildren(...dubteId(f));
  else if (tipus === 'paper') caixa.replaceChildren(...dubtePaper(f));
  else caixa.replaceChildren(...dubtePagina(f));
  caixa.scrollTop = 0;
  pintaPlana(cua[pos]).catch((e) => console.warn('[OMR]', e));
}

// · Una resposta
const VALORS = [
  ['A', 'A'],
  ['B', 'B'],
  ['C', 'C'],
  ['D', 'D'],
  ['E', 'E'],
  ['_', 'blank'],
  ['?', 'invalid'],
];

function dubteResposta(f, q) {
  const tecles = getKeyCfg();
  const retall = el('canvas', { className: 'omr-retall' });
  pintaRetall(retall, f, zonaFila(f, q));
  const boto = ([v, accio]) =>
    el(
      'button',
      {
        className: `omr-valor ${v === f.respostes[q] ? 'actual' : ''}`,
        onclick: () => decideix(v),
      },
      el('b', null, v === '_' ? 'En blanc' : v === '?' ? 'No vàlida' : v),
      el('kbd', null, displayKey(tecles[accio])),
    );
  return [
    el('h3', null, `Pregunta ${q + 1}`),
    retall,
    el('p', null, f.vist.has(q) ? 'Ja l’has confirmada.' : textMotiu(f.motius[q])),
    el('div', { className: 'omr-valors' }, ...VALORS.slice(0, 5).map(boto)),
    el('div', { className: 'omr-valors' }, ...VALORS.slice(5).map(boto)),
    el(
      'p',
      { className: 'omr-ajuda' },
      el('kbd', null, '↵'),
      ` accepta la lectura del programa: `,
      el('b', null, nomValor(f.respostes[q])),
      '.',
    ),
  ];
}
function decideix(v) {
  const { f, q } = cua[pos];
  f.respostes[q] = v;
  f.vist.add(q);
  mou(1);
}

// · Un full que ha perdut traços a l'escàner: es compara tot amb el paper
// Cap botó no té el focus: qui va acceptant dubtes amb Retorn no l'ha de donar per bo sense mirar-lo
function dubtePaper(f) {
  const lletra = (v) => (v === null ? '·' : v === '_' ? '—' : v);
  const fila = (v, q) =>
    el(
      'span',
      { className: f.motius[q] & ~128 ? 'mal' : '' },
      `${q + 1}`,
      el('b', null, lletra(v)),
    );
  const boto = (text, onclick) => el('button', { className: 'btn', onclick }, text);
  return [
    el('h3', null, 'Compara aquest full amb el paper'),
    el(
      'p',
      null,
      'S’ha escanejat en blanc i negre pur i s’hi han perdut traços: hi pot faltar alguna marca. Això és el que n’he llegit:',
    ),
    el('div', { className: 'omr-trenta' }, ...f.respostes.map(fila)),
    el(
      'div',
      { className: 'omr-peu' },
      boto('Tot coincideix', () => resolPaper(f, 'bo')),
      boto('Corregir pregunta per pregunta', () => resolPaper(f, 'files')),
      boto('Entraré jo les respostes', () => resolPaper(f, 'ma')),
    ),
  ];
}
function resolPaper(f, com) {
  f.vist.add('paper');
  if (com === 'files') {
    cua.splice(pos, 1, ...f.respostes.map((_, q) => ({ f, tipus: 'resposta', q })));
    return pintaDubte();
  }
  if (com === 'ma') {
    f.respostes.fill(null);
    f.motius.fill(0);
  }
  f.respostes.forEach((_, q) => f.vist.add(q));
  mou(1);
}

// · La identificació
let idEsborrany = null; // { nivell, codi, model } mentre s'edita

function dubteId(f) {
  idEsborrany = { nivell: f.nivell, codi: f.codi || '', model: f.model };
  const P = problemes(f, ctx);
  const mal = new Set(P.map((p) => p.camp));
  const retalls = [];
  if (f.forma !== null) {
    for (const zona of zonesId(f)) {
      const c = el('canvas', { className: 'omr-retall id' });
      pintaRetall(c, f, zona);
      retalls.push(c);
    }
  }
  const nom = el('span', { className: 'omr-nom' });
  const codi = el('input', {
    className: 'name-input omr-codi',
    id: 'omr-codi',
    maxLength: 3,
    value: idEsborrany.codi,
    inputMode: 'numeric',
    autocomplete: 'off',
    'aria-label': 'Codi',
    oninput() {
      this.value = this.value.replace(/\D/g, '');
      idEsborrany.codi = this.value;
      actualitza();
    },
  });
  const nivells = LEVELS.map((lv) =>
    el('button', { className: 'btn', onclick: () => canvia('nivell', lv) }, lv),
  );
  const models = ['A', 'B'].map((m) =>
    el('button', { className: 'btn', onclick: () => canvia('model', m) }, m),
  );
  const ok = el(
    'button',
    { className: 'btn pri', id: 'omr-id-ok', onclick: acceptaId },
    'Acceptar ↵',
  );
  const canvia = (camp, v) => {
    idEsborrany[camp] = v;
    actualitza();
  };
  const actualitza = () => {
    nivells.forEach((b) => b.classList.toggle('pri', b.textContent === idEsborrany.nivell));
    models.forEach((b) => b.classList.toggle('pri', b.textContent === idEsborrany.model));
    nom.textContent = nomDe(ctx, idEsborrany.nivell, idEsborrany.codi);
    $('omr-id-error')?.replaceChildren();
  };
  actualitza();
  const fila = (camp, text, ...x) =>
    el(
      'div',
      { className: `omr-camp ${mal.has(camp) ? 'mal' : ''}` },
      el('span', null, text),
      ...x,
    );
  setTimeout(() => (mal.has('codi') ? codi : ok).focus());
  return [
    el('h3', null, 'Qui és i quina prova fa'),
    ...retalls,
    el('ul', { className: 'omr-problemes' }, ...P.map((p) => el('li', null, p.text))),
    fila('nivell', 'Nivell', ...nivells),
    fila('codi', 'Codi', codi, nom),
    fila('model', 'Model', ...models),
    el('p', { className: 'm-err on', id: 'omr-id-error', role: 'alert' }),
    el(
      'div',
      { className: 'omr-peu' },
      el(
        'button',
        { className: 'btn', onclick: () => resolPagina('descartat') },
        'Descartar aquest full',
      ),
      ok,
    ),
  ];
}
function acceptaId() {
  const { f } = cua[pos];
  const { nivell, codi, model } = idEsborrany;
  const error = (...t) => {
    $('omr-id-error').replaceChildren(...t);
  };
  if (!nivell) return error('Tria el nivell.');
  if (!/^[1-9]\d\d$/.test(codi)) {
    $('omr-codi').focus();
    return error('El codi ha de tenir tres xifres.');
  }
  if (!model) return error('Tria el model.');
  const abans = [f.nivell, f.codi, f.model, new Set(f.vist)];
  Object.assign(f, { nivell, codi, model });
  f.vist.add('id');
  ctx = context(fulls, llista);
  const greu = problemes(f, ctx).find((p) => p.greu);
  if (greu) {
    // un altre full té el mateix codi: el que està malament pot ser aquell
    const altre = ctx.repetits.get(`${nivell} ${codi}`).find((g) => g !== f);
    [f.nivell, f.codi, f.model, f.vist] = abans;
    ctx = context(fulls, llista);
    const mira = () => {
      cua.splice(pos, 0, { f: altre, tipus: 'id' });
      pintaDubte();
    };
    return error(
      `${greu.text} `,
      el('button', { className: 'btn', onclick: mira }, `Mirar ${altre.nom}`),
    );
  }
  mou(1);
}

// · Una pàgina que no s'ha pogut llegir
// Cap botó no té el focus: qui va acceptant dubtes amb Retorn no l'ha de descartar sense voler
function dubtePagina(f) {
  const queden = cua.slice(pos).filter((d) => d.tipus === 'pagina').length;
  return [
    el('h3', null, 'Pàgina no llegida'),
    el(
      'p',
      null,
      f.error || 'No s’assembla prou als altres fulls, o està massa tapada, tallada o moguda.',
    ),
    el(
      'div',
      { className: 'omr-peu' },
      el(
        'button',
        { className: 'btn', onclick: () => resolPagina('descartat') },
        'No és cap full: descartar-la',
      ),
      el(
        'button',
        { className: 'btn', onclick: () => resolPagina('manual') },
        'Entraré jo les respostes',
      ),
      // Pàgines d'un altre formulari: una per una serien molts clics. Des del resum es poden recuperar
      queden > 2 &&
        el(
          'button',
          { className: 'btn', onclick: descartaTotes },
          `Descartar les ${queden} que no he pogut llegir`,
        ),
    ),
  ];
}
function descartaTotes() {
  const fora = (d, i) => i >= pos && d.tipus === 'pagina';
  cua.filter(fora).forEach((d) => (d.f.estat = 'descartat'));
  cua = Object.assign(
    cua.filter((d, i) => !fora(d, i)),
    { repas: cua.repas },
  );
  mou(0);
}
function resolPagina(estat) {
  const { f } = cua[pos];
  f.estat = estat;
  if (estat === 'manual') {
    cua[pos] = { f, tipus: 'id' };
    return pintaDubte();
  }
  cua = Object.assign(
    cua.filter((d, i) => d.f !== f || i < pos),
    { repas: cua.repas },
  );
  mou(0);
}

// ─── Imatges de la revisió ───────────────────────────────────────────
const mapes = new Map(); // full → ImageBitmap de la pàgina redreçada; només els últims
async function mapa(f) {
  if (!f.img) return null;
  if (!mapes.has(f)) {
    mapes.set(f, createImageBitmap(f.img));
    if (mapes.size > 6) {
      const [vell, m] = mapes.entries().next().value;
      mapes.delete(vell);
      m.then((b) => b.close());
    }
  }
  return mapes.get(f);
}

// Les zones són [x0, y0, x1, y1] en unitats de la forma: el costat d'una casella en fa 10,84
const caselles = (f, prova) => {
  const { files, caselles: C } = formes[f.forma];
  return files.filter(prova).flatMap((r) => C.slice(r.ini, r.ini + r.n));
};
const zona = (C, e, d, t, b) => [
  Math.min(...C.map((c) => c[0])) - e,
  Math.min(...C.map((c) => c[1])) - t,
  Math.max(...C.map((c) => c[0])) + d,
  Math.max(...C.map((c) => c[1])) + b,
];
const zonaFila = (f, q) =>
  zona(
    caselles(f, (_, r) => r === q),
    38,
    12,
    17,
    17,
  );
const zonesId = (f) => {
  const dalt = caselles(f, (r) => r.camp && r.camp !== 'model');
  const model = caselles(f, (r) => r.camp === 'model');
  return [
    dalt.length && zona(dalt, 58, 14, 18, 9),
    model.length && zona(model, 64, 14, 12, 12),
  ].filter(Boolean);
};

async function pintaRetall(c, f, [x0, y0, x1, y1]) {
  const k = Math.min(4, 520 / (x1 - x0));
  c.width = Math.round((x1 - x0) * k);
  c.height = Math.round((y1 - y0) * k);
  const m = await mapa(f);
  if (!m) return;
  const e = m.width / formes[f.forma].W;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = 'high';
  x.drawImage(m, x0 * e, y0 * e, (x1 - x0) * e, (y1 - y0) * e, 0, 0, c.width, c.height);
}

/** El full sencer, amb un marc a cada resposta llegida i la fila q ressaltada. */
async function pintaPlana({ f, tipus, q }) {
  const c = $('omr-plana');
  const torn = ++pintaPlana.torn;
  const m = f.img ? await mapa(f) : await dibuixa(await doc.getPage(f.pag), 1400).catch(() => null);
  if (torn !== pintaPlana.torn) return; // mentrestant s'ha passat a un altre dubte
  const x = c.getContext('2d');
  c.width = m ? m.width : 10;
  c.height = m ? m.height : 10;
  if (!m) return;
  x.drawImage(m, 0, 0);
  if (f.forma === null) {
    c.parentElement.scrollTop = 0;
    return;
  }

  const { W, files, caselles: C } = formes[f.forma];
  const e = c.width / W;
  const banda = (z, color) => {
    x.fillStyle = color;
    x.fillRect(z[0] * e, z[1] * e, (z[2] - z[0]) * e, (z[3] - z[1]) * e);
  };
  for (let r = 0; r < Q; r++) {
    const v = 'ABCDE'.indexOf(f.respostes[r]);
    if (v < 0 || (tipus !== 'paper' && f.motius[r] && !f.vist.has(r))) continue;
    const [u, w, h] = C[files[r].ini + v];
    x.strokeStyle = 'rgba(26,79,138,.75)';
    x.lineWidth = 1.6 * e;
    x.strokeRect((u - h - 3) * e, (w - h - 3) * e, (2 * h + 6) * e, (2 * h + 6) * e);
  }
  const Z =
    tipus === 'resposta'
      ? [zonaFila(f, q)]
      : tipus === 'paper'
        ? [zonaFila(f, 0), zonaFila(f, Q - 1)]
        : zonesId(f);
  if (tipus !== 'paper') Z.forEach((z) => banda(z, 'rgba(255,190,0,.30)'));
  const mig = Z.length ? ((Z[0][1] + Z.at(-1)[3]) / 2) * e * (c.clientWidth / c.width) : 0;
  c.parentElement.scrollTop = mig - c.parentElement.clientHeight / 2;
}
pintaPlana.torn = 0;

// ─── Teclat de la revisió ────────────────────────────────────────────
function tecla(e) {
  if ($('omr-overlay').classList.contains('off') || pasActual() !== 'revisa') return;
  if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Escape' || e.key === 'Tab') return;
  const { tipus, f, q } = cua[pos];
  const focus = document.activeElement;
  const escriu = focus?.tagName === 'INPUT';
  const fes = (acte) => {
    e.preventDefault();
    if (!e.repeat) acte();
  };

  // Amb el codi a mig canviar, les fletxes mouen el cursor del camp i no el fan perdre
  const aMitges = escriu && idEsborrany.codi !== (f.codi || '');
  if (!aMitges && e.key === 'ArrowLeft') return fes(() => mou(-1));
  if (!aMitges && e.key === 'ArrowRight') return fes(() => mou(1));
  if (tipus === 'resposta') {
    const k = normalizeKey(e);
    const tecles = getKeyCfg();
    const v = VALORS.find(([, accio]) => tecles[accio] === k);
    if (v) return fes(() => decideix(v[0]));
    if (k === tecles.erase) return fes(() => mou(-1));
    if (e.key === 'Enter') return fes(() => decideix(f.respostes[q]));
  }
  if (tipus === 'id') {
    // Retorn accepta la fitxa, també just després de clicar un nivell o un model; als altres botons, els prem
    const altreBoto =
      focus?.tagName === 'BUTTON' && !focus.closest('.omr-camp') && focus.id !== 'omr-id-ok';
    if (e.key === 'Enter' && !altreBoto) return fes(acceptaId);
    const k = e.key.toUpperCase();
    const model =
      ['A', 'B'].includes(k) &&
      [...$('omr-dubte').querySelectorAll('.omr-camp .btn')].find((b) => b.textContent === k);
    if (model) return fes(() => model.click());
    if (!escriu && /^\d$/.test(e.key)) ($('omr-codi').select(), $('omr-codi').focus()); // la xifra ja hi cau
  }
}

// ─── Esdeveniments ───────────────────────────────────────────────────
export function initOmrListeners() {
  $('omr-sim-menes').replaceChildren(
    ...MENES.map((m) =>
      el(
        'label',
        null,
        el('input', { type: 'checkbox', value: m.id, checked: true }),
        ` ${m.text}`,
      ),
    ),
  );
  $('omr-sim-tots').addEventListener('click', () =>
    casellesSim().forEach((c) => (c.checked = true)),
  );
  $('omr-sim-cap').addEventListener('click', () =>
    casellesSim().forEach((c) => (c.checked = false)),
  );
  $('omr-sim-fes').addEventListener('click', simula);
  $('omr-btn-simula').addEventListener('click', pasSimula);
  $('omr-sim-torna').addEventListener('click', () => pas('tria'));
  const fitxers = $('omr-files');
  $('omr-btn-tria').addEventListener('click', () => fitxers.click());
  fitxers.addEventListener('change', () => {
    const F = [...fitxers.files];
    fitxers.value = '';
    llegeix(F);
  });
  const zonaTria = $('omr-tria');
  zonaTria.addEventListener('dragover', (e) => {
    e.preventDefault();
    zonaTria.classList.add('sobre');
  });
  zonaTria.addEventListener('dragleave', () => zonaTria.classList.remove('sobre'));
  zonaTria.addEventListener('drop', (e) => {
    e.preventDefault();
    zonaTria.classList.remove('sobre');
    llegeix([...e.dataTransfer.files]);
  });

  $('omr-llista').addEventListener('input', () => {
    llista = llegeixLlista($('omr-llista').value);
    const n = [...llista].map(
      ([nv, m]) => `${plural(m.size, 'alumne', 'alumnes')}${nv ? ` de ${nv}` : ''}`,
    );
    $('omr-llista-info').textContent = n.length
      ? `✓ ${enumera(n)}`
      : $('omr-llista').value.trim()
        ? 'No hi trobo cap codi de tres xifres.'
        : '';
    if (pasActual() === 'resum') pintaResum();
  });

  $('omr-btn-anulla').addEventListener('click', () => {
    marxa++;
    fulls.length ? pintaResum() : pas('tria');
  });
  $('omr-btn-close').addEventListener('click', closeOmr);
  $('omr-btn-nova').addEventListener('click', () => (simulacio ? pasSimula() : pas('tria')));
  $('omr-btn-revisa').addEventListener('click', () => revisa());
  $('omr-btn-lleus').addEventListener('click', () => revisa(null, true));
  $('omr-btn-enrere').addEventListener('click', () => mou(-1));
  $('omr-btn-endavant').addEventListener('click', () => mou(1));
  $('omr-btn-surt').addEventListener('click', pintaResum);
  document.addEventListener('keydown', tecla);
  window.addEventListener('beforeunload', (e) => {
    if (simulacio || !nivellsPerCarregar().length) return;
    e.preventDefault();
    e.returnValue = '';
  });
}
