// ═══════════════════════════════════════════════════════════════════════
// js/main.js — El corrector del Cangur: les peces que són només d'aquesta
// prova. La resta la munta comu/pantalla/munta.js.
// ═══════════════════════════════════════════════════════════════════════

import { el, enumera, plural } from '../comu/base.js';
import { ambAlumnes, novaFeina, obreSeccio } from '../comu/feina.js';
import { pendents } from '../comu/pantalla/alumnes.js';
import { tria } from '../comu/pantalla/dialeg.js';
import { munta } from '../comu/pantalla/munta.js';
import { ajuda } from './ajuda.js';
import { esCompleta, parts } from './clau.js';
import { cangur } from './corrector.js';
import { documents, llibreDeLaFeina, nomDeLaFeina } from './documents.js';
import {
  clausDeLlibre,
  clauPosada,
  obreClau,
  posaClau,
  reconcilia,
  triaFullDeClau,
} from './finestra-clau.js';
import { mostraResultats } from './finestra-resultats.js';
import { feinaDeLlibre } from './fitxer.js';
import { creaLectura } from './lectura.js';
import { NIVELLS, nomNivell } from './prova.js';
import { resultats } from './puntuacio.js';

const triaNivell = (titol, text) =>
  tria({ titol, text, opcions: NIVELLS.map((n) => ({ text: nomNivell(n), valor: n })) });

/** Els nivells que surten en una clau: «1r ESO i 3r ESO». */
const nivellsDe = (clau) => [...new Set(parts(clau).map((p) => p.nivell))];

/** Com està la clau: la del nivell que es veu o, si no n'hi ha cap, la que hi ha posada en general. */
function estatClau(f, clau) {
  const nivell = f && ambAlumnes(f).some((s) => s.id === f.activa) ? f.activa : null;
  if (!nivell) {
    const N = nivellsDe(clau);
    if (!N.length) return { detall: 'encara no hi és', com: 'pendent' };
    const detall = N.length === 1 ? nomNivell(N[0]) : plural(N.length, 'nivell', 'nivells');
    return { detall, com: 'fet' };
  }
  const P = parts(clau).filter((p) => p.nivell === nivell);
  if (!P.length) return { detall: `falta la de ${nomNivell(nivell)}`, com: 'falta' };
  if (P.some((p) => p.falten.length)) return { detall: 'no és completa', com: 'falta' };
  if (!esCompleta(clau[nivell])) return { detall: `només el model ${P[0].model}`, com: 'mirar' };
  return { detall: 'models A i B', com: 'fet' };
}

/** Què hi ha en un Excel: una feina, una clau o res que es conegui. null si es deixa de contestar una pregunta. */
async function entenLlibre(fulls, nom) {
  const r = feinaDeLlibre(fulls);
  if (r?.senseNivell) {
    const nivell = await triaNivell(
      'De quin nivell són aquestes respostes?',
      `A ${nom} hi ha ${plural(r.quants, 'alumne', 'alumnes')}, però no hi diu el nivell.`,
    );
    return nivell && r.posa(nivell);
  }
  if (r) return r;
  const C = clausDeLlibre(fulls);
  if (!C.length) return {};
  const triada = await triaFullDeClau(C);
  return triada && { ...triada, dita: enumera(nivellsDe(triada.clau).map(nomNivell)) };
}

munta(cangur, (app) => {
  // una feina nova pren la clau que recorda el navegador
  const nova = (canvis = {}) => novaFeina(cangur.id, { clau: clauPosada(app), ...canvis });
  return {
    titol: (f) => nomNivell(f.activa),
    subtitol(f) {
      if (!f) return 'Prova de matemàtiques';
      const n = f.seccions.find((s) => s.id === f.activa).alumnes.length;
      return `${nomNivell(f.activa)} · ${plural(n, 'alumne', 'alumnes')}`;
    },
    resum(f) {
      const S = ambAlumnes(f);
      const n = S.reduce((t, s) => t + s.alumnes.length, 0);
      const p = S.reduce((t, s) => t + pendents(f, s.id).length, 0);
      return {
        titol: enumera(S.map((s) => nomNivell(s.id))),
        detall: [plural(n, 'alumne', 'alumnes'), p && `${p} per mirar`].filter(Boolean).join(' · '),
      };
    },
    inici: {
      presentacio: [
        el('p', { className: 'fort' }, 'Els fulls no surten d’aquest ordinador.'),
        el(
          'p',
          null,
          'PDF, JPG o PNG, millor en escala de grisos i a 200 ppp o més. Es poden barrejar nivells.',
        ),
      ],
      opcions: [
        {
          text: 'Posar la clau de respostes',
          detall: 'Enganxada, d’un Excel o teclejada',
          fes: () => obreClau(app),
        },
      ],
    },
    async comenca(text) {
      const nivell = await triaNivell('De quin nivell són?', text);
      return nivell && obreSeccio(nova(), nivell);
    },
    clau: {
      estat: (f) => estatClau(f, clauPosada(app)),
      obre: () => obreClau(app),
      posa: (clau) => posaClau(app, clau),
      reconcilia: (clau) => reconcilia(app, clau),
    },
    entenLlibre,
    fitxer: { nom: nomDeLaFeina, llibre: llibreDeLaFeina },
    quantesNotes: (f) =>
      f.seccions.flatMap((s) => resultats(s, f.clau?.[s.id])).filter((r) => r.punts).length,
    documents,
    resultats: ({ baixa }) => mostraResultats(app, { baixa, clau: () => obreClau(app) }),
    ajuda,
    lectura: (eines) => creaLectura(app, { nova, ...eines }),
  };
});
