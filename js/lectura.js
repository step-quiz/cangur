// ═══════════════════════════════════════════════════════════════════════
// js/lectura.js — Lectura òptica dels fulls del Cangur: la finestra i el procés.
//
//   llegint   el progrés, amb l'opció d'entrar les respostes a mà
//   resum     què s'ha llegit, per nivells, i què convé saber
//   revisió   els dubtes, d'un en un (comu/pantalla/revisio.js)
//   simula    fulls inventats, per veure com va
//
// Tots els nivells passen a la graella d'un sol cop, cada un a la seva
// pestanya. Un full que no se sap de qui és no hi passa fins que s'aclareix;
// una resposta que es dubta, sí, i hi surt marcada.
//
// El motor és a js/omr/ (vegeu-ne el README); què cal revisar i com queda cada
// full, a js/omr/revisio.js.
// ═══════════════════════════════════════════════════════════════════════

import { el, enter, enumera, omple, plural } from '../comu/base.js';
import { alumnes, mescla, nouAlumne, obreSeccio, situacio } from '../comu/feina.js';
import { creaLector } from '../comu/omr/client.js';
import { Anullada, llegeixDocument } from '../comu/omr/lectura.js';
import { LLEU } from '../comu/omr/motius.js';
import { obreFitxers } from '../comu/omr/pagines.js';
import { compara } from '../comu/omr/paper.js';
import { creaRetalls } from '../comu/omr/retalls.js';
import { avisa } from '../comu/pantalla/avis.js';
import { obreFinestra, tria } from '../comu/pantalla/dialeg.js';
import { icona } from '../comu/pantalla/icones.js';
import { creaRevisio } from '../comu/pantalla/revisio.js';
import { creaIdentificacio } from './identifica.js';
import { llegeixLlista } from './llista.js';
import * as mostres from './omr/sessio.js';
import {
  alumnesDe,
  compta,
  context,
  creaFull,
  dubtes,
  dubtesLleus,
  grups,
  problemes,
  textMotiu,
} from './omr/revisio.js';
import { MENES, fesFulls } from './omr/simulador.js';
import { NIVELLS, Q, nomNivell } from './prova.js';

const CARPETA = new URL('./omr/', import.meta.url);

/**
 * nova(canvis)   una feina nova, buida
 * potDeixarla()  promesa: si es pot deixar la feina que hi ha oberta
 * aMa(doc)       entrar les respostes a mà mirant un document
 * alPassar()     els alumnes ja són a la graella
 */
export function creaLectura(app, { nova, potDeixarla, aMa, alPassar }) {
  let lector = null;
  let marxa = 0; //          el número de la lectura en curs: canvia si s'anul·la o en comença una altra
  let L = null; //           la lectura feta: { doc, formes, fulls, imatges, veritat, simulacio, enganxada, revisio, feina }
  let w = null; //           la finestra, mentre és oberta

  // ─── La lectura ───
  /** Comença una lectura i torna la funció que comprova que encara interessa. */
  function comenca() {
    const jo = ++marxa;
    return () => {
      if (jo !== marxa) throw new Anullada();
    };
  }
  async function llegeixTot(doc, viu, progres) {
    lector ??= await creaLector(CARPETA);
    await lector.crida('nova');
    viu();
    return llegeixDocument({
      lector,
      doc,
      mostres,
      creaFull,
      diferent: (r) => !!r.altra || r.estat === 'altre',
      progres,
      viu,
    });
  }

  /** La lectura feta, si és de la feina oberta o encara no és de cap. La d'una altra feina ja no serveix. */
  function vigent() {
    if (L?.feina && L.feina !== app.feina.ara?.id) oblida();
    return L;
  }
  const sensePassar = () => L.fulls.filter((f) => compta(f) && !f.passat);

  /** veritat: què hi ha a cada full, si són del simulador. */
  async function llegeix(fitxers, veritat = null) {
    if (vigent() && !veritat && !(await potDeixarLectura())) return;
    const viu = comenca();
    const barra = el('div');
    const estat = el('p', { role: 'status' }, 'Preparant el lector…');
    let doc = null;
    let volAMa = false; // ho ha demanat abans que el fitxer fos obert
    const aMaJa = () => {
      volAMa = true;
      if (!doc) return;
      atura();
      aMa(doc);
    };
    pas(
      'llegint',
      'Llegint els fulls',
      [el('div', { className: 'progres' }, barra), estat],
      [
        el('button', { type: 'button', className: 'boto', onclick: atura }, 'Anul·lar'),
        !veritat &&
          el(
            'button',
            { type: 'button', className: 'boto', onclick: aMaJa },
            'No els llegeixis: entraré jo les respostes',
          ),
      ],
    );
    const progres = (text, fet, total) => {
      estat.textContent = text;
      barra.style.width = `${Math.round((100 * fet) / (total || 1))}%`;
    };
    try {
      doc = await obreFitxers(fitxers);
      viu();
      if (volAMa) return aMaJa();
      const { formes, fulls } = await llegeixTot(doc, viu, progres);
      oblida();
      L = {
        doc,
        formes,
        fulls,
        imatges: creaRetalls({ doc, formes }),
        enganxada: new Map(),
        veritat,
      };
      L.simulacio = veritat && comprova(veritat);
      pintaResum();
    } catch (e) {
      if (e instanceof Anullada) return;
      console.warn('[lectura]', e);
      noHaPogut(e, doc, veritat);
    }
  }
  const atura = () => {
    marxa++;
    tancaFinestra();
  };
  function noHaPogut(e, doc, veritat) {
    pas(
      'error',
      'No s’han pogut llegir',
      [
        el('p', { className: 'mal' }, e.message),
        el(
          'p',
          null,
          'Comprova que siguin els fulls de respostes del Cangur, sencers i ben enfocats. Si pots, torna’ls a escanejar en escala de grisos i a 200 ppp o més.',
        ),
      ],
      [
        doc &&
          !veritat &&
          el(
            'button',
            { type: 'button', className: 'boto', onclick: () => (tancaFinestra(), aMa(doc)) },
            'Entrar jo les respostes',
          ),
        el(
          'button',
          { type: 'button', className: 'boto principal', onclick: tancaFinestra },
          'Tancar',
        ),
      ],
    );
  }

  /** Llegeix un document sense tocar cap resposta, només per poder-hi marcar les files. Si no se'n surt, tant és. */
  async function prepara(doc, inici) {
    if (L?.doc === doc) return;
    const { id } = app.feina.ara;
    const viu = comenca();
    try {
      const { formes, fulls } = await llegeixTot(doc, viu, () => {});
      if (app.feina.ara?.id !== id) return;
      app.fulls.posaLectures(inici, lectures(formes, fulls));
      app.repinta();
    } catch (e) {
      if (!(e instanceof Anullada))
        console.info('[lectura] No es podran marcar les files:', e.message);
    }
  }
  const lectures = (formes, fulls) =>
    new Map(fulls.filter((f) => f.img).map((f) => [f.pag, { img: f.img, forma: formes[f.forma] }]));

  // ─── La finestra ───
  function pas(nom, titol, cos, peu) {
    if (!w) {
      w = obreFinestra({ titol, classe: 'lectura', potTancar });
      w.caixa.addEventListener('keydown', (e) => {
        if (w.caixa.dataset.pas !== 'revisio' || e.defaultPrevented || e.repeat) return;
        if (L.revisio.tecla(e)) e.preventDefault();
      });
    }
    w.caixa.dataset.pas = nom; // la mida depèn del pas
    w.posaTitol(titol);
    omple(w.cos, ...cos);
    w.cos.scrollTop = 0;
    w.posaPeu(...peu);
  }
  function tancaFinestra() {
    w?.tanca();
    w = null;
  }
  /** Esc i la creu: de la revisió es torna al resum, i una lectura que no s'ha fet servir no es perd sense dir-ho. */
  function potTancar() {
    const nom = w.caixa.dataset.pas;
    if (nom === 'llegint') return false;
    if (nom === 'revisio') {
      pintaResum();
      return false;
    }
    if (nom === 'resum' && !L.feina && perPassar().length) {
      potDeixarLectura().then((si) => si && (oblida(), tancaFinestra()));
      return false;
    }
    w = null;
    return true;
  }
  async function potDeixarLectura() {
    if (!L || L.simulacio || !sensePassar().length) return true;
    return (
      (await tria({
        titol: 'Aquesta lectura encara no és a la graella',
        text: `Hi ha ${plural(sensePassar().length, 'full llegit que no hi ha passat', 'fulls llegits que no hi han passat')}. Si la deixes, l’hauràs de tornar a fer.`,
        opcions: [
          { text: 'Deixar-la', valor: 'deixa', perill: true },
          { text: 'Continuar', valor: null, principal: true },
        ],
      })) === 'deixa'
    );
  }
  function oblida() {
    L?.imatges.buida();
    L = null;
  }

  // ─── El resum ───
  /** La llista d'alumnes: la que s'enganxa aquí i els que ja són a la feina. */
  function llistaActual() {
    const M = new Map([...L.enganxada].map(([n, m]) => [n, new Map(m)]));
    for (const s of app.feina.ara?.seccions || []) {
      // només és una llista de classe si hi ha qui encara no té respostes
      const A = s.alumnes.filter((a) => a.nom);
      if (!A.some((a) => situacio(a).buit)) continue;
      if (!M.has(s.id)) M.set(s.id, new Map());
      for (const a of A) M.get(s.id).set(a.codi, a.nom);
    }
    return M;
  }
  const elConjunt = () => context(L.fulls, llistaActual());
  /** Els fulls que ja es poden passar a la graella i encara no hi són. */
  const perPassar = () => {
    const ctx = elConjunt();
    return L.fulls.filter((f) => compta(f) && !f.passat && !problemes(f, ctx).length);
  };

  function pintaResum() {
    const ctx = elConjunt();
    const actius = L.fulls.filter(compta);
    const D = dubtes(L.fulls, ctx).filter((d) => !d.f.passat);
    const lleus = dubtesLleus(L.fulls).filter((d) => !d.f.passat);
    const quants = (tipus) => D.filter((d) => d.tipus === tipus).length;
    const [nr, nid, nb, np] = ['resposta', 'id', 'paper', 'pagina'].map(quants);
    const cal = [
      nr && `${plural(nr, 'resposta', 'respostes')} de ${enter(Q * actius.length)}`,
      nid && `la identificació de ${plural(nid, 'full', 'fulls')}`,
      nb && plural(nb, 'full mig esborrat', 'fulls mig esborrats'),
      np && plural(np, 'pàgina que no he pogut llegir', 'pàgines que no he pogut llegir'),
    ].filter(Boolean);
    const passen = perPassar();
    const queden = actius.filter((f) => !f.passat).length - passen.length;
    const A = avisos();

    pas(
      'resum',
      L.simulacio ? 'Fulls inventats' : 'Lectura dels fulls',
      [
        el(
          'div',
          { className: 'resultat' },
          el('h3', null, plural(actius.length, 'full llegit', 'fulls llegits')),
          el(
            'p',
            { className: cal.length ? 'compte' : 'be' },
            cal.length ? `Cal que miris ${enumera(cal)}.` : 'No queda cap dubte per mirar.',
          ),
          D.length > 0 &&
            el(
              'button',
              { type: 'button', className: 'boto principal', onclick: () => revisa(D) },
              `Revisar ${plural(D.length, 'dubte', 'dubtes')}`,
              icona('dreta'),
            ),
        ),
        lleus.length > 0 && ofereixLleus(lleus, D.length > 0),
        L.simulacio && pintaSimulacio(),
        el('div', { className: 'nivells' }, ...grups(L.fulls, ctx).map(filaNivell)),
        A.length > 0 && el('ul', { className: 'notes' }, ...A.map((a) => el('li', null, ...a))),
        !L.simulacio && llistaPerEnganxar(),
      ],
      [
        el(
          'button',
          { type: 'button', className: 'boto', onclick: () => w.demanaTancar() },
          'Tancar',
        ),
        passen.length > 0 &&
          el(
            'button',
            { type: 'button', className: `boto ${D.length ? '' : 'principal'}`, onclick: passa },
            `Passar ${plural(passen.length, 'alumne', 'alumnes')} a la graella`,
          ),
        passen.length > 0 &&
          (nr + nb > 0 || queden > 0) &&
          el(
            'p',
            { className: 'mut nota-peu' },
            [
              nr + nb > 0 && 'Els dubtes que no miris ara quedaran marcats a la graella.',
              queden > 0 &&
                `${queden === 1 ? 'Un full no hi passarà' : `${queden} fulls no hi passaran`} fins que se sàpiga de qui ${queden === 1 ? 'és' : 'són'}.`,
            ]
              .filter(Boolean)
              .join(' '),
          ),
      ],
    );
  }

  /** Els dubtes poc importants no es demanen: s'ofereixen. */
  function ofereixLleus(D, aPart) {
    const n = plural(D.length, 'dubte menys important', 'dubtes menys importants');
    const crec =
      D.length === 1
        ? 'Crec que l’he llegit bé: si no el mires, val com està.'
        : 'Crec que els he llegit bé: si no els mires, valen com estan.';
    return el(
      'p',
      { className: 'mut' },
      `${aPart ? 'A part, hi' : 'Hi'} ha ${n}. ${crec} `,
      el(
        'button',
        { type: 'button', className: 'enllac', onclick: () => revisa(D) },
        D.length === 1 ? 'Mirar-lo' : 'Mirar-los',
      ),
    );
  }

  function filaNivell(g) {
    const quants = plural(g.fulls.length, 'full', 'fulls');
    if (!g.nivell) {
      return el(
        'div',
        { className: 'nivell' },
        el('b', null, 'Sense nivell'),
        el(
          'span',
          null,
          g.fulls.length === 1
            ? `${g.fulls[0].nom}. Tria’n el nivell:`
            : `${quants}. Si són tots del mateix nivell, tria’l:`,
        ),
        el(
          'div',
          { className: 'tria-nivell' },
          ...NIVELLS.map((n) =>
            el(
              'button',
              { type: 'button', className: 'boto petit', onclick: () => posaNivell(g.fulls, n) },
              nomNivell(n),
            ),
          ),
        ),
      );
    }
    const codis =
      g.codis.length > 1
        ? `codis ${g.codis[0]}–${g.codis.at(-1)}`
        : g.codis.length
          ? `codi ${g.codis[0]}`
          : '';
    const falten =
      g.falten.length && g.falten.length < Math.max(12, g.fulls.length)
        ? `${g.ambLlista ? 'sense full' : g.falten.length === 1 ? 'hi falta' : 'hi falten'}: ${enumera(g.falten, 8)}`
        : '';
    const pendents = [
      g.id && `${plural(g.id, 'full', 'fulls')} per identificar`,
      g.respostes && plural(g.respostes, 'resposta dubtosa', 'respostes dubtoses'),
      g.esborrats && plural(g.esborrats, 'full mig esborrat', 'fulls mig esborrats'),
    ].filter(Boolean);
    const passats = g.fulls.filter((f) => f.passat).length;
    return el(
      'div',
      { className: 'nivell' },
      el('b', null, nomNivell(g.nivell)),
      el(
        'span',
        null,
        [quants, codis, falten].filter(Boolean).join(' · '),
        pendents.length > 0 && passats < g.fulls.length && el('em', null, enumera(pendents)),
      ),
      passats > 0 &&
        el(
          'span',
          { className: 'be' },
          icona('fet'),
          passats === g.fulls.length ? ' a la graella' : ` ${passats} a la graella`,
        ),
    );
  }
  function posaNivell(F, nivell) {
    for (const f of F) {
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
    const actius = L.fulls.filter(compta);
    const posa = (F, titol, text) => F.length && A.push([fort(`${titol}: `), text(F)]);

    posa(
      L.fulls.filter((f) => f.estat === 'perdut'),
      'No els he pogut llegir',
      (F) => `${noms(F)}.`,
    );
    posa(
      actius.filter((f) => f.bit1),
      'Escanejats en blanc i negre pur',
      (F) =>
        `${F.length === actius.length ? 'tots' : noms(F)}. Així es perden els traços fluixos: on es nota que en falten, et demano que miris el paper. Si pots, torna’ls a escanejar en escala de grisos.`,
    );
    posa(
      actius.filter((f) => f.noCreus),
      'Marquen amb tics o ratlles',
      (F) =>
        `${noms(F)}. Els he llegit igualment, però segons les instruccions del Cangur només compten les X.`,
    );
    posa(
      actius.filter((f) => f.plenes >= 3),
      'Omplen caselles i no hi fan cap creu nova',
      (F) => `${noms(F)}. Segons les instruccions estan anul·lades: les he deixat en blanc.`,
    );
    posa(
      actius.filter((f) => f.rodones),
      'Encerclen caselles plenes',
      (F) => `${noms(F)}. Al Cangur això no recupera la resposta, i no les he comptat.`,
    );
    posa(
      actius.filter((f) => f.respostes.filter((v) => v === '_').length >= 24),
      'Gairebé tot en blanc',
      (F) => `${noms(F)}.`,
    );
    for (const camp of new Set(L.formes.flatMap((f) => f.falta)))
      A.push([
        fort(`No he trobat les caselles del camp «${camp}» `),
        'en algun dels fulls: l’hauràs d’escriure tu.',
      ]);
    posa(
      L.fulls.filter((f) => f.estat === 'blanc'),
      'Pàgines sense caselles, que no he comptat',
      (F) => `${noms(F)}.`,
    );
    const fora = L.fulls.filter((f) => f.estat === 'descartat');
    if (fora.length) {
      const recupera = () => {
        for (const f of fora) f.estat = f.forma === null ? 'perdut' : 'llegit';
        pintaResum();
      };
      A.push([
        fort('Descartades per tu: '),
        `${noms(fora)}. `,
        el('button', { type: 'button', className: 'enllac', onclick: recupera }, 'Recuperar-les'),
      ]);
    }
    return A;
  }

  /** Amb la llista es posen els noms i s'avisa dels codis que no hi són. */
  function llistaPerEnganxar() {
    const text = el('textarea', { rows: 5, spellcheck: false, 'aria-label': 'Llista d’alumnes' });
    const que = el('p', { role: 'status' });
    const diu = () => {
      const n = [...L.enganxada].map(
        ([nivell, m]) =>
          `${plural(m.size, 'alumne', 'alumnes')}${nivell ? ` de ${nomNivell(nivell)}` : ''}`,
      );
      que.className = n.length ? 'be' : 'mal';
      que.textContent = n.length
        ? `Llista entesa: ${enumera(n)}.`
        : text.value.trim()
          ? 'No hi trobo cap codi de tres xifres.'
          : '';
    };
    text.addEventListener('change', () => pintaResum());
    text.addEventListener('input', () => {
      L.enganxada = llegeixLlista(text.value);
      L.textLlista = text.value;
      diu();
    });
    text.value = L.textLlista || '';
    diu();
    return el(
      'details',
      { className: 'enganxa', open: !!text.value },
      el('summary', null, 'Posar els noms amb la llista de classe'),
      el(
        'p',
        null,
        'Copia del full de càlcul les columnes del codi, el nom i els cognoms, i enganxa-les aquí. Si hi ha més d’un nivell, escriu-ne el nom a sobre de cada llista. També t’avisaré dels codis que no hi siguin.',
      ),
      text,
      que,
    );
  }

  // ─── La revisió ───
  function revisa(D) {
    const conjunt = { fulls: L.fulls, llista: llistaActual };
    const imatges = L.imatges;
    L.revisio = creaRevisio({
      prova: app.prova,
      feina: null,
      imatges,
      motiu: textMotiu,
      quin: (f) =>
        [
          f.nom,
          f.codi && `codi ${f.codi}`,
          f.nivell && nomNivell(f.nivell),
          f.model && `model ${f.model}`,
        ]
          .filter(Boolean)
          .join(' · '),
      mes: { id: creaIdentificacio({ conjunt, imatges }) },
      // arreglar un full en pot haver arreglat un altre (un codi repetit), i també en pot haver creat un de nou
      resolt: (d) => d.tipus === 'id' && !problemes(d.f, elConjunt()).length,
      mesDubtes(cua) {
        const vistos = new Set(cua.map((d) => d.f));
        return dubtes(L.fulls, elConjunt()).filter(
          (d) => d.tipus !== 'resposta' && vistos.has(d.f),
        );
      },
      acaba: pintaResum,
    });
    pas('revisio', 'Revisar els dubtes', [L.revisio.node], []);
    L.revisio.comenca(D);
  }

  // ─── Passar els alumnes a la graella ───
  async function passa() {
    // els alumnes inventats no s'han de barrejar mai amb els de debò
    const laMateixa = L.simulacio ? L.feina === app.feina.ara?.id : !!app.feina.ara;
    if (!laMateixa && app.feina.ara && !(await potDeixarla())) return;
    const ctx = elConjunt();
    const F = new Set(perPassar());
    const G = grups(L.fulls, ctx)
      .filter((g) => g.nivell)
      .map((g) => ({ ...g, fulls: g.fulls.filter((f) => F.has(f)) }))
      .filter((g) => g.fulls.length);

    // Un codi que ja té respostes: poden ser els mateixos fulls escanejats un altre cop, o un codi mal posat
    const feinaAra = laMateixa ? app.feina.ara : null;
    const amb = (g) =>
      new Set(
        alumnes(feinaAra, g.nivell)
          .filter((a) => !situacio(a).buit)
          .map((a) => a.codi),
      );
    const xoquen = feinaAra
      ? G.flatMap((g) =>
          g.fulls
            .filter((f) => amb(g).has(f.codi))
            .map((f) => `${f.codi} de ${nomNivell(g.nivell)}`),
        )
      : [];
    let quins = 'nous';
    if (xoquen.length) {
      quins = await tria({
        titol:
          xoquen.length === 1
            ? 'Aquest alumne ja té respostes'
            : 'Aquests alumnes ja tenen respostes',
        text: `A la graella ja hi ha respostes de: ${enumera(xoquen, 8)}. Amb quines et quedes?`,
        opcions: [
          { text: 'Les que ja hi havia', valor: 'vells' },
          { text: 'Les que acabo de llegir', valor: 'nous', principal: true },
        ],
      });
      if (!quins) return;
    }

    if (!feinaAra) {
      const f = nova(L.simulacio ? { simulada: true, clau: L.veritat.clau } : {});
      app.obre(obreSeccio(f, G[0].nivell));
    }
    const inici = app.posaDocument(L.doc);
    app.fulls.posaLectures(inici, lectures(L.formes, L.fulls));
    for (const f of F) f.passat = true;
    L.feina = app.feina.ara.id;
    app.mira({ fitxa: null });

    let dubtosos = 0;
    app.fes((f) => {
      let g = f;
      for (const { nivell, fulls } of G) {
        const nous = alumnesDe({ fulls }, ctx).map((a) =>
          nouAlumne(Q, {
            ...a,
            nom: a.nom || (L.simulacio ? `Simulat ${a.codi}` : ''),
            full: a.full + inici,
          }),
        );
        dubtosos += nous.reduce((t, a) => t + a.motius.filter(Boolean).length, 0);
        g = obreSeccio(g, nivell, NIVELLS);
        g = mescla(g, nivell, nous, { quins, compara: app.prova.compara }).feina;
      }
      return obreSeccio(g, G[0].nivell);
    });
    const queden = sensePassar().length;
    const perduts = L.fulls.filter((f) => f.estat === 'perdut');
    tancaFinestra();
    avisa(
      `${plural(F.size, 'alumne', 'alumnes')} a la graella${dubtosos ? `, amb ${plural(dubtosos, 'dubte', 'dubtes')} per mirar` : ''}.`,
      { clau: 'passats' },
    );
    if (queden || perduts.length) {
      const que = [
        queden && plural(queden, 'full', 'fulls'),
        perduts.length &&
          plural(perduts.length, 'pàgina que no he pogut llegir', 'pàgines que no he pogut llegir'),
      ].filter(Boolean);
      avisa(`No hi ha passat ${enumera(que)}.`, {
        to: 'compte',
        accio: { text: 'Mirar-ho', fes: pintaResum },
        clau: 'queden',
      });
    }
    alPassar();
  }

  // ─── El simulador ───
  /** Fulls inventats (js/omr/simulador.js) que passen pel mateix lector que els de debò. */
  function simula() {
    const quants = el(
      'select',
      { id: 'sim-n' },
      ...[5, 10, 25].map((n) => el('option', { value: n, selected: n === 10 }, String(n))),
    );
    const menes = MENES.map((m) => el('input', { type: 'checkbox', value: m.id, checked: true }));
    const marca = (si) => menes.forEach((c) => (c.checked = si));
    const fes = () =>
      fesSimulacio({ n: +quants.value, menes: menes.filter((c) => c.checked).map((c) => c.value) });
    pas(
      'simula',
      'Provar-ho amb fulls inventats',
      [
        el(
          'p',
          null,
          'Faré uns quants fulls inventats, amb la seva clau, i els llegiré com si els haguessis escanejat. Podràs veure com es demanen els dubtes i com va la resta.',
        ),
        el('p', null, el('label', { for: 'sim-n' }, 'Quants fulls? '), quants),
        el(
          'details',
          { className: 'enganxa' },
          el('summary', null, 'Triar quins llocs dubtosos hi haurà'),
          el(
            'div',
            { className: 'menes' },
            ...MENES.map((m, i) => el('label', null, menes[i], ` ${m.text}`)),
          ),
          el(
            'p',
            null,
            el(
              'button',
              { type: 'button', className: 'enllac', onclick: () => marca(true) },
              'Tots',
            ),
            ' · ',
            el(
              'button',
              { type: 'button', className: 'enllac', onclick: () => marca(false) },
              'Cap',
            ),
          ),
        ),
      ],
      [
        el(
          'button',
          { type: 'button', className: 'boto', onclick: () => w.demanaTancar() },
          'Tancar',
        ),
        el(
          'button',
          { type: 'button', className: 'boto principal', onclick: fes },
          'Fer els fulls',
        ),
      ],
    );
  }
  async function fesSimulacio({ n, menes }) {
    const viu = comenca();
    const barra = el('div');
    const estat = el('p', { role: 'status' }, 'Fent els fulls…');
    pas(
      'llegint',
      'Fent els fulls',
      [el('div', { className: 'progres' }, barra), estat],
      [el('button', { type: 'button', className: 'boto', onclick: atura }, 'Anul·lar')],
    );
    try {
      const { fitxers, veritat, clau } = await fesFulls({
        n,
        menes,
        quants: 1,
        correccions: true,
        async progres(i) {
          estat.textContent = `Fent el full ${i + 1} de ${n}`;
          barra.style.width = `${Math.round((100 * i) / n)}%`;
          await new Promise((ok) => setTimeout(ok)); // que es pugui pintar la barra i anul·lar
          viu();
        },
      });
      await llegeix(fitxers, Object.assign(veritat, { clau }));
    } catch (e) {
      if (e instanceof Anullada) return;
      console.warn('[lectura]', e);
      noHaPogut(e, null, true);
    }
  }

  /** Abans que ningú revisi res: què hi havia als fulls i què n'ha demanat el lector. */
  function comprova(veritat) {
    const ctx = elConjunt();
    const full = (v) => L.fulls.find((f) => f.nom === v.nom);
    const grau = (f, q) => (f.motius[q] ? (f.motius[q] & LLEU ? 1 : 2) : 0);
    const demana = (v, d) => {
      const f = full(v);
      if (f.estat === 'perdut') return 2;
      if (d.lloc === 'resposta') return grau(f, d.q);
      return d.lloc === 'id' && problemes(f, ctx).length ? 2 : 0;
    };
    const llegit = (v, q) => {
      const f = full(v);
      return f.estat === 'llegit' ? { valor: f.respostes[q], dubte: grau(f, q) } : null;
    };
    return compara(veritat, demana, llegit);
  }
  function pintaSimulacio() {
    const { dubtes: D, respostes, errors, demes } = L.simulacio;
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
    const repartits = enumera(
      [
        tots && `te’n consulta ${tots}`,
        lleus && `en deixa ${lleus} com a poc ${lleus === 1 ? 'important' : 'importants'}`,
        sol && `en llegeix bé ${sol} sense preguntar`,
        mal && `se n’hi escapen ${mal}`,
      ].filter(Boolean),
    );
    const llocs = plural(D.length, 'lloc dubtós', 'llocs dubtosos');
    const frases = [
      !D.length
        ? 'No hi he posat cap lloc dubtós.'
        : tots === D.length
          ? `Hi he posat ${llocs}, i el lector te’ls consulta tots.`
          : `Hi he posat ${llocs}: el lector ${repartits}.`,
      demes &&
        `També dubta de ${plural(demes, 'resposta que era clara', 'respostes que eren clares')}.`,
      errors
        ? `S’ha equivocat sense avisar en ${plural(errors, 'resposta', 'respostes')} de ${enter(respostes)}.`
        : `De les ${enter(respostes)} respostes llegides, cap no és equivocada sense avisar-te.`,
    ].filter(Boolean);
    return el(
      'div',
      { className: 'simulacio' },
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

  addEventListener('beforeunload', (e) => {
    // una lectura que encara no és a la graella no es desa enlloc
    if (!L || L.simulacio || !sensePassar().length) return;
    e.preventDefault();
    e.returnValue = '';
  });

  return {
    llegeix,
    simula,
    prepara,
    /** Hi ha una lectura amb fulls que encara no són a la graella? */
    quedenFulls: () => (vigent()?.feina ? sensePassar().length : 0),
    mostra: pintaResum,
  };
}
