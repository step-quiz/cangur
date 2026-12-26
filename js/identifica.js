// ═══════════════════════════════════════════════════════════════════════
// js/identifica.js — Un full del Cangur que no se sap de qui és, o que convé
// comprovar: el nivell, el codi i el model. És un tipus més de dubte per a
// comu/pantalla/revisio.js.
// ═══════════════════════════════════════════════════════════════════════

import { el, omple } from '../comu/base.js';
import { casellesDe, zona } from '../comu/omr/zones.js';
import { context, nomDe, problemes } from './omr/revisio.js';
import { CODI, MODELS, NIVELLS, nomNivell } from './prova.js';

/** On són les caselles que diuen qui és: les del nivell i el codi, i les del model. */
function zonesId(forma) {
  const dalt = casellesDe(forma, (r) => r.camp && r.camp !== 'model');
  const model = casellesDe(forma, (r) => r.camp === 'model');
  return [
    dalt.length && zona(dalt, 58, 14, 18, 9),
    model.length && zona(model, 64, 14, 12, 12),
  ].filter(Boolean);
}

/**
 * conjunt: { fulls, llista }, tots els de la lectura i la llista d'alumnes. imatges: creaRetalls().
 * Torna el tipus de dubte: { pinta, tecla, zones }.
 */
export function creaIdentificacio({ conjunt, imatges }) {
  let ara = null; // { nivell, codi, model } mentre s'escriu
  let accepta = null;

  function pinta({ f }, r) {
    ara = { nivell: f.nivell, codi: f.codi || '', model: f.model };
    const ctx = () => context(conjunt.fulls, conjunt.llista());
    const P = problemes(f, ctx());
    const mal = new Set(P.map((p) => p.camp));

    const nom = el('span', { className: 'be' });
    const error = el('p', { className: 'mal', role: 'alert' });
    const codi = el('input', {
      type: 'text',
      className: 'codi',
      maxLength: 3,
      value: ara.codi,
      inputMode: 'numeric',
      autocomplete: 'off',
      'aria-label': 'Codi',
      oninput() {
        this.value = this.value.replace(/\D/g, '');
        ara.codi = this.value;
        actualitza();
      },
    });
    const tria = (camp, valors, text) =>
      valors.map((v) =>
        el(
          'button',
          {
            type: 'button',
            role: 'radio',
            className: 'boto',
            'data-valor': v,
            onclick: () => ((ara[camp] = v), actualitza()),
          },
          text(v),
        ),
      );
    const nivells = tria('nivell', NIVELLS, nomNivell);
    const models = tria('model', MODELS, (m) => m);
    const ok = r.boto('Acceptar ↵', () => accepta(), { className: 'boto principal accepta' });
    const actualitza = () => {
      for (const [camp, botons] of [
        ['nivell', nivells],
        ['model', models],
      ])
        for (const b of botons)
          b.setAttribute('aria-checked', String(b.dataset.valor === ara[camp]));
      nom.textContent = nomDe(ctx(), ara.nivell, ara.codi);
      omple(error);
    };
    const fila = (camp, text, ...x) =>
      el(
        'div',
        {
          className: `fila ${mal.has(camp) ? 'mirar' : ''}`,
          role: camp === 'codi' ? null : 'radiogroup',
          'aria-label': text,
        },
        el('span', null, text),
        ...x,
      );

    accepta = () => {
      const { nivell, model } = ara;
      if (!nivell) return omple(error, 'Tria el nivell.');
      if (!CODI.test(ara.codi)) {
        codi.focus();
        return omple(error, 'El codi ha de tenir tres xifres.');
      }
      if (!model) return omple(error, 'Tria el model.');
      const abans = { nivell: f.nivell, codi: f.codi, model: f.model, vist: new Set(f.vist) };
      Object.assign(f, ara);
      f.vist.add('id');
      const c = ctx();
      const greu = problemes(f, c).find((p) => p.greu);
      if (!greu) return r.mou(1);
      // un altre full té el mateix codi: el que està malament pot ser aquell
      const altre = c.repetits.get(`${nivell} ${ara.codi}`).find((g) => g !== f);
      Object.assign(f, abans);
      omple(
        error,
        `${greu.text} `,
        r.boto(`Mirar ${altre.nom}`, () => r.primer({ f: altre, tipus: 'id' }), {
          className: 'boto petit',
        }),
      );
    };

    actualitza();
    setTimeout(() => (mal.has('codi') ? codi : ok).focus());
    return [
      el('h3', null, 'Qui és i quina prova fa'),
      ...(f.forma === null ? [] : zonesId(imatges.forma(f)).map((z) => r.retall(f, z, 'id'))),
      P.length > 0 && el('ul', { className: 'compte' }, ...P.map((p) => el('li', null, p.text))),
      fila('nivell', 'Nivell', ...nivells),
      fila('codi', 'Codi', codi, nom),
      fila('model', 'Model', ...models),
      error,
      el(
        'div',
        { className: 'opcions' },
        ok,
        r.boto('Descartar aquest full', () => r.posaEstat([f], 'descartat')),
      ),
    ];
  }

  function tecla(e, { f }, r) {
    const focus = document.activeElement;
    const escriu = focus?.tagName === 'INPUT';
    // Retorn accepta la fitxa, també just després de clicar un nivell o un model; als altres botons, els prem
    const altreBoto =
      focus?.tagName === 'BUTTON' &&
      focus.getAttribute('role') !== 'radio' &&
      !focus.classList.contains('accepta');
    if (e.key === 'Enter' && !altreBoto) {
      accepta();
      return true;
    }
    // Amb el codi a mig canviar, les fletxes mouen el cursor del camp i no el fan perdre
    if (
      escriu &&
      ara.codi === (f.codi || '') &&
      (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
    ) {
      r.mou(e.key === 'ArrowLeft' ? -1 : 1);
      return true;
    }
    const m = e.key.toUpperCase();
    if (MODELS.includes(m)) {
      r.node.querySelector(`.dubte [data-valor="${m}"]`).click();
      return true;
    }
    if (!escriu && /^\d$/.test(e.key)) {
      const codi = r.node.querySelector('.dubte .codi');
      codi.focus();
      codi.select(); // i la xifra ja hi cau
    }
    return false;
  }

  return { pinta, tecla, zones: ({ f }) => zonesId(imatges.forma(f)) };
}
