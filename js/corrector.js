// ═══════════════════════════════════════════════════════════════════════
// js/corrector.js — La prova Cangur explicada a la pantalla comuna.
//
// És l'objecte `prova` que rep creaApp(): què vol dir cada peça és al
// contracte de comu/README.md.
// ═══════════════════════════════════════════════════════════════════════

import { comHaAnat, motiuSenseNota, puntua } from './puntuacio.js';
import { perCodi } from './fitxer.js';
import { llegeixLlista } from './llista.js';
import { BLOCS, CODI, COLUMNES, MODELS, NIVELLS, OPCIONS, Q, nomCurt, nomNivell } from './prova.js';
import { textMotiu } from './omr/revisio.js';
import { decimal } from '../comu/base.js';
import { situacio } from '../comu/feina.js';

const columnes = BLOCS.map((b, i) => ({ blocs: [{ titol: b.titol, preguntes: COLUMNES[i] }] }));

export const cangur = {
  id: 'cangur',
  titol: 'Corrector Cangur',

  seccions: { ids: NIVELLS, nom: nomNivell, curt: nomCurt },
  numPreguntes: () => Q,
  etiqueta: (q) => String(q + 1),
  columnes: () => columnes,
  opcions: () => OPCIONS,
  textValor: (v) => v,
  motiu: textMotiu,

  codi: {
    xifres: 3,
    patro: CODI,
    error: 'El codi ha de tenir tres xifres i no pot començar per zero.',
    nota: 'Les tres xifres que hi ha marcades al full.',
  },
  models: MODELS,
  compara: perCodi,

  llista: {
    explicacio:
      'Un alumne per fila, amb el codi de tres xifres i el nom. Si hi ha més d’un nivell, posa el nom de cada nivell a sobre dels seus alumnes.',
    clau: (a) => a.codi,
    llegeix(text, feina) {
      const seccions = [...llegeixLlista(text)].flatMap(([nivell, alumnes]) => {
        const seccio = nivell || feina.activa;
        return seccio
          ? [{ seccio, alumnes: [...alumnes].map(([codi, nom]) => ({ codi, nom })) }]
          : [];
      });
      return { seccions, problema: 'No hi trobo cap codi de tres xifres.' };
    },
  },

  /** La nota de l'alumne que es veu: null si encara no hi ha clau, o { perQueNo } si no se'n pot dir. */
  nota(feina, alumne) {
    const clauNivell = feina.clau?.[feina.activa];
    if (!clauNivell || situacio(alumne).buit) return null;
    const perQueNo = motiuSenseNota(alumne, clauNivell);
    if (perQueNo) return { perQueNo };
    const clau = clauNivell[alumne.model];
    const { fets, total } = situacio(alumne);
    if (fets < total) return null; // a mig entrar, la nota només despistaria
    return {
      text: `${decimal(puntua(alumne.respostes, clau).total)} punts`,
      casella: (q) => comHaAnat(alumne.respostes[q], clau[q]),
      correcta: (q) => clau[q],
    };
  },
};
