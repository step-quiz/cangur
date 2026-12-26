// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/baixar.js — Tots els documents que es poden baixar.
// ═══════════════════════════════════════════════════════════════════════

import { el, omple } from '../base.js';
import { baixa } from '../fitxers.js';
import { obreFinestra } from './dialeg.js';

/** documents: [{ nom, detall, formats: [{ nom, fitxer, fes }], perQueNo }], on fes() torna la promesa d'un Blob. */
export function obreBaixar(documents) {
  const exemple = el('p', { className: 'mut' });
  const error = el('p', { className: 'mal', role: 'alert' });
  const boto = ({ nom, fitxer, fes }, principal) => {
    const b = el(
      'button',
      {
        type: 'button',
        className: `boto ${principal ? 'principal' : ''}`,
        async onclick() {
          b.disabled = true;
          omple(b, 'Fent-lo…');
          error.textContent = '';
          try {
            baixa(await fes(), fitxer);
            omple(exemple, 'Baixat: ', el('b', null, fitxer));
          } catch (e) {
            console.error('[baixar]', e);
            error.textContent = `No s’ha pogut fer el fitxer. ${e.message}`;
          }
          b.disabled = false;
          omple(b, nom);
        },
      },
      nom,
    );
    return b;
  };
  const files = documents.map(({ nom, detall, formats, perQueNo, principal }) =>
    el(
      'li',
      null,
      el('span', null, el('b', null, nom), el('small', null, perQueNo || detall)),
      !perQueNo && el('span', { className: 'formats' }, ...formats.map((f) => boto(f, principal))),
    ),
  );
  const w = obreFinestra({
    titol: 'Baixar',
    classe: 'baixar',
    cos: [el('ul', { className: 'files' }, ...files), exemple, error],
    peu: [el('button', { type: 'button', className: 'boto', onclick: () => w.tanca() }, 'Tancar')],
  });
  return w.resultat;
}
